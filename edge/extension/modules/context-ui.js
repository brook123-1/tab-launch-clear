/* Workspace UI and worker bridge. Runtime tab IDs never enter backups. */
let contextOwners = {};
let contextScope = 'workspace';
let contextBusy = false;
let contextDialogTask = null;
let contextRefreshTimer;
const CONTEXT_TEXT = {
 en: {
  unassigned: 'Unassigned', all_tabs: 'All tabs', current_workspace: 'This workspace', tab_view: 'Show',
  claim_window: 'Add tabs from this window', park_workspace: 'Park workspace', resume_workspace: 'Resume workspace', manage_tabs: 'Move tabs', move_to_workspace: 'Move to workspace',
  context_help: 'Add tabs to a workspace, then Park to save and close them. Child tabs inherit their opener’s workspace. Switching workspaces changes the view; it never closes pages.',
  state_history: 'Workspace history', context_status: '{owned} assigned · {unassigned} unassigned · {state}',
  active: 'Active', parked: 'Parked', partial: 'Partially completed', parking: 'Saved; closing may be incomplete',
  park_help: 'Save a full snapshot before closing this workspace’s tabs. Pinned tabs stay open by default.',
  resume_help: 'Reopen missing URLs in this window. Existing unassigned pages can be reused; pages in another workspace are kept separate.',
  park_preview: '{count} tabs will be saved and closed; {pinned} pinned tabs stay open. Page forms, scroll positions and login sessions are not captured.',
  resume_preview: '{saved} unique URLs saved · {open} already open · {missing} to reopen. Original windows and duplicate copies are not recreated.',
  include_pinned: 'Also park pinned tabs', confirm_park: 'Save & park', confirm_resume: 'Resume missing pages',
  claim_help: 'Choose the unassigned tabs in this window to add to the selected workspace.', move_help: 'Choose tabs and their destination workspace. Each physical tab has one owner.',
  apply_assignment: 'Add selected tabs', assigned_result: 'Assigned {count} tabs', park_result: 'Saved snapshot · {closed} closed · {failed} failed or changed',
  resume_result: '{opened} opened · {reused} reused · {failed} failed', no_snapshot: 'No parked snapshot yet.', no_assigned: 'No eligible tabs in this workspace. Add tabs first.',
  tabs_changed: 'Tabs changed during the preview. Open Park again to review the current list.', context_failed: 'Action failed. Your saved snapshots are retained.',
  snapshot_empty: 'Park a workspace to create its history. Up to 20 snapshots are retained per workspace.',
  snapshot_label: '{count} tabs · {date}', snapshot_restore: 'Restore this snapshot', save_history: 'Save to this workspace’s reading queue',
  history_saved: 'Saved to this workspace', choose_tabs: 'Select tabs', select_all: 'Select all', no_tabs: 'No eligible tabs.',
  restart_note: 'After restart, unique URL matches recover ownership automatically. Ambiguous pages remain unassigned. Saved snapshots persist.',
 },
 zh: {
  unassigned: '未归属', all_tabs: '全部标签页', current_workspace: '当前工作区', tab_view: '显示',
  claim_window: '加入本窗口标签页', park_workspace: '暂存工作区', resume_workspace: '恢复工作区', manage_tabs: '移动标签页', move_to_workspace: '移入工作区',
  context_help: '先将标签页加入工作区，再暂存以保存并关闭。从已归属页面打开的子标签会继承工作区。切换工作区只切换视图，不关闭页面。',
  state_history: '工作区状态历史', context_status: '已归属 {owned} 页 · 未归属 {unassigned} 页 · {state}',
  active: '进行中', parked: '已暂存', partial: '部分完成', parking: '已保存，关闭可能未完成',
  park_help: '完整保存快照后，再关闭当前工作区标签页。默认保留固定标签。',
  resume_help: '在本窗口补开缺失网址。可复用未归属的已打开页面；其他工作区的同网址页面保持独立。',
  park_preview: '将保存并关闭 {count} 个标签页；保留 {pinned} 个固定标签。不保存网页表单、滚动位置或登录会话。',
  resume_preview: '已保存 {saved} 个独立网址 · 已打开 {open} 个 · 将补开 {missing} 个。不重建原窗口布局及重复副本。',
  include_pinned: '同时暂存固定标签页', confirm_park: '保存并暂存', confirm_resume: '补开缺失页面',
  claim_help: '选择本窗口尚未归属的标签页，加入目标工作区。', move_help: '选择标签页及目标工作区；每个实际标签页只有一个归属。',
  apply_assignment: '加入所选标签页', assigned_result: '已加入 {count} 个标签页', park_result: '快照已保存 · 已关闭 {closed} 页 · 失败或发生变化 {failed} 页',
  resume_result: '新开 {opened} 页 · 复用 {reused} 页 · 失败 {failed} 页', no_snapshot: '尚无已暂存快照。', no_assigned: '该工作区没有可暂存标签页，请先加入页面。',
  tabs_changed: '预览期间标签页发生变化，请重新打开暂存预览。', context_failed: '操作失败，已保存的快照仍保留。',
  snapshot_empty: '暂存工作区后可查看状态历史，每个工作区保留最近 20 份快照。',
  snapshot_label: '{count} 页 · {date}', snapshot_restore: '恢复此快照', save_history: '保存到当前工作区的稍后阅读',
  history_saved: '已保存到当前工作区', choose_tabs: '选择标签页', select_all: '全选', no_tabs: '没有符合条件的标签页。',
  restart_note: '重启后会按唯一网址匹配恢复归属；同网址涉及多个工作区时保留为未归属，可手动移动。已保存快照持续保留。',
 },
 ja: {
  unassigned: '未割り当て', all_tabs: 'すべてのタブ', current_workspace: '現在のワークスペース', tab_view: '表示',
  claim_window: 'このウィンドウのタブを追加', park_workspace: 'ワークスペースを休止', resume_workspace: 'ワークスペースを再開', manage_tabs: 'タブを移動', move_to_workspace: 'ワークスペースへ移動',
  context_help: 'タブを割り当ててから、休止して保存・終了できます。子タブは開いた元のタブの所属を継承します。切り替え時にページは閉じません。',
  state_history: 'ワークスペースの履歴', context_status: '所属 {owned} 件 · 未割り当て {unassigned} 件 · {state}',
  active: '作業中', parked: '休止中', partial: '一部完了', parking: '保存済み・終了処理は未完了の可能性',
  park_help: '全タブのスナップショットを保存してから閉じます。固定タブは標準で保持します。',
  resume_help: 'このウィンドウに不足するURLを開きます。未割り当てページは再利用し、他のワークスペースのページは維持します。',
  park_preview: '{count} タブを保存して閉じ、固定タブ {pinned} 件を保持します。入力フォーム・スクロール位置・ログイン状態は保存しません。',
  resume_preview: '保存URL {saved} 件 · 表示済み {open} 件 · 開く {missing} 件。元のウィンドウ構成と重複タブは復元しません。',
  include_pinned: '固定タブも休止', confirm_park: '保存して休止', confirm_resume: '不足するページを開く',
  claim_help: 'このウィンドウの未割り当てタブを選び、追加先を指定します。', move_help: 'タブと移動先を選択します。各タブの所属先は一つです。',
  apply_assignment: '選択したタブを追加', assigned_result: '{count} タブを追加しました', park_result: '保存済み · 終了 {closed} 件 · 失敗・変更 {failed} 件',
  resume_result: '開いた {opened} 件 · 再利用 {reused} 件 · 失敗 {failed} 件', no_snapshot: '休止したスナップショットはありません。', no_assigned: '対象タブがありません。先にタブを追加してください。',
  tabs_changed: 'プレビュー中にタブが変更されました。休止を開き直して確認してください。', context_failed: '操作に失敗しました。保存済みスナップショットは保持されます。',
  snapshot_empty: '休止すると履歴が作成されます。各ワークスペースで最新20件を保持します。', snapshot_label: '{count} タブ · {date}', snapshot_restore: 'このスナップショットを復元',
  save_history: '現在のワークスペースの「後で読む」に保存', history_saved: '現在のワークスペースに保存しました', choose_tabs: 'タブを選択', select_all: 'すべて選択', no_tabs: '対象タブはありません。',
  restart_note: '再起動後は一意のURLで所属を復元します。複数の所属先があるURLは未割り当てになります。保存済み履歴は残ります。',
 },
};
for (const lang of Object.keys(CONTEXT_TEXT)) Object.assign(UI_TEXT[lang], CONTEXT_TEXT[lang]);
async function contextRequest(action, values = {}) {
  const response = await chrome.runtime.sendMessage({ type: 'tab-launch:context', action, ...values });
  if (!response?.ok) throw new Error(response?.error || 'WORKER_UNAVAILABLE');
  return response.data;
}
function tabInCurrentScope(tab) {
  if (!ContextCore.safeUrl(tab.url || tab.pendingUrl) || tab.incognito) return false;
  if (contextScope === 'all') return true;
  if (contextScope === 'unassigned') return !contextOwners[tab.id];
  return contextOwners[tab.id] === getActiveWorkspaceId();
}
async function renderContextPanel() {
  const s = await contextRequest('state'); contextOwners = s.owners;
  const ws = getActiveWorkspaceId();
  const owned = s.tabs.filter(tab => s.owners[tab.id] === ws).length;
  const unassigned = s.tabs.filter(tab => !s.owners[tab.id]).length;
  document.getElementById('contextStatus').textContent = t('context_status', { owned, unassigned, state: t(owned ? 'active' : (s.workspaceStates[ws]?.status || 'active')) });
  const snapshots = s.workspaceSnapshots.filter(x => x.workspaceId === ws);
  const list = document.getElementById('contextSnapshotList'); list.replaceChildren();
  if (!snapshots.length) { const p = document.createElement('p'); p.textContent = t('snapshot_empty'); list.append(p); }
  for (const snapshot of snapshots) {
    const row = document.createElement('div'); row.className = 'context-snapshot';
    const title = document.createElement('span');
    const parsed = new Date(snapshot.createdAt);
    title.textContent = t('snapshot_label', { count: snapshot.tabs.length, date: Number.isNaN(+parsed) ? snapshot.createdAt : parsed.toLocaleString(LANGUAGE_OPTIONS[activeLanguage].locale) });
    const btn = document.createElement('button'); btn.type = 'button'; btn.textContent = t('snapshot_restore'); btn.dataset.action = 'restore-context-snapshot'; btn.dataset.snapshotId = snapshot.id;
    row.append(title, btn); list.append(row);
  }
  let note = document.getElementById('contextRestartNote');
  if (!note) { note = document.createElement('p'); note.id = 'contextRestartNote'; document.getElementById('contextHistory').append(note); }
  note.textContent = t('restart_note');
}
function contextError(error) {
  const keys = { TABS_CHANGED: 'tabs_changed', NO_ASSIGNED_TABS: 'no_assigned', NO_SNAPSHOT: 'no_snapshot' };
  showToast(t(keys[error.message] || 'context_failed'));
  console.warn('[Tab-Launch&Clear] Context action:', error.message);
}
async function showContextDialog(mode, options = {}) {
  if (contextBusy) return;
  const dialog = document.getElementById('contextDialog');
  const ws = getActiveWorkspaceId();
  const task = { mode, workspaceId: ws, snapshotId: options.snapshotId, tabId: options.tabId };
  contextDialogTask = task;
  const titles = { park: 'park_workspace', resume: 'resume_workspace', claim: 'claim_window', move: 'manage_tabs' };
  document.getElementById('contextDialogTitle').textContent = t(titles[mode]);
  document.getElementById('contextIncludePinned').checked = false;
  document.getElementById('includePinnedLabel').hidden = mode !== 'park';
  document.getElementById('contextDialogConfirm').textContent = t(mode === 'park' ? 'confirm_park' : mode === 'resume' ? 'confirm_resume' : 'apply_assignment');
  await updateContextDialog(task);
  if (!dialog.open) dialog.showModal();
}
async function updateContextDialog(task) {
  const list = document.getElementById('contextDialogList'); list.replaceChildren();
  const description = document.getElementById('contextDialogDescription');
  const confirm = document.getElementById('contextDialogConfirm');
  if (task.mode === 'park' || task.mode === 'resume') {
    const preview = await contextRequest('preview', { workspaceId: task.workspaceId, includePinned: document.getElementById('contextIncludePinned').checked, snapshotId: task.snapshotId });
    task.preview = preview;
    confirm.disabled = task.mode === 'park' ? !preview.tabs.length : !preview.snapshot;
    description.textContent = task.mode === 'park'
      ? t('park_preview', { count: preview.tabs.length, pinned: document.getElementById('contextIncludePinned').checked ? 0 : preview.pinned })
      : preview.snapshot ? t('resume_preview', { saved: preview.saved, open: preview.alreadyOpen, missing: preview.missing }) : t('no_snapshot');
    const tabs = task.mode === 'park' ? preview.tabs : (preview.snapshot?.tabs || []);
    for (const tab of tabs) { const p = document.createElement('p'); p.className = 'context-preview-page'; p.textContent = tab.title || tab.url; p.title = tab.url; list.append(p); }
    return;
  }
  const s = await contextRequest('state');
  const currentWindow = await chrome.windows.getCurrent();
  const candidates = task.mode === 'claim'
    ? s.tabs.filter(tab => tab.windowId === currentWindow.id && !s.owners[tab.id])
    : s.tabs.filter(tab => task.tabId === undefined || tab.id === task.tabId);
  description.textContent = t(task.mode === 'claim' ? 'claim_help' : 'move_help');
  const destination = document.createElement('select'); destination.id = 'contextDestination'; destination.setAttribute('aria-label', t('choose_workspace'));
  for (const w of s.workspaces) { const option = document.createElement('option'); option.value = w.id; option.textContent = w.id === 'personal' ? t('personal_workspace') : w.name; destination.append(option); }
  destination.value = task.workspaceId; list.append(destination);
  confirm.disabled = candidates.length === 0;
  if (!candidates.length) { const p = document.createElement('p'); p.textContent = t('no_tabs'); list.append(p); }
  if (candidates.length > 1) {
    const selectAll = document.createElement('button'); selectAll.type = 'button'; selectAll.textContent = t('select_all');
    selectAll.addEventListener('click', () => list.querySelectorAll('input[data-context-tab]').forEach(x => { x.checked = true; })); list.append(selectAll);
  }
  const names = new Map(s.workspaces.map(w => [w.id, w.name]));
  for (const tab of candidates) {
    const row = document.createElement('label'); row.className = 'context-tab-choice';
    const checkbox = document.createElement('input'); checkbox.type = 'checkbox'; checkbox.dataset.contextTab = String(tab.id); checkbox.checked = task.tabId !== undefined;
    const label = document.createElement('span'); label.textContent = `${tab.title || tab.url} · ${names.get(s.owners[tab.id]) || t('unassigned')}`; label.title = tab.url;
    row.append(checkbox, label); list.append(row);
  }
}
async function commitContextDialog() {
  const task = contextDialogTask;
  if (!task || contextBusy) return;
  const confirm = document.getElementById('contextDialogConfirm');
  const cancel = document.getElementById('contextDialogCancel');
  contextBusy = true; confirm.disabled = true; cancel.disabled = true;
  try {
    if (task.mode === 'park') {
      const result = await contextRequest('park', { workspaceId: task.workspaceId, signature: task.preview.signature, includePinned: document.getElementById('contextIncludePinned').checked });
      showToast(t('park_result', result));
    } else if (task.mode === 'resume') {
      const currentWindow = await chrome.windows.getCurrent();
      const result = await contextRequest('resume', { workspaceId: task.workspaceId, snapshotId: task.snapshotId, windowId: currentWindow.id });
      showToast(t('resume_result', result));
    } else {
      const ids = [...document.querySelectorAll('#contextDialogList input[data-context-tab]:checked')].map(x => Number(x.dataset.contextTab));
      const result = await contextRequest('assign', { workspaceId: document.getElementById('contextDestination').value, tabIds: ids });
      showToast(t('assigned_result', { count: result.assigned }));
    }
  } catch (error) { contextError(error); }
  finally {
    document.getElementById('contextDialog').close(); contextDialogTask = null;
    contextBusy = false; confirm.disabled = false; cancel.disabled = false;
    await renderDashboard();
  }
}
async function openContextLink(url, workspaceId) {
  if (!ContextCore.safeUrl(url)) throw new Error('INVALID_URL');
  const created = await chrome.tabs.create({ url, active: true });
  await contextRequest('assign', { workspaceId, tabIds: [created.id] });
}
document.getElementById('contextScope').addEventListener('change', async event => {
  contextScope = event.target.value; await renderDashboard();
});
document.getElementById('contextDialogConfirm').addEventListener('click', commitContextDialog);
document.getElementById('contextDialogCancel').addEventListener('click', () => { if (!contextBusy) document.getElementById('contextDialog').close(); });
document.getElementById('contextDialog').addEventListener('cancel', event => { if (contextBusy) event.preventDefault(); });
document.getElementById('contextIncludePinned').addEventListener('change', async () => {
  if (!contextDialogTask || contextBusy) return;
  try { await updateContextDialog(contextDialogTask); } catch (error) { contextError(error); }
});
document.addEventListener('click', async event => {
  const el = event.target.closest('[data-action]');
  const action = el?.dataset.action;
  try {
    if (action === 'park-context') await showContextDialog('park');
    else if (action === 'resume-context') await showContextDialog('resume');
    else if (action === 'restore-context-snapshot') await showContextDialog('resume', { snapshotId: el.dataset.snapshotId });
    else if (action === 'claim-context-window') await showContextDialog('claim');
    else if (action === 'manage-context') await showContextDialog('move');
    else if (action === 'assign-context-tab') { event.preventDefault(); await showContextDialog('move', { tabId: Number(el.dataset.tabId) }); }
    else if (action === 'save-history-context') {
      await saveTabForLater({ url: el.dataset.url, title: el.dataset.title }); await renderDeferredColumn(); showToast(t('history_saved'));
    }
  } catch (error) { contextError(error); }
});
// Primary launches become owned pages. Modifier clicks keep normal browser behaviour.
document.addEventListener('click', event => {
  const link = event.target.closest('.quick-access-link, .deferred-title, .archive-item-title, .history-item');
  if (!link || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault(); openContextLink(link.href, getActiveWorkspaceId()).catch(contextError);
});
// CSP-compatible favicon fallbacks for templates, including imported records.
document.addEventListener('error', event => { if (event.target.tagName === 'IMG') event.target.remove(); }, true);
function scheduleContextRefresh() {
  clearTimeout(contextRefreshTimer);
  contextRefreshTimer = setTimeout(() => { if (!contextBusy && !document.hidden) renderDashboard().catch(contextError); }, 150);
}
chrome.tabs.onCreated.addListener(scheduleContextRefresh);
chrome.tabs.onRemoved.addListener(scheduleContextRefresh);
chrome.tabs.onUpdated.addListener(scheduleContextRefresh);
chrome.storage.onChanged.addListener((changes, area) => {
  if ((area === 'session' && changes.tabWorkspaceOwners) || (area === 'local' && (changes.workspaceSnapshots || changes.workspaceStates))) scheduleContextRefresh();
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) scheduleContextRefresh(); });
