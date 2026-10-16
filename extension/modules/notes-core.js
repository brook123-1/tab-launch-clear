/* Daily notes domain rules. No Chrome API or persistence dependency. */
(function (root, factory) {
  'use strict';
  const api = factory();
  root.NotesCore = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(globalThis, function () {
  'use strict';
  const VERSION = 1;
  const FORMAT = 'tabout-daily-notes-backup';
  const LIMITS = Object.freeze({ text: 12000, entries: 10000, backupBytes: 20 * 1024 * 1024 });
  const forbidden = new Set(['__proto__', 'prototype', 'constructor']);

  function problem(message, code = 'VALIDATION') { return Object.assign(new Error(message), { code }); }
  function identifier(value, label = 'id') {
    if (typeof value !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,159}$/.test(value) || forbidden.has(value)) throw problem(`Invalid ${label}`);
    return value;
  }
  function validDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false;
    const parsed = new Date(`${value}T12:00:00.000Z`);
    return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  }
  function date(value) { if (!validDate(value)) throw problem('Invalid note date'); return value; }
  function timeZone(value) {
    if (typeof value !== 'string' || value.length > 100) throw problem('Invalid time zone');
    try { new Intl.DateTimeFormat('en', { timeZone: value }).format(); } catch { throw problem('Invalid time zone'); }
    return value;
  }
  function today(zone = 'Asia/Shanghai', at = Date.now()) {
    timeZone(zone);
    const instant = new Date(at);
    if (!Number.isFinite(instant.getTime())) throw problem('Invalid timestamp');
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(instant);
    const get = type => parts.find(part => part.type === type).value;
    return `${get('year').padStart(4, '0')}-${get('month')}-${get('day')}`;
  }
  function previousDate(value) {
    date(value);
    const instant = new Date(`${value}T12:00:00.000Z`);
    instant.setUTCDate(instant.getUTCDate() - 1);
    return date(instant.toISOString().slice(0, 10));
  }
  function effectiveStatus(entry, currentDate = today()) {
    date(currentDate);
    if (entry.type !== 'task') return 'pending';
    if (entry.done) return 'completed';
    if (Array.isArray(entry.carriedTo) && entry.carriedTo.length) return 'carried';
    return entry.date < currentDate ? 'expired' : 'pending';
  }
  function stamp(value, label) {
    if (typeof value !== 'string' || value.length > 40 || !Number.isFinite(Date.parse(value))) throw problem(`Invalid ${label}`);
    return new Date(value).toISOString();
  }
  function plain(value) { return value !== null && typeof value === 'object' && !Array.isArray(value) && [Object.prototype, null].includes(Object.getPrototypeOf(value)); }
  function boundedText(value, max, label) {
    if (typeof value !== 'string' || value.length > max || value.includes('\u0000')) throw problem(`Invalid ${label}`);
    return value;
  }
  // Only portable synchronization mappings belong in a backup, never credentials.
  function syncMetadata(value) {
    if (value == null) return null;
    if (!plain(value)) throw problem('Invalid synchronization metadata');
    const result = {};
    for (const key of ['collectionId', 'documentId', 'documentUrl', 'url', 'blockId', 'baselineHash', 'status', 'conflict', 'syncedAt']) {
      if (value[key] != null) result[key] = boundedText(value[key], key === 'conflict' ? 2000 : 8192, key);
    }
    for (const key of ['documentUrl', 'url']) {
      if (result[key]) {
        try { if (new URL(result[key]).protocol !== 'https:') throw new Error(); } catch { throw problem('Invalid cloud document URL'); }
      }
    }
    for (const key of ['revision', 'syncedRevision']) {
      if (value[key] != null) {
        if (!Number.isSafeInteger(value[key]) || value[key] < 0) throw problem(`Invalid ${key}`);
        result[key] = value[key];
      }
    }
    if (value.blockIds != null) {
      if (!Array.isArray(value.blockIds) || value.blockIds.length > 100) throw problem('Invalid block mapping');
      result.blockIds = value.blockIds.map(v => boundedText(v, 200, 'block id'));
    }
    if (value.baseline != null) {
      if (typeof value.baseline === 'string') result.baseline = boundedText(value.baseline, LIMITS.text + 1000, 'baseline');
      else if (plain(value.baseline)) {
        result.baseline = {};
        if (value.baseline.text != null) result.baseline.text = boundedText(value.baseline.text, LIMITS.text, 'baseline text');
        if (value.baseline.done != null) result.baseline.done = value.baseline.done === true;
        if (value.baseline.deleted != null) result.baseline.deleted = value.baseline.deleted === true;
        if (value.baseline.revision != null) {
          if (!Number.isSafeInteger(value.baseline.revision) || value.baseline.revision < 0) throw problem('Invalid baseline revision');
          result.baseline.revision = value.baseline.revision;
        }
      } else throw problem('Invalid synchronization baseline');
    }
    return result;
  }
  function normaliseEntry(value) {
    if (!plain(value)) throw problem('Invalid note record');
    if (!['work', 'personal'].includes(value.section)) throw problem('Invalid note section');
    if (!['text', 'task'].includes(value.type)) throw problem('Invalid note type');
    if (!Number.isSafeInteger(value.revision) || value.revision < 1) throw problem('Invalid note revision');
    if (typeof value.done !== 'boolean' || typeof value.deleted !== 'boolean') throw problem('Invalid note state');
    const result = {
      id: identifier(value.id), deviceId: identifier(value.deviceId, 'device id'), date: date(value.date),
      section: value.section, type: value.type, text: boundedText(value.text, LIMITS.text, 'note text'),
      done: value.type === 'task' && value.done, deleted: value.deleted, revision: value.revision,
      createdAt: stamp(value.createdAt, 'creation time'), updatedAt: stamp(value.updatedAt, 'update time'),
      source: null, carriedTo: [],
    };
    if (value.source != null) {
      if (!plain(value.source)) throw problem('Invalid note source');
      result.source = { id: identifier(value.source.id, 'source id'), deviceId: identifier(value.source.deviceId, 'source device'), date: date(value.source.date) };
      if (result.source.date >= result.date) throw problem('A carried note must follow its source date');
    }
    if (value.carriedTo != null) {
      if (!Array.isArray(value.carriedTo) || value.carriedTo.length > 3660) throw problem('Invalid carried dates');
      result.carriedTo = [...new Set(value.carriedTo.map(date))].sort();
      if (result.carriedTo.some(value => value <= result.date)) throw problem('Invalid carried date');
    }
    if (value.archivedAtDate != null) {
      result.archivedAtDate = date(value.archivedAtDate);
      if (result.archivedAtDate <= result.date || result.type !== 'task') throw problem('Invalid archival date');
    }
    if (value.sync != null) result.sync = syncMetadata(value.sync);
    return result;
  }
  function normaliseDevice(value) {
    if (!plain(value)) throw problem('Invalid device');
    const name = boundedText(value.name, 80, 'device name').trim();
    if (!name || !['work', 'personal'].includes(value.defaultSection)) throw problem('Invalid device preferences');
    return { id: identifier(value.id, 'device id'), name, defaultSection: value.defaultSection };
  }
  function normaliseSettings(value = {}) {
    if (!plain(value)) throw problem('Invalid notes settings');
    if (value.pinned != null && typeof value.pinned !== 'boolean') throw problem('Invalid pinned preference');
    if (value.autoSync != null && typeof value.autoSync !== 'boolean') throw problem('Invalid auto-sync preference');
    return { timeZone: timeZone(value.timeZone || 'Asia/Shanghai'), pinned: value.pinned === true, autoSync: value.autoSync !== false };
  }
  function validateBackup(value) {
    let encoded;
    try { encoded = typeof value === 'string' ? value : JSON.stringify(value); } catch { throw problem('Invalid backup'); }
    if (typeof encoded !== 'string' || new TextEncoder().encode(encoded).byteLength > LIMITS.backupBytes) throw problem('Backup exceeds the 20 MiB limit');
    let input;
    try { input = typeof value === 'string' ? JSON.parse(value) : value; } catch { throw problem('Backup is not valid JSON'); }
    if (!plain(input) || input.format !== FORMAT) throw problem('This is not a daily notes backup');
    if (input.version !== VERSION) throw problem('Unsupported daily notes backup version; original data was preserved', 'UNSUPPORTED_SCHEMA');
    if (!Array.isArray(input.entries) || input.entries.length > LIMITS.entries) throw problem('Too many backup records');
    const device = normaliseDevice(input.device);
    const entries = input.entries.map(normaliseEntry);
    const seen = new Set();
    const carried = new Set();
    for (const entry of entries) {
      if (seen.has(entry.id)) throw problem('Duplicate note id in backup');
      seen.add(entry.id);
      if (entry.source) {
        const sourceKey = `${entry.deviceId}|${entry.source.id}|${entry.date}`;
        if (carried.has(sourceKey)) throw problem('Duplicate carried task in backup');
        carried.add(sourceKey);
      }
    }
    return { format: FORMAT, version: VERSION, device, settings: normaliseSettings(input.settings), entries };
  }
  function markdown(entries, options = {}) {
    const currentDate = date(options.date || today());
    const deviceName = typeof options.device === 'string' ? options.device : options.device?.name || '';
    const visible = entries.filter(entry => entry.date === currentDate && !entry.deleted);
    const lines = [`# ${currentDate} 每日便签`, '', ...(deviceName ? [`设备：${deviceName.replace(/[\r\n]/g, ' ')}`, ''] : [])];
    for (const [section, label] of [['work', '工作事项'], ['personal', '个人随记']]) {
      lines.push(`## ${label}`, '');
      const items = visible.filter(entry => entry.section === section);
      if (!items.length) lines.push('暂无记录。', '');
      for (const entry of items) {
        if (entry.type === 'task') {
          const pieces = entry.text.split(/\r?\n/);
          lines.push(`- [${entry.done ? 'x' : ' '}] ${pieces[0]}`, ...pieces.slice(1).map(line => `  ${line}`));
          const status = effectiveStatus(entry, options.today || today());
          if (status === 'carried') lines.push(`  已转入 ${entry.carriedTo.join('、')}`);
          else if (status === 'expired') lines.push('  已过期 / 已归档');
        } else lines.push(entry.text);
        if (entry.source) lines.push(`  来源：${entry.source.date}`);
        lines.push('');
      }
    }
    return `${lines.join('\n').trimEnd()}\n`;
  }
  return Object.freeze({ VERSION, FORMAT, LIMITS, problem, identifier, validDate, previousDate, today, effectiveStatus,
    normaliseEntry, normaliseDevice, normaliseSettings, syncMetadata, validateBackup, markdown });
});
