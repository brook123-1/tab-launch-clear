import { fail, ServiceError } from './shared.mjs';

// Only this fixed official API host is contacted. Client-supplied URLs are never fetched.
const API = 'https://open.feishu.cn/open-apis';
function requestStage(path) {
  if (path.startsWith('/authen/v2/oauth/token')) return 'oauth_token_exchange';
  if (path.startsWith('/authen/v1/user_info')) return 'oauth_user_info';
  if (path.startsWith('/drive/v1/files')) return 'oauth_folder_access_check';
  return 'feishu_api';
}
function transportDiagnostics(error) {
  const items = [], seen = new Set();
  let current = error;
  while (current && items.length < 4 && !seen.has(current)) {
    seen.add(current);
    const item = {};
    if (typeof current.name === 'string') item.name = current.name.slice(0, 40);
    if (typeof current.code === 'string' && /^[A-Z0-9_]{1,40}$/.test(current.code)) item.code = current.code;
    if (typeof current.message === 'string') {
      const message = current.message.toLowerCase();
      if (/dns|getaddrinfo|name not resolved|name resolution/.test(message)) item.kind = 'dns';
      else if (/tls|ssl|certificate/.test(message)) item.kind = 'tls';
      else if (/timeout|timed out/.test(message)) item.kind = 'timeout';
      else if (/connect|socket|network|fetch failed/.test(message)) item.kind = 'connection';
    }
    items.push(item);
    current = current.cause;
  }
  return items;
}
export class Feishu {
  constructor(env, fetcher = globalThis.fetch.bind(globalThis)) { this.env = env; this.fetcher = fetcher; }
  async networkDiagnostics() {
    const probe = async (target, url) => {
      const started = Date.now();
      try {
        const response = await this.fetcher(url, { method: 'GET', signal: AbortSignal.timeout(8000) });
        return { target, reachable: true, httpStatus: response.status, elapsedMs: Date.now() - started };
      } catch (error) {
        return { target, reachable: false, elapsedMs: Date.now() - started, transport: transportDiagnostics(error) };
      }
    };
    return { probes: await Promise.all([
      probe('feishu_open_api', 'https://open.feishu.cn/open-apis/authen/v1/user_info'),
      probe('public_https_control', 'https://example.com/'),
    ]) };
  }
  async request(path, { token, method = 'GET', body, oauth = false } = {}) {
    const stage = requestStage(path);
    let response;
    try {
      response = await this.fetcher(API + path, { method, headers: { 'Content-Type': 'application/json; charset=utf-8', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body == null ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(20000) });
    } catch (error) {
      const errorName = typeof error?.name === 'string' ? error.name.slice(0, 40) : 'Error';
      const transport = transportDiagnostics(error);
      console.error('Feishu outbound request failed', { stage, transport });
      fail('UPSTREAM_UNKNOWN', '飞书请求结果暂无法确认，请稍后重试查询。', 503, {
        stage,
        cause: errorName === 'TimeoutError' ? 'timeout' : 'network_error',
        errorName,
        transport,
      });
    }
    let json;
    try { json = await response.json(); } catch { fail('UPSTREAM_UNKNOWN', '飞书响应暂无法确认。', 503, { stage, cause: 'non_json_response' }); }
    if (response.status === 429 || json.code === 99991400) fail('UPSTREAM_LIMIT', '飞书请求频繁，请稍后重试。', 429, { retryAfter: 30 });
    if (response.status >= 500) fail('UPSTREAM_UNKNOWN', '飞书暂时不可用，请稍后查询结果。', 503, { stage, cause: 'upstream_5xx', upstreamStatus: response.status });
    if (!response.ok || (json.code != null && json.code !== 0) || json.error) {
      const denied = response.status === 401 || [99991663, 99991664, 99991665, 99991668, 99991669].includes(json.code);
      throw new ServiceError(denied ? 'AUTH_REQUIRED' : 'FEISHU_REJECTED', denied ? '飞书授权已失效，请重新连接。' : '飞书拒绝操作，请检查应用权限和文件夹访问权限。', denied ? 401 : 403);
    }
    return oauth ? (json.data || json) : (json.data || {});
  }
  oauth(code, redirectUri) { return this.request('/authen/v2/oauth/token', { method: 'POST', oauth: true, body: { grant_type: 'authorization_code', client_id: this.env.FEISHU_APP_ID, client_secret: this.env.FEISHU_APP_SECRET, code, redirect_uri: redirectUri } }); }
  refresh(refreshToken) { return this.request('/authen/v2/oauth/token', { method: 'POST', oauth: true, body: { grant_type: 'refresh_token', client_id: this.env.FEISHU_APP_ID, client_secret: this.env.FEISHU_APP_SECRET, refresh_token: refreshToken } }); }
  user(token) { return this.request('/authen/v1/user_info', { token }); }
  async files(token, folderToken) {
    const files = []; let page = ''; const seen = new Set();
    do {
      const query = new URLSearchParams({ folder_token: folderToken, page_size: '200', ...(page ? { page_token: page } : {}) });
      const data = await this.request('/drive/v1/files?' + query, { token });
      if (!Array.isArray(data.files)) fail('UPSTREAM_SHAPE', '无法确认飞书文件夹列表。', 503);
      files.push(...data.files);
      page = data.has_more ? data.next_page_token : '';
      if ((data.has_more && !page) || seen.has(page) || seen.size > 500) fail('UPSTREAM_SHAPE', '飞书文件夹分页异常。', 503);
      if (page) seen.add(page);
    } while (page);
    return files;
  }
  createDocument(token, title, folderToken) { return this.request('/docx/v1/documents', { token, method: 'POST', body: { title, folder_token: folderToken } }).then(d => { if (!d.document?.document_id) fail('UPSTREAM_UNKNOWN', '无法确认新建文档结果。', 503); return d.document; }); }
  document(token, id) { return this.request('/docx/v1/documents/' + encodeURIComponent(id), { token }).then(d => d.document); }
  async blocks(token, id) {
    const document = await this.document(token, id);
    if (!Number.isInteger(document?.revision_id)) fail('UPSTREAM_SHAPE', '无法读取飞书文档版本。', 503);
    const items = []; let page = ''; const seen = new Set();
    do {
      const query = new URLSearchParams({ page_size: '500', document_revision_id: String(document.revision_id), ...(page ? { page_token: page } : {}) });
      const data = await this.request(`/docx/v1/documents/${encodeURIComponent(id)}/blocks?${query}`, { token });
      if (!Array.isArray(data.items)) fail('UPSTREAM_SHAPE', '无法确认飞书文档内容。', 503);
      items.push(...data.items);
      page = data.has_more ? data.page_token : '';
      if ((data.has_more && !page) || seen.has(page) || seen.size > 500) fail('UPSTREAM_SHAPE', '飞书文档分页异常。', 503);
      if (page) seen.add(page);
    } while (page);
    return items;
  }
  getBlock(token, id, blockId) { return this.request(`/docx/v1/documents/${encodeURIComponent(id)}/blocks/${encodeURIComponent(blockId)}`, { token }).then(d => d.block); }
  append(token, id, block, index, clientToken) {
    const query = new URLSearchParams({ document_revision_id: '-1', client_token: clientToken });
    return this.request(`/docx/v1/documents/${encodeURIComponent(id)}/blocks/${encodeURIComponent(id)}/children?${query}`, { token, method: 'POST', body: { children: [block], index } }).then(d => { if (!d.children?.[0]?.block_id) fail('UPSTREAM_UNKNOWN', '无法确认便签写入结果。', 503); return d.children[0]; });
  }
}
