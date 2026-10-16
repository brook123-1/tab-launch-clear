/* One durable outbox shared by manual sync, page debounce, and MV3 alarms. */
(function (root) {
  'use strict';
  const CONNECTION = 'sync:connection';
  let started = false, timer;
  const notify = () => { if (typeof document !== 'undefined') document.dispatchEvent(new CustomEvent('notes:status')); };
  function serviceOrigin(value) {
    const url = new URL(String(value).trim());
    if (url.username || url.password || url.search || url.hash || !['', '/'].includes(url.pathname)) throw new Error('请填写同步服务的根地址，不要含密钥或路径。');
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname))) throw new Error('同步服务需要 HTTPS 地址。');
    return url.origin;
  }
  async function request(connection, path, options = {}) {
    const response = await fetch(connection.url + path, { ...options, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${connection.token}`, ...options.headers }, signal: AbortSignal.timeout(20000), redirect: 'error' });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(String(data.error || data.message || `同步服务返回 ${response.status}`));
      error.status = response.status; error.code = data.code;
      error.retryAfter = Number(response.headers.get('Retry-After') || data.retryAfter || 0);
      throw error;
    }
    return data;
  }
  async function connect({ url, pairCode }) {
    url = serviceOrigin(url);
    if (!String(pairCode || '').trim()) throw new Error('请填写服务管理员生成的一次性配对码。');
    // Call while the user's click still grants transient activation.
    const granted = await chrome.permissions.request({ origins: [new URL(url).origin + '/*'] });
    if (!granted) throw new Error('没有授予此同步服务的联网权限；本地便签仍可使用。');
    const device = await NotesStore.getDevice();
    const response = await fetch(url + '/pair', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pairCode: String(pairCode).trim(), deviceId: device.id, deviceName: device.name }), signal: AbortSignal.timeout(20000), redirect: 'error' });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.token || !data.collectionId) throw new Error(data.error || '配对失败，请检查服务配置和配对码。');
    await NotesStore.setMeta(CONNECTION, { url, token: data.token, collectionId: data.collectionId, deviceId: device.id, connectedAt: new Date().toISOString() });
    for (const item of await NotesStore.pending()) await NotesStore.updateQueue(item.entryId, item.revision, { state: 'pending', nextAttemptAt: 0, attempts: 0, error: '' });
    notify(); schedule(); return getStatus();
  }
  async function disconnect() {
    const connection = await NotesStore.getMeta(CONNECTION);
    if (connection) {
      try { await request(connection, '/device', { method: 'DELETE' }); }
      catch (error) { if (error.status !== 401) throw new Error('未能确认服务端撤销，请联网重试或让管理员撤销此设备。'); }
    }
    await NotesStore.setMeta(CONNECTION, null); notify();
  }
  function serializableEntry(entry) {
    const allowed = ['id', 'deviceId', 'date', 'section', 'type', 'text', 'done', 'deleted', 'revision', 'createdAt', 'updatedAt', 'source', 'carriedTo', 'archivedAtDate'];
    return Object.fromEntries(allowed.filter(k => entry[k] !== undefined).map(k => [k, entry[k]]));
  }
  async function drain({ manual = false } = {}) {
    const leaseOwner = crypto.randomUUID();
    await NotesStore.init();
    const settings = await NotesStore.getSettings();
    if (!manual && !settings.autoSync) return { state: 'paused' };
    const connection = await NotesStore.getMeta(CONNECTION);
    if (!connection) return { state: 'disconnected' };
    const device = await NotesStore.getDevice();
    if (connection.deviceId !== device.id) return { state: 'auth', error: '设备身份已迁移，请重新配对。' };
    if (!await NotesStore.acquireLease('notes-cloud-sync', leaseOwner, 60000)) return { state: 'pending' };
    let sent = 0;
    try {
      const queue = await NotesStore.pending();
      const eligible = queue.filter(item => manual || (!['conflict', 'blocked', 'auth'].includes(item.state) && item.nextAttemptAt <= Date.now()));
      for (const item of eligible.slice(0, 5)) {
        // A manual retry only re-submits to the coordinator; it never authorizes
        // overwriting a remote conflict. This also resumes admin-resolved items.
        if (!await NotesStore.acquireLease('notes-cloud-sync', leaseOwner, 60000)) break;
        const entry = item.entry;
        if (!entry || entry.deviceId !== device.id) continue;
        if (!entry.text.trim() && !entry.sync?.documentId) { await NotesStore.ack(entry.id, item.revision, { status: 'empty' }); continue; }
        try {
          const result = await request(connection, '/sync', { method: 'POST', body: JSON.stringify({ entry: serializableEntry(entry) }) });
          if (result.revision !== item.revision || result.status !== 'synced') throw new Error('服务没有确认本次版本，已保留待同步记录。');
          await NotesStore.ack(entry.id, item.revision, { ...result, collectionId: connection.collectionId }); sent++;
          if (connection.error) { delete connection.error; delete connection.state; await NotesStore.setMeta(CONNECTION, connection); }
        } catch (error) {
          const attempts = (item.attempts || 0) + 1;
          const state = error.status === 401 ? 'auth' : [400, 403, 413, 415].includes(error.status) ? 'blocked' : error.status === 409 ? 'conflict' : 'retry';
          const wait = Math.max(error.retryAfter * 1000 || 0, Math.min(3600000, 15000 * 2 ** Math.min(attempts, 8))) + Math.floor(Math.random() * 1500);
          await NotesStore.updateQueue(entry.id, item.revision, { state, attempts, nextAttemptAt: Date.now() + wait, error: error.message, code: error.code || '' });
          if (state === 'auth') { await NotesStore.setMeta(CONNECTION, { ...connection, state, error: '飞书或设备授权失效，请重新连接。' }); break; }
        }
      }
    } finally { await NotesStore.releaseLease('notes-cloud-sync', leaseOwner); notify(); }
    return { sent, ...(await getStatus()) };
  }
  async function getStatus(date) {
    const connection = await NotesStore.getMeta(CONNECTION);
    const settings = await NotesStore.getSettings();
    const queue = (await NotesStore.pending()).filter(x => !date || x.entry?.date === date);
    const entries = date ? await NotesStore.list({ date }) : [];
    const documentUrl = entries.map(x => x.sync).find(s => connection && s && s.collectionId === connection.collectionId && (s.documentUrl || s.url));
    let state = !connection ? 'disconnected' : connection.state === 'auth' ? 'auth' : !settings.autoSync ? 'paused' : queue.some(x => ['conflict', 'blocked'].includes(x.state)) ? 'conflict' : queue.length ? 'pending' : 'connected';
    const failed = queue.find(x => x.error);
    if (state === 'pending' && failed && failed.state === 'retry') state = 'error';
    return { state, pending: queue.length, error: connection?.error || failed?.error || '', documentUrl: documentUrl?.documentUrl || documentUrl?.url || null, serviceUrl: connection?.url || '' };
  }
  async function openDaily(date) {
    if (!NotesCore.validDate(date)) throw new Error('日期无效');
    const connection = await NotesStore.getMeta(CONNECTION);
    if (!connection) return null;
    const data = await request(connection, '/daily?date=' + encodeURIComponent(date));
    if (!data.documentUrl) return null;
    const url = new URL(data.documentUrl);
    if (url.protocol !== 'https:' || !/(^|\.)(feishu\.cn|larksuite\.com)$/.test(url.hostname)) throw new Error('服务返回的飞书地址无效。');
    return url.href;
  }
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(() => chrome.runtime.sendMessage({ type: 'tab-launch:notes-sync', action: 'auto' }).catch(() => {}), 4000);
  }
  async function syncNow() {
    const result = await chrome.runtime.sendMessage({ type: 'tab-launch:notes-sync', action: 'manual' });
    if (!result?.ok) throw new Error(result?.error || '后台同步暂不可用');
    notify(); return result.data;
  }
  function start() {
    if (started) return; started = true;
    NotesStore.subscribe(event => { if (['entries', 'restore', 'device', 'settings'].includes(event?.kind)) schedule(); notify(); });
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (!document.hidden) schedule(); });
    schedule();
  }
  root.NotesSync = { start, connect, disconnect, syncNow, getStatus, openDaily, drain, serviceOrigin };
})(globalThis);
