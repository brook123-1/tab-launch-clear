import test from 'node:test';
import assert from 'node:assert/strict';
import { Coordinator } from '../src/coordinator.mjs';
import { handle } from '../src/worker.mjs';
import { Feishu } from '../src/feishu.mjs';
import { ServiceError, blockText, textBlock } from '../src/shared.mjs';

const copy = value => value === undefined ? undefined : structuredClone(value);
class MemoryStore {
  constructor() { this.map = new Map(); this.tail = Promise.resolve(); }
  async get(key) { return copy(this.map.get(key)); }
  async put(key, value) { this.map.set(key, copy(value)); }
  async delete(key) { return this.map.delete(key); }
  async list({ prefix } = {}) { return new Map([...this.map].filter(([key]) => !prefix || key.startsWith(prefix)).map(([key, value]) => [key, copy(value)])); }
  async transaction(task) { const previous = this.tail; let release; this.tail = new Promise(resolve => { release = resolve; }); await previous; const backup = copy(this.map); try { return await task(this); } catch (error) { this.map = backup; throw error; } finally { release(); } }
}
class FakeFeishu {
  constructor() { this.docs = new Map(); this.creates = 0; this.appends = 0; this.refreshes = 0; this.account = { open_id: 'owner', tenant_key: 'tenant' }; this.failCreate = ''; this.failAppend = ''; this.failRefresh = false; this.denyFolder = false; }
  async oauth() { return { access_token: 'access', refresh_token: 'refresh', expires_in: 7200 }; }
  async refresh() { this.refreshes++; await new Promise(resolve => setTimeout(resolve, 5)); if (this.failRefresh) throw Error('network'); return { access_token: 'access-new', refresh_token: 'refresh-new', expires_in: 7200 }; }
  async user() { return copy(this.account); }
  async files() { if (this.denyFolder) throw new ServiceError('FEISHU_REJECTED', 'denied', 403); return [...this.docs.values()].map(doc => ({ type: 'docx', token: doc.id, name: doc.title, url: 'https://team.feishu.cn/docx/' + doc.id })); }
  async createDocument(_token, title) { this.creates++; if (this.onCreate) await this.onCreate(); if (this.failCreate === 'before') { this.failCreate = ''; throw Error('lost'); } const id = 'doc' + this.creates; this.docs.set(id, { id, title, children: [], blocks: new Map() }); if (this.failCreate === 'after') { this.failCreate = ''; throw Error('lost'); } return { document_id: id, revision_id: 1 }; }
  async document(_token, id) { if (!this.docs.has(id)) throw new ServiceError('FEISHU_REJECTED', 'not found', 403); return { document_id: id, revision_id: 1 }; }
  async blocks(_token, id) { const doc = this.docs.get(id); return [{ block_id: id, block_type: 1, children: [...doc.children] }, ...doc.children.map(key => copy(doc.blocks.get(key)))]; }
  async append(_token, id, block, index) { this.appends++; if (this.failAppend === 'before') { this.failAppend = ''; throw Error('lost'); } const doc = this.docs.get(id), block_id = 'block' + this.appends, next = { ...copy(block), block_id, parent_id: id }; doc.blocks.set(block_id, next); doc.children.splice(index === -1 ? doc.children.length : index, 0, block_id); if (this.failAppend === 'after') { this.failAppend = ''; throw Error('lost'); } return copy(next); }
  async getBlock(_token, id, blockId) { return copy(this.docs.get(id)?.blocks.get(blockId)); }
}
const env = { COLLECTION_ID: 'test-collection', FEISHU_APP_ID: 'cli_test', FEISHU_APP_SECRET: 'app-secret', ADMIN_TOKEN: 'admin-secret-that-is-longer-than-32-characters' };
const origin = 'chrome-extension://' + 'a'.repeat(32);
function entry(id = 'entry1', deviceId = 'home', revision = 1, text = '设计会议') { return { id, deviceId, revision, text, date: '2026-10-16', section: 'work', type: 'task', done: false, deleted: false, createdAt: '2026-10-16T01:00:00Z', updatedAt: '2026-10-16T01:00:00Z', source: null, carriedTo: [] }; }
function request(path, token, body, method) { return new Request('https://notes.example' + path, { method: method || (body ? 'POST' : 'GET'), headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}), Origin: origin }, body: body ? JSON.stringify(body) : undefined }); }
async function fixture() {
  const store = new MemoryStore(), api = new FakeFeishu(); let now = Date.parse('2026-10-16T10:00:00Z');
  const core = new Coordinator(store, env, api, () => now);
  await core.configure({ publicUrl: 'https://notes.example', folderUrl: 'https://team.feishu.cn/drive/folder/folder123', origins: [origin] });
  await store.put('auth', { owner: 'tenant:owner', accessToken: 'access', refreshToken: 'refresh', expires: now + 3600000, generation: 1, status: 'ready' });
  const pair = await core.newPair(), paired = await core.pair({ pairCode: pair.pairCode, deviceId: 'home', deviceName: '家里' });
  const device = await core.device(request('/daily', paired.token));
  return { store, api, core, device, token: paired.token, setNow: value => { now = value; }, now: () => now };
}

test('pair codes are one use, bearer tokens stored only as hashes and revoke immediately', async () => {
  const f = await fixture(), pair = await f.core.newPair();
  const one = await f.core.pair({ pairCode: pair.pairCode, deviceId: 'office', deviceName: '公司' });
  await assert.rejects(f.core.pair({ pairCode: pair.pairCode, deviceId: 'third', deviceName: 'third' }), e => e.code === 'INVALID_PAIR');
  assert.ok(!JSON.stringify([...f.store.map]).includes(one.token));
  assert.ok(!JSON.stringify([...f.store.map]).includes(pair.pairCode));
  await f.core.revoke('office');
  await assert.rejects(f.core.device(request('/daily', one.token)), e => e.status === 401);
});
test('CORS and bearer both enforced; anonymous health exposes version only', async () => {
  const f = await fixture();
  const hostile = new Request('https://notes.example/sync', { method: 'POST', headers: { Origin: 'https://hostile.example', Authorization: 'Bearer ' + f.token, 'Content-Type': 'application/json' }, body: JSON.stringify({ entry: entry() }) });
  assert.equal((await handle(hostile, f.core)).status, 403);
  assert.equal((await handle(request('/daily?date=2026-10-16'), f.core)).status, 401);
  const health = await handle(request('/health'), f.core); assert.deepEqual(await health.json(), { version: '1.0.0' });
  assert.equal(f.api.creates, 0);
});
test('entry ownership is authenticated and unrelated data is neither stored nor accepted as a separate payload', async () => {
  const f = await fixture();
  await assert.rejects(f.core.sync(entry('x', 'office'), f.device), e => e.code === 'DEVICE_MISMATCH');
  const sent = { ...entry(), history: ['https://private.example'], tabs: [{ url: 'private' }], sync: { accessToken: 'do-not-store' } };
  await f.core.sync(sent, f.device);
  const stored = JSON.stringify([...f.store.map]); assert.ok(!stored.includes('private.example')); assert.ok(!stored.includes('do-not-store'));
  const response = await handle(request('/sync', f.token, { entry: entry(), history: [] }), f.core); assert.equal(response.status, 400);
});
test('concurrent devices coordinate one daily document and both sections via durable lease', async () => {
  const f = await fixture(), pair = await f.core.newPair(), office = await f.core.pair({ pairCode: pair.pairCode, deviceId: 'office', deviceName: '公司' });
  const officeDevice = await f.core.device(request('/daily', office.token));
  let entered, release; const started = new Promise(resolve => { entered = resolve; }); const gate = new Promise(resolve => { release = resolve; });
  f.api.onCreate = async () => { entered(); await gate; };
  const homeSync = f.core.sync(entry('a'), f.device); await started;
  await assert.rejects(f.core.sync({ ...entry('b', 'office'), section: 'personal' }, officeDevice), e => e.code === 'BUSY');
  release(); await homeSync;
  await f.core.sync({ ...entry('b', 'office'), section: 'personal' }, officeDevice);
  assert.equal(f.api.creates, 1); const doc = [...f.api.docs.values()][0];
  assert.equal(doc.children.length, 5); assert.equal(doc.title, '2026-10-16 每日便签');
  const visible = doc.children.map(id => doc.blocks.get(id));
  assert.match(blockText(visible[0]), /^阅读说明：/);
  assert.equal(blockText(visible[1]), '工作事项'); assert.equal(blockText(visible[3]), '个人随记');
});
test('document response lost: new coordinator reconciles durable intent instead of creating again', async () => {
  const f = await fixture(); f.api.failCreate = 'after'; await assert.rejects(f.core.sync(entry(), f.device));
  assert.equal((await f.store.get('operation')).kind, 'create-document');
  const restarted = new Coordinator(f.store, env, f.api, f.now);
  await assert.rejects(restarted.sync(entry(), f.device), e => e.code === 'REMOTE_RESULT_UNKNOWN');
  assert.equal(f.api.creates, 1);
  await restarted.resolve({ action: 'bind-document', date: '2026-10-16', documentId: 'doc1' });
  const result = await restarted.sync(entry(), f.device); assert.equal(result.status, 'synced'); assert.equal(f.api.creates, 1); assert.equal(await f.store.get('operation'), undefined);
});
test('unknown document absent: repeated sync pauses; explicit admin decision permits retry', async () => {
  const f = await fixture(); f.api.failCreate = 'before'; await assert.rejects(f.core.sync(entry(), f.device));
  await assert.rejects(f.core.sync(entry(), f.device), e => e.code === 'REMOTE_RESULT_UNKNOWN'); assert.equal(f.api.creates, 1);
  await f.core.resolve({ action: 'retry-unknown', confirmNoRemoteResult: true });
  assert.equal((await f.core.sync(entry(), f.device)).status, 'synced'); assert.equal(f.api.creates, 2);
});
test('block response lost: stable marker recovers one write with no duplicate', async () => {
  const f = await fixture(); await f.core.sync(entry(), f.device);
  f.api.failAppend = 'after'; await assert.rejects(f.core.sync(entry('entry1', 'home', 2, '会议调整'), f.device));
  const count = f.api.appends, result = await f.core.sync(entry('entry1', 'home', 2, '会议调整'), f.device);
  assert.equal(result.revision, 2); assert.equal(f.api.appends, count);
});
test('reading guidance recovers a lost append without duplicating its block', async () => {
  const f = await fixture(), append = f.api.append.bind(f.api); let simulated = false;
  f.api.append = async (...args) => {
    if (!simulated && blockText(args[2]).startsWith('阅读说明：')) { simulated = true; f.api.failAppend = 'after'; }
    return append(...args);
  };
  await assert.rejects(f.core.sync(entry(), f.device));
  assert.equal((await f.store.get('operation')).section, 'readingNote');
  await f.core.sync(entry(), f.device);
  const doc = [...f.api.docs.values()][0], notes = [...doc.blocks.values()].filter(block => blockText(block).startsWith('阅读说明：'));
  assert.equal(notes.length, 1);
});
test('mobile text and checkbox edits are preserved and block next local revision', async () => {
  const f = await fixture(), first = await f.core.sync(entry(), f.device), doc = f.api.docs.get(first.documentId);
  const remote = doc.blocks.get(first.blockId); remote.todo.elements[0].text_run.content = '手机追加的重要信息'; remote.todo.style.done = true;
  const before = f.api.appends;
  await assert.rejects(f.core.sync(entry('entry1', 'home', 2, '电脑修改'), f.device), e => e.code === 'REMOTE_CHANGED' && e.details.remoteText.includes('手机追加'));
  assert.equal(f.api.appends, before); assert.ok(blockText(remote).includes('手机追加的重要信息')); assert.equal(remote.todo.style.done, true);
  await f.core.resolve({ action: 'allow-append', deviceId: 'home', entryId: 'entry1', confirmPreserveRemote: true });
  const next = await f.core.sync(entry('entry1', 'home', 2, '电脑修改'), f.device);
  assert.notEqual(next.blockId, first.blockId); assert.ok(blockText(remote).includes('手机追加的重要信息'));
});
test('new revisions appear first within their category; repeat is idempotent; stale revisions rejected', async () => {
  const f = await fixture(), first = await f.core.sync(entry(), f.device);
  const second = await f.core.sync(entry('entry1', 'home', 2, '新版'), f.device), count = f.api.appends;
  assert.notEqual(first.blockId, second.blockId); assert.ok(f.api.docs.get(first.documentId).blocks.has(first.blockId));
  const doc = f.api.docs.get(first.documentId), root = doc.children.map(id => doc.blocks.get(id));
  const workIndex = root.findIndex(block => block.block_type === 4 && blockText(block) === '工作事项');
  assert.equal(root[workIndex + 1].block_id, second.blockId);
  const metaRuns = root[workIndex + 1].todo.elements.slice(-2).map(element => element.text_run);
  assert.equal(metaRuns[0].text_element_style.italic, true); assert.equal(metaRuns[0].text_element_style.text_color, 7);
  assert.equal(metaRuns[1].text_element_style.italic, true); assert.equal(metaRuns[1].text_element_style.text_color, 7);
  assert.equal(metaRuns[1].text_element_style.inline_code, true);
  assert.match(metaRuns[1].content, /^校验码 [a-f0-9]{12}$/);
  const revisionRuns = root[workIndex + 1].todo.elements.slice(0, 2).map(element => element.text_run);
  assert.equal(revisionRuns[0].content, '【最新修订 2 · 旧版本保留】');
  assert.equal(revisionRuns[0].text_element_style.text_color, 7);
  assert.equal(revisionRuns[1].content, '新版'); assert.equal(revisionRuns[1].text_element_style.text_color, 1);
  assert.deepEqual(await f.core.sync(entry('entry1', 'home', 2, '新版'), f.device), second); assert.equal(f.api.appends, count);
  await assert.rejects(f.core.sync(entry(), f.device), e => e.code === 'STALE_REVISION');
  await assert.rejects(f.core.sync(entry('entry1', 'home', 2, 'different'), f.device), e => e.code === 'REVISION_CONFLICT');
});
test('system-generated task state and carry labels are gray while authored text is red', async () => {
  const f = await fixture(); await f.core.sync(entry(), f.device);
  const revised = {
    ...entry('entry1', 'home', 2, '已完成的手写事项'), done: true,
    carriedTo: ['2026-10-17'], source: { id: 'origin', deviceId: 'home', date: '2026-10-15' },
  };
  const result = await f.core.sync(revised, f.device);
  const block = f.api.docs.get(result.documentId).blocks.get(result.blockId);
  const runs = block.todo.elements.map(element => element.text_run);
  assert.equal(block.todo.style.done, true);
  assert.equal(runs[0].content, '【最新修订 2 · 旧版本保留】'); assert.equal(runs[0].text_element_style.text_color, 7);
  assert.equal(runs[1].content, '【已转入】'); assert.equal(runs[1].text_element_style.text_color, 7);
  assert.equal(runs[2].content, '已完成的手写事项'); assert.equal(runs[2].text_element_style.text_color, 1);
  assert.equal(runs[3].content, '\n已顺延至：2026-10-17'); assert.equal(runs[3].text_element_style.text_color, 7);
  assert.equal(runs[4].content, '\n顺延自：2026-10-15'); assert.equal(runs[4].text_element_style.text_color, 7);
  assert.equal(runs[5].text_element_style.text_color, 7); assert.equal(runs[5].text_element_style.italic, true);
  assert.equal(runs[6].text_element_style.text_color, 7); assert.equal(runs[6].text_element_style.inline_code, true);
});
test('OAuth state is one use and expires; wrong account never replaces owner', async () => {
  const f = await fixture(), start = await f.core.startOAuth(), url = new URL(start.authorizationUrl), state = url.searchParams.get('state');
  f.api.account.open_id = 'attacker'; await assert.rejects(f.core.finishOAuth('code', state), e => e.code === 'OWNER_MISMATCH');
  assert.equal((await f.store.get('auth')).owner, 'tenant:owner');
  await assert.rejects(f.core.finishOAuth('code', state), e => e.code === 'INVALID_OAUTH_STATE');
  const second = new URL((await f.core.startOAuth()).authorizationUrl).searchParams.get('state'); f.setNow(f.now() + 600001);
  await assert.rejects(f.core.finishOAuth('code', second), e => e.code === 'INVALID_OAUTH_STATE');
});
test('actual folder access required during OAuth; collection folder cannot silently change', async () => {
  const f = await fixture(); f.api.denyFolder = true;
  const state = new URL((await f.core.startOAuth()).authorizationUrl).searchParams.get('state');
  await assert.rejects(f.core.finishOAuth('code', state), e => e.code === 'FEISHU_REJECTED');
  await assert.rejects(f.core.configure({ publicUrl: 'https://notes.example', folderUrl: 'https://team.feishu.cn/drive/folder/another', origins: [origin] }), e => e.code === 'COLLECTION_IMMUTABLE');
});
test('refresh rotation persists newest token once; ambiguous failure requires authorization rather than reuse', async () => {
  const f = await fixture(), auth = await f.store.get('auth'); auth.expires = 0; await f.store.put('auth', auth);
  const results = await Promise.allSettled([f.core.sync(entry('a'), f.device), f.core.sync(entry('b'), f.device)]);
  assert.equal(results.filter(x => x.status === 'fulfilled').length, 1); assert.equal(f.api.refreshes, 1);
  assert.equal((await f.store.get('auth')).refreshToken, 'refresh-new'); assert.equal((await f.store.get('auth')).generation, 2);
  const next = await f.store.get('auth'); next.expires = 0; await f.store.put('auth', next); f.api.failRefresh = true;
  await assert.rejects(f.core.sync(entry('c'), f.device), e => e.code === 'AUTH_REQUIRED');
  await assert.rejects(f.core.sync(entry('c'), f.device), e => e.code === 'AUTH_REQUIRED'); assert.equal(f.api.refreshes, 2);
});
test('expired lease can only recover existing intent, and original holder cannot commit after fencing', async () => {
  const f = await fixture(); f.api.failCreate = 'before'; await assert.rejects(f.core.sync(entry(), f.device));
  await f.store.put('lease', { id: 'crashed', expires: f.now() - 1 });
  await assert.rejects(f.core.sync(entry(), f.device), e => e.code === 'REMOTE_RESULT_UNKNOWN');
  assert.equal(f.api.creates, 1);
  await f.store.put('lease', { id: 'replacement', expires: f.now() + 10000 });
  await assert.rejects(f.core.commit({ id: 'old' }, tx => tx.put('unsafe', true)), e => e.code === 'LEASE_LOST'); assert.equal(await f.store.get('unsafe'), undefined);
});
test('date link uses fixed day mapping after cloud rename; carry and archived metadata retained', async () => {
  const f = await fixture(); const note = { ...entry(), carriedTo: ['2026-10-17'], archivedAtDate: '2026-10-16' };
  const first = await f.core.sync(note, f.device); f.api.docs.get(first.documentId).title = '用户已改名';
  const next = await f.core.sync({ ...note, revision: 2, done: true }, f.device);
  assert.equal(next.documentId, first.documentId); assert.equal(f.api.creates, 1); assert.equal((await f.core.daily(note.date)).documentUrl, first.documentUrl);
  const updated = f.api.docs.get(next.documentId).blocks.get(next.blockId); const body = blockText(updated);
  assert.equal(updated.todo.style.done, true); assert.ok(body.includes('2026-10-17'));
});
test('Feishu adapter pins pages to one revision and uses exact official request fields', async () => {
  const calls = [], fakeFetch = async (url, init) => {
    calls.push({ url, init });
    let data;
    if (url.includes('/drive/')) data = url.includes('page_token=next') ? { files: [{ token: 'b' }], has_more: false } : { files: [{ token: 'a' }], has_more: true, next_page_token: 'next' };
    else if (init.method === 'POST') data = { children: [{ block_id: 'added' }] };
    else if (!url.includes('/blocks')) data = { document: { revision_id: 12 } };
    else data = url.includes('page_token=second') ? { items: [{ block_id: 'b' }], has_more: false } : { items: [{ block_id: 'a' }], has_more: true, page_token: 'second' };
    return new Response(JSON.stringify({ code: 0, data }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  const adapter = new Feishu(env, fakeFetch);
  assert.equal((await adapter.files('access', 'folder')).length, 2);
  assert.equal((await adapter.blocks('access', 'doc')).length, 2);
  const blockCalls = calls.filter(c => c.url.includes('/blocks')); assert.ok(blockCalls.every(c => c.url.includes('document_revision_id=12')));
  await adapter.append('access', 'doc', textBlock('note'), -1, 'stable-token'); const last = calls.at(-1);
  assert.ok(last.url.includes('/blocks/doc/children?')); assert.ok(last.url.includes('client_token=stable-token')); assert.deepEqual(Object.keys(JSON.parse(last.init.body)).sort(), ['children', 'index']);
});
test('no tokens in admin status or public errors; admin endpoints require secret', async () => {
  const f = await fixture(), status = await f.core.status();
  assert.ok(!JSON.stringify(status).includes(f.token)); assert.ok(!JSON.stringify(status).includes('accessToken'));
  assert.equal((await handle(request('/admin/status', f.token), f.core)).status, 401);
  const denied = await handle(request('/admin/status', env.ADMIN_TOKEN), f.core); assert.equal(denied.status, 200);
  f.core.feishu.networkDiagnostics = async () => ({ probes: [{ target: 'feishu_open_api', reachable: true, httpStatus: 401 }] });
  assert.equal((await handle(request('/admin/network-check', f.token), f.core)).status, 401);
  const network = await handle(request('/admin/network-check', env.ADMIN_TOKEN), f.core);
  assert.deepEqual(await network.json(), { probes: [{ target: 'feishu_open_api', reachable: true, httpStatus: 401 }] });
  const bad = await handle(request('/sync', f.token, { entry: { ...entry(), text: 'x'.repeat(140000) } }), f.core); assert.equal(bad.status, 413); assert.ok(!(await bad.text()).includes('app-secret'));
});

test('full-length Chinese note fits HTTP budget; cloud text has no long internal identity markers', async () => {
  const f = await fixture(), text = '建'.repeat(12000);
  const response = await handle(request('/sync', f.token, { entry: entry('chinese', 'home', 1, text) }), f.core);
  assert.equal(response.status, 200); const result = await response.json();
  const block = f.api.docs.get(result.documentId).blocks.get(result.blockId);
  assert.ok(blockText(block).includes(text)); assert.ok(!blockText(block).includes('[Tab-out'));
  assert.ok(block.todo.elements.every(x => Array.from(x.text_run.content).length <= 1000));
});
test('same-title documents require explicit binding, never infer collection identity from a name', async () => {
  const f = await fixture(); await f.api.createDocument('access', '2026-10-16 每日便签');
  await assert.rejects(f.core.sync(entry(), f.device), e => e.code === 'AMBIGUOUS_DOCUMENT');
  assert.equal(f.api.creates, 1); assert.equal(f.api.appends, 0);
});
test('a deleted remote block pauses the record and never recreates it silently', async () => {
  const f = await fixture(), first = await f.core.sync(entry(), f.device);
  f.api.docs.get(first.documentId).blocks.delete(first.blockId); const count = f.api.appends;
  await assert.rejects(f.core.sync(entry('entry1', 'home', 2), f.device), e => e.code === 'REMOTE_BLOCK_MISSING');
  assert.equal(f.api.appends, count); assert.equal(f.api.creates, 1);
});
