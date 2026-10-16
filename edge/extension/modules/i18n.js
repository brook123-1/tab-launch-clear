const LANGUAGE_STORAGE_KEY = 'dashboardLanguage';
const LANGUAGE_OPTIONS = {
  en: { locale: 'en-US' },
  zh: { locale: 'zh-CN' },
  ja: { locale: 'ja-JP' },
};
const UI_TEXT = {
  en: {
    search_web: 'Search {engine} for “{query}”',
    language_selector: 'Language selector', beijing_time: 'Beijing time', workspace_selector: 'Workspace selector', workspace: 'Workspace', personal_workspace: 'Personal', choose_workspace: 'Choose workspace', new_workspace: '+ New workspace', capture_tabs: 'Capture tabs', backup: 'Backup', restore: 'Restore', workspace_name_placeholder: 'For example, Work', create: 'Create', cancel: 'Cancel',
    search_workspace: 'Search your browser workspace', command_center: 'Workspace command center', command_caption: 'Recall tabs, saved links, snapshots and recent history, or run a command', command_hint: 'Type > for commands', search_placeholder: 'Search tabs, saved links, snapshots and 30-day history…', search_results: 'Search results',
    quick_access: 'Quick access', import: 'Import', export: 'Export', add_site: '+ Add site', add_shortcut: 'Add a shortcut', edit_shortcut: 'Edit shortcut', save_changes: 'Save changes', save_shortcut: 'Save shortcut', name: 'Name', name_placeholder: 'For example, Gmail', website_address: 'Website address', tags: 'Tags', note: 'Note', tags_placeholder: 'For example, work, research', shortcut_note_placeholder: 'Optional context for this shortcut',
    sessions: 'Sessions', sessions_description: 'Reusable snapshots of the tabs in this workspace. Opening a session only restores pages that are not already open.', session_name: 'Session name', session_name_placeholder: 'For example, Friday research roundup', save_current_tabs: 'Save current tabs', open_missing: 'Open missing', delete: 'Delete',
    switch_to_dark: 'Switch to dark theme', switch_to_light: 'Switch to light theme', day: 'Day', night: 'Night', close_extras: 'Close extras', dupe_prefix: 'You have ', dupe_suffix: ' Tab-Launch&Clear tabs open. Keep just this one?', right_now: 'Right now', open_tabs: 'Open tabs', saved_for_later: 'Saved for later', nothing_saved: 'Nothing saved. Living in the moment.', edit_saved_item: 'Edit saved item', saved_note_placeholder: 'Optional context for this saved link', save_details: 'Save details', archive: 'Archive', archive_search_placeholder: 'Search archived tabs...',
    quick_access_empty: 'Add the websites you use every day', no_valid_shortcuts: 'No valid Quick access shortcuts were found in that TXT file', imported_shortcuts: 'Imported {added}; skipped {skipped} duplicate{suffix}', imported_shortcuts_only: 'Imported {count} shortcut{suffix}', all_shortcuts_saved: 'All imported shortcuts are already saved',
    session_untitled: 'Untitled session', session_meta: '{count} tab{suffix} · captured {when}', session_count: '{count} saved', session_empty: 'Capture the tabs you are working with now, then reopen only the missing pages whenever you return to this workspace.', no_pages_to_capture: 'There are no web pages to capture', default_session_name: 'Session · {date}', captured_tabs: 'Captured {count} tab{suffix}', all_session_pages_open: 'Every page in this session is already open', opened_missing_tabs: 'Opened {count} missing tab{suffix}', session_deleted: 'Session deleted', backup_downloaded: 'Workspace backup downloaded', backup_merged: 'Backup merged: {shortcuts} shortcuts, {sessions} sessions',
    no_duplicate_tabs: 'No duplicate tabs to close', kept_duplicate_tabs: 'Kept one copy of {count} duplicate tab{suffix}', refresh_dashboard: 'Refresh dashboard', refresh_dashboard_meta: 'Reload open tabs and saved links', dashboard_refreshed: 'Dashboard refreshed', switch_theme: 'Switch theme', switch_theme_meta: 'Toggle between day and night mode', close_duplicate_tabs: 'Close duplicate tabs', close_duplicate_tabs_meta: 'Keep one copy of every matching URL', show_saved: 'Show Saved for later', show_saved_meta: 'Jump to your reading queue', capture_current_tabs: 'Capture current tabs', capture_current_tabs_meta: 'Save this workspace as a reusable session', show_sessions: 'Show Sessions', show_sessions_meta: 'Jump to reusable tab snapshots', export_backup: 'Export workspace backup', export_backup_meta: 'Download your local data as JSON',
    category_open_tabs: 'Open tabs', category_quick_access: 'Quick access', category_saved_for_later: 'Saved for later', category_web_search: 'Web search', state_saved: 'Saved for later', state_archive: 'Archive', search_google: 'Search Google for “{query}”', web_search_meta: 'Open web search in this tab', no_matching_commands: 'No matching commands', no_matching_local_results: 'No matching local results', search_action_failed: 'That search action could not be completed',
    domains_count: '{count} domains', close_all_tabs: 'Close all {count} tabs', item_count: '{count} item{suffix}', edit_item: 'Edit: {title}', saved_item_updated: 'Saved item details updated', workspace_exists: 'A workspace with that name already exists', workspace_created: 'Workspace “{name}” created', invalid_backup: 'Could not restore that backup. Please choose a Tab-Launch&Clear JSON backup.', import_failed: 'Could not import that file. Please use a Quick access TXT export.', tabs_open_count: '{count} tab{suffix} open', duplicate_count: '{count} duplicate{suffix}', close_domain_tabs: 'Close all {count} tab{suffix}', close_duplicate_count: 'Close {count} duplicate{suffix}', tabs_label: 'tabs', save_for_later_title: 'Save for later', close_tab_title: 'Close this tab',
    greeting_morning: 'Good morning', greeting_afternoon: 'Good afternoon', greeting_evening: 'Good evening', personal_project: 'Personal Coding Project',
    history_toggle: 'History', history_kicker: 'Browser trail', recent_history: 'Recently opened', history_description: 'Pages visited during the last seven days. This list comes directly from your local browser history.', history_loading: 'Loading recent pages…', history_show: 'Show recent history', history_hide: 'Hide recent history', history_close: 'Close history', history_empty: 'No recent web pages were found.', history_error: 'Recent history could not be loaded. Reload the extension and confirm the History permission.', history_today: 'Today', history_yesterday: 'Yesterday', history_earlier: 'Earlier',
  },
  zh: {
    search_web: '使用 {engine} 搜索“{query}”',
    language_selector: '语言选择', beijing_time: '北京时间', workspace_selector: '工作区选择', workspace: '工作区', personal_workspace: '个人', choose_workspace: '选择工作区', new_workspace: '+ 新建工作区', capture_tabs: '保存当前标签页', backup: '备份', restore: '恢复', workspace_name_placeholder: '例如：工作', create: '创建', cancel: '取消',
    search_workspace: '搜索浏览工作区', command_center: '工作区命令中心', command_caption: '找回标签页、保存链接、快照与历史，或执行命令', command_hint: '输入 > 使用命令', search_placeholder: '搜索标签页、保存链接、快照及最近 30 天历史…', search_results: '搜索结果',
    quick_access: '快捷入口', import: '导入', export: '导出', add_site: '+ 添加网站', add_shortcut: '添加快捷方式', edit_shortcut: '编辑快捷方式', save_changes: '保存修改', save_shortcut: '保存快捷方式', name: '名称', name_placeholder: '例如：Gmail', website_address: '网站地址', tags: '标签', note: '备注', tags_placeholder: '例如：工作、研究', shortcut_note_placeholder: '为此快捷方式添加可选说明',
    sessions: '会话快照', sessions_description: '保存当前工作区的标签页快照。重新打开时只会恢复尚未打开的网页。', session_name: '会话名称', session_name_placeholder: '例如：周五研究整理', save_current_tabs: '保存当前标签页', open_missing: '打开缺失页', delete: '删除',
    switch_to_dark: '切换至夜间模式', switch_to_light: '切换至日间模式', day: '日间', night: '夜间', close_extras: '关闭多余页面', dupe_prefix: '当前已打开 ', dupe_suffix: ' 个 Tab-Launch&Clear 标签页。只保留当前这一页吗？', right_now: '当前', open_tabs: '打开的标签页', saved_for_later: '稍后阅读', nothing_saved: '暂无保存内容，享受当下。', edit_saved_item: '编辑保存项', saved_note_placeholder: '为此保存链接添加可选说明', save_details: '保存详情', archive: '归档', archive_search_placeholder: '搜索已归档标签页…',
    quick_access_empty: '添加你每天都会使用的网站', no_valid_shortcuts: '该 TXT 文件中没有找到有效的快捷入口', imported_shortcuts: '已导入 {added} 个，跳过 {skipped} 个重复项', imported_shortcuts_only: '已导入 {count} 个快捷入口', all_shortcuts_saved: '导入的快捷入口均已保存',
    session_untitled: '未命名会话', session_meta: '{count} 个标签页 · 保存于 {when}', session_count: '已保存 {count} 个', session_empty: '保存你正在处理的标签页；回到这个工作区时，只需补开尚未打开的页面。', no_pages_to_capture: '没有可保存的网页标签页', default_session_name: '会话 · {date}', captured_tabs: '已保存 {count} 个标签页', all_session_pages_open: '此会话的所有网页均已打开', opened_missing_tabs: '已打开 {count} 个缺失标签页', session_deleted: '会话已删除', backup_downloaded: '工作区备份已下载', backup_merged: '备份已合并：{shortcuts} 个快捷入口，{sessions} 个会话',
    no_duplicate_tabs: '没有重复标签页', kept_duplicate_tabs: '已保留 {count} 组重复标签页中的一个副本', refresh_dashboard: '刷新工作台', refresh_dashboard_meta: '重新加载打开的标签页和保存链接', dashboard_refreshed: '工作台已刷新', switch_theme: '切换主题', switch_theme_meta: '切换日间和夜间模式', close_duplicate_tabs: '关闭重复标签页', close_duplicate_tabs_meta: '每个重复网址保留一个副本', show_saved: '显示稍后阅读', show_saved_meta: '跳转至阅读队列', capture_current_tabs: '保存当前标签页', capture_current_tabs_meta: '将此工作区保存为可复用会话', show_sessions: '显示会话快照', show_sessions_meta: '跳转至可复用标签页快照', export_backup: '导出工作区备份', export_backup_meta: '将本地数据下载为 JSON 文件',
    category_open_tabs: '打开的标签页', category_quick_access: '快捷入口', category_saved_for_later: '稍后阅读', category_web_search: '网页搜索', state_saved: '稍后阅读', state_archive: '归档', search_google: '使用 Google 搜索“{query}”', web_search_meta: '在当前标签页中打开网页搜索', no_matching_commands: '没有匹配的命令', no_matching_local_results: '没有匹配的本地结果', search_action_failed: '无法完成该搜索操作',
    domains_count: '{count} 个域名', close_all_tabs: '关闭全部 {count} 个标签页', item_count: '{count} 项', edit_item: '编辑：{title}', saved_item_updated: '保存项详情已更新', workspace_exists: '已存在同名工作区', workspace_created: '工作区“{name}”已创建', invalid_backup: '无法恢复该备份。请选择 Tab-Launch&Clear 的 JSON 备份文件。', import_failed: '无法导入该文件。请选择 Quick access 导出的 TXT 文件。', tabs_open_count: '已打开 {count} 个标签页', duplicate_count: '{count} 个重复项', close_domain_tabs: '关闭全部 {count} 个标签页', close_duplicate_count: '关闭 {count} 个重复项', tabs_label: '标签页', save_for_later_title: '保存以便稍后阅读', close_tab_title: '关闭此标签页',
    greeting_morning: '早上好', greeting_afternoon: '下午好', greeting_evening: '晚上好', personal_project: '个人编码项目',
    history_toggle: '历史', history_kicker: '浏览轨迹', recent_history: '最近打开', history_description: '显示最近七天访问过的网页，数据直接读取自本地浏览器历史记录。', history_loading: '正在加载最近页面…', history_show: '显示最近历史记录', history_hide: '隐藏最近历史记录', history_close: '关闭历史记录', history_empty: '最近没有找到访问过的网页。', history_error: '无法读取最近历史记录。请重新加载扩展并确认已授予历史记录权限。', history_today: '今天', history_yesterday: '昨天', history_earlier: '更早',
  },
  ja: {
    search_web: '{engine} で「{query}」を検索',
    language_selector: '言語を選択', beijing_time: '北京時間', workspace_selector: 'ワークスペース選択', workspace: 'ワークスペース', personal_workspace: '個人', choose_workspace: 'ワークスペースを選択', new_workspace: '+ 新しいワークスペース', capture_tabs: 'タブを保存', backup: 'バックアップ', restore: '復元', workspace_name_placeholder: '例：仕事', create: '作成', cancel: 'キャンセル',
    search_workspace: 'ブラウザのワークスペースを検索', command_center: 'ワークスペース・コマンドセンター', command_caption: 'タブ、保存済みリンク、スナップショット、履歴を検索、またはコマンドを実行', command_hint: '> を入力してコマンドを使用', search_placeholder: 'タブ、保存済みリンク、スナップショット、過去30日の履歴を検索…', search_results: '検索結果',
    quick_access: 'クイックアクセス', import: 'インポート', export: 'エクスポート', add_site: '+ サイトを追加', add_shortcut: 'ショートカットを追加', edit_shortcut: 'ショートカットを編集', save_changes: '変更を保存', save_shortcut: 'ショートカットを保存', name: '名前', name_placeholder: '例：Gmail', website_address: 'ウェブサイトのアドレス', tags: 'タグ', note: 'メモ', tags_placeholder: '例：仕事、リサーチ', shortcut_note_placeholder: 'このショートカットの補足（任意）',
    sessions: 'セッション', sessions_description: 'このワークスペースのタブを再利用できるスナップショットとして保存します。まだ開いていないページだけを復元します。', session_name: 'セッション名', session_name_placeholder: '例：金曜日のリサーチ', save_current_tabs: '現在のタブを保存', open_missing: '未表示を開く', delete: '削除',
    switch_to_dark: 'ダークテーマに切り替え', switch_to_light: 'ライトテーマに切り替え', day: '昼', night: '夜', close_extras: '余分なページを閉じる', dupe_prefix: 'Tab-Launch&Clear のタブが ', dupe_suffix: ' 件開いています。現在のタブだけを残しますか？', right_now: '現在', open_tabs: '開いているタブ', saved_for_later: '後で読む', nothing_saved: '保存済みの項目はありません。', edit_saved_item: '保存済み項目を編集', saved_note_placeholder: 'この保存済みリンクの補足（任意）', save_details: '詳細を保存', archive: 'アーカイブ', archive_search_placeholder: 'アーカイブしたタブを検索…',
    quick_access_empty: '毎日使うウェブサイトを追加', no_valid_shortcuts: 'この TXT ファイルには有効なクイックアクセス項目がありません', imported_shortcuts: '{added} 件をインポート、重複 {skipped} 件をスキップ', imported_shortcuts_only: '{count} 件のショートカットをインポート', all_shortcuts_saved: 'インポートしたショートカットはすべて保存済みです',
    session_untitled: '無題のセッション', session_meta: '{count} タブ · 保存 {when}', session_count: '{count} 件保存済み', session_empty: '今作業しているタブを保存すると、このワークスペースに戻ったとき未表示のページだけを開けます。', no_pages_to_capture: '保存できるウェブページがありません', default_session_name: 'セッション · {date}', captured_tabs: '{count} タブを保存しました', all_session_pages_open: 'このセッションのページはすべて開いています', opened_missing_tabs: '未表示のタブを {count} 件開きました', session_deleted: 'セッションを削除しました', backup_downloaded: 'ワークスペースのバックアップをダウンロードしました', backup_merged: 'バックアップを統合しました：ショートカット {shortcuts} 件、セッション {sessions} 件',
    no_duplicate_tabs: '重複するタブはありません', kept_duplicate_tabs: '重複タブ {count} 組で各 1 件を保持しました', refresh_dashboard: 'ダッシュボードを更新', refresh_dashboard_meta: '開いているタブと保存済みリンクを再読み込み', dashboard_refreshed: 'ダッシュボードを更新しました', switch_theme: 'テーマを切り替え', switch_theme_meta: '昼と夜のテーマを切り替え', close_duplicate_tabs: '重複タブを閉じる', close_duplicate_tabs_meta: '同じ URL は 1 件だけ残す', show_saved: '後で読むを表示', show_saved_meta: 'リーディングキューへ移動', capture_current_tabs: '現在のタブを保存', capture_current_tabs_meta: 'このワークスペースを再利用できるセッションとして保存', show_sessions: 'セッションを表示', show_sessions_meta: '再利用できるタブのスナップショットへ移動', export_backup: 'ワークスペースをバックアップ', export_backup_meta: 'ローカルデータを JSON としてダウンロード',
    category_open_tabs: '開いているタブ', category_quick_access: 'クイックアクセス', category_saved_for_later: '後で読む', category_web_search: 'ウェブ検索', state_saved: '後で読む', state_archive: 'アーカイブ', search_google: 'Google で「{query}」を検索', web_search_meta: 'このタブでウェブ検索を開く', no_matching_commands: '一致するコマンドはありません', no_matching_local_results: '一致するローカル結果はありません', search_action_failed: 'この検索操作を完了できませんでした',
    domains_count: '{count} ドメイン', close_all_tabs: 'すべての {count} タブを閉じる', item_count: '{count} 件', edit_item: '編集：{title}', saved_item_updated: '保存済み項目の詳細を更新しました', workspace_exists: '同じ名前のワークスペースが既にあります', workspace_created: 'ワークスペース「{name}」を作成しました', invalid_backup: 'このバックアップは復元できません。Tab-Launch&Clear の JSON バックアップを選択してください。', import_failed: 'このファイルはインポートできません。Quick access の TXT エクスポートを選択してください。', tabs_open_count: '{count} タブを開いています', duplicate_count: '重複 {count} 件', close_domain_tabs: 'すべての {count} タブを閉じる', close_duplicate_count: '重複 {count} 件を閉じる', tabs_label: 'タブ', save_for_later_title: '後で読むに保存', close_tab_title: 'このタブを閉じる',
    greeting_morning: 'おはようございます', greeting_afternoon: 'こんにちは', greeting_evening: 'こんばんは', personal_project: '個人コーディングプロジェクト',
    history_toggle: '履歴', history_kicker: 'ブラウザの軌跡', recent_history: '最近開いたページ', history_description: '過去7日間にアクセスしたページです。データはローカルのブラウザ履歴から直接読み取ります。', history_loading: '最近のページを読み込んでいます…', history_show: '最近の履歴を表示', history_hide: '最近の履歴を隠す', history_close: '履歴を閉じる', history_empty: '最近アクセスしたウェブページはありません。', history_error: '最近の履歴を読み込めませんでした。拡張機能を再読み込みし、履歴の権限を確認してください。', history_today: '今日', history_yesterday: '昨日', history_earlier: '以前',
  },
};
let activeLanguage = 'en';
let quickAccessEditingId = null;
let deferredEditingId = null;
let activeWorkspaceId = DEFAULT_WORKSPACE.id;

function normaliseLanguage(value) {
  if (value === 'zh' || String(value || '').toLowerCase().startsWith('zh')) return 'zh';
  if (value === 'ja' || String(value || '').toLowerCase().startsWith('ja')) return 'ja';
  return 'en';
}

function t(key, values = {}) {
  const template = UI_TEXT[activeLanguage]?.[key] || UI_TEXT.en[key] || key;
  return template.replace(/\{(\w+)\}/g, (_, name) => String(values[name] ?? ''));
}

function pluralSuffix(count) {
  return activeLanguage === 'en' && count !== 1 ? 's' : '';
}

function applyStaticTranslations() {
  document.documentElement.lang = activeLanguage === 'zh' ? 'zh-CN' : activeLanguage === 'ja' ? 'ja' : 'en';
  document.querySelectorAll('[data-i18n]').forEach(element => { element.textContent = t(element.dataset.i18n); });
  document.querySelectorAll('[data-i18n-placeholder]').forEach(element => { element.placeholder = t(element.dataset.i18nPlaceholder); });
  document.querySelectorAll('[data-i18n-title]').forEach(element => { element.title = t(element.dataset.i18nTitle); });
  document.querySelectorAll('[data-i18n-aria-label]').forEach(element => { element.setAttribute('aria-label', t(element.dataset.i18nAriaLabel)); });
  document.querySelectorAll('[data-language]').forEach(button => {
    const isActive = button.dataset.language === activeLanguage;
    button.classList.toggle('is-active', isActive);
    button.setAttribute('aria-pressed', String(isActive));
  });
}

async function initialiseDashboardLanguage() {
  const { [LANGUAGE_STORAGE_KEY]: savedLanguage } = await chrome.storage.local.get(LANGUAGE_STORAGE_KEY);
  activeLanguage = normaliseLanguage(savedLanguage || navigator.language);
  applyStaticTranslations();
}

async function setDashboardLanguage(language) {
  activeLanguage = normaliseLanguage(language);
  applyStaticTranslations();
  await chrome.storage.local.set({ [LANGUAGE_STORAGE_KEY]: activeLanguage });
  applyDashboardTheme(document.documentElement.dataset.theme || 'light');
  await renderWorkspaceSwitcher();
  await renderDashboard();
  if (recentHistoryItems.length > 0) renderRecentHistory();
  const historyIsOpen = document.getElementById('historyDrawer')?.classList.contains('is-open') || false;
  updateHistoryDrawerControls(historyIsOpen);
  clearGlobalSearch();
}
