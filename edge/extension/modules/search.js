const GLOBAL_SEARCH_LIMIT = 6;
const WEB_SEARCH_PROVIDER = chrome.runtime.getManifest?.()?.name?.endsWith('for Edge')
  ? { name: 'Bing', url: 'https://www.bing.com/search' }
  : { name: 'Google', url: 'https://www.google.com/search' };
let globalSearchResults = [];
let selectedGlobalSearchIndex = -1;
let globalSearchRequest = 0;

function searchText(value) {
  return String(value || '').toLocaleLowerCase();
}

function searchMatches(query, ...values) {
  const needle = searchText(query).trim();
  return values.some(value => searchText(value).includes(needle));
}

function searchHostname(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); }
  catch { return url || ''; }
}

async function toggleDashboardTheme() {
  const nextTheme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  applyDashboardTheme(nextTheme);
  await chrome.storage.local.set({ [DASHBOARD_THEME_KEY]: nextTheme });
}

async function closeAllDuplicateTabs() {
  await fetchOpenTabs();
  const counts = new Map();
  for (const tab of getRealTabs()) counts.set(tab.url, (counts.get(tab.url) || 0) + 1);
  const duplicateUrls = [...counts].filter(([, count]) => count > 1).map(([url]) => url);

  if (duplicateUrls.length === 0) {
    showToast(t('no_duplicate_tabs'));
    return;
  }

  await closeDuplicateTabs(duplicateUrls, true);
  await renderDashboard();
  showToast(t('kept_duplicate_tabs', { count: duplicateUrls.length, suffix: pluralSuffix(duplicateUrls.length) }));
}

function getSearchCommands(query) {
  const commandQuery = query.slice(1).trim();
  const commands = [
    { title: t('park_workspace'), meta: t('park_help'), keywords: 'park pause workspace 暂存', run: () => showContextDialog('park') },
    { title: t('resume_workspace'), meta: t('resume_help'), keywords: 'resume workspace 恢复', run: () => showContextDialog('resume') },
    {
      title: t('refresh_dashboard'),
      meta: t('refresh_dashboard_meta'),
      keywords: 'refresh reload tabs dashboard',
      run: async () => { await renderDashboard(); showToast(t('dashboard_refreshed')); },
    },
    {
      title: t('switch_theme'),
      meta: t('switch_theme_meta'),
      keywords: 'theme day night dark light',
      run: async () => { await toggleDashboardTheme(); },
    },
    {
      title: t('close_duplicate_tabs'),
      meta: t('close_duplicate_tabs_meta'),
      keywords: 'close duplicate duplicates tabs clean',
      run: closeAllDuplicateTabs,
    },
    {
      title: t('show_saved'),
      meta: t('show_saved_meta'),
      keywords: 'saved later reading queue',
      run: async () => document.getElementById('deferredColumn')?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
    },
    {
      title: t('capture_current_tabs'),
      meta: t('capture_current_tabs_meta'),
      keywords: 'capture save tabs session snapshot',
      run: async () => showSessionForm(),
    },
    {
      title: t('show_sessions'),
      meta: t('show_sessions_meta'),
      keywords: 'sessions snapshots restore reopen tabs',
      run: async () => document.getElementById('sessionLibrary')?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
    },
    {
      title: t('export_backup'),
      meta: t('export_backup_meta'),
      keywords: 'export backup download json migrate',
      run: exportWorkspaceBackup,
    },
  ];

  return commands
    .filter(command => searchMatches(commandQuery, command.title, command.meta, command.keywords))
    .map(command => ({ category: 'Commands', type: 'command', icon: '›', ...command }));
}

async function collectGlobalSearchResults(query) {
  if (query.startsWith('>')) return getSearchCommands(query);

  await fetchOpenTabs();
  const [{ active, archived }, shortcuts, workspaces, sessions, context, history] = await Promise.all([
    getSavedTabs(), getQuickAccess(), getWorkspaces(), getWorkspaceSessions(), contextRequest('state'),
    searchLocalHistory({ text: query, startTime: Date.now() - 30 * 24 * 60 * 60 * 1000, maxResults: 60 }).catch(() => null),
  ]);
  const workspaceNames = new Map(workspaces.map(workspace => [workspace.id, workspace.name]));
  const results = [];

  const tabResults = openTabs.filter(tab => ContextCore.safeUrl(tab.url))
    .filter(tab => searchMatches(query, tab.title, tab.url, searchHostname(tab.url)))
    .slice(0, GLOBAL_SEARCH_LIMIT)
    .map(tab => ({
      category: t('category_open_tabs'),
      type: 'tab',
      tabId: tab.id,
      icon: '↗',
      title: tab.title || searchHostname(tab.url),
      meta: `${workspaceNames.get(contextOwners[tab.id]) || t("unassigned")} · ${searchHostname(tab.url)}`,
      url: tab.url,
    }));
  results.push(...tabResults);

  const shortcutResults = shortcuts
    .filter(shortcut => searchMatches(query, shortcut.name, shortcut.url, shortcut.note, normaliseTags(shortcut.tags).join(' '), searchHostname(shortcut.url)))
    .slice(0, GLOBAL_SEARCH_LIMIT)
    .map(shortcut => ({
      category: t('category_quick_access'),
      type: 'shortcut',
      workspaceId: workspaceIdFor(shortcut),
      icon: '◆',
      title: shortcut.name,
      meta: `${workspaceNames.get(workspaceIdFor(shortcut)) || DEFAULT_WORKSPACE.name} · ${searchHostname(shortcut.url)}`,
      url: shortcut.url,
    }));
  results.push(...shortcutResults);

  const savedResults = [...active.map(item => ({ ...item, state: t('state_saved') })), ...archived.map(item => ({ ...item, state: t('state_archive') }))]
    .filter(item => searchMatches(query, item.title, item.url, item.note, normaliseTags(item.tags).join(' '), searchHostname(item.url)))
    .slice(0, GLOBAL_SEARCH_LIMIT)
    .map(item => ({
      category: t('category_saved_for_later'),
      type: 'saved',
      workspaceId: workspaceIdFor(item),
      icon: '□',
      title: item.title || searchHostname(item.url),
      meta: `${workspaceNames.get(workspaceIdFor(item)) || DEFAULT_WORKSPACE.name} · ${item.state}`,
      url: item.url,
    }));
  results.push(...savedResults);

  const snapshots = [...sessions.map(s => ({ ...s, source: t('sessions') })), ...context.workspaceSnapshots.map(s => ({ ...s, source: t('state_history') }))];
  for (const source of [t('sessions'), t('state_history')]) {
    const matches = snapshots.filter(s => s.source === source).flatMap(s => s.tabs.filter(tab => searchMatches(query, tab.title, tab.url, s.title)).map(tab => ({
      category: source, type: 'recall', icon: '◷', title: tab.title || searchHostname(tab.url), url: tab.url, workspaceId: s.workspaceId,
      meta: `${workspaceNames.get(s.workspaceId) || 'Personal'} · ${s.title} · ${timeAgo(s.createdAt)}`,
    }))).slice(0, GLOBAL_SEARCH_LIMIT);
    results.push(...matches);
  }
  results.push(...(history || []).filter(item => ContextCore.safeUrl(item.url)).slice(0, GLOBAL_SEARCH_LIMIT).map(item => ({
    category: t('recent_history'), type: 'recall', icon: '↶', title: item.title || searchHostname(item.url), url: item.url,
    meta: `${searchHostname(item.url)} · ${timeAgo(item.lastVisitTime)}`,
  })));
  if (history === null) results.push({ category: t('recent_history'), type: 'notice', icon: '!', title: t('history_error'), meta: '' });

  results.push({
    category: t('category_web_search'),
    type: 'web',
    icon: '⌕',
    title: t('search_web', { engine: WEB_SEARCH_PROVIDER.name, query }),
    meta: t('web_search_meta'),
    query,
  });

  return results;
}

function renderGlobalSearchResults() {
  const container = document.getElementById('globalSearchResults');
  const input = document.getElementById('globalSearchInput');
  if (!container || !input) return;

  container.replaceChildren();
  input.setAttribute('aria-expanded', String(globalSearchResults.length > 0));
  container.hidden = globalSearchResults.length === 0;

  if (globalSearchResults.length === 0) {
    if (input.value.trim()) {
      const empty = document.createElement('div');
      empty.className = 'global-search-empty';
      empty.textContent = input.value.startsWith('>') ? t('no_matching_commands') : t('no_matching_local_results');
      container.append(empty);
      container.hidden = false;
    }
    return;
  }

  const groups = new Map();
  globalSearchResults.forEach((result, index) => {
    if (!groups.has(result.category)) groups.set(result.category, []);
    groups.get(result.category).push({ result, index });
  });

  for (const [category, entries] of groups) {
    const group = document.createElement('div');
    group.className = 'global-search-group';
    const heading = document.createElement('div');
    heading.className = 'global-search-group-title';
    heading.textContent = category;
    group.append(heading);

    for (const { result, index } of entries) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `global-search-result${index === selectedGlobalSearchIndex ? ' is-selected' : ''}`;
      button.dataset.searchIndex = String(index);
      button.setAttribute('role', 'option');
      button.setAttribute('aria-selected', String(index === selectedGlobalSearchIndex));

      const icon = document.createElement('span');
      icon.className = 'global-search-result-icon';
      icon.textContent = result.icon;
      const title = document.createElement('span');
      title.className = 'global-search-result-title';
      title.textContent = result.title;
      const meta = document.createElement('span');
      meta.className = 'global-search-result-meta';
      meta.textContent = result.meta;
      button.append(icon, title, meta);
      group.append(button);
    }
    container.append(group);
  }
}

function clearGlobalSearch(keepFocus = false) {
  const input = document.getElementById('globalSearchInput');
  const container = document.getElementById('globalSearchResults');
  globalSearchRequest += 1;
  globalSearchResults = [];
  selectedGlobalSearchIndex = -1;
  if (input) {
    input.value = '';
    input.setAttribute('aria-expanded', 'false');
    if (!keepFocus) input.blur();
  }
  if (container) {
    container.hidden = true;
    container.replaceChildren();
  }
}

async function runGlobalSearch(query) {
  const searchQuery = query.trim();
  if (!searchQuery) {
    clearGlobalSearch(true);
    return;
  }

  const request = ++globalSearchRequest;
  try {
    const results = await collectGlobalSearchResults(searchQuery);
    if (request !== globalSearchRequest) return;
    globalSearchResults = results;
    selectedGlobalSearchIndex = results.length ? 0 : -1;
    renderGlobalSearchResults();
  } catch (error) {
    console.error('[Tab-Launch&Clear] Global search failed:', error);
    globalSearchResults = [];
    selectedGlobalSearchIndex = -1;
    renderGlobalSearchResults();
  }
}

async function executeGlobalSearchResult(index) {
  const result = globalSearchResults[index];
  if (!result) return;

  try {
    if (result.type === 'command') {
      clearGlobalSearch();
      await result.run();
      return;
    }
    if (result.type === 'tab') {
      await focusTab(result.url, result.tabId);
      clearGlobalSearch();
      return;
    }
    if (result.type === 'web') {
      window.location.assign(`${WEB_SEARCH_PROVIDER.url}?q=${encodeURIComponent(result.query)}`);
      return;
    }
    if (result.type === 'notice') return;
    await openContextLink(result.url, result.workspaceId || getActiveWorkspaceId());
    clearGlobalSearch();
  } catch (error) {
    console.error('[Tab-Launch&Clear] Search action failed:', error);
    showToast(t('search_action_failed'));
  }
}


/* ----------------------------------------------------------------
   UI HELPERS
   ---------------------------------------------------------------- */

/**
 * playCloseSound()
 *
 * Plays a clean "swoosh" sound when tabs are closed.
 * Built entirely with the Web Audio API — no sound files needed.
 * A filtered noise sweep that descends in pitch, like air moving.
 */
