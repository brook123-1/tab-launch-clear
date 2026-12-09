import { ServiceError, fail, hash, randomToken, uuid, stable, validDate, identifier, normalizeEntry, blockText, blockFingerprint, textBlock, textBlockFromRuns, addSyncMetadata, FEISHU_TEXT_COLOR } from './shared.mjs';

const LEASE_MS = 120000;
const PAIR_MS = 600000;
export class Coordinator {
  constructor(storage, env, feishu, clock = () => Date.now()) { Object.assign(this, { storage, env, feishu, clock }); }
  async locked(task, { reconcile = true } = {}) {
    const lease = { id: uuid(), expires: this.clock() + LEASE_MS };
    await this.storage.transaction(async tx => {
      const previous = await tx.get('lease');
      if (previous && previous.expires > this.clock()) fail('BUSY', '正在处理另一项便签同步，请稍后重试。', 503, { retryAfter: 2 });
      await tx.put('lease', lease);
    });
    try {
      if (reconcile && await this.storage.get('operation')) await this.recover(lease);
      return await task(lease);
    } finally {
      await this.storage.transaction(async tx => { if ((await tx.get('lease'))?.id === lease.id) await tx.delete('lease'); });
    }
  }
  async commit(lease, task) {
    return this.storage.transaction(async tx => {
      if ((await tx.get('lease'))?.id !== lease.id) fail('LEASE_LOST', '操作正在恢复，请稍后查询。', 503);
      return task(tx);
    });
  }
  async rate(key, limit = 60) {
    await this.storage.transaction(async tx => {
      const now = this.clock(), counter = await tx.get('rate:' + key);
      const next = !counter || counter.until <= now ? { count: 1, until: now + 60000 } : { ...counter, count: counter.count + 1 };
      if (next.count > limit) fail('RATE_LIMITED', '操作过于频繁，请稍后重试。', 429, { retryAfter: Math.max(1, Math.ceil((next.until - now) / 1000)) });
      await tx.put('rate:' + key, next);
    });
  }
  async requireAdmin(request) {
    const bearer = request.headers.get('Authorization')?.replace(/^Bearer /, '') || '';
    if (typeof this.env.ADMIN_TOKEN !== 'string' || this.env.ADMIN_TOKEN.length < 32 || !bearer || await hash(bearer) !== await hash(this.env.ADMIN_TOKEN)) fail('UNAUTHORIZED', '需要管理员凭证。', 401);
  }
  async device(request) {
    const token = request.headers.get('Authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
    if (!token) fail('UNAUTHORIZED', '设备尚未配对或已被撤销。', 401);
    const tokenHash = await hash(token), pointer = await this.storage.get('token:' + tokenHash);
    const device = pointer ? await this.storage.get('device:' + pointer.deviceId) : null;
    const auth = await this.storage.get('auth');
    if (!device || device.revoked || device.tokenHash !== tokenHash || !auth || device.owner !== auth.owner) fail('UNAUTHORIZED', '设备尚未配对或已被撤销。', 401);
    return device;
  }
  async config() { const value = await this.storage.get('config'); if (!value) fail('NOT_CONFIGURED', '请先完成服务设置。', 503); return value; }
  async configure(input) {
    let parsed; try { parsed = new URL(input.publicUrl); } catch { fail('INVALID_CONFIG', '服务地址无效。', 400); }
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname !== '/') fail('INVALID_CONFIG', '服务地址必须为 HTTPS 根地址。', 400);
    let folderToken = input.folderToken, folderUrl = null, documentOrigin = 'https://www.feishu.cn';
    if (input.folderUrl) {
      let folder; try { folder = new URL(input.folderUrl); } catch { fail('INVALID_CONFIG', '飞书文件夹链接无效。', 400); }
      if (folder.protocol !== 'https:' || !/^(?:[a-z0-9-]+\.)?feishu\.cn$/.test(folder.hostname) || folder.port || folder.username || folder.password || !/^\/drive\/folder\/[A-Za-z0-9_-]+\/?$/.test(folder.pathname)) fail('INVALID_CONFIG', '请使用飞书云空间文件夹链接。', 400);
      folderToken = folder.pathname.split('/').filter(Boolean).at(-1); folderUrl = folder.origin + '/drive/folder/' + folderToken; documentOrigin = folder.origin;
    }
    if (!identifier(folderToken) || !Array.isArray(input.origins) || input.origins.length < 1 || input.origins.length > 10 || !input.origins.every(x => /^chrome-extension:\/\/[a-p]{32}$/.test(x))) fail('INVALID_CONFIG', '请填写真实文件夹标识和扩展来源。', 400);
    if (!this.env.FEISHU_APP_ID || !this.env.FEISHU_APP_SECRET) fail('APP_NOT_CONFIGURED', '请先设置飞书应用 ID 和服务端 Secret。', 503);
    const next = { publicUrl: parsed.origin, folderToken, folderUrl, documentOrigin, origins: [...new Set(input.origins)], version: uuid() };
    return this.locked(async lease => {
      const existing = await this.storage.get('config');
      if (existing && (existing.folderToken !== next.folderToken || existing.publicUrl !== next.publicUrl)) fail('COLLECTION_IMMUTABLE', '已配置集合不能改换文件夹或服务地址；请为新集合独立部署服务。', 409);
      await this.commit(lease, tx => tx.put('config', next));
      return { configured: true, collectionId: this.env.COLLECTION_ID };
    }, { reconcile: false });
  }
  async startOAuth() {
    const config = await this.config(), state = randomToken();
    await this.storage.put('oauth:' + await hash(state), { expires: this.clock() + PAIR_MS, version: config.version });
    const query = new URLSearchParams({ client_id: this.env.FEISHU_APP_ID, response_type: 'code', redirect_uri: config.publicUrl + '/oauth/callback', state, scope: 'docx:document drive:drive:readonly offline_access contact:user.base:readonly' });
    return { authorizationUrl: 'https://accounts.feishu.cn/open-apis/authen/v1/authorize?' + query };
  }
  async finishOAuth(code, state) {
    if (typeof state !== 'string' || !/^[a-f0-9]{64}$/.test(state) || typeof code !== 'string' || code.length > 2048 || !code) fail('INVALID_OAUTH_STATE', '授权状态无效，请重新连接。', 400);
    const stateKey = 'oauth:' + await hash(state);
    const session = await this.storage.transaction(async tx => { const value = await tx.get(stateKey); await tx.delete(stateKey); return value; });
    const config = await this.config();
    if (!session || session.expires <= this.clock() || session.version !== config.version) fail('INVALID_OAUTH_STATE', '授权已过期或已使用，请重新连接。', 400);
    return this.locked(async lease => {
      const tokens = await this.feishu.oauth(code, config.publicUrl + '/oauth/callback');
      if (!tokens.access_token || !tokens.refresh_token || !Number.isFinite(tokens.expires_in)) fail('OFFLINE_ACCESS_REQUIRED', '飞书未返回离线授权，请启用 offline_access 后重新连接。', 403);
      const user = await this.feishu.user(tokens.access_token);
      if (!user.open_id || !user.tenant_key) fail('USER_ID_REQUIRED', '无法确认飞书账号。', 403);
      const owner = user.tenant_key + ':' + user.open_id, previous = await this.storage.get('auth');
      if (previous && previous.owner !== owner) fail('OWNER_MISMATCH', '本服务已绑定另一个飞书账号，不能更换集合所有者。', 403);
      // Real API validation, including pagination: possession of a URL is not permission.
      await this.feishu.files(tokens.access_token, config.folderToken);
      await this.commit(lease, tx => tx.put('auth', { owner, accessToken: tokens.access_token, refreshToken: tokens.refresh_token, expires: this.clock() + Math.max(0, tokens.expires_in - 60) * 1000, generation: (previous?.generation || 0) + 1, status: 'ready' }));
      return { connected: true, collectionId: this.env.COLLECTION_ID };
    }, { reconcile: false });
  }
  async access(lease) {
    const auth = await this.storage.get('auth');
    if (!auth || auth.status !== 'ready') fail('AUTH_REQUIRED', '请在服务设置页重新连接飞书。', 401);
    if (auth.expires > this.clock()) return auth.accessToken;
    // Refresh tokens may rotate: record the intent before sending and never retry an
    // ambiguous refresh with an old token. Re-authorization is the recovery path.
    await this.commit(lease, tx => tx.put('auth', { ...auth, status: 'refreshing' }));
    let tokens;
    try { tokens = await this.feishu.refresh(auth.refreshToken); } catch {
      await this.commit(lease, tx => tx.put('auth', { ...auth, status: 'reauthorize' }));
      fail('AUTH_REQUIRED', '飞书授权续期未完成，请重新连接。', 401);
    }
    if (!tokens.access_token || !tokens.refresh_token || !Number.isFinite(tokens.expires_in)) fail('AUTH_REQUIRED', '飞书授权续期不完整，请重新连接。', 401);
    await this.commit(lease, async tx => {
      const latest = await tx.get('auth');
      if (latest?.generation !== auth.generation || latest.status !== 'refreshing') fail('AUTH_CHANGED', '授权已更新，请重新尝试。', 409);
      await tx.put('auth', { ...auth, accessToken: tokens.access_token, refreshToken: tokens.refresh_token, expires: this.clock() + Math.max(0, tokens.expires_in - 60) * 1000, generation: auth.generation + 1, status: 'ready' });
    });
    return tokens.access_token;
  }
  async newPair() {
    const auth = await this.storage.get('auth'); if (!auth || auth.status !== 'ready') fail('AUTH_REQUIRED', '请先连接飞书。', 401);
    const pairCode = randomToken(); await this.storage.put('pair:' + await hash(pairCode), { expires: this.clock() + PAIR_MS, owner: auth.owner });
    return { pairCode, expiresIn: PAIR_MS / 1000, collectionId: this.env.COLLECTION_ID };
  }
  async pair(input) {
    await this.rate('pair', 30);
    if (!identifier(input.deviceId) || typeof input.deviceName !== 'string' || !input.deviceName.trim() || input.deviceName.length > 80 || typeof input.pairCode !== 'string' || !/^[a-f0-9]{64}$/.test(input.pairCode)) fail('INVALID_PAIR', '配对码或设备信息无效。', 400);
    const codeKey = 'pair:' + await hash(input.pairCode), token = randomToken(), tokenHash = await hash(token);
    await this.storage.transaction(async tx => {
      const code = await tx.get(codeKey), auth = await tx.get('auth'), existing = await tx.get('device:' + input.deviceId);
      if (!code || code.expires <= this.clock() || code.owner !== auth?.owner) fail('INVALID_PAIR', '配对码已使用或过期。', 403);
      if (existing && !existing.revoked) fail('DEVICE_EXISTS', '该设备已配对，请先撤销旧连接。', 409);
      await tx.delete(codeKey);
      await tx.put('device:' + input.deviceId, { deviceId: input.deviceId, deviceName: input.deviceName, tokenHash, owner: auth.owner, revoked: false, created: this.clock() });
      await tx.put('token:' + tokenHash, { deviceId: input.deviceId });
    });
    return { token, collectionId: this.env.COLLECTION_ID };
  }
  async revoke(deviceId) {
    if (!identifier(deviceId)) fail('INVALID_DEVICE', '设备标识无效。', 400);
    await this.storage.transaction(async tx => {
      const device = await tx.get('device:' + deviceId); if (!device) return;
      await tx.put('device:' + deviceId, { ...device, revoked: true }); await tx.delete('token:' + device.tokenHash);
    });
    return { revoked: true };
  }
  entryKey(entry) { return 'entry:' + entry.deviceId + ':' + entry.id; }
  title(date) { return `${date} 每日便签`; }
  async writeIntent(lease, operation) { await this.commit(lease, async tx => { if (await tx.get('operation')) fail('RECOVERY_REQUIRED', '有未确认的飞书操作。', 409); await tx.put('operation', { ...operation, startedAt: this.clock(), clientToken: uuid() }); }); return this.storage.get('operation'); }
  async send(lease, task) {
    try { return await task(); }
    catch (error) {
      // A documented rejection is different from a lost response. Only definite
      // precondition/auth/rate errors may release the intent for an ordinary retry.
      if (['FEISHU_REJECTED', 'AUTH_REQUIRED', 'UPSTREAM_LIMIT'].includes(error.code)) await this.commit(lease, tx => tx.delete('operation'));
      throw error;
    }
  }
  async day(date, token, lease) {
    let day = await this.storage.get('day:' + date);
    if (!day) {
      const config = await this.config(), title = this.title(date);
      // A prior import or manually restored service can already contain this day.
      const candidates = (await this.feishu.files(token, config.folderToken)).filter(x => x.type === 'docx' && x.name === title);
      // A matching human-readable title is not proof of collection ownership.
      if (candidates.length) fail('AMBIGUOUS_DOCUMENT', '文件夹中已有同名便签，请管理员核对并绑定文档。', 409);
      {
        await this.writeIntent(lease, { kind: 'create-document', date, title });
        const document = await this.send(lease, () => this.feishu.createDocument(token, title, config.folderToken));
        day = { date, documentId: document.document_id, documentUrl: config.documentOrigin + '/docx/' + encodeURIComponent(document.document_id), workId: null, personalId: null };
        await this.commit(lease, async tx => { await tx.put('day:' + date, day); await tx.delete('operation'); });
      }
    }
    // One paragraph per section, identified by a stable marker, never replaced.
    for (const section of ['work', 'personal']) {
      if (!day[section + 'Id']) {
        const marker = section === 'work' ? '工作事项' : '个人随记';
        const blocks = await this.feishu.blocks(token, day.documentId), found = blocks.filter(x => x.block_type === 4 && blockText(x) === marker);
        if (found.length > 1) fail('AMBIGUOUS_SECTION', '发现重复分区，请管理员确认。', 409);
        if (found.length === 1) { day[section + 'Id'] = found[0].block_id; await this.commit(lease, tx => tx.put('day:' + date, day)); }
        else {
          const block = textBlock(marker, 'heading');
          const operation = await this.writeIntent(lease, { kind: 'section', date, documentId: day.documentId, section, marker, block });
          const added = await this.send(lease, () => this.feishu.append(token, day.documentId, block, -1, operation.clientToken));
          day[section + 'Id'] = added.block_id;
          await this.commit(lease, async tx => { await tx.put('day:' + date, day); await tx.delete('operation'); });
        }
      }
    }
    const readingNote = '阅读说明：各分区靠前的内容优先显示最新修订；斜体辅助行是更新时间、设备与同步校验码。历史版本保留，服务不会覆盖飞书中手动修改的内容。';
    if (!day.readingNoteId) {
      const blocks = await this.feishu.blocks(token, day.documentId), found = blocks.filter(x => x.block_type === 2 && blockText(x) === readingNote);
      if (found.length > 1) fail('AMBIGUOUS_LAYOUT', '发现重复的阅读说明，请管理员确认。', 409);
      if (found.length === 1) { day.readingNoteId = found[0].block_id; await this.commit(lease, tx => tx.put('day:' + date, day)); }
      else {
        const block = textBlock(readingNote);
        const operation = await this.writeIntent(lease, { kind: 'section', date, documentId: day.documentId, section: 'readingNote', marker: readingNote, block });
        const added = await this.send(lease, () => this.feishu.append(token, day.documentId, block, 0, operation.clientToken));
        day.readingNoteId = added.block_id;
        await this.commit(lease, async tx => { await tx.put('day:' + date, day); await tx.delete('operation'); });
      }
    }
    return day;
  }
  documentUrl(id) { return 'https://www.feishu.cn/docx/' + encodeURIComponent(id); }
  fileUrl(file, config) { try { const url = new URL(file.url); if (url.protocol === 'https:' && /^(?:[a-z0-9-]+\.)?feishu\.cn$/.test(url.hostname)) return url.href; } catch {} return config.documentOrigin + '/docx/' + encodeURIComponent(file.token); }
  ack(record) { return { status: 'synced', collectionId: this.env.COLLECTION_ID, revision: record.entry.revision, documentId: record.documentId, documentUrl: record.documentUrl || this.documentUrl(record.documentId), blockId: record.blockId }; }
  async finishNote(operation, block, lease) {
    const record = { entry: operation.entry, entryHash: operation.entryHash, documentId: operation.documentId, documentUrl: operation.documentUrl, blockId: block.block_id, baseline: blockFingerprint(block) };
    await this.commit(lease, async tx => { await tx.put(this.entryKey(operation.entry), record); await tx.delete('operation'); });
    return record;
  }
  async recover(lease) {
    const operation = await this.storage.get('operation'); if (!operation) return;
    const token = await this.access(lease), config = await this.config();
    if (operation.kind === 'create-document') {
      // Create-document has no documented client_token. Do not infer identity from
      // its title, even if one candidate exists. An administrator must bind it.
      await this.feishu.files(token, config.folderToken);
      fail('REMOTE_RESULT_UNKNOWN', '新建文档结果未确认，请在管理页核对文件夹后绑定文档或明确重试。', 409, { status: 'pending', date: operation.date });
    }
    const blocks = await this.feishu.blocks(token, operation.documentId), found = blocks.filter(x => operation.kind === 'section' ? x.block_type === operation.block?.block_type && blockText(x) === operation.marker : blockText(x).includes(operation.marker));
    if (found.length !== 1) fail('REMOTE_RESULT_UNKNOWN', '写入结果未确认，请在管理页核对飞书原文后处理。', 409, { status: 'pending', date: operation.date });
    if (operation.kind === 'section') {
      const day = await this.storage.get('day:' + operation.date); day[operation.section + 'Id'] = found[0].block_id;
      await this.commit(lease, async tx => { await tx.put('day:' + operation.date, day); await tx.delete('operation'); });
    } else {
      // A marker alone does not prove the body is unchanged. Preserve mobile edits.
      const block = await this.feishu.getBlock(token, operation.documentId, found[0].block_id);
      if (blockText(block) !== blockText(operation.block) || Boolean(block.todo?.style?.done) !== Boolean(operation.block.todo?.style?.done)) fail('REMOTE_CHANGED', '飞书原文已修改，请在管理页确认后继续。', 409, { status: 'conflict', remoteText: blockText(block) });
      await this.finishNote(operation, block, lease);
    }
  }
  async sync(input, device) {
    const entry = normalizeEntry(input, device.deviceId), entryHash = await hash(stable(entry));
    await this.rate('device:' + device.deviceId);
    return this.locked(async lease => {
      const fresh = await this.storage.get('device:' + device.deviceId);
      if (!fresh || fresh.revoked || fresh.tokenHash !== device.tokenHash) fail('UNAUTHORIZED', '设备已被撤销。', 401);
      const key = this.entryKey(entry), old = await this.storage.get(key);
      if (old && (old.entry.date !== entry.date || old.entry.section !== entry.section)) fail('ENTRY_IMMUTABLE', '既有便签不能改换日期或分区。', 409);
      if (old && old.entry.revision > entry.revision) fail('STALE_REVISION', '服务端已有更新的便签修订。', 409, { revision: old.entry.revision });
      if (old && old.entry.revision === entry.revision) {
        if (old.entryHash !== entryHash) fail('REVISION_CONFLICT', '同一修订号的内容不一致。', 409);
        return this.ack(old);
      }
      const token = await this.access(lease);
      if (old) {
        const remote = await this.feishu.getBlock(token, old.documentId, old.blockId);
        if (!remote) fail('REMOTE_BLOCK_MISSING', '飞书原记录已被删除，已暂停该记录；本地内容仍保留。', 409, { status: 'conflict' });
        if (blockFingerprint(remote) !== old.baseline) fail('REMOTE_CHANGED', '飞书中的便签已被修改，已保留两端内容。', 409, { status: 'conflict', remoteText: blockText(remote), documentUrl: old.documentUrl || this.documentUrl(old.documentId), collectionId: this.env.COLLECTION_ID });
      }
      const day = await this.day(entry.date, token, lease), blocks = await this.feishu.blocks(token, day.documentId);
      const root = blocks.find(x => x.block_id === day.documentId);
      if (!root || !Array.isArray(root.children) || !root.children.includes(day.workId) || !root.children.includes(day.personalId)) fail('REMOTE_CHANGED', '飞书分区已移动或删除，已暂停自动写入。', 409, { status: 'conflict' });
      const marker = '校验码 ' + (await hash(this.env.COLLECTION_ID + ':' + entry.deviceId + ':' + entry.id + ':' + entry.revision)).slice(0, 12);
      const prefix = entry.deleted ? '【已删除 · 修订 ' + entry.revision + '】' : old ? '【最新修订 ' + entry.revision + ' · 旧版本保留】' : '';
      // The owning device archives by its configured timezone; never reinterpret
      // the entry date in a different server timezone.
      const state = entry.deleted || entry.type !== 'task' ? '' : entry.carriedTo.length ? '【已转入】' : entry.archivedAtDate && !entry.done ? '【已过期】' : '';
      const time = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(entry.updatedAt));
      const metadata = `${time} · ${device.deviceName} · `;
      const systemStyle = { text_color: FEISHU_TEXT_COLOR.system };
      const authoredStyle = { text_color: FEISHU_TEXT_COLOR.user };
      const runs = [];
      if (prefix) runs.push({ content: prefix, style: systemStyle });
      if (state) runs.push({ content: state, style: systemStyle });
      runs.push({ content: entry.text, style: authoredStyle });
      if (entry.carriedTo.length) runs.push({ content: '\n已顺延至：' + entry.carriedTo.join('、'), style: systemStyle });
      if (entry.source) runs.push({ content: '\n顺延自：' + entry.source.date, style: systemStyle });
      const block = addSyncMetadata(textBlockFromRuns(runs, entry.deleted ? 'text' : entry.type, entry.done), metadata, marker);
      const operation = await this.writeIntent(lease, { kind: 'note', date: entry.date, documentId: day.documentId, documentUrl: day.documentUrl, marker, block, entry, entryHash });
      // Insert each new/current revision immediately after its category heading.
      // Previous blocks remain below it as an append-only audit trail.
      const sectionId = entry.section === 'work' ? day.workId : day.personalId;
      const index = root.children.indexOf(sectionId) + 1;
      const added = await this.send(lease, () => this.feishu.append(token, day.documentId, block, index, operation.clientToken));
      const actual = await this.feishu.getBlock(token, day.documentId, added.block_id);
      if (blockText(actual) !== blockText(block) || Boolean(actual.todo?.style?.done) !== Boolean(block.todo?.style?.done)) fail('REMOTE_CHANGED', '飞书内容在写入后发生修改，请核对原文。', 409, { status: 'conflict' });
      return this.ack(await this.finishNote(operation, actual, lease));
    });
  }
  async daily(date) { if (!validDate(date)) fail('INVALID_DATE', '日期无效。', 400); const day = await this.storage.get('day:' + date); return { collectionId: this.env.COLLECTION_ID, documentUrl: day ? day.documentUrl || this.documentUrl(day.documentId) : null }; }
  async status() {
    const config = await this.storage.get('config'), auth = await this.storage.get('auth'), operation = await this.storage.get('operation');
    const devices = [...(await this.storage.list({ prefix: 'device:' })).values()].map(d => ({ deviceId: d.deviceId, deviceName: d.deviceName, revoked: d.revoked, created: d.created }));
    return { collectionId: this.env.COLLECTION_ID, configured: Boolean(config), folderToken: config?.folderToken, folderUrl: config?.folderUrl, publicUrl: config?.publicUrl, origins: config?.origins || [], connected: auth?.status === 'ready', authorizationState: auth?.status || 'missing', devices, operation: operation ? { kind: operation.kind, date: operation.date, startedAt: operation.startedAt, entryId: operation.entry?.id, deviceId: operation.entry?.deviceId } : null };
  }
  async resolve(input) {
    return this.locked(async lease => {
      const operation = await this.storage.get('operation'), token = await this.access(lease), config = await this.config();
      if (input.action === 'bind-document') {
        if (!validDate(input.date) || !identifier(input.documentId)) fail('INVALID_RESOLUTION', '请填写日期和文档标识。', 400);
        if (await this.storage.get('day:' + input.date)) fail('DAY_ALREADY_BOUND', '该日期已有文档，不可重新绑定。', 409);
        if (operation && (operation.kind !== 'create-document' || operation.date !== input.date)) fail('UNRELATED_OPERATION', '请先处理当前未确认操作。', 409);
        const listed = (await this.feishu.files(token, config.folderToken)).some(f => f.type === 'docx' && f.token === input.documentId);
        if (!listed) fail('WRONG_FOLDER', '文档不在当前授权文件夹内。', 403);
        await this.feishu.document(token, input.documentId);
        const file = (await this.feishu.files(token, config.folderToken)).find(f => f.type === 'docx' && f.token === input.documentId);
        await this.commit(lease, async tx => { await tx.put('day:' + input.date, { date: input.date, documentId: input.documentId, documentUrl: this.fileUrl(file, config), workId: null, personalId: null }); if (operation) await tx.delete('operation'); });
      } else if (input.action === 'retry-unknown' && input.confirmNoRemoteResult === true) {
        if (!operation) fail('NO_PENDING_OPERATION', '没有待确认操作。', 409);
        // Check again before the explicitly authorized retry. Never remove or change cloud content.
        const matches = operation.kind === 'create-document' ? (await this.feishu.files(token, config.folderToken)).filter(f => f.type === 'docx' && f.name === operation.title) : (await this.feishu.blocks(token, operation.documentId)).filter(b => blockText(b).includes(operation.marker));
        if (matches.length) fail('REMOTE_RESULT_EXISTS', '飞书已存在该结果，请重试普通同步进行恢复或绑定已有文档。', 409);
        await this.commit(lease, async tx => { await tx.put('last-resolution', { action: input.action, at: this.clock(), kind: operation.kind, date: operation.date }); await tx.delete('operation'); });
      } else if (input.action === 'allow-append' && input.confirmPreserveRemote === true) {
        if (!identifier(input.deviceId) || !identifier(input.entryId)) fail('INVALID_RESOLUTION', '便签标识无效。', 400);
        if (operation) fail('UNRESOLVED_OPERATION', '请先恢复未确认操作。', 409);
        const key = 'entry:' + input.deviceId + ':' + input.entryId, record = await this.storage.get(key);
        if (!record) fail('ENTRY_NOT_FOUND', '没有对应的已同步记录。', 404);
        const remote = await this.feishu.getBlock(token, record.documentId, record.blockId);
        if (!remote) fail('REMOTE_BLOCK_MISSING', '飞书原块已不存在，请人工处理。', 409);
        record.baseline = blockFingerprint(remote);
        await this.commit(lease, tx => tx.put(key, record));
      } else fail('INVALID_RESOLUTION', '无效的人工处理选项。', 400);
      return { resolved: true };
    }, { reconcile: false });
  }
}
