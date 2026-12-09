/* Transactional daily notes storage. Independent of the tab/workspace schema. */
(function (root, factory) {
  'use strict';
  const core = root.NotesCore || (typeof require === 'function' ? require('./notes-core.js') : null);
  const api = factory(root, core);
  root.NotesStore = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(globalThis, function (root, core) {
  'use strict';
  const DB_NAME = 'tabout-notes-v1';
  const SCHEMA = 1;
  const listeners = new Set();
  const instance = root.crypto.randomUUID();
  let databasePromise;
  let initPromise;
  let channel;
  const now = () => new Date().toISOString();
  const clone = value => value == null ? value : structuredClone(value);
  function notify(message) {
    for (const listener of listeners) { try { listener(message); } catch (error) { console.error('Notes notification failed', error); } }
  }
  function broadcast(kind = 'entries', detail = {}) {
    const message = { kind, ...detail, instance };
    notify(message);
    try { channel?.postMessage(message); } catch { /* Persistent writes do not depend on a live page. */ }
  }
  function setupChannel() {
    if (channel || typeof root.BroadcastChannel !== 'function') return;
    channel = new root.BroadcastChannel('tabout-notes-v1-changes');
    channel.onmessage = event => { if (event.data?.instance !== instance) notify(event.data); };
    channel.unref?.();
  }
  function open() {
    if (databasePromise) return databasePromise;
    databasePromise = new Promise((resolve, reject) => {
      if (!root.indexedDB) { reject(core.problem('IndexedDB is unavailable', 'STORAGE_UNAVAILABLE')); return; }
      // Omitting a version lets us inspect a future database without downgrading or deleting it.
      const request = root.indexedDB.open(DB_NAME);
      request.onupgradeneeded = event => {
        const db = request.result;
        if (event.oldVersion > SCHEMA) { request.transaction.abort(); return; }
        const entries = db.createObjectStore('entries', { keyPath: 'id' });
        entries.createIndex('deviceId', 'deviceId');
        entries.createIndex('date', 'date');
        entries.createIndex('carryKey', 'carryKey', { unique: true });
        db.createObjectStore('outbox', { keyPath: 'entryId' });
        db.createObjectStore('meta', { keyPath: 'key' });
        db.createObjectStore('handles', { keyPath: 'key' });
        db.createObjectStore('leases', { keyPath: 'key' });
      };
      request.onerror = () => { databasePromise = undefined; reject(request.error || core.problem('Could not open notes storage')); };
      request.onblocked = () => { databasePromise = undefined; reject(core.problem('Another page is blocking notes storage', 'STORAGE_BLOCKED')); };
      request.onsuccess = () => {
        const db = request.result;
        if (db.version !== SCHEMA || ['entries', 'outbox', 'meta', 'handles', 'leases'].some(name => !db.objectStoreNames.contains(name))) {
          db.close(); reject(core.problem('Unsupported notes database schema; data was preserved', 'UNSUPPORTED_SCHEMA')); return;
        }
        db.onversionchange = () => { db.close(); databasePromise = undefined; initPromise = undefined; };
        setupChannel();
        resolve(db);
      };
    });
    return databasePromise;
  }
  async function transaction(names, mode, body) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(names, mode);
      let result;
      let failure;
      const fail = error => { failure = error; try { tx.abort(); } catch { reject(error); } };
      const request = (operation, success = () => {}) => {
        operation.onsuccess = () => { try { success(operation.result); } catch (error) { fail(error); } };
        operation.onerror = () => { failure = operation.error; };
      };
      tx.oncomplete = () => resolve(clone(result));
      tx.onerror = () => { failure ||= tx.error; };
      tx.onabort = () => reject(failure || tx.error || core.problem('Notes transaction aborted', 'STORAGE_ERROR'));
      const stores = Object.fromEntries(names.map(name => [name, tx.objectStore(name)]));
      try { body(stores, request, value => { result = value; }, fail); } catch (error) { fail(error); }
    });
  }
  function key(value) {
    if (typeof value !== 'string' || !value || value.length > 240 || value.includes('\u0000') || ['__proto__', 'constructor', 'prototype'].includes(value)) throw core.problem('Invalid notes metadata key');
    return value;
  }
  function metaKey(value) {
    const name = key(value);
    if (['device', 'settings'].includes(name)) throw core.problem('Use the device/settings update methods');
    return name;
  }
  function composerDraftKey(date, section) {
    if (!core.validDate(date) || !['work', 'personal'].includes(section)) throw core.problem('Invalid composer draft location');
    return `draft:composer:${date}:${section}`;
  }
  function entryDraftKey(id, surface) {
    core.identifier(id, 'note id');
    if (!['panel', 'pinboard'].includes(surface)) throw core.problem('Invalid note draft surface');
    return `draft:entry:${id}:${surface}`;
  }
  function init() {
    if (initPromise) return initPromise;
    initPromise = transaction(['meta'], 'readwrite', (stores, req, done) => {
      req(stores.meta.get('device'), row => {
        const device = row ? core.normaliseDevice(row.value) : { id: root.crypto.randomUUID(), name: '此电脑', defaultSection: 'work' };
        if (!row) stores.meta.put({ key: 'device', value: device });
        req(stores.meta.get('settings'), settingsRow => {
          const settings = core.normaliseSettings(settingsRow?.value);
          if (!settingsRow) stores.meta.put({ key: 'settings', value: settings });
          done({ device, settings });
        });
      });
    }).catch(error => { initPromise = undefined; throw error; });
    return initPromise;
  }
  async function getMeta(value) { await init(); return transaction(['meta'], 'readonly', (stores, req, done) => req(stores.meta.get(key(value)), row => done(row?.value))); }
  async function setMeta(value, data) {
    metaKey(value);
    await init();
    await transaction(['meta'], 'readwrite', stores => stores.meta.put({ key: value, value: data }));
    broadcast('meta', { key: value });
  }
  async function deleteMeta(value) {
    metaKey(value);
    await init();
    await transaction(['meta'], 'readwrite', stores => stores.meta.delete(value));
    broadcast('meta', { key: value });
  }
  async function getPinnedNotes() {
    await init();
    return transaction(['meta'], 'readonly', (stores, req, done) => req(stores.meta.get('pinnedNotes'), row => {
      const values = Array.isArray(row?.value) ? row.value : [];
      const valid = values.filter(value => typeof value === 'string' && value.length > 0 && value.length <= 240 &&
        !value.includes('\u0000') && !['__proto__', 'constructor', 'prototype'].includes(value));
      done([...new Set(valid)]);
    }));
  }
  async function updatePinnedNotes(id, pinned) {
    core.identifier(id, 'note id');
    if (typeof pinned !== 'boolean') throw core.problem('Invalid pinned note state');
    await init();
    const result = await transaction(['meta'], 'readwrite', (stores, req, done) => req(stores.meta.get('pinnedNotes'), row => {
      const values = Array.isArray(row?.value) ? row.value : [];
      const valid = values.filter(value => typeof value === 'string' && value.length > 0 && value.length <= 240 &&
        !value.includes('\u0000') && !['__proto__', 'constructor', 'prototype'].includes(value));
      const ids = new Set(valid);
      if (pinned) ids.add(id); else ids.delete(id);
      const next = [...ids];
      if (next.length) stores.meta.put({ key: 'pinnedNotes', value: next });
      else stores.meta.delete('pinnedNotes');
      done(next);
    }));
    broadcast('meta', { key: 'pinnedNotes' });
    return result;
  }
  const getSettings = () => getMeta('settings');
  const getDevice = () => getMeta('device');
  async function updatePreferences(name, patch) {
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw core.problem('Invalid preferences');
    await init();
    const result = await transaction(['meta'], 'readwrite', (stores, req, done) => req(stores.meta.get(name), row => {
      const merged = { ...row.value, ...patch };
      if (name === 'device' && patch.id != null && patch.id !== row.value.id) throw core.problem('Device identity can only change during an explicit migration');
      const value = name === 'device' ? core.normaliseDevice(merged) : core.normaliseSettings(merged);
      stores.meta.put({ key: name, value }); done(value);
    }));
    initPromise = undefined;
    broadcast(name); return result;
  }
  async function list(options = {}) {
    await init();
    if (options.date != null && !core.validDate(options.date)) throw core.problem('Invalid note date');
    const search = String(options.search || '').toLocaleLowerCase();
    return transaction(['entries', 'meta'], 'readonly', (stores, req, done) => req(stores.meta.get('device'), row => {
      const source = options.date ? stores.entries.index('date').getAll(options.date) : stores.entries.getAll();
      req(source, entries => done(entries.filter(entry => (options.includeForeign || entry.deviceId === row.value.id) &&
        (options.includeDeleted || !entry.deleted) && (!search || entry.text.toLocaleLowerCase().includes(search)))
        .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)).map(core.normaliseEntry)));
    }));
  }
  async function getEntry(id) {
    core.identifier(id); await init();
    return transaction(['entries'], 'readonly', (stores, req, done) => req(stores.entries.get(id), entry => done(entry ? core.normaliseEntry(entry) : null)));
  }
  function queued(stores, entry) {
    stores.outbox.put({ entryId: entry.id, revision: entry.revision, attempts: 0, nextAttemptAt: 0, state: 'pending', error: '', queuedAt: now() });
  }
  function owned(entry, deviceId) {
    if (!entry) throw core.problem('Note does not exist', 'NOT_FOUND');
    if (entry.deviceId !== deviceId) throw core.problem('Imported notes from another device are read-only', 'FOREIGN_DEVICE');
  }
  function revision(entry, expected) {
    if (expected != null && expected !== entry.revision) throw Object.assign(core.problem('This note changed in another page', 'CONFLICT'), { current: core.normaliseEntry(entry) });
    if (entry.revision >= Number.MAX_SAFE_INTEGER) throw core.problem('Note revision limit reached');
  }
  async function create(input) {
    await init();
    const entryId = input.id == null ? root.crypto.randomUUID() : core.identifier(input.id, 'note id');
    const clearDraftKey = input.clearDraftKey == null ? null : metaKey(input.clearDraftKey);
    const result = await transaction(['entries', 'outbox', 'meta'], 'readwrite', (stores, req, done) => req(stores.meta.get('device'), row => req(stores.meta.get('settings'), settings => req(stores.entries.get(entryId), existing => {
      if (existing) {
        owned(existing, row.value.id);
        const expected = { date: input.date || core.today(settings.value.timeZone), section: input.section || row.value.defaultSection,
          type: input.type || 'text', text: input.text ?? '' };
        if (['date', 'section', 'type', 'text'].some(name => existing[name] !== expected[name])) {
          throw core.problem('This draft ID already belongs to a different note; the draft was preserved', 'IDEMPOTENCY_CONFLICT');
        }
        if (clearDraftKey) stores.meta.delete(clearDraftKey);
        done(core.normaliseEntry(existing));
        return;
      }
      const timestamp = now();
      const entry = core.normaliseEntry({ id: entryId, deviceId: row.value.id, date: input.date || core.today(settings.value.timeZone),
        section: input.section || row.value.defaultSection, type: input.type || 'text', text: input.text ?? '', done: false,
        deleted: false, revision: 1, createdAt: timestamp, updatedAt: timestamp, source: null, carriedTo: [] });
      stores.entries.add(entry); queued(stores, entry);
      if (clearDraftKey) stores.meta.delete(clearDraftKey);
      done(entry);
    }))));
    broadcast('entries', { date: result.date, id: result.id }); return result;
  }
  async function mutate(id, expected, change, clearDraftKey = null) {
    if (clearDraftKey != null) clearDraftKey = metaKey(clearDraftKey);
    core.identifier(id); await init();
    const result = await transaction(['entries', 'outbox', 'meta'], 'readwrite', (stores, req, done) => req(stores.meta.get('device'), row => {
      req(stores.entries.get(id), existing => {
        owned(existing, row.value.id); revision(existing, expected);
        const merged = { ...existing, ...change(existing), revision: existing.revision + 1, updatedAt: now() };
        if (merged.type !== 'task') delete merged.archivedAtDate;
        const next = core.normaliseEntry(merged);
        if (existing.carryKey) next.carryKey = existing.carryKey;
        stores.entries.put(next); queued(stores, next); done(core.normaliseEntry(next));
        if (clearDraftKey) stores.meta.delete(clearDraftKey);
      });
    }));
    broadcast('entries', { date: result.date, id: result.id }); return result;
  }
  function update(id, patch, expectedRevision, options = {}) {
    if (!patch || typeof patch !== 'object' || Array.isArray(patch) || Object.keys(patch).some(name => !['text', 'done', 'section', 'type'].includes(name))) return Promise.reject(core.problem('Only note text, type, section and completion can be edited'));
    return mutate(id, expectedRevision, () => patch, options?.clearDraftKey);
  }
  const softDelete = (id, expectedRevision, options = {}) => mutate(id, expectedRevision, () => ({ deleted: true }), options?.clearDraftKey);
  const undoDelete = id => mutate(id, undefined, () => ({ deleted: false }));
  async function carry(id, targetDate) {
    core.identifier(id);
    if (!core.validDate(targetDate)) throw core.problem('Invalid target date');
    await init();
    const result = await transaction(['entries', 'outbox', 'meta'], 'readwrite', (stores, req, done) => req(stores.meta.get('device'), row => req(stores.entries.get(id), source => {
      owned(source, row.value.id);
      if (targetDate <= source.date) throw core.problem('Carry a task to a later date');
      const carryKey = `${source.deviceId}|${source.id}|${targetDate}`;
      req(stores.entries.index('carryKey').get(carryKey), existing => {
        if (existing) { done(core.normaliseEntry(existing)); return; }
        if (source.type !== 'task' || source.done || source.deleted) throw core.problem('Only an unfinished task can be carried');
        revision(source);
        const timestamp = now();
        const child = core.normaliseEntry({ ...source, id: root.crypto.randomUUID(), date: targetDate, done: false, deleted: false,
          source: { id: source.id, date: source.date, deviceId: source.deviceId }, carriedTo: [], revision: 1,
          createdAt: timestamp, updatedAt: timestamp, archivedAtDate: null, sync: null });
        child.carryKey = carryKey;
        const nextSource = { ...source, carriedTo: [...new Set([...(source.carriedTo || []), targetDate])].sort(), revision: source.revision + 1, updatedAt: timestamp };
        stores.entries.put(nextSource); stores.entries.add(child); queued(stores, nextSource); queued(stores, child); done(core.normaliseEntry(child));
      });
    })));
    broadcast('entries', { date: result.date, id: result.id }); return result;
  }
  async function rollover(currentDate) {
    if (!core.validDate(currentDate)) throw core.problem('Invalid rollover date');
    await init();
    const result = await transaction(['entries', 'outbox', 'meta'], 'readwrite', (stores, req, done) => req(stores.meta.get('device'), device => req(stores.entries.getAll(), entries => {
      const dates = new Set();
      let updated = 0;
      for (const entry of entries) {
        if (entry.deviceId !== device.value.id || entry.type !== 'task' || entry.done || entry.deleted || entry.date >= currentDate || entry.archivedAtDate) continue;
        revision(entry);
        // Read and write the latest individual record inside one transaction: never
        // replace an in-memory page snapshot or move text being edited to today.
        const next = { ...entry, archivedAtDate: currentDate, revision: entry.revision + 1, updatedAt: now() };
        stores.entries.put(next); queued(stores, next); dates.add(entry.date); updated++;
      }
      done({ updated, dates: [...dates].sort() });
    })));
    if (result.updated) broadcast('entries', { reason: 'rollover', dates: result.dates });
    return result;
  }
  async function pending() {
    await init();
    return transaction(['outbox', 'entries', 'meta'], 'readonly', (stores, req, done) => req(stores.meta.get('device'), device => req(stores.outbox.getAll(), rows => {
      if (!rows.length) { done([]); return; }
      const results = [];
      let left = rows.length;
      for (const row of rows) req(stores.entries.get(row.entryId), entry => {
        if (entry?.deviceId === device.value.id && entry.revision === row.revision) results.push({ ...row, entry: core.normaliseEntry(entry) });
        if (!--left) done(results.sort((a, b) => a.nextAttemptAt - b.nextAttemptAt || a.queuedAt.localeCompare(b.queuedAt)));
      });
    })));
  }
  async function ack(entryId, entryRevision, syncMeta = {}) {
    core.identifier(entryId); await init();
    const metadata = core.syncMetadata({ ...syncMeta, revision: entryRevision, syncedAt: now() });
    const result = await transaction(['entries', 'outbox', 'meta'], 'readwrite', (stores, req, done) => req(stores.meta.get('device'), device => req(stores.entries.get(entryId), entry => {
      owned(entry, device.value.id);
      if (entry.revision !== entryRevision) { done(false); return; }
      req(stores.outbox.get(entryId), queue => {
        if (queue && queue.revision !== entryRevision) { done(false); return; }
        stores.entries.put({ ...entry, sync: metadata });
        if (queue) stores.outbox.delete(entryId);
        done(true);
      });
    })));
    if (result) broadcast('sync', { id: entryId }); return result;
  }
  async function updateQueue(entryId, entryRevision, patch) {
    core.identifier(entryId); await init();
    const safe = {};
    if (patch.attempts != null) {
      if (!Number.isSafeInteger(patch.attempts) || patch.attempts < 0) throw core.problem('Invalid retry count');
      safe.attempts = patch.attempts;
    }
    if (patch.nextAttemptAt != null) {
      if (!Number.isFinite(patch.nextAttemptAt) || patch.nextAttemptAt < 0) throw core.problem('Invalid retry timestamp');
      safe.nextAttemptAt = patch.nextAttemptAt;
    }
    if (patch.state != null) {
      if (typeof patch.state !== 'string' || patch.state.length > 80) throw core.problem('Invalid queue state');
      safe.state = patch.state;
    }
    if (patch.error != null) safe.error = String(patch.error).slice(0, 2000);
    const result = await transaction(['outbox', 'entries', 'meta'], 'readwrite', (stores, req, done) => req(stores.meta.get('device'), device => req(stores.entries.get(entryId), entry => {
      owned(entry, device.value.id);
      req(stores.outbox.get(entryId), row => {
        if (!row || row.revision !== entryRevision || entry.revision !== entryRevision) { done(false); return; }
        stores.outbox.put({ ...row, ...safe }); done(true);
      });
    })));
    if (result) broadcast('sync', { id: entryId }); return result;
  }
  async function getHandle(value) {
    await init();
    // FileSystemHandle is structured-cloned by IDB; never JSON serialized.
    return transaction(['handles'], 'readonly', (stores, req, done) => req(stores.handles.get(key(value)), row => done(row?.handle)));
  }
  async function setHandle(value, handle) {
    await init();
    await transaction(['handles'], 'readwrite', stores => {
      if (handle == null) stores.handles.delete(key(value));
      else stores.handles.put({ key: key(value), handle });
    });
    broadcast('files');
  }
  async function acquireLease(value, owner, ms) {
    key(value); core.identifier(owner, 'lease owner');
    if (!Number.isFinite(ms) || ms < 1 || ms > 300000) throw core.problem('Invalid lease duration');
    await init();
    return transaction(['leases'], 'readwrite', (stores, req, done) => req(stores.leases.get(value), row => {
      const at = Date.now();
      if (row && row.owner !== owner && row.expiresAt > at) { done(false); return; }
      stores.leases.put({ key: value, owner, expiresAt: at + ms }); done(true);
    }));
  }
  async function releaseLease(value, owner) {
    key(value); core.identifier(owner, 'lease owner'); await init();
    return transaction(['leases'], 'readwrite', (stores, req, done) => req(stores.leases.get(value), row => {
      if (!row || row.owner !== owner) { done(false); return; }
      stores.leases.delete(value); done(true);
    }));
  }
  async function exportBackup() {
    await init();
    return transaction(['entries', 'meta'], 'readonly', (stores, req, done) => req(stores.meta.get('device'), device => req(stores.meta.get('settings'), settings => req(stores.entries.getAll(), entries => {
      done({ format: core.FORMAT, version: core.VERSION, exportedAt: now(), device: core.normaliseDevice(device.value),
        settings: core.normaliseSettings(settings.value), entries: entries.map(core.normaliseEntry) });
    }))));
  }
  async function importBackup(data, options = {}) {
    const backup = core.validateBackup(data);
    const mode = options.mode || 'archive';
    if (!['archive', 'adopt'].includes(mode)) throw core.problem('Invalid restore mode');
    if (mode === 'adopt' && options.confirmRetired !== true) throw core.problem('Confirm the old device is no longer active before migrating its identity', 'CONFIRM_RETIRED_DEVICE');
    await init();
    const result = await transaction(['entries', 'outbox', 'meta'], 'readwrite', (stores, req, done) => req(stores.meta.get('device'), deviceRow => req(stores.entries.getAll(), localEntries => {
      const originalId = deviceRow.value.id;
      const targetId = mode === 'adopt' ? backup.device.id : originalId;
      // Never strand records belonging to the existing active identity by switching it.
      if (mode === 'adopt' && originalId !== targetId && localEntries.some(entry => entry.deviceId === originalId)) {
        throw core.problem('Identity migration requires an empty local device; archive-import into a used device instead', 'DEVICE_NOT_EMPTY');
      }
      const ids = new Map(localEntries.map(entry => [entry.id, entry]));
      let imported = 0; let skipped = 0; let foreign = 0;
      if (mode === 'adopt' && originalId !== targetId) stores.meta.put({ key: 'device', value: backup.device });
      if (mode === 'adopt' && originalId !== targetId) {
        // Records previously archive-imported under the retired identity become writable
        // only after explicit migration, with their local revisions taking precedence.
        for (const entry of localEntries) {
          if (entry.deviceId === targetId && (!entry.sync || entry.sync.revision !== entry.revision)) queued(stores, entry);
        }
      }
      for (const entry of backup.entries) {
        if (ids.has(entry.id)) { skipped++; continue; }
        const record = { ...entry };
        if (record.source) record.carryKey = `${record.deviceId}|${record.source.id}|${record.date}`;
        stores.entries.add(record); ids.set(record.id, record); imported++;
        if (record.deviceId !== targetId) foreign++;
        else if (!record.sync || record.sync.revision !== record.revision) queued(stores, record);
      }
      done({ imported, skipped, foreign, device: mode === 'adopt' ? backup.device : deviceRow.value });
    })));
    initPromise = undefined;
    broadcast('restore'); return result;
  }
  function subscribe(listener) {
    if (typeof listener !== 'function') throw core.problem('A notes listener must be a function');
    setupChannel(); listeners.add(listener); return () => listeners.delete(listener);
  }
  return Object.freeze({ DB_NAME, SCHEMA, init, getSettings, updateSettings: patch => updatePreferences('settings', patch),
    getDevice, updateDevice: patch => updatePreferences('device', patch), list, getEntry, create, update, carry, rollover, softDelete,
    undoDelete, pending, ack, updateQueue, getMeta, setMeta, deleteMeta, composerDraftKey, entryDraftKey, getPinnedNotes, updatePinnedNotes, getHandle, setHandle, acquireLease, releaseLease,
    subscribe, exportBackup, importBackup });
});
