function isSessionUrl(value) {
  try {
    const protocol = new URL(value).protocol;
    return protocol === 'http:' || protocol === 'https:' || protocol === 'file:';
  } catch {
    return false;
  }
}

function sessionTabsFrom(value) {
  const tabs = Array.isArray(value) ? value : [];
  const seen = new Set();
  return tabs.flatMap(tab => {
    const url = String(tab?.url || '');
    if (!isSessionUrl(url) || seen.has(url)) return [];
    seen.add(url);
    return [{ url, title: String(tab?.title || searchHostname(url)).slice(0, 240) }];
  }).slice(0, MAX_SESSION_TABS);
}

function normaliseSession(value) {
  const tabs = sessionTabsFrom(value?.tabs);
  if (!value?.id || tabs.length === 0) return null;
  return {
    id: String(value.id).slice(0, 120),
    title: String(value.title || t('session_untitled')).trim().slice(0, 80) || t('session_untitled'),
    workspaceId: String(value.workspaceId || DEFAULT_WORKSPACE.id),
    createdAt: typeof value.createdAt === 'string' ? value.createdAt : new Date().toISOString(),
    tabs,
  };
}

async function getWorkspaceSessions() {
  const { [SESSION_STORAGE_KEY]: stored = [] } = await chrome.storage.local.get(SESSION_STORAGE_KEY);
  return (Array.isArray(stored) ? stored : []).map(normaliseSession).filter(Boolean);
}

async function saveWorkspaceSessions(sessions) {
  await chrome.storage.local.set({ [SESSION_STORAGE_KEY]: sessions.slice(0, MAX_SESSIONS) });
}

function showSessionForm() {
  const form = document.getElementById('sessionForm');
  if (!form) return;
  form.style.display = 'flex';
  document.getElementById('sessionTitle')?.focus();
}

function hideSessionForm() {
  const form = document.getElementById('sessionForm');
  form?.reset();
  if (form) form.style.display = 'none';
}

function sessionDomainSummary(tabs) {
  const domains = [...new Set(tabs.map(tab => searchHostname(tab.url)).filter(Boolean))];
  const shown = domains.slice(0, 3);
  const remaining = domains.length - shown.length;
  return `${shown.join(' · ')}${remaining > 0 ? ` +${remaining}` : ''}`;
}

function renderSessionItem(session) {
  const tabs = sessionTabsFrom(session.tabs);
  const safeId = escapeHtml(session.id);
  const safeTitle = escapeHtml(session.title);
  const count = tabs.length;
  return `
    <article class="session-item" data-session-id="${safeId}">
      <h3 class="session-item-title" title="${safeTitle}">${safeTitle}</h3>
      <p class="session-item-meta">${escapeHtml(t('session_meta', { count, suffix: pluralSuffix(count), when: timeAgo(session.createdAt) }))}</p>
      <p class="session-item-domains" title="${escapeHtml(sessionDomainSummary(tabs))}">${escapeHtml(sessionDomainSummary(tabs))}</p>
      <div class="session-item-actions">
        <button class="session-open" type="button" data-action="open-session" data-session-id="${safeId}">${t('open_missing')}</button>
        <button class="session-delete" type="button" data-action="delete-session" data-session-id="${safeId}">${t('delete')}</button>
      </div>
    </article>`;
}

async function renderSessionLibrary() {
  const list = document.getElementById('sessionList');
  const count = document.getElementById('sessionCount');
  if (!list) return;
  const sessions = (await getWorkspaceSessions())
    .filter(session => workspaceIdFor(session) === getActiveWorkspaceId())
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  if (count) count.textContent = sessions.length ? t('session_count', { count: sessions.length }) : '';
  list.innerHTML = sessions.length
    ? sessions.map(renderSessionItem).join('')
    : `<div class="session-empty">${t('session_empty')}</div>`;
}

async function captureCurrentSession(title) {
  await fetchOpenTabs();
  const tabs = sessionTabsFrom(openTabs.filter(tab => contextOwners[tab.id] === getActiveWorkspaceId()));
  if (tabs.length === 0) {
    showToast(t('no_pages_to_capture'));
    return;
  }

  const sessions = await getWorkspaceSessions();
  const session = {
    id: `session-${createShortcutId()}`,
    title: String(title || '').trim().slice(0, 80) || t('default_session_name', { date: new Date().toLocaleString(LANGUAGE_OPTIONS[activeLanguage].locale) }),
    workspaceId: getActiveWorkspaceId(),
    createdAt: new Date().toISOString(),
    tabs,
  };
  sessions.unshift(session);
  await saveWorkspaceSessions(sessions);
  hideSessionForm();
  await renderSessionLibrary();
  showToast(t('captured_tabs', { count: tabs.length, suffix: pluralSuffix(tabs.length) }));
}

async function openSessionMissing(sessionId) {
  const sessions = await getWorkspaceSessions();
  const session = sessions.find(item => item.id === sessionId && workspaceIdFor(item) === getActiveWorkspaceId());
  if (!session) return;

  const currentWindow = await chrome.windows.getCurrent();
  const result = await contextRequest('open-session', { workspaceId: session.workspaceId, sessionId, windowId: currentWindow.id });
  await renderDashboard();
  showToast(t('resume_result', result));
}

async function deleteSession(sessionId) {
  const sessions = await getWorkspaceSessions();
  const remaining = sessions.filter(session => session.id !== sessionId);
  if (remaining.length === sessions.length) return;
  await saveWorkspaceSessions(remaining);
  await renderSessionLibrary();
  showToast(t('session_deleted'));
}

function downloadTextFile(text, filename, type) {
  const file = new Blob([text], { type });
  const url = URL.createObjectURL(file);
  const download = document.createElement('a');
  download.href = url;
  download.download = filename;
  document.body.append(download);
  download.click();
  download.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function exportWorkspaceBackup() {
  const data = await chrome.storage.local.get([
    WORKSPACES_STORAGE_KEY,
    ACTIVE_WORKSPACE_STORAGE_KEY,
    'quickAccess',
    'deferred',
    SESSION_STORAGE_KEY,
    'workspaceSnapshots',
  ]);
  const payload = {
    format: WORKSPACE_BACKUP_FORMAT,
    version: WORKSPACE_BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    data: {
      workspaces: await getWorkspaces(),
      activeWorkspaceId: data[ACTIVE_WORKSPACE_STORAGE_KEY] || DEFAULT_WORKSPACE.id,
      quickAccess: Array.isArray(data.quickAccess) ? data.quickAccess : [],
      deferred: Array.isArray(data.deferred) ? data.deferred : [],
      sessions: await getWorkspaceSessions(),
      snapshots: data.workspaceSnapshots || [],
    },
  };
  downloadTextFile(JSON.stringify(payload, null, 2), `tab-launch-clear-backup-${new Date().toISOString().slice(0, 10)}.json`, 'application/json;charset=utf-8');
  showToast(t('backup_downloaded'));
}

function uniqueBy(items, keyFor) {
  const keys = new Set();
  return items.filter(item => {
    const key = keyFor(item);
    if (!key || keys.has(key)) return false;
    keys.add(key);
    return true;
  });
}

async function importWorkspaceBackup(file) {
  if (file.size > 5 * 1024 * 1024) throw new Error('The backup file is too large');
  const payload = JSON.parse(await file.text());
  if (payload?.format !== WORKSPACE_BACKUP_FORMAT || !payload?.data || payload.version > WORKSPACE_BACKUP_VERSION) {
    throw new Error('This is not a compatible Tab-Launch&Clear backup');
  }

  await contextRequest('merge-backup', { payload });
  await initialiseWorkspaces();
  await renderDashboard();
  showToast(t('backup_merged', { shortcuts: (payload.data.quickAccess || []).length, sessions: (payload.data.sessions || []).length }));
}


/* ----------------------------------------------------------------
   GLOBAL SEARCH — local workspace search and command palette
   ---------------------------------------------------------------- */
