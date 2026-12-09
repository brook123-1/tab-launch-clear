export class ServiceError extends Error {
  constructor(code, error, status = 409, details = {}) { super(error); Object.assign(this, { code, status, details }); }
}
export function fail(code, message, status = 409, details) { throw new ServiceError(code, message, status, details); }
export const uuid = () => crypto.randomUUID();
export function randomToken() { const bytes = crypto.getRandomValues(new Uint8Array(32)); return Array.from(bytes, x => x.toString(16).padStart(2, '0')).join(''); }
export async function hash(value) { const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)); return Array.from(new Uint8Array(bytes), x => x.toString(16).padStart(2, '0')).join(''); }
export function stable(value) { if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']'; if (value && typeof value === 'object') return '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + stable(value[k])).join(',') + '}'; return JSON.stringify(value); }
export function validDate(value) { return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value + 'T00:00:00Z')) && new Date(value + 'T00:00:00Z').toISOString().slice(0, 10) === value; }
export function identifier(value) { return typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value); }
export function normalizeEntry(input, deviceId) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail('INVALID_ENTRY', '需要便签对象。', 400);
  if (!identifier(input.id) || input.deviceId !== deviceId || !identifier(deviceId)) fail('DEVICE_MISMATCH', '便签必须属于当前已配对设备。', 403);
  if (!validDate(input.date) || !['work', 'personal'].includes(input.section) || !['task', 'text'].includes(input.type)) fail('INVALID_ENTRY', '便签日期或类型无效。', 400);
  if (!Number.isSafeInteger(input.revision) || input.revision < 1 || typeof input.text !== 'string' || input.text.length > 12000 || typeof input.done !== 'boolean' || typeof input.deleted !== 'boolean') fail('INVALID_ENTRY', '便签内容、状态或修订号无效。', 400);
  for (const key of ['createdAt', 'updatedAt']) if (typeof input[key] !== 'string' || input[key].length > 40 || !Number.isFinite(Date.parse(input[key]))) fail('INVALID_ENTRY', '便签时间无效。', 400);
  const carriedTo = input.carriedTo ?? [];
  if (!Array.isArray(carriedTo) || carriedTo.length > 366 || !carriedTo.every(validDate)) fail('INVALID_ENTRY', '顺延日期无效。', 400);
  let source = null;
  if (input.archivedAtDate != null && !validDate(input.archivedAtDate)) fail('INVALID_ENTRY', '归档日期无效。', 400);
  if (input.source != null) {
    if (typeof input.source !== 'object' || !identifier(input.source.id) || !identifier(input.source.deviceId) || !validDate(input.source.date)) fail('INVALID_ENTRY', '顺延来源无效。', 400);
    source = { id: input.source.id, deviceId: input.source.deviceId, date: input.source.date };
  }
  // Deliberately copy only note fields: never persist tabs, URLs, history or client sync metadata.
  return { id: input.id, deviceId, date: input.date, section: input.section, type: input.type, text: input.text, done: input.done, deleted: input.deleted, revision: input.revision, createdAt: input.createdAt, updatedAt: input.updatedAt, carriedTo: [...new Set(carriedTo)].sort(), source, archivedAtDate: input.archivedAtDate ?? null };
}
export function blockText(block) { const content = block.text || block.todo || block.heading2; return (content?.elements || []).map(e => e.text_run?.content ?? '').join(''); }
export function blockFingerprint(block) {
  if (!block) return null;
  const copy = { ...block }; delete copy.block_id; delete copy.parent_id;
  return stable(copy);
}
// Feishu Docx FontColor enum: 1 red, 7 gray.
export const FEISHU_TEXT_COLOR = Object.freeze({ user: 1, system: 7 });

function textRunElements(content, style) {
  const characters = Array.from(content), elements = [];
  for (let at = 0; at < characters.length; at += 1000) {
    const text_run = { content: characters.slice(at, at + 1000).join('') };
    if (style && Object.keys(style).length) text_run.text_element_style = { ...style };
    elements.push({ text_run });
  }
  return elements;
}

export function textBlockFromRuns(runs, kind = 'text', done = false) {
  const field = kind === 'task' ? 'todo' : kind === 'heading' ? 'heading2' : 'text';
  const elements = runs.flatMap(run => textRunElements(run.content, run.style));
  return { block_type: field === 'todo' ? 17 : field === 'heading2' ? 4 : 2, [field]: { elements, style: field === 'todo' ? { done } : {} } };
}

export function textBlock(text, kind = 'text', done = false) {
  return textBlockFromRuns([{ content: text }], kind, done);
}

export function addSyncMetadata(block, details, marker) {
  const content = block.todo || block.text;
  content.elements.push(
    ...textRunElements(`\n${details}`, { text_color: FEISHU_TEXT_COLOR.system, italic: true }),
    ...textRunElements(marker, { text_color: FEISHU_TEXT_COLOR.system, italic: true, inline_code: true }),
  );
  return block;
}
