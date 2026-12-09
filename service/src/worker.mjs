import { Coordinator } from './coordinator.mjs';
import { Feishu } from './feishu.mjs';
import { ServiceError, fail, validDate } from './shared.mjs';
import { adminHtml } from './admin.mjs';

const securityHeaders = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()' };
function json(value, status = 200, headers = {}) { return new Response(JSON.stringify(value), { status, headers: { ...securityHeaders, 'Content-Type': 'application/json; charset=utf-8', ...headers } }); }
async function readJson(request) {
  if (!request.headers.get('Content-Type')?.startsWith('application/json')) fail('INVALID_CONTENT_TYPE', '需要 JSON 请求。', 415);
  if (Number(request.headers.get('Content-Length')) > 131072) fail('PAYLOAD_TOO_LARGE', '请求内容过大。', 413);
  const reader = request.body?.getReader(); if (!reader) return {};
  const chunks = []; let total = 0;
  while (true) { const { done, value } = await reader.read(); if (done) break; total += value.byteLength; if (total > 131072) { await reader.cancel(); fail('PAYLOAD_TOO_LARGE', '请求内容过大。', 413); } chunks.push(value); }
  const bytes = new Uint8Array(total); let at = 0; for (const part of chunks) { bytes.set(part, at); at += part.length; }
  try { const value = JSON.parse(new TextDecoder().decode(bytes)); if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error(); return value; } catch { fail('INVALID_JSON', 'JSON 请求无效。', 400); }
}
export async function handle(request, core) {
  const url = new URL(request.url), path = url.pathname; let cors = {};
  try {
    if (path === '/health' && request.method === 'GET') return json({ version: '1.0.0' });
    if ((path === '/' || path === '/admin') && request.method === 'GET') return new Response(adminHtml, { headers: { ...securityHeaders, 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'" } });
    const origin = request.headers.get('Origin');
    if (origin) {
      const config = await core.storage.get('config');
      if (origin !== url.origin && !config?.origins.includes(origin)) fail('ORIGIN_DENIED', '该扩展来源未在服务设置中允许。', 403);
      cors = { 'Access-Control-Allow-Origin': origin, Vary: 'Origin', 'Access-Control-Allow-Methods': 'GET,POST,DELETE,OPTIONS', 'Access-Control-Allow-Headers': 'Authorization,Content-Type', 'Access-Control-Max-Age': '600' };
    }
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...securityHeaders, ...cors } });
    if (path === '/oauth/callback' && request.method === 'GET') {
      const config = await core.config(); if (url.origin !== config.publicUrl) fail('INVALID_CALLBACK', '授权回调地址不匹配。', 400);
      await core.finishOAuth(url.searchParams.get('code'), url.searchParams.get('state'));
      return new Response('<!doctype html><meta charset="utf-8"><title>已连接</title><p>飞书已连接。可以关闭本页，回到管理页为电脑生成一次性配对码。</p>', { headers: { ...securityHeaders, 'Content-Type': 'text/html; charset=utf-8' } });
    }
    if (path.startsWith('/admin/')) {
      await core.requireAdmin(request); await core.rate('admin', 120);
      if (path === '/admin/status' && request.method === 'GET') return json(await core.status(), 200, cors);
      if (path === '/admin/network-check' && request.method === 'GET') return json(await core.feishu.networkDiagnostics(), 200, cors);
      if (request.method !== 'POST') fail('METHOD_NOT_ALLOWED', '请求方法不支持。', 405);
      const input = await readJson(request);
      if (path === '/admin/config') return json(await core.configure(input), 200, cors);
      if (path === '/admin/oauth') return json(await core.startOAuth(), 200, cors);
      if (path === '/admin/pair') return json(await core.newPair(), 200, cors);
      if (path === '/admin/revoke') return json(await core.revoke(input.deviceId), 200, cors);
      if (path === '/admin/resolve') return json(await core.resolve(input), 200, cors);
      fail('NOT_FOUND', '接口不存在。', 404);
    }
    if (path === '/pair' && request.method === 'POST') return json(await core.pair(await readJson(request)), 200, cors);
    const device = await core.device(request);
    if (path === '/sync' && request.method === 'POST') { const body = await readJson(request); if (Object.keys(body).some(k => k !== 'entry')) fail('INVALID_PAYLOAD', '同步接口仅接收一条便签。', 400); return json(await core.sync(body.entry, device), 200, cors); }
    if (path === '/daily' && request.method === 'GET') return json(await core.daily(url.searchParams.get('date')), 200, cors);
    if (path === '/device' && request.method === 'DELETE') return json(await core.revoke(device.deviceId), 200, cors);
    fail('NOT_FOUND', '接口不存在。', 404);
  } catch (error) {
    if (error instanceof ServiceError) return json({ error: error.message, code: error.code, ...error.details }, error.status, { ...cors, ...(error.details.retryAfter ? { 'Retry-After': String(error.details.retryAfter) } : {}) });
    // Never expose request bodies, Feishu tokens, credentials, internal stack traces or upstream errors.
    return json({ error: '服务暂时不可用，请稍后重试。', code: 'INTERNAL_ERROR' }, 503, cors);
  }
}
export class NotesCoordinator {
  constructor(ctx, env) { this.core = new Coordinator(ctx.storage, env, new Feishu(env)); }
  fetch(request) { return handle(request, this.core); }
}
export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/health' && request.method === 'GET') return json({ version: '1.0.0' });
    if (!env.COLLECTION_ID || env.COLLECTION_ID.startsWith('replace-') || !env.NOTES) return json({ error: '请完成服务部署配置。', code: 'NOT_CONFIGURED' }, 503);
    // Stable deployment-controlled identity; client headers/body can never select another collection.
    return env.NOTES.get(env.NOTES.idFromName(env.COLLECTION_ID)).fetch(request);
  }
};
