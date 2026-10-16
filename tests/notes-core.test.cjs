const { test } = require('node:test');
const assert = require('node:assert/strict');
const core = require('../extension/modules/notes-core.js');

const entry = patch => ({
  id: 'note-a', deviceId: 'device-a', date: '2026-10-15', section: 'work', type: 'task',
  text: '检查方案\n记录下一步', done: false, deleted: false, revision: 1,
  createdAt: '2026-10-15T01:02:03.000Z', updatedAt: '2026-10-15T01:02:03.000Z', source: null, carriedTo: [], ...patch,
});
const backup = patch => ({ format: core.FORMAT, version: 1,
  device: { id: 'device-a', name: '公司电脑', defaultSection: 'work' }, settings: {}, entries: [entry()], ...patch });

test('daily date uses configured time zone at the UTC/Shanghai midnight boundary', () => {
  assert.equal(core.today('Asia/Shanghai', Date.parse('2026-10-15T16:00:00Z')), '2026-10-16');
  assert.equal(core.today('UTC', Date.parse('2026-10-15T16:00:00Z')), '2026-10-15');
  assert.equal(core.today('America/Los_Angeles', Date.parse('2026-10-16T01:00:00Z')), '2026-10-15');
  assert.throws(() => core.today('Invalid/Timezone'), { code: 'VALIDATION' });
});

test('previous natural day handles leap years and year boundary', () => {
  assert.equal(core.previousDate('2024-03-01'), '2024-02-29');
  assert.equal(core.previousDate('2026-03-01'), '2026-02-28');
  assert.equal(core.previousDate('2026-01-01'), '2025-12-31');
  for (const invalid of ['2026-02-29', '2026-2-01', '2026-04-31', '0000-01-01', '', null, '2026-10-16T00:00:00Z']) assert.equal(core.validDate(invalid), false);
  assert.throws(() => core.previousDate('2026-02-30'), { code: 'VALIDATION' });
});

test('only unfinished tasks expire; original date and text remain intact', () => {
  const original = entry();
  assert.equal(core.effectiveStatus(original, '2026-10-15'), 'pending');
  assert.equal(core.effectiveStatus(original, '2026-10-16'), 'expired');
  assert.equal(core.effectiveStatus(original, '2026-11-20'), 'expired');
  assert.equal(core.effectiveStatus(entry({ type: 'text' }), '2026-11-20'), 'pending');
  assert.equal(core.effectiveStatus(entry({ done: true }), '2026-11-20'), 'completed');
  assert.equal(original.text, '检查方案\n记录下一步');
  assert.equal(original.date, '2026-10-15');
  assert.equal(original.revision, 1);
});

test('carried source is a separate historic fact from completion of its child', () => {
  const original = core.normaliseEntry(entry({ carriedTo: ['2026-10-16', '2026-10-16'] }));
  const child = core.normaliseEntry(entry({ id: 'note-child', date: '2026-10-16', done: true, source: { id: original.id, date: original.date, deviceId: original.deviceId } }));
  assert.equal(core.effectiveStatus(original, '2026-10-17'), 'carried');
  assert.equal(core.effectiveStatus(child, '2026-10-17'), 'completed');
  assert.deepEqual(original.carriedTo, ['2026-10-16']);
  assert.equal(original.done, false);
});

test('entry validation rejects impossible state, oversized text and unsafe identifiers', () => {
  for (const patch of [{ id: '__proto__' }, { id: '../secret' }, { deviceId: '' }, { section: 'team' }, { type: 'script' },
    { revision: -1 }, { revision: 1.5 }, { done: 'true' }, { deleted: undefined }, { text: 'a'.repeat(core.LIMITS.text + 1) },
    { date: '2026-02-30' }, { createdAt: 'not a date' }, { text: 'a\u0000b' }]) {
    assert.throws(() => core.normaliseEntry(entry(patch)), { code: 'VALIDATION' });
  }
  assert.throws(() => core.normaliseEntry(entry({ carriedTo: ['2026-10-14'] })), { code: 'VALIDATION' });
  assert.throws(() => core.normaliseEntry(entry({ source: { id: 'source', deviceId: 'device-a', date: '2026-10-16' } })), { code: 'VALIDATION' });
});

test('text notes preserve multiline Chinese and reset irrelevant task completion', () => {
  const text = '\n灵感：第一行\n第二行\n  缩进与粘贴保留。\n';
  const actual = core.normaliseEntry(entry({ text, type: 'text', done: true, html: '<script>ignored</script>' }));
  assert.equal(actual.text, text);
  assert.equal(actual.done, false);
  assert.equal('html' in actual, false);
});

test('backups preserve ids, revisions, sources and portable sync mappings', () => {
  const input = backup({ entries: [entry({ id: 'carried', date: '2026-10-16', revision: 4, source: { id: 'source', date: '2026-10-15', deviceId: 'device-a' },
    sync: { documentId: 'doc-a', blockId: 'block-a', revision: 3, baseline: { text: 'previous', done: false }, token: 'secret', refreshToken: 'secret' } })] });
  const actual = core.validateBackup(JSON.stringify(input));
  assert.equal(actual.entries[0].id, 'carried');
  assert.equal(actual.entries[0].revision, 4);
  assert.equal(actual.entries[0].source.id, 'source');
  assert.deepEqual(actual.entries[0].sync, { documentId: 'doc-a', blockId: 'block-a', revision: 3, baseline: { text: 'previous', done: false } });
  assert.deepEqual(actual.settings, { timeZone: 'Asia/Shanghai', pinned: false, autoSync: true });
});

test('unknown future schemas are refused without mutation or fallback reset', () => {
  const future = backup({ version: 2 });
  const snapshot = structuredClone(future);
  assert.throws(() => core.validateBackup(future), { code: 'UNSUPPORTED_SCHEMA' });
  assert.deepEqual(future, snapshot);
  assert.throws(() => core.validateBackup(backup({ format: 'tabout-workspace-backup' })), { code: 'VALIDATION' });
});

test('backup rejects malformed JSON, duplicate identities and duplicate carry relationships', () => {
  assert.throws(() => core.validateBackup('{invalid'), { code: 'VALIDATION' });
  assert.throws(() => core.validateBackup(backup({ entries: [entry(), entry()] })), { code: 'VALIDATION' });
  const source = { id: 'source', deviceId: 'device-a', date: '2026-10-14' };
  assert.throws(() => core.validateBackup(backup({ entries: [entry({ source }), entry({ id: 'other', source })] })), { code: 'VALIDATION' });
  assert.throws(() => core.validateBackup(backup({ device: { id: 'device-a', name: 'test', defaultSection: 'unknown' } })), { code: 'VALIDATION' });
});

test('daily files with date/checksum metadata remain recoverable', () => {
  const data = core.validateBackup(backup({ date: '2026-10-15', checksum: 'abc', fileHandle: 'ignored', token: 'ignored' }));
  assert.equal(data.entries[0].id, 'note-a');
  assert.equal('token' in data, false);
  assert.equal('fileHandle' in data, false);
});

test('archive state survives recovery, while imported document links cannot execute code', () => {
  const data = core.validateBackup(backup({ entries: [entry({ archivedAtDate: '2026-10-16' })] }));
  assert.equal(data.entries[0].archivedAtDate, '2026-10-16');
  assert.throws(() => core.normaliseEntry(entry({ type: 'text', archivedAtDate: '2026-10-16' })), { code: 'VALIDATION' });
  assert.throws(() => core.normaliseEntry(entry({ sync: { url: 'javascript:alert(1)' } })), { code: 'VALIDATION' });
});

test('Markdown is readable, splits work/personal, preserves text, and excludes deleted/other-day entries', () => {
  const output = core.markdown([
    entry({ done: true }), entry({ id: 'personal', section: 'personal', type: 'text', text: '下班后的想法\n再写一段' }),
    entry({ id: 'expired', text: '仍未完成' }), entry({ id: 'gone', deleted: true, text: '不应出现' }),
    entry({ id: 'other-day', date: '2026-10-16', text: '另一天' }),
  ], { date: '2026-10-15', device: { name: '公司电脑' }, today: '2026-10-16' });
  assert.match(output, /^# 2026-10-15 每日便签/);
  assert.match(output, /## 工作事项/);
  assert.match(output, /## 个人随记/);
  assert.match(output, /- \[x\] 检查方案\n  记录下一步/);
  assert.match(output, /下班后的想法\n再写一段/);
  assert.equal((output.match(/已过期 \/ 已归档/g) || []).length, 1);
  assert.doesNotMatch(output, /不应出现|另一天|note-a/);
});
