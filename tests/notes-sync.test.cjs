const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const { randomUUID } = require('node:crypto');

const note = patch => ({ id: 'note-a', deviceId: 'device-a', date: '2026-10-16', section: 'personal', type: 'text', text: '今天的感想', done: false, deleted: false,
  revision: 1, createdAt: '2026-10-16T01:00:00.000Z', updatedAt: '2026-10-16T01:00:00.000Z', source: null, carriedTo: [], ...patch });
const response = (status, data, headers = {}) => ({ ok: status >= 200 && status < 300, status, json: async () => data, headers: { get: key => headers[key] || null } });

function setup(options = {}) {
  const meta = new Map([['sync:connection', { url: 'https://notes.test', token: 'sensitive-device-token', collectionId: 'collection-a', deviceId: 'device-a' }]]);
  const entries = new Map([['note-a', note(options.entry)]]);
  const queue = new Map([['note-a', { entryId: 'note-a', revision: 1, attempts: 0, nextAttemptAt: 0, state: 'pending', error: '' }]]);
  const settings = { autoSync: true, ...options.settings };
  const calls = []; const acks = []; let lease = options.busy ? { owner: 'another-worker', expiresAt: Date.now() + 60000 } : null;
  const store = {
    init: async () => {}, getSettings: async () => structuredClone(settings),
    getDevice: async () => ({ id: 'device-a', name: '家里电脑' }),
    getMeta: async key => structuredClone(meta.get(key)), setMeta: async (key, value) => meta.set(key, structuredClone(value)),
    pending: async () => [...queue.values()].map(item => structuredClone({ ...item, entry: entries.get(item.entryId) })),
    list: async ({ date } = {}) => [...entries.values()].filter(entry => !date || entry.date === date).map(entry => structuredClone(entry)),
    acquireLease: async (key, owner, ms) => {
      if (lease && lease.owner !== owner && lease.expiresAt > Date.now()) return false;
      lease = { owner, expiresAt: Date.now() + ms }; return true;
    },
    releaseLease: async (key, owner) => { if (lease?.owner === owner) lease = null; },
    ack: async (id, revision, sync) => {
      const current = entries.get(id); acks.push({ id, revision, currentRevision: current.revision });
      if (current.revision !== revision || queue.get(id)?.revision !== revision) return false;
      current.sync = { ...sync, revision }; queue.delete(id); return true;
    },
    updateQueue: async (id, revision, patch) => {
      if (queue.get(id)?.revision !== revision || entries.get(id).revision !== revision) return false;
      queue.set(id, { ...queue.get(id), ...patch }); return true;
    },
  };
  const context = vm.createContext({ NotesStore: store, crypto: { randomUUID }, URL, AbortSignal, console,
    setTimeout: () => 1, clearTimeout: () => {},
    fetch: async (url, init) => {
      calls.push({ url, ...init });
      return options.fetch ? options.fetch(url, init) : response(200, { status: 'synced', revision: JSON.parse(init.body).entry.revision, documentId: 'doc-a', documentUrl: 'https://example.feishu.cn/docx/doc-a' });
    },
    chrome: { permissions: { request: async () => true }, runtime: { sendMessage: async () => ({ ok: true }) } },
  });
  vm.runInContext(fs.readFileSync(require.resolve('../extension/modules/notes-sync.js'), 'utf8'), context);
  return { api: context.NotesSync, meta, queue, entries, settings, calls, acks, store,
    edit(patch = {}) { const current = entries.get('note-a'); const next = { ...current, ...patch, revision: current.revision + 1 }; entries.set(next.id, next); queue.set(next.id, { entryId: next.id, revision: next.revision, attempts: 0, state: 'pending', nextAttemptAt: 0, error: '' }); },
  };
}

test('paused automatic sync preserves durable queue; manual sync confirms exactly the submitted revision', async () => {
  const f = setup({ settings: { autoSync: false } });
  assert.equal((await f.api.drain()).state, 'paused'); assert.equal(f.calls.length, 0); assert.equal(f.queue.size, 1);
  await f.api.drain({ manual: true });
  assert.equal(f.calls.length, 1); assert.equal(f.queue.size, 0); assert.equal(f.entries.get('note-a').sync.revision, 1);
});

test('a newer local edit remains queued when the response to an older revision arrives', async () => {
  let release; let started; const gate = new Promise(resolve => { release = resolve; }); const begun = new Promise(resolve => { started = resolve; });
  const f = setup({ fetch: async () => { started(); await gate; return response(200, { status: 'synced', revision: 1, documentId: 'doc-a' }); } });
  const drain = f.api.drain(); await begun; f.edit({ text: '已编辑到第二版' }); release(); await drain;
  assert.equal(f.queue.get('note-a').revision, 2);
  assert.equal(f.entries.get('note-a').text, '已编辑到第二版');
  assert.equal(f.entries.get('note-a').sync, undefined);
});

test('429 uses Retry-After, keeps content, and the next automatic drain respects its backoff', async () => {
  const f = setup({ fetch: async () => response(429, { error: 'limited' }, { 'Retry-After': '90' }) });
  const before = Date.now(); await f.api.drain();
  const item = f.queue.get('note-a'); assert.equal(item.state, 'retry'); assert.equal(item.attempts, 1);
  assert.ok(item.nextAttemptAt >= before + 90000); assert.equal(f.entries.get('note-a').text, '今天的感想');
  await f.api.drain(); assert.equal(f.calls.length, 1);
});

test('401 stops the queue and exposes reconnection; 409 preserves both local text and conflict state', async () => {
  for (const [status, expected] of [[401, 'auth'], [409, 'conflict']]) {
    const f = setup({ fetch: async () => response(status, { error: 'Cloud changed', code: 'REMOTE_CHANGED' }) });
    await f.api.drain(); assert.equal(f.queue.get('note-a').state, expected);
    assert.equal((await f.api.getStatus()).state, expected); assert.equal(f.acks.length, 0);
    await f.api.drain(); assert.equal(f.calls.length, 1, 'automatic sync never retries unresolved conflicts');
    await f.api.drain({ manual: true }); assert.equal(f.calls.length, 2, 'manual retry can resume service authorization or an admin-resolved conflict without authorizing overwrite');
  }
});

test('requests contain only daily-note payload and reject a server response for the wrong revision', async () => {
  const f = setup({ entry: { tabUrls: ['https://private.test'], quickAccess: ['secret'], sync: { token: 'never-send' }, arbitrary: 'excluded' },
    fetch: async () => response(200, { status: 'synced', revision: 99 }) });
  await f.api.drain(); const sent = JSON.parse(f.calls[0].body);
  assert.equal(f.calls[0].url, 'https://notes.test/sync'); assert.equal(f.calls[0].redirect, 'error');
  assert.equal(sent.entry.text, '今天的感想');
  assert.equal('tabUrls' in sent.entry, false); assert.equal('quickAccess' in sent.entry, false); assert.equal('sync' in sent.entry, false);
  assert.equal(f.acks.length, 0); assert.equal(f.queue.get('note-a').state, 'retry');
});

test('an active lease in another worker prevents requests and preserves the pending entry', async () => {
  const f = setup({ busy: true }); await f.api.drain(); assert.equal(f.calls.length, 0); assert.equal(f.queue.size, 1);
});

test('unconnected startup exposes a disconnected state without consuming persisted notes', async () => {
  const f = setup(); f.meta.delete('sync:connection');
  assert.equal((await f.api.getStatus('2026-10-16')).state, 'disconnected');
  assert.equal((await f.api.drain()).state, 'disconnected');
  assert.equal(f.calls.length, 0); assert.equal(f.queue.size, 1);
});

test('manual and automatic drain in the same worker do not concurrently submit the same entry', async () => {
  let release; let started; const gate = new Promise(resolve => { release = resolve; }); const begun = new Promise(resolve => { started = resolve; });
  const f = setup({ fetch: async () => { started(); await gate; return response(200, { status: 'synced', revision: 1, documentId: 'doc-a' }); } });
  const auto = f.api.drain(); await begun;
  const manual = f.api.drain({ manual: true });
  // Permit the second invocation to reach its shared storage and any fetch call.
  await new Promise(resolve => setImmediate(resolve)); release(); await Promise.all([auto, manual]);
  assert.equal(f.calls.length, 1); assert.equal(f.queue.size, 0);
});

test('unresolved old conflicts cannot starve a newer eligible note outside the batch limit', async () => {
  const f = setup(); f.queue.get('note-a').state = 'conflict';
  for (let i = 0; i < 6; i++) {
    const id = 'blocked-' + i; f.entries.set(id, note({ id }));
    f.queue.set(id, { entryId: id, revision: 1, state: 'conflict', nextAttemptAt: 0 });
  }
  f.entries.set('fresh', note({ id: 'fresh' }));
  f.queue.set('fresh', { entryId: 'fresh', revision: 1, state: 'pending', nextAttemptAt: 0 });
  await f.api.drain(); assert.equal(f.calls.length, 1);
  assert.equal(JSON.parse(f.calls[0].body).entry.id, 'fresh'); assert.equal(f.queue.has('fresh'), false);
});
