import { fail, ServiceError } from './shared.mjs';

// Only this fixed official API host is contacted. Client-supplied URLs are never fetched.
const API = 'https://open.feishu.cn/open-apis';
export class Feishu {
  constructor(env, fetcher = fetch) { this.env = env; this.fetcher = fetcher; }
  async request(path, { token, method = 'GET', body, oauth = false } = {}) {
    let response;
    try {
      response = await this.fetcher(API + path, { method, headers: { 'Content-Type': 'application/json; charset=utf-8', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body == null ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(20000) });
    } catch { fail('UPSTREAM_UNKNOWN', '飞书请求结果暂无法确认，请稍后重试查询。', 503); }
    let json;
    try { json = await response.json(); } catch { fail('UPSTREAM_UNKNOWN', '飞书响应暂无法确认。', 503); }
    if (response.status === 429 || json.code === 99991400) fail('UPSTREAM_LIMIT', '飞书请求频繁，请稍后重试。', 429, { retryAfter: 30 });
    if (response.status >= 500) fail('UPSTREAM_UNKNOWN', '飞书暂时不可用，请稍后查询结果。', 503);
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
