/* User-authorised daily files. Browser notes remain authoritative when a disk is unavailable. */
(function (root) {
  'use strict';
  let started = false, timer, lastError = '';
  const notify = () => { if (typeof document !== 'undefined') document.dispatchEvent(new CustomEvent('notes:status')); };
  const hash = async text => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map(x => x.toString(16).padStart(2, '0')).join('');
  const fingerprint = (entries, device) => JSON.stringify(device || {}) + entries.map(e => `${e.id}:${e.revision}:${JSON.stringify(e.sync || null)}`).sort().join('|');
  const safeSegment = value => String(value).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  async function target() { return { handle: await NotesStore.getHandle('notesDirectory'), info: await NotesStore.getMeta('files:target') }; }
  async function describe() {
    const { handle, info } = await target();
    if (!handle) return { state: typeof root.showDirectoryPicker === 'function' ? 'unselected' : 'unsupported', name: '', error: lastError };
    try { return { state: await handle.queryPermission({ mode: 'readwrite' }) === 'granted' ? 'ready' : 'permission', name: handle.name, error: lastError, target: info?.id }; }
    catch (error) { return { state: 'error', name: handle.name, error: error.message }; }
  }
  async function chooseDirectory() {
    if (!root.showDirectoryPicker) throw new Error('此浏览器未开放文件夹选择；仍可手动导出笔记备份。');
    const handle = await root.showDirectoryPicker({ id: 'tabout-daily-notes', mode: 'readwrite' });
    const previous = await target();
    const same = previous.handle && await previous.handle.isSameEntry(handle).catch(() => false);
    await NotesStore.setHandle('notesDirectory', handle);
    await NotesStore.setMeta('files:target', same ? previous.info : { id: crypto.randomUUID(), name: handle.name, chosenAt: new Date().toISOString() });
    lastError = ''; notify();
    await flush();
    return describe();
  }
  async function reauthorize() {
    const { handle } = await target();
    if (!handle) return chooseDirectory();
    const permission = await handle.requestPermission({ mode: 'readwrite' });
    if (permission !== 'granted') { notify(); throw new Error('文件夹尚未获准写入；笔记仍保存在浏览器。'); }
    lastError = ''; await flush(); return describe();
  }
  async function getText(dir, name) {
    try { const file = await (await dir.getFileHandle(name)).getFile(); return await file.text(); }
    catch (error) { if (error.name === 'NotFoundError') return null; throw error; }
  }
  async function childDirectory(handle, parts) {
    let dir = handle;
    for (const part of parts) dir = await dir.getDirectoryHandle(part, { create: true });
    return dir;
  }
  async function writeChecked(dir, name, content, key) {
    const nextHash = await hash(content), old = await NotesStore.getMeta(key);
    const existing = await getText(dir, name), currentHash = existing === null ? null : await hash(existing);
    const interruptedEmpty = old?.intent?.oldHash === null && existing === '';
    // A saved intent identifies our own completed write after a crash before metadata commit.
    if (currentHash !== null && currentHash !== old?.hash && currentHash !== old?.intent?.hash && !interruptedEmpty) {
      const error = new Error(`文件“${name}”被外部修改，已保留原文件。请更换文件夹，或另存此文件后重试。`);
      error.code = 'FILE_CONFLICT'; throw error;
    }
    if (existing === null && old?.hash) {
      const error = new Error(`已保存的文件“${name}”不见了，未自动重建。请确认文件夹或更换保存位置。`);
      error.code = 'FILE_CONFLICT'; throw error;
    }
    if (currentHash === nextHash) { await NotesStore.setMeta(key, { hash: nextHash }); return nextHash; }
    await NotesStore.setMeta(key, { hash: old?.hash || null, intent: { hash: nextHash, oldHash: currentHash, at: Date.now() } });
    const file = await dir.getFileHandle(name, { create: true });
    const writable = await file.createWritable({ keepExistingData: false });
    try { await writable.write(content); await writable.close(); }
    catch (error) { await writable.abort().catch(() => {}); throw error; }
    const verified = await getText(dir, name);
    if (await hash(verified || '') !== nextHash) throw new Error('文件校验失败，浏览器记录仍保留。');
    await NotesStore.setMeta(key, { hash: nextHash });
    return nextHash;
  }
  async function saveDay(handle, info, date, device, all) {
    const entries = all.filter(e => e.date === date);
    const stamp = fingerprint(entries, device), statusKey = `files:day:${info.id}:${date}`;
    const saved = await NotesStore.getMeta(statusKey);
    if (saved?.fingerprint === stamp && saved.state === 'saved') return;
    await NotesStore.setMeta(statusKey, { ...saved, state: 'pending' });
    try {
      const dir = await childDirectory(handle, ['Tab-out-Notes', safeSegment(device.id), date.slice(0, 4), date.slice(5, 7)]);
      const backup = await NotesStore.exportBackup();
      backup.entries = entries;
      backup.date = date;
      const json = JSON.stringify(backup, null, 2) + '\n';
      const markdown = NotesCore.markdown(entries, { date, device, today: NotesCore.today(backup.settings.timeZone) });
      const prefix = `files:hash:${info.id}:${device.id}:${date}`;
      const jsonHash = await writeChecked(dir, `${date}.json`, json, `${prefix}:json`);
      const mdHash = await writeChecked(dir, `${date}.md`, markdown, `${prefix}:md`);
      await NotesStore.setMeta(statusKey, { state: 'saved', fingerprint: stamp, date, jsonHash, mdHash, at: new Date().toISOString() });
    } catch (error) {
      await NotesStore.setMeta(statusKey, { ...saved, state: error.code === 'FILE_CONFLICT' ? 'conflict' : 'error', error: error.message });
      throw error;
    }
  }
  async function runFlush(onlyDate) {
    const { handle, info } = await target();
    if (!handle || !info) return;
    if (await handle.queryPermission({ mode: 'readwrite' }) !== 'granted') { notify(); return; }
    const device = await NotesStore.getDevice();
    const all = await NotesStore.list({ includeDeleted: true });
    const dates = [...new Set(all.map(e => e.date))].sort();
    for (const date of dates.filter(d => !onlyDate || d === onlyDate)) await saveDay(handle, info, date, device, all);
    const index = { format: 'tabout-notes-file-index', version: 1, device: { id: device.id, name: device.name }, days: [] };
    for (const date of dates) {
      const saved = await NotesStore.getMeta(`files:day:${info.id}:${date}`);
      if (saved?.state === 'saved') index.days.push({ date, jsonHash: saved.jsonHash, mdHash: saved.mdHash });
    }
    if (index.days.length) {
      const dir = await childDirectory(handle, ['Tab-out-Notes', safeSegment(device.id)]);
      await writeChecked(dir, 'index.json', JSON.stringify(index, null, 2) + '\n', `files:index:${info.id}:${device.id}`);
    }
  }
  async function flush(date) {
    if (!root.navigator?.locks) { lastError = '浏览器未提供安全的多页面文件锁，请使用手动导出。'; notify(); return; }
    try {
      await navigator.locks.request('tabout-notes-directory-writer', () => runFlush(date)); lastError = '';
      const info = await NotesStore.getMeta('files:target');
      if (info) await NotesStore.setMeta(`files:error:${info.id}`, null);
    } catch (error) {
      lastError = error.message;
      const info = await NotesStore.getMeta('files:target');
      if (info) await NotesStore.setMeta(`files:error:${info.id}`, { state: error.code === 'FILE_CONFLICT' ? 'conflict' : 'error', error: error.message });
      notify(); throw error;
    }
    notify();
  }
  async function getStatus(date) {
    const detail = await describe();
    if (detail.state !== 'ready') return detail;
    const info = await NotesStore.getMeta('files:target');
    const failure = await NotesStore.getMeta(`files:error:${info.id}`);
    if (failure) return { ...detail, ...failure };
    const entries = await NotesStore.list({ date, includeDeleted: true });
    const device = await NotesStore.getDevice();
    const saved = await NotesStore.getMeta(`files:day:${info.id}:${date}`);
    if (saved?.state === 'conflict' || saved?.state === 'error') return { ...detail, ...saved };
    return { ...detail, state: saved?.state === 'saved' && saved.fingerprint === fingerprint(entries, device) ? 'saved' : 'pending' };
  }
  function start() {
    if (started) return; started = true;
    const schedule = () => { clearTimeout(timer); timer = setTimeout(() => flush().catch(() => {}), 1000); };
    NotesStore.subscribe(event => { if (['entries', 'restore', 'sync', 'device'].includes(event?.kind)) schedule(); });
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (!document.hidden) schedule(); });
    schedule();
  }
  root.NotesFiles = { start, chooseDirectory, reauthorize, describe, flush, getStatus };
})(globalThis);
