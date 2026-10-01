const HISTORY_LOOKBACK_MS = 7 * 24 * 60 * 60 * 1000;
const HISTORY_MAX_RESULTS = 80;
const HISTORY_CACHE_MS = 30 * 1000;
let recentHistoryItems = [];
let historyLastLoadedAt = 0;
let historyCloseTimer = null;

function isVisibleHistoryUrl(value) {
  try {
    const protocol = new URL(value).protocol;
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}

function historyDayKey(lastVisitTime) {
  const visited = new Date(lastVisitTime);
  const today = new Date();
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const startOfVisited = new Date(visited.getFullYear(), visited.getMonth(), visited.getDate()).getTime();
  const dayDifference = Math.round((startOfToday - startOfVisited) / 86400000);
  if (dayDifference <= 0) return 'history_today';
  if (dayDifference === 1) return 'history_yesterday';
  return 'history_earlier';
}

function historyItemMark(item) {
  const domain = searchHostname(item.url);
  return (domain.replace(/^www\./, '').match(/[a-z\d]/i)?.[0] || item.title?.trim().slice(0, 1) || '•').toUpperCase();
}

function localFaviconUrl(pageUrl, size = 32) {
  const faviconUrl = new URL(chrome.runtime.getURL('/_favicon/'));
  faviconUrl.searchParams.set('pageUrl', pageUrl);
  faviconUrl.searchParams.set('size', String(size));
  return faviconUrl.href;
}

function renderRecentHistory(items = recentHistoryItems) {
  const list = document.getElementById('historyList');
  const status = document.getElementById('historyDrawerStatus');
  if (!list || !status) return;

  list.replaceChildren();
  if (items.length === 0) {
    status.hidden = true;
    list.innerHTML = `<div class="history-empty">${t('history_empty')}</div>`;
    return;
  }

  const groups = new Map([
    ['history_today', []],
    ['history_yesterday', []],
    ['history_earlier', []],
  ]);
  for (const item of items) groups.get(historyDayKey(item.lastVisitTime))?.push(item);

  for (const [groupKey, groupItems] of groups) {
    if (groupItems.length === 0) continue;
    const group = document.createElement('section');
    group.className = 'history-group';
    const heading = document.createElement('h3');
    heading.className = 'history-group-title';
    heading.textContent = t(groupKey);
    group.append(heading);

    for (const item of groupItems) {
      const link = document.createElement('a');
      link.className = 'history-item';
      link.href = item.url;
      link.target = '_blank';
      link.rel = 'noopener';
      link.title = item.title || item.url;

      const mark = document.createElement('span');
      mark.className = 'history-item-mark';
      mark.setAttribute('aria-hidden', 'true');

      const initial = document.createElement('span');
      initial.className = 'history-item-initial';
      initial.textContent = historyItemMark(item);

      const favicon = document.createElement('img');
      favicon.className = 'history-item-favicon';
      favicon.alt = '';
      favicon.addEventListener('load', () => mark.classList.add('has-favicon'), { once: true });
      favicon.addEventListener('error', () => favicon.remove(), { once: true });
      favicon.src = localFaviconUrl(item.url);
      mark.append(initial, favicon);

      const copy = document.createElement('span');
      copy.className = 'history-item-copy';
      const title = document.createElement('span');
      title.className = 'history-item-title';
      title.textContent = item.title || searchHostname(item.url);
      const domain = document.createElement('span');
      domain.className = 'history-item-domain';
      domain.textContent = searchHostname(item.url);
      copy.append(title, domain);

      const visited = document.createElement('time');
      visited.className = 'history-item-time';
      visited.dateTime = new Date(item.lastVisitTime).toISOString();
      visited.textContent = timeAgo(item.lastVisitTime);
      link.append(mark, copy, visited);
      const row = document.createElement('div'); row.className = 'history-row';
      const save = document.createElement('button'); save.type = 'button'; save.className = 'history-save';
      save.textContent = '+'; save.title = t('save_history'); save.dataset.action = 'save-history-context';
      save.dataset.url = item.url; save.dataset.title = item.title || item.url;
      row.append(link, save); group.append(row);
    }
    list.append(group);
  }
  status.hidden = true;
}

function searchLocalHistory(query) {
  return new Promise((resolve, reject) => {
    if (!chrome.history?.search) {
      reject(new Error('History API is unavailable'));
      return;
    }
    chrome.history.search(query, results => {
      const error = chrome.runtime.lastError;
      if (error) reject(new Error(error.message));
      else resolve(Array.isArray(results) ? results : []);
    });
  });
}

async function loadRecentHistory(force = false) {
  if (!force && recentHistoryItems.length > 0 && Date.now() - historyLastLoadedAt < HISTORY_CACHE_MS) {
    renderRecentHistory();
    return;
  }

  const list = document.getElementById('historyList');
  const status = document.getElementById('historyDrawerStatus');
  if (list) list.replaceChildren();
  if (status) {
    status.textContent = t('history_loading');
    status.hidden = false;
  }

  try {
    const results = await searchLocalHistory({
      text: '',
      startTime: Date.now() - HISTORY_LOOKBACK_MS,
      maxResults: HISTORY_MAX_RESULTS,
    });
    recentHistoryItems = results
      .filter(item => item?.url && item?.lastVisitTime && isVisibleHistoryUrl(item.url))
      .sort((a, b) => b.lastVisitTime - a.lastVisitTime);
    historyLastLoadedAt = Date.now();
    renderRecentHistory();
  } catch (error) {
    console.error('[Tab-Launch&Clear] Could not read browser history:', error);
    if (status) {
      status.textContent = t('history_error');
      status.hidden = false;
    }
  }
}

function cancelHistoryDrawerClose() {
  if (historyCloseTimer) clearTimeout(historyCloseTimer);
  historyCloseTimer = null;
}

function updateHistoryDrawerControls(isOpen) {
  const drawer = document.getElementById('historyDrawer');
  const toggle = document.getElementById('historyDrawerToggle');
  const edgeZone = document.getElementById('historyEdgeZone');
  if (!drawer || !toggle) return;
  drawer.classList.toggle('is-open', isOpen);
  drawer.setAttribute('aria-hidden', String(!isOpen));
  toggle.setAttribute('aria-expanded', String(isOpen));
  toggle.title = t(isOpen ? 'history_hide' : 'history_show');
  if (edgeZone) edgeZone.style.pointerEvents = isOpen ? 'none' : 'auto';
}

async function openHistoryDrawer() {
  cancelHistoryDrawerClose();
  updateHistoryDrawerControls(true);
  await loadRecentHistory();
}

function closeHistoryDrawer() {
  cancelHistoryDrawerClose();
  updateHistoryDrawerControls(false);
}

function scheduleHistoryDrawerClose() {
  cancelHistoryDrawerClose();
  historyCloseTimer = setTimeout(closeHistoryDrawer, 420);
}

function initialiseHistoryDrawer() {
  const drawer = document.getElementById('historyDrawer');
  const edgeZone = document.getElementById('historyEdgeZone');
  if (!drawer || !edgeZone) return;
  edgeZone.addEventListener('mouseenter', () => { void openHistoryDrawer(); });
  edgeZone.addEventListener('mouseleave', scheduleHistoryDrawerClose);
  drawer.addEventListener('mouseenter', cancelHistoryDrawerClose);
  drawer.addEventListener('mouseleave', scheduleHistoryDrawerClose);
  updateHistoryDrawerControls(false);
}

/**
 * getGreeting() — "Good morning / afternoon / evening"
 */
