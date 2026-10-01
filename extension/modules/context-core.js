/* Shared, build-free domain layer. Also runs under Node for API mock tests. */
(function (root) {
  'use strict';
  const SCHEMA = 3;
  const MAX_SNAPSHOT_TABS = 500;
  const array = value => Array.isArray(value) ? value : [];
  const text = (value, max = 1000) => String(value ?? '').slice(0, max);
  const id = () => globalThis.crypto.randomUUID();
  const now = () => new Date().toISOString();
  function safeUrl(value) {
    try { return ['http:', 'https:', 'file:'].includes(new URL(value).protocol); } catch { return false; }
  }
  function safeHref(value) { return safeUrl(value) ? text(value, 8192) : '#'; }
  function normaliseData(data) {
    const workspaces = [{ id: 'personal', name: 'Personal' }];
    const ids = new Set(['personal']);
    for (const w of array(data.workspaces)) {
      if (!w?.id || !w?.name || ['__proto__', 'constructor', 'prototype'].includes(String(w.id)) || ids.has(text(w.id, 120))) continue;
      workspaces.push({ id: text(w.id, 120), name: text(w.name, 32) });
      ids.add(text(w.id, 120));
    }
    const owner = value => ids.has(value) ? value : 'personal';
    const clean = (items, kind) => array(items).filter(x => x && safeUrl(x.url)).map(x => ({
      ...x, id: text(x.id || id(), 120), url: text(x.url, 8192),
      name: text(x.name || x.title || x.url, 240), title: text(x.title || x.name || x.url, 240),
      note: text(x.note), tags: array(x.tags).map(x => text(x, 80)).slice(0, 8),
      workspaceId: owner(x.workspaceId),
      ...(kind === 'deferred' ? { completed: x.completed === true, dismissed: x.dismissed === true } : {}),
    }));
    return { workspaces, quickAccess: clean(data.quickAccess), deferred: clean(data.deferred, 'deferred'),
      workspaceSessions: array(data.workspaceSessions).filter(x => x && array(x.tabs).some(t => safeUrl(t?.url))).map(x => ({
        id: text(x.id || id(), 120), title: text(x.title || 'Session', 80), workspaceId: owner(x.workspaceId),
        createdAt: x.createdAt || now(), tabs: array(x.tabs).filter(t => safeUrl(t?.url)).slice(0, 500).map(t => ({ url: text(t.url, 8192), title: text(t.title, 240) })),
      })),
      activeWorkspaceId: owner(data.activeWorkspaceId), schemaVersion: SCHEMA,
    };
  }
  function snapshotFrom(value, workspaceIds) {
    if (!value?.id || !workspaceIds.has(value.workspaceId)) return null;
    const tabs = array(value.tabs).filter(t => safeUrl(t?.url)).slice(0, MAX_SNAPSHOT_TABS).map(t => ({
      url: text(t.url, 8192), title: text(t.title, 240), pinned: t.pinned === true,
      index: Number.isInteger(t.index) ? t.index : 0, windowKey: text(t.windowKey, 80),
    }));
    if (!tabs.length) return null;
    return { id: text(value.id, 120), workspaceId: value.workspaceId, createdAt: text(value.createdAt, 80),
      title: text(value.title || 'Park', 80), tabs, kind: 'park' };
  }
  function prune(snapshots) {
    const counts = new Map();
    return snapshots.filter(s => {
      const count = (counts.get(s.workspaceId) || 0) + 1;
      counts.set(s.workspaceId, count);
      return count <= 20;
    });
  }
  function createService(api) {
    // One worker serialises context mutations from every new-tab page.
    let queue = Promise.resolve();
    const serial = fn => {
      const result = queue.then(fn);
      queue = result.catch(() => {});
      return result;
    };
    async function migrate() {
      const data = await api.storage.local.get(null);
      if ((data.schemaVersion || 0) > SCHEMA) throw new Error('NEWER_SCHEMA');
      if (data.schemaVersion === SCHEMA) return;
      // Original user data is retained before normalising or filling new fields.
      await api.storage.local.set({ migrationBaselineV2: data });
      await api.storage.local.set({ ...normaliseData(data), workspaceSnapshots: [], workspaceStates: {} });
    }
    async function state() {
      await migrate();
      const data = await api.storage.local.get(['workspaces', 'workspaceSnapshots', 'workspaceStates', 'workspaceOpenPages']);
      const stored = await api.storage.session.get(['tabWorkspaceOwners', 'ownershipHydrated']);
      const allTabs = (await api.tabs.query({})).filter(t => !t.incognito);
      const tabs = allTabs.filter(t => safeUrl(t.pendingUrl || t.url));
      const live = new Set(allTabs.map(t => String(t.id)));
      const validOwners = new Set(array(data.workspaces).map(w => w.id));
      const owners = Object.fromEntries(Object.entries(stored.tabWorkspaceOwners || {}).filter(([key, value]) => live.has(key) && validOwners.has(value)));
      if (!stored.ownershipHydrated) {
        // Durable URL hints recover only unambiguous ownership after restart.
        // Tab IDs themselves remain strictly session-local.
        const byUrl = new Map();
        for (const hint of array(data.workspaceOpenPages)) {
          if (!validOwners.has(hint.workspaceId) || !safeUrl(hint.url)) continue;
          if (!byUrl.has(hint.url)) byUrl.set(hint.url, new Map());
          const candidates = byUrl.get(hint.url);
          candidates.set(hint.workspaceId, (candidates.get(hint.workspaceId) || 0) + 1);
        }
        for (const tab of tabs) {
          const hints = byUrl.get(tab.pendingUrl || tab.url);
          if (hints?.size !== 1 || owners[tab.id]) continue;
          const [owner, count] = [...hints][0];
          if (count > 0) { owners[tab.id] = owner; hints.set(owner, count - 1); }
        }
        await api.storage.session.set({ tabWorkspaceOwners: owners, ownershipHydrated: true });
      }
      return { ...data, workspaceSnapshots: array(data.workspaceSnapshots), workspaceStates: data.workspaceStates || {}, tabs, owners };
    }
    async function commitOwners(owners) {
      const live = (await api.tabs.query({})).filter(t => !t.incognito);
      const liveIds = new Set(live.map(t => String(t.id)));
      const cleaned = Object.fromEntries(Object.entries(owners).filter(([key]) => liveIds.has(key)));
      const hints = live.filter(t => cleaned[t.id] && safeUrl(t.pendingUrl || t.url)).map(t => ({
        workspaceId: cleaned[t.id], url: t.pendingUrl || t.url,
      }));
      await api.storage.session.set({ tabWorkspaceOwners: cleaned, ownershipHydrated: true });
      await api.storage.local.set({ workspaceOpenPages: hints });
    }
    function checkWorkspace(s, workspaceId) {
      if (['__proto__', 'constructor', 'prototype'].includes(workspaceId) || !array(s.workspaces).some(w => w.id === workspaceId)) throw new Error('UNKNOWN_WORKSPACE');
    }
    const signature = tabs => JSON.stringify(tabs.map(t => [t.id, t.pendingUrl || t.url, t.pinned === true]).sort((a,b) => a[0]-b[0]));
    function targets(s, workspaceId, includePinned) {
      return s.tabs.filter(t => s.owners[t.id] === workspaceId && (includePinned || !t.pinned));
    }
    async function assign(workspaceId, tabIds) {
      const s = await state(); checkWorkspace(s, workspaceId);
      const selected = new Set(array(tabIds));
      let assigned = 0;
      for (const tab of s.tabs) if (selected.has(tab.id)) { s.owners[tab.id] = workspaceId; assigned++; }
      await commitOwners(s.owners);
      return { assigned };
    }
    async function preview(workspaceId, includePinned = false, snapshotId) {
      const s = await state(); checkWorkspace(s, workspaceId);
      const selected = targets(s, workspaceId, includePinned);
      const snapshot = s.workspaceSnapshots.find(x => x.workspaceId === workspaceId && (!snapshotId || x.id === snapshotId));
      const openUrls = new Set(s.tabs.filter(t => s.owners[t.id] === workspaceId || !s.owners[t.id]).map(t => t.pendingUrl || t.url));
      const unique = [...new Set(array(snapshot?.tabs).map(t => t.url))];
      return { tabs: selected, signature: signature(selected), pinned: s.tabs.filter(t => s.owners[t.id] === workspaceId && t.pinned).length,
        snapshot, saved: unique.length, alreadyOpen: unique.filter(url => openUrls.has(url)).length,
        missing: unique.filter(url => !openUrls.has(url)).length };
    }
    async function park(workspaceId, includePinned, expected) {
      const s = await state(); checkWorkspace(s, workspaceId);
      const selected = targets(s, workspaceId, includePinned);
      if (signature(selected) !== expected) throw new Error('TABS_CHANGED');
      if (!selected.length) throw new Error('NO_ASSIGNED_TABS');
      if (selected.length > MAX_SNAPSHOT_TABS) throw new Error('TOO_MANY_TABS');
      const snapshot = { id: id(), workspaceId, kind: 'park', title: 'Park', createdAt: now(),
        tabs: selected.map(t => ({ url: t.pendingUrl || t.url, title: text(t.title,240), pinned: !!t.pinned, index: t.index, windowKey: String(t.windowId) })) };
      s.workspaceStates[workspaceId] = { status: 'parking', updatedAt: now(), latestSnapshotId: snapshot.id };
      // Never close any page until the FULL snapshot has been committed successfully.
      await api.storage.local.set({ workspaceSnapshots: prune([snapshot, ...s.workspaceSnapshots]), workspaceStates: s.workspaceStates });
      let closed = 0, failed = 0;
      for (const tab of selected) {
        try {
          const live = await api.tabs.get(tab.id);
          if ((live.pendingUrl || live.url) !== (tab.pendingUrl || tab.url) || live.pinned !== tab.pinned) { failed++; continue; }
          await api.tabs.remove(tab.id); delete s.owners[tab.id]; closed++;
        } catch { failed++; }
      }
      s.workspaceStates[workspaceId] = { status: failed ? 'partial' : 'parked', updatedAt: now(), latestSnapshotId: snapshot.id };
      await commitOwners(s.owners);
      await api.storage.local.set({ workspaceStates: s.workspaceStates });
      return { closed, failed, snapshotId: snapshot.id };
    }
    async function resume(workspaceId, snapshotId, windowId, sessionId) {
      const s = await state(); checkWorkspace(s, workspaceId);
      const named = sessionId ? (await api.storage.local.get('workspaceSessions')).workspaceSessions : [];
      const snapshot = sessionId
        ? array(named).find(x => x.workspaceId === workspaceId && x.id === sessionId)
        : s.workspaceSnapshots.find(x => x.workspaceId === workspaceId && (!snapshotId || x.id === snapshotId));
      if (!snapshot) throw new Error('NO_SNAPSHOT');
      let opened = 0, reused = 0, failed = 0;
      const seen = new Set();
      for (const saved of snapshot.tabs) {
        if (!safeUrl(saved.url) || seen.has(saved.url)) continue;
        seen.add(saved.url);
        const existing = s.tabs.find(t => (t.pendingUrl || t.url) === saved.url && s.owners[t.id] === workspaceId)
          || s.tabs.find(t => (t.pendingUrl || t.url) === saved.url && !s.owners[t.id]);
        if (existing) { s.owners[existing.id] = workspaceId; reused++; continue; }
        try {
          const tab = await api.tabs.create({ url: saved.url, pinned: saved.pinned, active: false, ...(Number.isInteger(windowId) ? { windowId } : {}) });
          s.owners[tab.id] = workspaceId; s.tabs.push(tab); opened++;
          // Commit each opened tab immediately so a partial restore can be retried.
          await commitOwners(s.owners);
        } catch { failed++; }
      }
      await commitOwners(s.owners);
      s.workspaceStates[workspaceId] = { status: failed ? 'partial' : 'active', updatedAt: now(), latestSnapshotId: sessionId ? (s.workspaceStates[workspaceId]?.latestSnapshotId || null) : snapshot.id };
      await api.storage.local.set({ workspaceStates: s.workspaceStates });
      return { opened, reused, failed };
    }
    async function mergeBackup(payload) {
      if (payload?.format !== 'tab-launch-clear-workspace-backup' || ![1,2,3].includes(payload.version) || !payload.data || typeof payload.data !== 'object') throw new Error('INVALID_BACKUP');
      const current = await api.storage.local.get(null);
      await migrate();
      const unique = (list, key) => [...new Map(list.map(x => [key(x), x])).values()];
      // Current records win; restoring a backup cannot replace a newer local record.
      const merged = normaliseData({ ...current,
        workspaces: unique([...array(payload.data.workspaces), ...array(current.workspaces)], x => x?.id),
        quickAccess: unique([...array(payload.data.quickAccess), ...array(current.quickAccess)], x => `${x?.workspaceId || 'personal'}|${x?.url}`),
        deferred: unique([...array(payload.data.deferred), ...array(current.deferred)], x => x?.id),
        workspaceSessions: unique([...array(payload.data.sessions), ...array(current.workspaceSessions)], x => x?.id),
      });
      const workspaceIds = new Set(merged.workspaces.map(w => w.id));
      const snapshots = unique([...array(current.workspaceSnapshots), ...array(payload.data.snapshots).map(x => snapshotFrom(x, workspaceIds)).filter(Boolean)], x => x.id);
      snapshots.sort((a,b) => (Date.parse(b.createdAt)||0) - (Date.parse(a.createdAt)||0));
      await api.storage.local.set({ ...merged, workspaceSnapshots: prune(snapshots) });
      return { merged: true };
    }
    async function inherit(tab) {
      const s = await state();
      if (!s.owners[tab.id] && s.owners[tab.openerTabId] && !tab.incognito) {
        s.owners[tab.id] = s.owners[tab.openerTabId];
        await commitOwners(s.owners);
      }
    }
    async function removeOwner(tabId) {
      const stored = await api.storage.session.get('tabWorkspaceOwners');
      const owners = stored.tabWorkspaceOwners || {}; delete owners[tabId];
      await commitOwners(owners);
    }
    async function replaceOwner(added, removed) {
      const stored = await api.storage.session.get('tabWorkspaceOwners');
      const owners = stored.tabWorkspaceOwners || {};
      if (owners[removed]) owners[added] = owners[removed];
      delete owners[removed]; await commitOwners(owners);
    }
    return {
      dispatch: message => serial(async () => {
        await migrate();
        switch (message.action) {
          case 'state': return state();
          case 'assign': return assign(message.workspaceId, message.tabIds);
          case 'preview': return preview(message.workspaceId, message.includePinned, message.snapshotId);
          case 'park': return park(message.workspaceId, message.includePinned, message.signature);
          case 'resume': return resume(message.workspaceId, message.snapshotId, message.windowId);
          case 'open-session': return resume(message.workspaceId, null, message.windowId, message.sessionId);
          case 'merge-backup': return mergeBackup(message.payload);
          default: throw new Error('UNKNOWN_ACTION');
        }
      }),
      inherit: tab => serial(() => inherit(tab)),
      refreshOwnership: () => serial(async () => { const s = await state(); await commitOwners(s.owners); }),
      removeOwner: tabId => serial(() => removeOwner(tabId)),
      replaceOwner: (a,b) => serial(() => replaceOwner(a,b)),
    };
  }
  root.ContextCore = { SCHEMA, safeUrl, safeHref, normaliseData, snapshotFrom, createService };
  if (typeof module !== 'undefined') module.exports = root.ContextCore;
})(globalThis);
