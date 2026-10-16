/* Daily notes are independent of browser workspaces. All content commits locally first. */
(() => {
  'use strict';
  const words = {
    notes_title: ['每日便签', 'Daily notes', '毎日のメモ'], notes_entry: ['今日便签', 'Today’s notes', '今日のメモ'],
    notes_subtitle: ['留下一点，接着生活。', 'A little space for your day.', '今日を、少し残す。'],
    notes_today: ['回到今天', 'Today', '今日へ'], notes_history: ['历史', 'History', '履歴'],
    notes_settings: ['设置', 'Settings', '設定'], notes_close: ['收起便签', 'Close notes', 'メモを閉じる'],
    notes_pin: ['固定展开', 'Keep open', '開いたまま'], notes_unpin: ['取消固定', 'Unpin', '固定を解除'],
    notes_work: ['工作事项', 'Work', '仕事'], notes_personal: ['个人随记', 'Personal', '個人'],
    notes_text: ['随记', 'Note', 'メモ'], notes_task: ['待办', 'Task', 'タスク'],
    notes_placeholder_work: ['下一件事，或今天的工作记录…', 'What’s next, or a note about work…', '次の仕事、今日の記録…'],
    notes_placeholder_personal: ['几句话，一个念头，留在这里…', 'A thought, a few words, a little reminder…', '思いつきや、ちょっとした覚え書き…'],
    notes_add: ['记下来', 'Add', '追加'], notes_empty: ['今天，慢慢写。', 'Make a little room for today.', '今日を少しずつ。'],
    notes_readonly: ['历史便签 · 只读', 'History · read only', '履歴 · 閲覧のみ'], notes_edit_history: ['编辑这一天', 'Edit this day', 'この日を編集'],
    notes_finish_edit: ['完成编辑', 'Finish editing', '編集を終了'], notes_carry: ['带入今天', 'Bring to today', '今日へ引き継ぐ'],
    notes_carried: ['已转入 {date}', 'Carried to {date}', '{date} へ引き継ぎ済み'],
    notes_expired: ['已过期 · 留存原日', 'Overdue · kept on its day', '期限切れ · 元の日に保存'],
    notes_done: ['已完成', 'Completed', '完了'], notes_complete: ['标记完成', 'Mark complete', '完了にする'],
    notes_delete: ['删除记录', 'Delete note', 'メモを削除'], notes_deleted: ['记录已移入回收站', 'Moved to trash', 'ゴミ箱に移動しました'],
    notes_undo: ['撤销', 'Undo', '元に戻す'], notes_yesterday: ['昨日未完成 · {count} 项', 'Yesterday’s unfinished · {count}', '昨日の未完了 · {count} 件'],
    notes_carry_selected: ['带入所选', 'Bring selected', '選択項目を引き継ぐ'],
    notes_midnight: ['新的一天开始了，当前内容仍保存在原日期。', 'A new day has begun. Your current page keeps its original date.', '日付が変わりました。このページは元の日付に保存されます。'],
    notes_local_saved: ['已存入浏览器', 'Saved in browser', 'ブラウザに保存済み'], notes_saving: ['正在保存到浏览器…', 'Saving in browser…', 'ブラウザに保存中…'],
    notes_local_error: ['浏览器保存失败 · 请重试', 'Browser save failed · retry', 'ブラウザ保存失敗 · 再試行'],
    notes_retry: ['重试保存', 'Retry save', '保存を再試行'], notes_remote_change: ['这条记录已在另一标签页更新；你的草稿仍保留。', 'Another tab changed this note. Your draft is preserved.', '別タブで更新されました。下書きは保持されています。'],
    notes_save_copy: ['将草稿另存为新记录', 'Save draft as a new note', '下書きを新規メモとして保存'],
    notes_file_unselected: ['文件未选目录', 'Folder not selected', 'フォルダー未選択'], notes_file_permission: ['文件待授权', 'Folder permission needed', 'フォルダーの再許可が必要'],
    notes_file_saved: ['文件已保存', 'Files saved', 'ファイル保存済み'], notes_file_pending: ['文件待保存', 'Files pending', 'ファイル保存待ち'],
    notes_file_conflict: ['文件有外部修改', 'Files changed externally', 'ファイルが外部で変更されました'], notes_file_error: ['文件保存失败', 'File save failed', 'ファイル保存失敗'],
    notes_cloud_disconnected: ['飞书未连接', 'Feishu disconnected', 'Feishu 未接続'], notes_cloud_connected: ['飞书已同步', 'Synced to Feishu', 'Feishu 同期済み'],
    notes_cloud_pending: ['飞书待同步', 'Feishu pending', 'Feishu 同期待ち'], notes_cloud_conflict: ['云端内容有修改', 'Cloud content changed', 'クラウドの内容が変更されました'],
    notes_cloud_auth: ['飞书需重新连接', 'Reconnect Feishu', 'Feishu の再接続が必要'], notes_cloud_error: ['飞书同步失败', 'Feishu sync failed', 'Feishu 同期失敗'], notes_cloud_paused: ['飞书自动同步已暂停', 'Feishu auto-sync paused', 'Feishu 自動同期停止中'],
    notes_sync_now: ['立即同步', 'Sync now', '今すぐ同期'], notes_open_cloud: ['打开当天飞书文档', 'Open this day in Feishu', 'この日の Feishu 文書を開く'],
    notes_no_cloud: ['当天还没有飞书文档；有实际内容并同步后才会创建。', 'No document for this day yet. Sync actual notes to create one.', 'この日の文書はまだありません。内容を同期すると作成されます。'],
    notes_search: ['搜索本机便签正文…', 'Search this device’s notes…', 'この端末のメモを検索…'], notes_open_date: ['查看日期', 'Open date', '日付を開く'],
    notes_search_results: ['查找结果', 'Search results', '検索結果'], notes_no_results: ['没有找到记录。', 'No notes found.', 'メモがありません。'],
    notes_results_limited: ['显示最近 150 条，请输入关键词或按日期查找更早记录。', 'Showing the latest 150 notes. Search or choose a date to find older notes.', '最新 150 件を表示。古いメモは検索語か日付で絞り込んでください。'],
    notes_device_name: ['设备名称', 'Device name', '端末名'], notes_default_section: ['默认分区', 'Default section', '既定の分類'],
    notes_timezone: ['日期时区', 'Day timezone', '日付のタイムゾーン'], notes_save_settings: ['保存设置', 'Save settings', '設定を保存'], notes_settings_saved: ['设置已保存', 'Settings saved', '設定を保存しました'],
    notes_files: ['本地文件', 'Local files', 'ローカルファイル'], notes_choose_folder: ['选择本地保存文件夹', 'Choose a save folder', '保存フォルダーを選択'],
    notes_change_folder: ['更换文件夹', 'Change folder', 'フォルダーを変更'], notes_reauthorize: ['重新授权', 'Grant access again', '再許可'], notes_save_files: ['补齐本机文件', 'Save all device files', 'この端末のファイルを保存'],
    notes_folder_help: ['所选目录内生成 Tab-out-Notes/<设备 ID>/年/月/日期.md 和 .json。更换目录会补齐本机所有日期，旧目录文件保留。', 'Creates Tab-out-Notes/<device ID>/year/month/date.md and .json. Changing folders fills all local dates; old files stay.', '選択先に Tab-out-Notes/<端末 ID>/年/月/日付.md と .json を保存。変更後は全日分を保存し、旧ファイルは保持します。'],
    notes_boundary: ['本机文件只保存本机记录；飞书汇总已连接电脑的内容。本机文件不等于完整云端备份。', 'Local files contain this device’s notes. Feishu combines connected devices; local files are not a complete cloud backup.', 'ローカルにはこの端末のメモのみ保存。Feishu は接続端末を集約します。完全なクラウドバックアップではありません。'],
    notes_manual_export: ['下载当天 Markdown', 'Download day as Markdown', 'この日を Markdown で保存'],
    notes_cloud: ['飞书按日汇总', 'Feishu daily summary', 'Feishu 日別まとめ'], notes_service_url: ['同步服务 HTTPS 地址', 'Sync service HTTPS URL', '同期サービス HTTPS URL'],
    notes_pair_code: ['一次性配对码', 'One-time pairing code', 'ワンタイムペアリングコード'], notes_connect: ['连接服务', 'Connect service', 'サービスに接続'],
    notes_disconnect: ['断开连接', 'Disconnect', '接続を解除'], notes_auto_sync: ['自动同步', 'Automatic sync', '自動同期'],
    notes_sync_scope: ['启用后会发送本机每日便签中尚未同步的所有日期记录，不含标签页、历史或快捷入口。请让两台电脑连接同一个服务和日记集合。', 'Enabling sends pending daily notes across this device’s dates, never tabs, browsing history or shortcuts. Connect both devices to the same service and collection.', '有効にすると、この端末の未同期メモを全日分送信します。タブ・履歴・ショートカットは対象外。両端末を同じサービス・コレクションに接続してください。'],
    notes_pair_help: ['先部署并授权可选同步服务，再填写地址与配对码。扩展不接收 App Secret；未配置服务时本地照常使用。', 'Deploy and authorize the optional sync service, then enter its URL and pairing code. App Secrets do not belong in the extension. Local notes work without a service.', '任意の同期サービスを配置・認可後、URL とコードを入力。拡張機能に App Secret を保存しません。未接続でもローカル機能は利用できます。'],
    notes_backup: ['备份与恢复', 'Backup & restore', 'バックアップと復元'], notes_export_backup: ['导出便签备份', 'Export notes backup', 'メモをバックアップ'], notes_import_backup: ['导入备份', 'Import backup', 'バックアップを読込'],
    notes_import_archive: ['归档查看（推荐）', 'Archive for reading (recommended)', '閲覧用アーカイブ（推奨）'], notes_import_adopt: ['接管旧设备记录', 'Take over an old device', '旧端末の記録を引き継ぐ'],
    notes_import_help: ['归档导入保留原记录，只读查看，不替旧电脑上传。接管用于设备替换：保留原记录身份和同步关系，只能在旧设备已停用时使用。', 'Archive preserves imported records for reading without uploading for another device. Takeover preserves ownership and sync links for a replacement device only.', 'アーカイブは元記録を閲覧用に保存し、他端末の代わりに送信しません。引継ぎは交換端末専用で、記録と同期関係を保持します。'],
    notes_retired: ['我确认原设备已停用，不会再从原设备编辑或同步这些便签', 'The old device is retired and will no longer edit or sync these notes', '旧端末では今後このメモを編集・同期しないことを確認しました'],
    notes_imported: ['备份已导入。外来归档可在历史中查看。', 'Backup imported. Read imported archives in history.', '読込完了。外部アーカイブは履歴で閲覧できます。'],
    notes_foreign: ['包含导入归档（只读）', 'Include imported archives (read only)', '外部アーカイブを含む（閲覧のみ）'],
    notes_archived_device: ['导入归档 · 只读', 'Imported archive · read only', '外部アーカイブ · 閲覧のみ'],
    notes_error: ['操作未完成：{message}', 'Could not complete: {message}', '操作できませんでした：{message}'],
    notes_loading: ['正在打开便签…', 'Opening notes…', 'メモを開いています…'], notes_import_size: ['请选择小于 10 MB 的 JSON 备份。', 'Choose a JSON backup smaller than 10 MB.', '10 MB 未満の JSON バックアップを選択してください。'],
    notes_file_unsupported: ['浏览器不支持自动目录保存 · 可手动导出', 'Automatic folder saving unavailable · export manually', 'フォルダー自動保存は未対応 · 手動保存できます'],
    notes_local_conflict: ['草稿已保留 · 请另存冲突记录', 'Draft preserved · save conflicting note separately', '下書き保持中 · 競合メモを別に保存してください'],
    notes_need_retired: ['请先确认原设备已停用，再接管记录。', 'Confirm that the old device is retired before takeover.', '引継ぎ前に旧端末の利用停止を確認してください。'],
    notes_type: ['记录类型', 'Note type', 'メモの種類'], notes_body: ['记录正文', 'Note text', 'メモの本文']
  };
  if (typeof UI_TEXT !== 'undefined') {
    for (const [key, values] of Object.entries(words)) for (const [i, lang] of ['zh', 'en', 'ja'].entries()) UI_TEXT[lang][key] = values[i];
  }
  const tr = (key, values = {}) => typeof t === 'function' ? t(key, values) : (words[key]?.[0] || key).replace(/\{(\w+)\}/g, (_, k) => String(values[k] ?? ''));
  const el = (tag, cls, text) => { const node = document.createElement(tag); if (cls) node.className = cls; if (text !== undefined) node.textContent = text; return node; };
  const translated = (tag, cls, key) => { const node = el(tag, cls, tr(key)); node.dataset.notesI18n = key; return node; };
  function button(key, cls = 'notes-button', action) {
    const node = translated('button', cls, key); node.type = 'button';
    if (action) node.addEventListener('click', () => { try { Promise.resolve(action()).catch(showError); } catch (error) { showError(error); } });
    return node;
  }
  let root, panel, entry, content, footer, notice, settingsView, historyView, heading, dateInput, todayButton, pinButton, editButton, midnight;
  let settings = {}, device = {}, date = '', currentToday = '', pageMode = 'day', historyEditing = false, dayStartedToday = true, opened = false, importForeign = false;
  let sections = {}, rowStates = new Map(), renderSerial = 0, statusSerial = 0, refreshTimer, latestDeleted = null, statusError = '', localError = '', saveBusy = 0;
  const store = () => globalThis.NotesStore;
  const today = () => globalThis.NotesCore.today(settings.timeZone || 'Asia/Shanghai');
  const owns = note => note.deviceId === device.id || note.deviceId === device.deviceId;
  function showError(error) { statusError = tr('notes_error', { message: error?.message || String(error) }); if (notice) { notice.textContent = statusError; notice.hidden = false; } updateStatus(); }
  function inform(message, action) {
    statusError = ''; notice.replaceChildren(el('span', '', message));
    if (action) notice.append(action); notice.hidden = false;
  }
  function refreshTranslations() {
    root.querySelectorAll('[data-notes-i18n]').forEach(node => { node.textContent = tr(node.dataset.notesI18n); });
    root.querySelectorAll('[data-notes-placeholder]').forEach(node => { node.placeholder = tr(node.dataset.notesPlaceholder); });
    entry.setAttribute('aria-label', tr('notes_entry')); panel.setAttribute('aria-label', tr('notes_title'));
    updateHeader(); scheduleRefresh(); updateStatus();
  }
  async function init() {
    if (!store() || !globalThis.NotesCore || !globalThis.indexedDB) return;
    date = currentToday = today(); build();
    const initial = await store().init(); settings = initial.settings || await store().getSettings(); device = initial.device || await store().getDevice();
    date = currentToday = today(); await store().rollover?.(currentToday);
    store().subscribe(event => { if (event?.kind === 'settings' || event?.kind === 'device' || event?.kind === 'restore') Promise.all([store().getSettings(), store().getDevice()]).then(([nextSettings, nextDevice]) => { settings = nextSettings; device = nextDevice; updateHeader(); }).catch(showError); scheduleRefresh(); updateStatus(); });
    document.addEventListener('notes:status', updateStatus);
    new MutationObserver(refreshTranslations).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) checkDay(); });
    window.addEventListener('focus', checkDay); setInterval(checkDay, 30000);
    Promise.resolve(globalThis.NotesFiles?.start()).catch(showError); Promise.resolve(globalThis.NotesSync?.start()).catch(showError);
    await renderDay(); refreshTranslations(); setOpen(Boolean(settings.pinned), false);
  }
  function build() {
    root = el('div', 'notes-root'); root.id = 'notesRoot';
    entry = button('notes_entry', 'notes-entry', () => setOpen(true)); entry.id = 'notesToggle'; entry.setAttribute('aria-controls', 'notesPanel'); entry.setAttribute('aria-expanded', 'false');
    panel = el('aside', 'notes-panel'); panel.id = 'notesPanel'; panel.hidden = true; panel.setAttribute('aria-label', tr('notes_title'));
    const header = el('div', 'notes-header'); const titleLine = el('div', 'notes-title-line');
    titleLine.append(translated('span', 'notes-kicker', 'notes_title'));
    pinButton = button('notes_pin', 'notes-icon-button notes-pin', async () => { settings = await store().updateSettings({ pinned: !settings.pinned }); updateHeader(); }); pinButton.setAttribute('aria-pressed', 'false');
    const close = button('notes_close', 'notes-icon-button notes-collapse', () => setOpen(false)); titleLine.append(pinButton, close);
    heading = el('h2', 'notes-date'); const sub = translated('p', 'notes-subtitle', 'notes_subtitle');
    const nav = el('nav', 'notes-nav'); nav.setAttribute('aria-label', tr('notes_title'));
    todayButton = button('notes_today', 'notes-button', () => openDay(today()));
    nav.append(todayButton, button('notes_history', 'notes-button', showHistory), button('notes_settings', 'notes-button', showSettings));
    header.append(titleLine, heading, sub, nav);
    midnight = el('div', 'notes-midnight'); midnight.hidden = true;
    midnight.append(translated('span', '', 'notes_midnight'), button('notes_today', 'notes-button', () => openDay(today())));
    notice = el('div', 'notes-notice'); notice.hidden = true; notice.setAttribute('role', 'status');
    content = el('div', 'notes-content'); content.id = 'notesContent';
    footer = el('footer', 'notes-footer'); footer.setAttribute('aria-live', 'polite');
    panel.append(header, midnight, notice, content, footer); root.append(entry, panel); document.body.append(root);
    panel.addEventListener('keydown', event => {
      if (event.key === 'Escape') { event.stopPropagation(); event.preventDefault(); setOpen(false); }
    });
    refreshTranslations();
  }
  function setOpen(value, focus = true) {
    opened = value; panel.hidden = !value; entry.hidden = value; entry.setAttribute('aria-expanded', String(value));
    root.classList.toggle('notes-is-open', value);
    if (value) { checkDay(); if (focus) panel.querySelector('button')?.focus({ preventScroll: true }); }
    else if (focus) entry.focus({ preventScroll: true });
  }
  function updateHeader() {
    if (!heading) return;
    heading.textContent = new Intl.DateTimeFormat(document.documentElement.lang || 'zh-CN', { month: 'long', day: 'numeric', weekday: 'short', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`));
    heading.title = date; todayButton.disabled = date === today() && pageMode === 'day';
    pinButton.textContent = tr(settings.pinned ? 'notes_unpin' : 'notes_pin'); pinButton.setAttribute('aria-pressed', String(Boolean(settings.pinned)));
  }
  function checkDay() {
    const next = today(); if (next !== currentToday) { currentToday = next; midnight.hidden = date === next; scheduleRefresh();
      // Do not race the user's current IME session or silently switch its date.
      const rollover = () => flushDrafts().then(() => store().rollover?.(next)).catch(showError);
      if (panel.contains(document.activeElement) && document.activeElement.tagName === 'TEXTAREA') document.activeElement.addEventListener('blur', rollover, { once: true }); else rollover();
    }
    else if (midnight) midnight.hidden = date === next;
  }
  function scheduleRefresh() { clearTimeout(refreshTimer); refreshTimer = setTimeout(() => { if (pageMode === 'day') renderDay().catch(showError); else updateStatus(); }, 90); }
  async function flushDrafts() {
    for (const state of rowStates.values()) { clearTimeout(state.timer); if (state.composing) continue; if (state.dirty) await saveRow(state); }
    for (const section of ['work', 'personal']) { const draft = sections[section]?.draft; if (draft) { clearTimeout(draft.timer); await saveComposer(draft); } }
    if (Array.from(rowStates.values()).some(state => state.dirty || state.composing) || ['work', 'personal'].some(section => sections[section]?.draft?.dirty || sections[section]?.draft?.composing)) throw new Error(tr('notes_local_conflict'));
  }
  async function openDay(nextDate) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(nextDate)) return;
    await flushDrafts(); date = nextDate; pageMode = 'day'; historyEditing = false; dayStartedToday = nextDate === today(); sections = {}; rowStates.clear(); content.replaceChildren(); notice.hidden = true;
    midnight.hidden = date === today(); await renderDay();
  }
  function ensureDayStructure() {
    if (sections.work) return;
    const mode = el('div', 'notes-day-mode'); const caption = translated('span', 'notes-caption', 'notes_readonly');
    editButton = button('notes_edit_history', 'notes-button', () => { historyEditing = !historyEditing; return renderDay(); });
    mode.append(caption, editButton); mode.hidden = date === today(); content.append(mode); sections.mode = mode;
    const yesterday = el('details', 'notes-yesterday'); const summary = el('summary'); const inner = el('div', 'notes-yesterday-list'); yesterday.append(summary, inner); content.append(yesterday); sections.yesterday = { node: yesterday, summary, inner };
    const order = device.defaultSection === 'personal' ? ['personal', 'work'] : ['work', 'personal'];
    for (const section of order) {
      const details = el('details', `notes-section notes-section-${section}`); details.open = true;
      const summaryNode = el('summary', 'notes-section-heading'); summaryNode.append(translated('span', '', `notes_${section}`));
      const count = el('span', 'notes-section-count'); summaryNode.append(count);
      const list = el('div', 'notes-list'); const empty = translated('p', 'notes-empty', 'notes_empty'); list.append(empty);
      const composer = el('form', 'notes-composer'); const textarea = el('textarea', 'notes-new-text'); textarea.rows = 3; textarea.dataset.notesPlaceholder = `notes_placeholder_${section}`; textarea.placeholder = tr(`notes_placeholder_${section}`); textarea.setAttribute('aria-label', tr(`notes_${section}`)); textarea.maxLength = NotesCore.LIMITS.text;
      const tools = el('div', 'notes-composer-tools'); const type = el('select', 'notes-type'); type.setAttribute('aria-label', tr('notes_type'));
      for (const kind of ['text', 'task']) { const option = translated('option', '', `notes_${kind}`); option.value = kind; type.append(option); }
      const add = button('notes_add', 'notes-button notes-primary'); add.type = 'submit'; tools.append(type, add); composer.append(textarea, tools);
      let submitting = false;
      const draft = { textarea, type, section, date, note: null, dirty: false, composing: false, saving: false, generation: 0, timer: null, conflict: false };
      textarea.addEventListener('compositionstart', () => { draft.composing = true; clearTimeout(draft.timer); });
      textarea.addEventListener('compositionend', () => { draft.composing = false; queueComposer(draft); });
      textarea.addEventListener('input', () => { draft.dirty = true; draft.generation++; if (!draft.composing) queueComposer(draft); updateStatus(); });
      textarea.addEventListener('blur', () => { if (!draft.composing) saveComposer(draft).catch(showError); });
      type.addEventListener('change', () => { if (textarea.value.trim()) { draft.dirty = true; draft.generation++; queueComposer(draft); } });
      composer.addEventListener('submit', async event => {
        event.preventDefault(); if (draft.composing || submitting || !textarea.value.trim()) return;
        submitting = true; add.disabled = true; const generation = draft.generation;
        try { await saveComposer(draft); if (draft.dirty) return; if (generation === draft.generation) { draft.note = null; textarea.value = ''; } statusError = ''; await renderDay(); textarea.focus({ preventScroll: true }); }
        catch (error) { showError(error); } finally { submitting = false; add.disabled = false; updateStatus(); }
      });
      textarea.addEventListener('keydown', event => { if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && !event.isComposing) { event.preventDefault(); composer.requestSubmit(); } });
      details.append(summaryNode, list, composer); content.append(details); sections[section] = { details, list, count, composer, empty, draft };
    }
  }
  async function renderDay() {
    if (pageMode !== 'day') return;
    const request = ++renderSerial; const pageDate = date;
    const entries = await store().list({ date, includeForeign: importForeign }); if (request !== renderSerial || pageMode !== 'day' || pageDate !== date) return;
    ensureDayStructure(); updateHeader(); sections.mode.hidden = date === today() || dayStartedToday; editButton.textContent = tr(historyEditing ? 'notes_finish_edit' : 'notes_edit_history');
    const validIds = new Set(entries.map(note => note.id));
    for (const [id, state] of rowStates) if (!validIds.has(id) && !state.dirty && !state.saving) { state.node.remove(); rowStates.delete(id); }
    for (const name of ['work', 'personal']) {
      const part = sections[name], selected = entries.filter(note => note.section === name && note.id !== part.draft.note?.id);
      if (part.draft.note && !part.draft.saving) {
        const draft = part.draft, storedDraft = entries.find(note => note.id === draft.note.id);
        if (storedDraft && storedDraft.revision !== draft.note.revision) {
          if (draft.dirty || draft.composing || document.activeElement === draft.textarea) composerConflict(draft);
          else { draft.note = storedDraft; draft.textarea.value = storedDraft.text; draft.type.value = storedDraft.type; }
        }
      }
      part.count.textContent = String(selected.length); part.empty.hidden = selected.length > 0;
      part.composer.hidden = date !== today() && !historyEditing && !dayStartedToday;
      for (const note of selected) {
        let state = rowStates.get(note.id); if (!state) { state = createRow(note); rowStates.set(note.id, state); part.list.append(state.node); }
        renderRow(state, note);
      }
    }
    await renderYesterday(); updateStatus();
  }
  function queueComposer(draft) { clearTimeout(draft.timer); draft.timer = setTimeout(() => saveComposer(draft).catch(showError), 350); }
  function composerConflict(draft) {
    if (draft.conflict) return; draft.conflict = true;
    inform(tr('notes_remote_change'), button('notes_save_copy', 'notes-button', async () => { draft.note = null; draft.conflict = false; draft.dirty = true; draft.generation++; await saveComposer(draft); await renderDay(); }));
  }
  async function saveComposer(draft) {
    if (!draft.dirty || draft.composing || draft.conflict) return;
    if (draft.saving) { await draft.saving; if (draft.dirty) return saveComposer(draft); return; }
    if (!draft.note && !draft.textarea.value.trim()) { draft.dirty = false; updateStatus(); return; }
    const generation = draft.generation, text = draft.textarea.value, type = draft.type.value; saveBusy++; updateStatus();
    draft.saving = (async () => {
      try {
        draft.note = draft.note ? await store().update(draft.note.id, { text, type }, draft.note.revision) : await store().create({ date: draft.date, section: draft.section, type, text });
        if (draft.generation === generation) draft.dirty = false; localError = '';
      } catch (error) { if (error.code === 'CONFLICT') composerConflict(draft); else { localError = error.message || String(error); showError(error); } }
      finally { saveBusy--; updateStatus(); }
    })();
    await draft.saving; draft.saving = false; if (draft.dirty && !draft.conflict && !localError) queueComposer(draft);
  }
  function createRow(note) {
    const node = el('article', 'notes-item'); const head = el('div', 'notes-item-top');
    const done = el('input', 'notes-check'); done.type = 'checkbox'; done.setAttribute('aria-label', tr('notes_complete'));
    const time = el('time', 'notes-item-time'); const remove = button('notes_delete', 'notes-item-delete', async () => {
      const state = rowStates.get(note.id); await saveRow(state); if (state.conflict) return;
      await store().softDelete(note.id, state.note.revision); latestDeleted = note.id; state.dirty = false; state.node.remove(); rowStates.delete(note.id);
      inform(tr('notes_deleted'), button('notes_undo', 'notes-button', async () => { if (latestDeleted) { await store().undoDelete(latestDeleted); latestDeleted = null; notice.hidden = true; await renderDay(); } })); await renderDay();
    });
    head.append(done, time, remove); const textarea = el('textarea', 'notes-item-text'); textarea.rows = 2; textarea.maxLength = NotesCore.LIMITS.text; textarea.setAttribute('aria-label', tr('notes_body'));
    const meta = el('div', 'notes-item-meta'); const actions = el('div', 'notes-item-actions');
    const carry = button('notes_carry', 'notes-button', async () => { await store().carry(note.id, today()); await renderDay(); }); actions.append(carry);
    const conflict = el('div', 'notes-conflict'); conflict.hidden = true; conflict.append(translated('p', '', 'notes_remote_change'));
    const copy = button('notes_save_copy', 'notes-button', async () => {
      const state = rowStates.get(note.id); await store().create({ date: state.note.date, section: state.note.section, type: state.note.type, text: textarea.value });
      state.dirty = false; state.conflict = false; conflict.hidden = true; const current = await store().getEntry(note.id); if (current) { state.note = current; textarea.value = current.text; } await renderDay();
    }); conflict.append(copy); node.append(head, textarea, meta, actions, conflict);
    const state = { node, done, time, remove, textarea, meta, carry, actions, conflictBox: conflict, note, dirty: false, saving: false, composing: false, generation: 0, timer: null, conflict: false };
    textarea.addEventListener('compositionstart', () => { state.composing = true; clearTimeout(state.timer); });
    textarea.addEventListener('compositionend', () => { state.composing = false; queueSave(state); });
    textarea.addEventListener('input', () => { state.dirty = true; state.generation++; resize(textarea); if (!state.composing) queueSave(state); updateStatus(); });
    textarea.addEventListener('blur', () => { if (!state.composing && state.dirty) saveRow(state).catch(showError); });
    done.addEventListener('change', async () => { state.dirty = true; state.generation++; await saveRow(state); });
    return state;
  }
  function resize(textarea) { if (!textarea.isConnected) return; textarea.style.height = 'auto'; textarea.style.height = `${Math.min(360, Math.max(45, textarea.scrollHeight))}px`; }
  function queueSave(state) { clearTimeout(state.timer); if (state.conflict) return; state.timer = setTimeout(() => saveRow(state).catch(showError), 260); }
  async function saveRow(state) {
    if (!state || !state.dirty || state.composing || state.conflict) return;
    if (state.saving) { await state.saving; if (state.dirty) return saveRow(state); return; }
    const generation = state.generation, text = state.textarea.value, done = state.done.checked; saveBusy++; updateStatus();
    state.saving = (async () => {
      try {
        const updated = await store().update(state.note.id, { text, done }, state.note.revision);
        state.note = updated || await store().getEntry(state.note.id);
        if (state.generation === generation) state.dirty = false; localError = '';
      } catch (error) {
        if (error?.code === 'CONFLICT' || error?.name === 'ConflictError') { state.conflict = true; state.conflictBox.hidden = false; if (error.current) state.latest = error.current; }
        else { localError = error.message || String(error); showError(error); }
      } finally { saveBusy--; updateStatus(); }
    })();
    await state.saving; state.saving = false; if (state.dirty && !state.conflict && !localError) queueSave(state);
  }
  function renderRow(state, note) {
    const editable = owns(note) && (date === today() || historyEditing || dayStartedToday);
    // Keep the live editor and its selection untouched during remote notifications.
    if (!state.dirty && !state.saving && !state.composing && document.activeElement !== state.textarea) { state.note = note; if (state.textarea.value !== note.text) state.textarea.value = note.text; state.done.checked = Boolean(note.done); }
    else if (note.revision !== state.note.revision && !state.saving && (state.dirty || state.composing)) { state.conflict = true; state.latest = note; state.conflictBox.hidden = false; }
    state.textarea.readOnly = !editable; state.done.disabled = !editable; state.done.hidden = note.type !== 'task'; state.remove.hidden = !editable;
    state.node.classList.toggle('notes-is-done', Boolean(note.done)); state.carry.hidden = !owns(note) || date === today() || note.type !== 'task' || Boolean(note.done) || Boolean(note.deleted);
    const target = Array.isArray(note.carriedTo) ? note.carriedTo.join(', ') : typeof note.carriedTo === 'object' && note.carriedTo ? Object.keys(note.carriedTo).join(', ') : note.carriedTo;
    const lines = [];
    if (!owns(note)) lines.push(tr('notes_archived_device'));
    if (note.done && note.type === 'task') lines.push(tr('notes_done'));
    if (target) lines.push(tr('notes_carried', { date: target }));
    else if (note.type === 'task' && !note.done && note.date < today()) lines.push(tr('notes_expired'));
    state.meta.textContent = lines.join(' · '); state.meta.hidden = !lines.length; state.actions.hidden = state.carry.hidden;
    state.time.dateTime = note.createdAt; try { state.time.textContent = new Intl.DateTimeFormat(document.documentElement.lang, { hour: '2-digit', minute: '2-digit', timeZone: settings.timeZone || 'Asia/Shanghai' }).format(new Date(note.createdAt)); } catch { state.time.textContent = ''; }
    if (document.activeElement !== state.textarea) resize(state.textarea);
  }
  async function renderYesterday() {
    const part = sections.yesterday; if (!part) return; part.node.hidden = date !== today(); if (part.node.hidden) return;
    const previous = globalThis.NotesCore.previousDate(today()); const notes = (await store().list({ date: previous })).filter(note => note.type === 'task' && !note.done && !note.deleted && !(Array.isArray(note.carriedTo) ? note.carriedTo.includes(today()) : note.carriedTo?.[today()] || note.carriedTo === today()));
    part.node.hidden = !notes.length; part.summary.textContent = tr('notes_yesterday', { count: notes.length });
    // Preserve selections when background saves refresh the count.
    const selected = new Set(Array.from(part.inner.querySelectorAll('input:checked')).map(input => input.value)); part.inner.replaceChildren();
    for (const note of notes) { const label = el('label', 'notes-carry-option'); const check = el('input'); check.type = 'checkbox'; check.value = note.id; check.checked = selected.has(note.id); label.append(check, el('span', '', note.text)); part.inner.append(label); }
    part.inner.append(button('notes_carry_selected', 'notes-button', async () => {
      const chosen = Array.from(part.inner.querySelectorAll('input:checked')).map(input => input.value); for (const id of chosen) await store().carry(id, today()); await renderDay();
    }));
  }
  function statusLine(key, detail) { const line = el('div', 'notes-status-line', tr(key)); if (detail) line.title = detail; return line; }
  async function updateStatus() {
    if (!footer) return; const request = ++statusSerial; footer.replaceChildren();
    const dirty = saveBusy || Array.from(rowStates.values()).some(state => state.dirty) || ['work', 'personal'].some(name => sections[name]?.draft?.dirty);
    const conflict = Array.from(rowStates.values()).some(state => state.conflict) || ['work', 'personal'].some(name => sections[name]?.draft?.conflict);
    footer.append(statusLine(localError ? 'notes_local_error' : conflict ? 'notes_local_conflict' : dirty ? 'notes_saving' : 'notes_local_saved', localError));
    if (localError || dirty && !saveBusy && !conflict) footer.append(button('notes_retry', 'notes-status-action', flushDrafts));
    const results = await Promise.allSettled([globalThis.NotesFiles?.getStatus(date), globalThis.NotesSync?.getStatus(date)]);
    if (request !== statusSerial) return;
    const files = results[0].status === 'fulfilled' ? results[0].value || { state: 'unselected' } : { state: 'error', error: results[0].reason?.message };
    const cloud = results[1].status === 'fulfilled' ? results[1].value || { state: 'disconnected' } : { state: 'error', error: results[1].reason?.message };
    footer.append(statusLine(`notes_file_${['permission', 'unsupported', 'saved', 'pending', 'conflict', 'error'].includes(files.state) ? files.state : 'unselected'}`, files.error));
    footer.append(statusLine(`notes_cloud_${['connected', 'pending', 'conflict', 'auth', 'error', 'paused'].includes(cloud.state) ? cloud.state : 'disconnected'}`, cloud.error));
    const controls = el('div', 'notes-footer-actions'); controls.append(button('notes_sync_now', 'notes-status-action', async () => { await globalThis.NotesSync?.syncNow(); updateStatus(); }), button('notes_open_cloud', 'notes-status-action', async () => { const url = await globalThis.NotesSync?.openDaily(date); if (url) { const parsed = new URL(url); if (parsed.protocol !== 'https:') throw new Error('Invalid document URL'); window.open(parsed.href, '_blank', 'noopener,noreferrer'); } else inform(tr('notes_no_cloud')); })); footer.append(controls);
  }
  async function showHistory() {
    await flushDrafts(); pageMode = 'history'; sections = {}; rowStates.clear(); content.replaceChildren(); updateHeader();
    historyView = el('div', 'notes-history'); const form = el('form', 'notes-history-date');
    dateInput = el('input', 'notes-input'); dateInput.type = 'date'; dateInput.value = date; dateInput.setAttribute('aria-label', tr('notes_open_date'));
    const go = button('notes_open_date'); go.type = 'submit'; form.append(dateInput, go); form.addEventListener('submit', event => { event.preventDefault(); openDay(dateInput.value).catch(showError); });
    const search = el('input', 'notes-input'); search.type = 'search'; search.dataset.notesPlaceholder = 'notes_search'; search.placeholder = tr('notes_search'); search.setAttribute('aria-label', tr('notes_search'));
    const foreignLabel = el('label', 'notes-setting-check'); const foreign = el('input'); foreign.type = 'checkbox'; foreign.checked = importForeign; foreignLabel.append(foreign, translated('span', '', 'notes_foreign'));
    const results = el('div', 'notes-history-results'); let querySerial = 0;
    const run = async () => { const request = ++querySerial; const entries = await store().list({ search: search.value.trim(), includeForeign: importForeign }); if (request !== querySerial || pageMode !== 'history') return; results.replaceChildren();
      const ordered = entries.slice().sort((a, b) => b.date.localeCompare(a.date) || String(b.updatedAt).localeCompare(String(a.updatedAt)));
      if (!ordered.length) results.append(translated('p', 'notes-empty', 'notes_no_results'));
      for (const note of ordered.slice(0, 150)) { const item = el('button', 'notes-history-result'); item.type = 'button'; item.append(el('span', 'notes-result-date', `${note.date} · ${tr(`notes_${note.section}`)}`), el('span', 'notes-result-text', note.text)); item.addEventListener('click', () => openDay(note.date).catch(showError)); results.append(item); }
      if (ordered.length > 150) results.append(translated('p', 'notes-help', 'notes_results_limited'));
    };
    let searchTimer; search.addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(() => run().catch(showError), 180); }); foreign.addEventListener('change', () => { importForeign = foreign.checked; run().catch(showError); });
    historyView.append(form, search, foreignLabel, results); content.append(historyView); await run();
  }
  function field(parent, key, input) { const label = el('label', 'notes-field'); label.append(translated('span', '', key), input); parent.append(label); return input; }
  function settingSection(key) { const section = el('section', 'notes-setting-section'); section.append(translated('h3', '', key)); return section; }
  async function showSettings() {
    await flushDrafts(); pageMode = 'settings'; sections = {}; rowStates.clear(); content.replaceChildren(); settingsView = el('div', 'notes-settings');
    settings = await store().getSettings(); device = await store().getDevice();
    const general = settingSection('notes_settings'); const form = el('form');
    const name = el('input', 'notes-input'); name.value = device.name || ''; name.maxLength = 60; field(form, 'notes_device_name', name);
    const section = el('select', 'notes-input'); for (const value of ['work', 'personal']) { const option = translated('option', '', `notes_${value}`); option.value = value; section.append(option); } section.value = device.defaultSection || 'work'; field(form, 'notes_default_section', section);
    const zone = el('input', 'notes-input'); zone.value = settings.timeZone || 'Asia/Shanghai'; zone.placeholder = 'Asia/Shanghai'; field(form, 'notes_timezone', zone);
    const save = button('notes_save_settings', 'notes-button notes-primary'); save.type = 'submit'; form.append(save); form.addEventListener('submit', async event => { event.preventDefault(); try { new Intl.DateTimeFormat('en', { timeZone: zone.value.trim() }).format(); device = await store().updateDevice({ name: name.value.trim(), defaultSection: section.value }); settings = await store().updateSettings({ timeZone: zone.value.trim() }); currentToday = today(); updateHeader(); inform(tr('notes_settings_saved')); } catch (error) { showError(error); } }); general.append(form);
    const files = settingSection('notes_files'); const fileInfo = el('p', 'notes-help');
    const chooseFolder = button('notes_choose_folder', 'notes-button', async () => { await globalThis.NotesFiles.chooseDirectory(); await refreshFile(); updateStatus(); });
    const authorizeFolder = button('notes_reauthorize', 'notes-button', async () => { await globalThis.NotesFiles.reauthorize(); await refreshFile(); updateStatus(); });
    const saveFiles = button('notes_save_files', 'notes-button', async () => { await globalThis.NotesFiles.flush(); await refreshFile(); updateStatus(); });
    const refreshFile = async () => { const info = await globalThis.NotesFiles?.describe(); fileInfo.textContent = info?.state === 'unsupported' ? tr('notes_file_unsupported') : info?.name || tr('notes_file_unselected'); if (info?.error) fileInfo.textContent += ` · ${info.error}`; chooseFolder.disabled = info?.state === 'unsupported'; authorizeFolder.hidden = info?.state !== 'permission'; saveFiles.disabled = ['unsupported', 'unselected'].includes(info?.state); chooseFolder.textContent = tr(info?.name ? 'notes_change_folder' : 'notes_choose_folder'); };
    files.append(fileInfo, chooseFolder, authorizeFolder, saveFiles, translated('p', 'notes-help', 'notes_folder_help'), translated('p', 'notes-help', 'notes_boundary'), button('notes_manual_export', 'notes-button', downloadDay)); await refreshFile();
    const cloud = settingSection('notes_cloud'); cloud.append(translated('p', 'notes-help', 'notes_pair_help'));
    const url = el('input', 'notes-input'); url.type = 'url'; url.placeholder = 'https://notes.example.workers.dev'; url.autocomplete = 'url'; url.value = (await globalThis.NotesSync?.getStatus(date))?.serviceUrl || ''; field(cloud, 'notes_service_url', url);
    const pair = el('input', 'notes-input'); pair.type = 'password'; pair.autocomplete = 'off'; pair.maxLength = 256; field(cloud, 'notes_pair_code', pair);
    cloud.append(button('notes_connect', 'notes-button notes-primary', async () => { const parsed = new URL(url.value.trim()); if (parsed.protocol !== 'https:') throw new Error('HTTPS URL required'); await globalThis.NotesSync.connect({ url: parsed.href.replace(/\/$/, ''), pairCode: pair.value.trim() }); pair.value = ''; updateStatus(); }), button('notes_disconnect', 'notes-button', async () => { await globalThis.NotesSync.disconnect(); updateStatus(); }));
    const autoLabel = el('label', 'notes-setting-check'); const auto = el('input'); auto.type = 'checkbox'; auto.checked = settings.autoSync !== false; autoLabel.append(auto, translated('span', '', 'notes_auto_sync'));
    cloud.append(translated('p', 'notes-help notes-scope', 'notes_sync_scope'), autoLabel);
    auto.addEventListener('change', async () => { try { settings = await store().updateSettings({ autoSync: auto.checked }); updateStatus(); } catch (error) { auto.checked = !auto.checked; showError(error); } });
    const backup = settingSection('notes_backup'); backup.append(translated('p', 'notes-help', 'notes_import_help'), button('notes_export_backup', 'notes-button', async () => download(JSON.stringify(await store().exportBackup(), null, 2), `Tab-out-Notes-${today()}.json`, 'application/json')));
    const mode = el('select', 'notes-input'); for (const value of ['archive', 'adopt']) { const option = translated('option', '', `notes_import_${value}`); option.value = value; mode.append(option); } mode.setAttribute('aria-label', tr('notes_import_backup')); backup.append(mode);
    const retiredLabel = el('label', 'notes-setting-check'); const retired = el('input'); retired.type = 'checkbox'; retiredLabel.hidden = true; retiredLabel.append(retired, translated('span', '', 'notes_retired')); backup.append(retiredLabel); mode.addEventListener('change', () => { retiredLabel.hidden = mode.value !== 'adopt'; retired.checked = false; });
    const upload = el('input'); upload.type = 'file'; upload.accept = '.json,application/json'; upload.hidden = true; backup.append(upload, button('notes_import_backup', 'notes-button', () => { if (mode.value === 'adopt' && !retired.checked) throw new Error(tr('notes_need_retired')); upload.click(); }));
    upload.addEventListener('change', async () => { const file = upload.files[0]; if (!file) return; try { if (file.size > 10 * 1024 * 1024) throw new Error(tr('notes_import_size')); const data = JSON.parse(await file.text()); await store().importBackup(data, { mode: mode.value, confirmRetired: retired.checked }); device = await store().getDevice(); inform(tr('notes_imported')); } catch (error) { showError(error); } finally { upload.value = ''; } });
    settingsView.append(general, files, cloud, backup); content.append(settingsView); updateHeader(); updateStatus();
  }
  function download(text, filename, type) { const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` })); const link = el('a'); link.href = url; link.download = filename; document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
  async function downloadDay() {
    const entries = await store().list({ date }); let text = `# ${date}\n\n`;
    for (const section of ['work', 'personal']) { text += `## ${tr(`notes_${section}`)}\n\n`; for (const note of entries.filter(item => item.section === section)) text += `${note.type === 'task' ? `- [${note.done ? 'x' : ' '}] ` : ''}${note.text}\n\n`; }
    download(text, `${date}-Tab-out-Notes.md`, 'text/markdown');
  }
  if (document.readyState === 'loading' || !document.readyState) document.addEventListener('DOMContentLoaded', () => init().catch(showError), { once: true });
  else init().catch(showError);
})();
