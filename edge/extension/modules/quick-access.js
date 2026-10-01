function applyDashboardTheme(theme) {
  const isDark = theme === 'dark';
  document.documentElement.dataset.theme = isDark ? 'dark' : 'light';

  const toggle = document.getElementById('themeToggle');
  if (!toggle) return;
  toggle.setAttribute('aria-pressed', String(isDark));
  toggle.title = isDark ? t('switch_to_light') : t('switch_to_dark');
  toggle.querySelector('.theme-toggle-icon').textContent = isDark ? '☀' : '☾';
  toggle.querySelector('.theme-toggle-label').textContent = isDark ? t('day') : t('night');
}

async function initialiseDashboardTheme() {
  try {
    const { [DASHBOARD_THEME_KEY]: savedTheme = 'light' } = await chrome.storage.local.get(DASHBOARD_THEME_KEY);
    applyDashboardTheme(savedTheme);
  } catch {
    applyDashboardTheme('light');
  }
}

function normaliseShortcutUrl(value) {
  const valueWithProtocol = /^[a-z][a-z\d+.-]*:/i.test(value) ? value : `https://${value}`;
  const parsed = new URL(valueWithProtocol);
  if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('Only http and https websites are supported');
  return parsed.href;
}

function shortcutName(name, url) {
  if (name.trim()) return name.trim();
  try { return new URL(url).hostname.replace(/^www\./, ''); }
  catch { return url; }
}

function createShortcutId() {
  if (typeof globalThis.crypto?.randomUUID === 'function') return globalThis.crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>'"]/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
  }[char]));
}

function renderQuickAccessItem(shortcut) {
  let domain = '';
  try { domain = new URL(shortcut.url).hostname; } catch {}
  const favicon = domain ? escapeHtml(localFaviconUrl(shortcut.url, 64)) : '';
  const safeName = escapeHtml(shortcut.name);
  const safeUrl = escapeHtml(ContextCore.safeHref(shortcut.url));
  const initials = escapeHtml(shortcut.name.trim().slice(0, 1).toUpperCase() || '•');
  const safeId = escapeHtml(shortcut.id);
  const tags = normaliseTags(shortcut.tags);
  const tagsMarkup = tags.length
    ? `<span class="quick-access-tags">${tags.slice(0, 2).map(tag => `<span>${escapeHtml(tag)}</span>`).join('')}</span>`
    : '';
  return `
    <div class="quick-access-item" draggable="true" data-shortcut-id="${safeId}">
      <a class="quick-access-link" href="${safeUrl}" title="Open ${safeName}">
        <span class="quick-access-icon" aria-hidden="true">
          ${favicon ? `<img src="${favicon}" alt="">` : ''}
          <span class="quick-access-initial">${initials}</span>
        </span>
        <span class="quick-access-name">${safeName}</span>
        ${tagsMarkup}
      </a>
      <div class="quick-access-actions">
        <button class="quick-access-edit" data-action="edit-quick-access" data-shortcut-id="${safeId}" title="Edit ${safeName}" aria-label="Edit ${safeName}">✎</button>
        <button class="quick-access-remove" data-action="remove-quick-access" data-shortcut-id="${safeId}" title="Remove ${safeName}" aria-label="Remove ${safeName}">×</button>
      </div>
    </div>`;
}

async function renderQuickAccess() {
  const grid = document.getElementById('quickAccessGrid');
  if (!grid) return;
  const shortcuts = (await getQuickAccess()).filter(shortcut => workspaceIdFor(shortcut) === getActiveWorkspaceId());
  grid.innerHTML = shortcuts.length
    ? shortcuts.map(renderQuickAccessItem).join('')
    : `<button class="quick-access-empty" data-action="show-quick-access-form">${t('quick_access_empty')}</button>`;
}

function showQuickAccessForm(shortcut = null) {
  const form = document.getElementById('quickAccessForm');
  if (!form) return;
  const title = document.getElementById('quickAccessFormTitle');
  const submit = document.getElementById('quickAccessSubmit');
  const nameInput = document.getElementById('quickAccessName');
  const urlInput = document.getElementById('quickAccessUrl');
  const tagsInput = document.getElementById('quickAccessTags');
  const noteInput = document.getElementById('quickAccessNote');

  quickAccessEditingId = shortcut?.id || null;
  if (shortcut) {
    if (nameInput) nameInput.value = shortcut.name;
    if (urlInput) urlInput.value = shortcut.url;
    if (tagsInput) tagsInput.value = normaliseTags(shortcut.tags).join(', ');
    if (noteInput) noteInput.value = shortcut.note || '';
    if (title) title.textContent = t('edit_shortcut');
    if (submit) submit.textContent = t('save_changes');
  } else {
    form.reset();
    if (title) title.textContent = t('add_shortcut');
    if (submit) submit.textContent = t('save_shortcut');
  }
  form.style.display = 'grid';
  nameInput?.focus();
}

function hideQuickAccessForm() {
  const form = document.getElementById('quickAccessForm');
  if (!form) return;
  form.reset();
  quickAccessEditingId = null;
  form.style.display = 'none';
}

function exportQuickAccess(shortcuts) {
  const lines = [
    'Tab-Launch&Clear — Quick access',
    `Exported: ${new Date().toLocaleString()}`,
    '',
    'Name\tWebsite address\tTags\tNote',
    ...shortcuts.map(shortcut => `${shortcut.name}\t${shortcut.url}\t${normaliseTags(shortcut.tags).join(', ')}\t${String(shortcut.note || '').replace(/[\r\n\t]+/g, ' ')}`),
    '',
  ];
  const file = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(file);
  const download = document.createElement('a');
  download.href = url;
  download.download = `quick-access-${new Date().toISOString().slice(0, 10)}.txt`;
  document.body.append(download);
  download.click();
  download.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function parseQuickAccessImport(text) {
  const lines = String(text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  const headerIndex = lines.findIndex(line => line.trim().toLowerCase().startsWith('name\twebsite address'));
  const records = headerIndex >= 0 ? lines.slice(headerIndex + 1) : lines;

  return records.flatMap(line => {
    const separator = line.indexOf('\t');
    if (separator < 0) return [];

    const [name = '', rawUrl = '', rawTags = '', ...noteParts] = line.split('\t');
    try {
      const url = normaliseShortcutUrl(rawUrl);
      return [{ id: createShortcutId(), name: shortcutName(name, url), url, workspaceId: getActiveWorkspaceId(), tags: normaliseTags(rawTags), note: noteParts.join('\t').trim().slice(0, 240) }];
    } catch {
      return [];
    }
  });
}

async function importQuickAccess(file) {
  if (file.size > 1024 * 1024) throw new Error('The import file is too large');

  const importedShortcuts = parseQuickAccessImport(await file.text());
  if (importedShortcuts.length === 0) {
    showToast(t('no_valid_shortcuts'));
    return;
  }

  const shortcuts = await getQuickAccess();
  const savedUrls = new Set(shortcuts.filter(shortcut => workspaceIdFor(shortcut) === getActiveWorkspaceId()).map(shortcut => shortcut.url));
  let added = 0;
  let skipped = 0;

  for (const shortcut of importedShortcuts) {
    if (savedUrls.has(shortcut.url)) {
      skipped += 1;
      continue;
    }
    savedUrls.add(shortcut.url);
    shortcuts.push(shortcut);
    added += 1;
  }

  if (added > 0) {
    await saveQuickAccess(shortcuts);
    await renderQuickAccess();
  }

  if (added > 0 && skipped > 0) showToast(t('imported_shortcuts', { added, skipped, suffix: pluralSuffix(skipped) }));
  else if (added > 0) showToast(t('imported_shortcuts_only', { count: added, suffix: pluralSuffix(added) }));
  else showToast(t('all_shortcuts_saved'));
}


/* ----------------------------------------------------------------
   SESSIONS AND WORKSPACE BACKUP — portable, local-first continuity
   ---------------------------------------------------------------- */
