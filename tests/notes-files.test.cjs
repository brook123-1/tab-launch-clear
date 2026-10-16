const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const { webcrypto, randomUUID } = require('node:crypto');
const NotesCore = require('../extension/modules/notes-core.js');

const sample = patch => ({ id: 'note-a', deviceId: 'device-a', date: '2026-10-16', section: 'work', type: 'task', text: '整理方案\n确认下一步',
  done: false, deleted: false, revision: 1, createdAt: '2026-10-16T01:00:00.000Z', updatedAt: '2026-10-16T01:00:00.000Z', source: null, carriedTo: [], ...patch });
const missing = () => Object.assign(new Error('Missing file'), { name: 'NotFoundError' });

class MemoryDirectory {
  constructor(name, control = {}) { this.name = name; this.control = control; this.children = new Map(); }
  async queryPermission() { return this.control.permission || 'granted'; }
  async requestPermission() { return this.control.permission || 'granted'; }
  async isSameEntry(other) { return this === other; }
  async getDirectoryHandle(name, options = {}) {
    if (!this.children.has(name)) { if (!options.create) throw missing(); this.children.set(name, new MemoryDirectory(name, this.control)); }
    const child = this.children.get(name); if (!(child instanceof MemoryDirectory)) throw new Error('Not a directory'); return child;
  }
  async getFileHandle(name, options = {}) {
    if (!this.children.has(name)) {
      if (!options.create) throw missing();
      const file = { name, text: '' }; this.children.set(name, file);
    }
    const file = this.children.get(name); const control = this.control;
    return { name, async getFile() { const snapshot = file.text; return { name, async text() { return snapshot; } }; },
      async createWritable() {
        let staged = ''; let aborted = false;
        return {
          async write(text) {
            control.writes = (control.writes || 0) + 1;
            if (control.pauseWrite) { const pause = control.pauseWrite; control.pauseWrite = null; pause.started(); await pause.gate; }
            if (control.failWrite) { control.failWrite--; throw new Error('Disk write failed'); }
            staged = String(text);
          },
          async close() {
            if (control.failClose) { control.failClose--; throw new Error('Disk close failed'); }
            if (!aborted) file.text = staged;
          },
          async abort() { aborted = true; },
        };
      },
    };
  }
  file(path) {
    const parts = path.split('/'); let current = this;
    for (const part of parts) current = current?.children?.get(part);
    return current;
  }
}

function setup(control = {}) {
  const directory = new MemoryDirectory('Selected folder', control);
  const meta = new Map([['files:target', { id: 'folder-a', name: directory.name }]]);
  const entries = [sample()]; const notifications = [];
  let tail = Promise.resolve(); let active = 0; let maxActive = 0;
  const locks = { request(name, callback) {
    const run = tail.then(async () => { active++; maxActive = Math.max(maxActive, active); try { return await callback(); } finally { active--; } });
    tail = run.catch(() => {}); return run;
  } };
  const device = { id: 'device-a', name: '公司电脑', defaultSection: 'work' };
  const store = {
    getHandle: async () => directory, setHandle: async () => {},
    getMeta: async key => structuredClone(meta.get(key)), setMeta: async (key, value) => meta.set(key, structuredClone(value)),
    getDevice: async () => structuredClone(device),
    list: async (options = {}) => structuredClone(entries.filter(e => !options.date || e.date === options.date)),
    exportBackup: async () => ({ format: NotesCore.FORMAT, version: 1, device, settings: {}, entries: structuredClone(entries) }),
    subscribe: callback => { notifications.push(callback); return () => {}; },
  };
  const context = vm.createContext({ NotesStore: store, NotesCore, crypto: { subtle: webcrypto.subtle, randomUUID }, TextEncoder, navigator: { locks },
    console, setTimeout, clearTimeout, showDirectoryPicker: async () => directory });
  vm.runInContext(fs.readFileSync(require.resolve('../extension/modules/notes-files.js'), 'utf8'), context);
  return { api: context.NotesFiles, directory, entries, meta, control, store, get maxActive() { return maxActive; } };
}
const dayPath = 'Tab-out-Notes/device-a/2026/10/2026-10-16';

test('directory flush produces readable Markdown, restorable daily JSON and hash index', async () => {
  const f = setup(); await f.api.flush();
  const jsonText = f.directory.file(`${dayPath}.json`).text;
  const restored = NotesCore.validateBackup(JSON.parse(jsonText));
  assert.equal(restored.entries[0].text, f.entries[0].text);
  assert.equal(restored.entries[0].id, 'note-a');
  assert.match(f.directory.file(`${dayPath}.md`).text, /## 工作事项\n\n- \[ \] 整理方案\n  确认下一步/);
  const index = JSON.parse(f.directory.file('Tab-out-Notes/device-a/index.json').text);
  assert.equal(index.days[0].date, '2026-10-16');
  assert.match(index.days[0].jsonHash, /^[a-f0-9]{64}$/);
  assert.equal((await f.api.getStatus('2026-10-16')).state, 'saved');
  const writes = f.control.writes; await f.api.flush(); assert.equal(f.control.writes, writes, 'unchanged saves should not create repeated content');
});

test('the directory writer lock prevents a slow old save from overwriting a newer revision', async () => {
  const f = setup(); let release; let started;
  const gate = new Promise(resolve => { release = resolve; }); const begun = new Promise(resolve => { started = resolve; });
  f.control.pauseWrite = { gate, started };
  const first = f.api.flush(); await begun;
  f.entries[0] = sample({ text: '版本二', revision: 2 }); const second = f.api.flush();
  release(); await Promise.all([first, second]);
  assert.equal(f.maxActive, 1);
  assert.equal(JSON.parse(f.directory.file(`${dayPath}.json`).text).entries[0].revision, 2);
  assert.match(f.directory.file(`${dayPath}.md`).text, /版本二/);
});

test('external edits are preserved and exposed as a conflict on the next save', async () => {
  const f = setup(); await f.api.flush();
  f.directory.file(`${dayPath}.md`).text = '外部编辑器保留的文字';
  f.entries[0] = sample({ revision: 2, text: '浏览器中的新文字' });
  await assert.rejects(f.api.flush(), error => error.code === 'FILE_CONFLICT');
  assert.equal(f.directory.file(`${dayPath}.md`).text, '外部编辑器保留的文字');
  assert.equal(f.entries[0].text, '浏览器中的新文字');
  assert.equal((await f.api.getStatus('2026-10-16')).state, 'conflict');
});

test('first-file write and close failures preserve browser notes and permit a later retry', async () => {
  for (const failure of ['failWrite', 'failClose']) {
    const f = setup({ [failure]: 1 });
    await assert.rejects(f.api.flush(), /Disk (write|close) failed/);
    assert.equal(f.entries[0].text, '整理方案\n确认下一步');
    assert.equal((await f.api.getStatus('2026-10-16')).state, 'error');
    await f.api.flush();
    assert.equal((await f.api.getStatus('2026-10-16')).state, 'saved');
    assert.equal(JSON.parse(f.directory.file(`${dayPath}.json`).text).entries[0].text, f.entries[0].text);
  }
});

test('revoked folder permission keeps local notes and exposes the authorization state', async () => {
  const f = setup({ permission: 'prompt' }); await f.api.flush();
  assert.equal(f.directory.children.size, 0);
  assert.equal((await f.api.getStatus('2026-10-16')).state, 'permission');
  assert.equal(f.entries.length, 1);
  f.control.permission = 'granted'; await f.api.reauthorize();
  assert.equal((await f.api.getStatus('2026-10-16')).state, 'saved');
});
