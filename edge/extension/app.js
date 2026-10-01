document.addEventListener('click', async (e) => {
  // Walk up the DOM to find the nearest element with data-action
  const actionEl = e.target.closest('[data-action]');
  if (!actionEl) return;

  const action = actionEl.dataset.action;

  if (action === 'set-language') {
    await setDashboardLanguage(actionEl.dataset.language);
    return;
  }

  if (action === 'toggle-history-drawer') {
    const isOpen = document.getElementById('historyDrawer')?.classList.contains('is-open');
    if (isOpen) closeHistoryDrawer();
    else await openHistoryDrawer();
    return;
  }

  if (action === 'close-history-drawer') {
    closeHistoryDrawer();
    return;
  }

  if (action === 'show-workspace-form') {
    showWorkspaceForm();
    return;
  }

  if (action === 'hide-workspace-form') {
    hideWorkspaceForm();
    return;
  }

  if (action === 'show-session-form') {
    showSessionForm();
    return;
  }

  if (action === 'hide-session-form') {
    hideSessionForm();
    return;
  }

  if (action === 'open-session') {
    await openSessionMissing(actionEl.dataset.sessionId);
    return;
  }

  if (action === 'delete-session') {
    await deleteSession(actionEl.dataset.sessionId);
    return;
  }

  if (action === 'export-workspace-data') {
    await exportWorkspaceBackup();
    return;
  }

  if (action === 'import-workspace-data') {
    document.getElementById('workspaceDataImport')?.click();
    return;
  }

  // ---- Quick access launcher ----
  if (action === 'show-quick-access-form') {
    showQuickAccessForm();
    return;
  }

  if (action === 'edit-quick-access') {
    e.preventDefault();
    const shortcuts = await getQuickAccess();
    const shortcut = shortcuts.find(item => item.id === actionEl.dataset.shortcutId);
    if (shortcut) showQuickAccessForm(shortcut);
    return;
  }

  if (action === 'export-quick-access') {
    const shortcuts = (await getQuickAccess()).filter(shortcut => workspaceIdFor(shortcut) === getActiveWorkspaceId());
    if (shortcuts.length === 0) {
      showToast('Add a shortcut before exporting');
      return;
    }
    exportQuickAccess(shortcuts);
    showToast('Quick access exported as a TXT file');
    return;
  }

  if (action === 'import-quick-access') {
    document.getElementById('quickAccessImport')?.click();
    return;
  }

  if (action === 'toggle-theme') {
    await toggleDashboardTheme();
    return;
  }

  if (action === 'hide-quick-access-form') {
    hideQuickAccessForm();
    return;
  }

  if (action === 'edit-deferred') {
    await showDeferredEditor(actionEl.dataset.deferredId);
    return;
  }

  if (action === 'hide-deferred-editor') {
    hideDeferredEditor();
    return;
  }

  if (action === 'remove-quick-access') {
    e.preventDefault();
    const shortcutId = actionEl.dataset.shortcutId;
    const shortcuts = await getQuickAccess();
    await saveQuickAccess(shortcuts.filter(shortcut => shortcut.id !== shortcutId));
    await renderQuickAccess();
    showToast('Shortcut removed');
    return;
  }

  // ---- Close duplicate Tab Out tabs ----
  if (action === 'close-tabout-dupes') {
    await closeTabOutDupes();
    playCloseSound();
    const banner = document.getElementById('tabOutDupeBanner');
    if (banner) {
      banner.style.transition = 'opacity 0.4s';
      banner.style.opacity = '0';
      setTimeout(() => { banner.style.display = 'none'; banner.style.opacity = '1'; }, 400);
    }
    showToast('Closed extra Tab Out tabs');
    return;
  }

  const card = actionEl.closest('.mission-card');

  // ---- Expand overflow chips ("+N more") ----
  if (action === 'expand-chips') {
    const overflowContainer = actionEl.parentElement.querySelector('.page-chips-overflow');
    if (overflowContainer) {
      overflowContainer.style.display = 'contents';
      actionEl.remove();
    }
    return;
  }

  // ---- Focus a specific tab ----
  if (action === 'focus-tab') {
    const tabUrl = actionEl.dataset.tabUrl;
    if (tabUrl) await focusTab(tabUrl, Number(actionEl.dataset.tabId));
    return;
  }

  // ---- Close a single tab ----
  if (action === 'close-single-tab') {
    e.stopPropagation(); // don't trigger parent chip's focus-tab
    const tabUrl = actionEl.dataset.tabUrl;
    if (!tabUrl) return;

    // Close the tab in Chrome directly
    const allTabs = (await chrome.tabs.query({})).filter(tabInCurrentScope);
    const match   = allTabs.find(t => t.id === Number(actionEl.dataset.tabId) && t.url === tabUrl);
    if (match) await chrome.tabs.remove(match.id);
    await fetchOpenTabs();

    playCloseSound();

    // Animate the chip row out
    const chip = actionEl.closest('.page-chip');
    if (chip) {
      const rect = chip.getBoundingClientRect();
      shootConfetti(rect.left + rect.width / 2, rect.top + rect.height / 2);
      chip.style.transition = 'opacity 0.2s, transform 0.2s';
      chip.style.opacity    = '0';
      chip.style.transform  = 'scale(0.8)';
      setTimeout(() => {
        chip.remove();
        // If the card now has no tabs, remove it too
        const parentCard = document.querySelector('.mission-card:has(.mission-pages:empty)');
        if (parentCard) animateCardOut(parentCard);
        document.querySelectorAll('.mission-card').forEach(c => {
          if (c.querySelectorAll('.page-chip[data-action="focus-tab"]').length === 0) {
            animateCardOut(c);
          }
        });
      }, 200);
    }

    // Update footer
    const statTabs = document.getElementById('statTabs');
    if (statTabs) statTabs.textContent = openTabs.length;

    showToast('Tab closed');
    return;
  }

  // ---- Save a single tab for later (then close it) ----
  if (action === 'defer-single-tab') {
    e.stopPropagation();
    const tabUrl   = actionEl.dataset.tabUrl;
    const tabTitle = actionEl.dataset.tabTitle || tabUrl;
    if (!tabUrl) return;

    // Save to chrome.storage.local
    try {
      await saveTabForLater({ url: tabUrl, title: tabTitle, workspaceId: contextOwners[Number(actionEl.dataset.tabId)] });
    } catch (err) {
      console.error('[tab-out] Failed to save tab:', err);
      showToast('Failed to save tab');
      return;
    }

    // Close the tab in Chrome
    const allTabs = (await chrome.tabs.query({})).filter(tabInCurrentScope);
    const match   = allTabs.find(t => t.id === Number(actionEl.dataset.tabId) && t.url === tabUrl);
    if (match) await chrome.tabs.remove(match.id);
    await fetchOpenTabs();

    // Animate chip out
    const chip = actionEl.closest('.page-chip');
    if (chip) {
      chip.style.transition = 'opacity 0.2s, transform 0.2s';
      chip.style.opacity    = '0';
      chip.style.transform  = 'scale(0.8)';
      setTimeout(() => chip.remove(), 200);
    }

    showToast('Saved for later');
    await renderDeferredColumn();
    return;
  }

  // ---- Check off a saved tab (moves it to archive) ----
  if (action === 'check-deferred') {
    const id = actionEl.dataset.deferredId;
    if (!id) return;

    await checkOffSavedTab(id);

    // Animate: strikethrough first, then slide out
    const item = actionEl.closest('.deferred-item');
    if (item) {
      item.classList.add('checked');
      setTimeout(() => {
        item.classList.add('removing');
        setTimeout(() => {
          item.remove();
          renderDeferredColumn(); // refresh counts and archive
        }, 300);
      }, 800);
    }
    return;
  }

  // ---- Dismiss a saved tab (removes it entirely) ----
  if (action === 'dismiss-deferred') {
    const id = actionEl.dataset.deferredId;
    if (!id) return;

    await dismissSavedTab(id);

    const item = actionEl.closest('.deferred-item');
    if (item) {
      item.classList.add('removing');
      setTimeout(() => {
        item.remove();
        renderDeferredColumn();
      }, 300);
    }
    return;
  }

  // ---- Close all tabs in a domain group ----
  if (action === 'close-domain-tabs') {
    const domainId = actionEl.dataset.domainId;
    const group    = domainGroups.find(g => {
      return 'domain-' + g.domain.replace(/[^a-z0-9]/g, '-') === domainId;
    });
    if (!group) return;

    const urls      = group.tabs.map(t => t.url);
    // Landing pages and custom groups (whose domain key isn't a real hostname)
    // must use exact URL matching to avoid closing unrelated tabs
    const useExact  = group.domain === '__landing-pages__' || !!group.label;

    if (useExact) {
      await closeTabsExact(urls);
    } else {
      await closeTabsByUrls(urls);
    }

    if (card) {
      playCloseSound();
      animateCardOut(card);
    }

    // Remove from in-memory groups
    const idx = domainGroups.indexOf(group);
    if (idx !== -1) domainGroups.splice(idx, 1);

    const groupLabel = group.domain === '__landing-pages__' ? 'Homepages' : (group.label || friendlyDomain(group.domain));
    showToast(`Closed ${urls.length} tab${urls.length !== 1 ? 's' : ''} from ${groupLabel}`);

    const statTabs = document.getElementById('statTabs');
    if (statTabs) statTabs.textContent = openTabs.length;
    return;
  }

  // ---- Close duplicates, keep one copy ----
  if (action === 'dedup-keep-one') {
    const urlsEncoded = actionEl.dataset.dupeUrls || '';
    const urls = urlsEncoded.split(',').map(u => decodeURIComponent(u)).filter(Boolean);
    if (urls.length === 0) return;

    await closeDuplicateTabs(urls, true);
    playCloseSound();

    // Hide the dedup button
    actionEl.style.transition = 'opacity 0.2s';
    actionEl.style.opacity    = '0';
    setTimeout(() => actionEl.remove(), 200);

    // Remove dupe badges from the card
    if (card) {
      card.querySelectorAll('.chip-dupe-badge').forEach(b => {
        b.style.transition = 'opacity 0.2s';
        b.style.opacity    = '0';
        setTimeout(() => b.remove(), 200);
      });
      card.querySelectorAll('.open-tabs-badge').forEach(badge => {
        if (badge.textContent.includes('duplicate')) {
          badge.style.transition = 'opacity 0.2s';
          badge.style.opacity    = '0';
          setTimeout(() => badge.remove(), 200);
        }
      });
      card.classList.remove('has-amber-bar');
      card.classList.add('has-neutral-bar');
    }

    showToast('Closed duplicates, kept one copy each');
    return;
  }

  // ---- Close ALL open tabs ----
  if (action === 'close-all-open-tabs') {
    const allUrls = getRealTabs()
      .map(t => t.url);
    await closeTabsByUrls(allUrls);
    playCloseSound();

    document.querySelectorAll('#openTabsMissions .mission-card').forEach(c => {
      shootConfetti(
        c.getBoundingClientRect().left + c.offsetWidth / 2,
        c.getBoundingClientRect().top  + c.offsetHeight / 2
      );
      animateCardOut(c);
    });

    showToast('All tabs closed. Fresh start.');
    return;
  }
});

document.getElementById('quickAccessForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const nameInput = document.getElementById('quickAccessName');
  const urlInput = document.getElementById('quickAccessUrl');
  const tagsInput = document.getElementById('quickAccessTags');
  const noteInput = document.getElementById('quickAccessNote');
  const rawUrl = urlInput?.value.trim() || '';

  let url;
  try {
    url = normaliseShortcutUrl(rawUrl);
  } catch {
    if (urlInput) {
      urlInput.setCustomValidity('Enter a valid website address');
      urlInput.reportValidity();
      urlInput.addEventListener('input', () => urlInput.setCustomValidity(''), { once: true });
    }
    return;
  }

  try {
    const shortcuts = await getQuickAccess();
    if (shortcuts.some(shortcut => shortcut.id !== quickAccessEditingId && workspaceIdFor(shortcut) === getActiveWorkspaceId() && shortcut.url === url)) {
      showToast('That shortcut is already here');
      return;
    }
    const editingIndex = shortcuts.findIndex(item => item.id === quickAccessEditingId);
    const existingShortcut = editingIndex >= 0 ? shortcuts[editingIndex] : null;
    const shortcut = {
      id: quickAccessEditingId || createShortcutId(),
      name: shortcutName(nameInput?.value || '', url),
      url,
      workspaceId: existingShortcut ? workspaceIdFor(existingShortcut) : getActiveWorkspaceId(),
      tags: normaliseTags(tagsInput?.value),
      note: noteInput?.value.trim().slice(0, 240) || '',
    };
    if (editingIndex >= 0) shortcuts.splice(editingIndex, 1, shortcut);
    else shortcuts.push(shortcut);
    await saveQuickAccess(shortcuts);
    hideQuickAccessForm();
    await renderQuickAccess();
    showToast(editingIndex >= 0 ? 'Shortcut updated' : 'Shortcut saved');
  } catch (error) {
    console.error('[Tab-Launch&Clear] Could not save Quick access:', error);
    showToast('Could not save the shortcut. Please reload and try again.');
  }
});

document.getElementById('workspaceSelect')?.addEventListener('change', async (e) => {
  await switchWorkspace(e.currentTarget.value);
});

document.getElementById('workspaceForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = document.getElementById('workspaceName');
  const name = input?.value.trim().slice(0, 32) || '';
  if (!name) return;

  const workspaces = await getWorkspaces();
  if (workspaces.some(workspace => workspace.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
    showToast(t('workspace_exists'));
    return;
  }

  const workspace = { id: `workspace-${createShortcutId()}`, name };
  workspaces.push(workspace);
  await chrome.storage.local.set({ [WORKSPACES_STORAGE_KEY]: workspaces });
  hideWorkspaceForm();
  await switchWorkspace(workspace.id);
  showToast(t('workspace_created', { name }));
});

document.getElementById('sessionForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await captureCurrentSession(document.getElementById('sessionTitle')?.value);
  } catch (error) {
    console.error('[Tab-Launch&Clear] Could not capture session:', error);
    showToast('Could not capture this session');
  }
});

document.getElementById('deferredEditor')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await saveDeferredEditor();
  } catch (error) {
    console.error('[Tab-Launch&Clear] Could not save item details:', error);
    showToast('Could not save item details');
  }
});

document.getElementById('quickAccessImport')?.addEventListener('change', async (e) => {
  const input = e.currentTarget;
  const file = input.files?.[0];
  if (!file) return;

  try {
    await importQuickAccess(file);
  } catch (error) {
    console.error('[Tab-Launch&Clear] Could not import Quick access:', error);
    showToast(t('import_failed'));
  } finally {
    input.value = '';
  }
});

document.getElementById('workspaceDataImport')?.addEventListener('change', async (e) => {
  const input = e.currentTarget;
  const file = input.files?.[0];
  if (!file) return;

  try {
    await importWorkspaceBackup(file);
  } catch (error) {
    console.error('[Tab-Launch&Clear] Could not restore workspace backup:', error);
    showToast(t('invalid_backup'));
  } finally {
    input.value = '';
  }
});

const globalSearchInput = document.getElementById('globalSearchInput');
globalSearchInput?.addEventListener('input', (e) => {
  runGlobalSearch(e.currentTarget.value);
});

globalSearchInput?.addEventListener('focus', (e) => {
  if (e.currentTarget.value.trim()) runGlobalSearch(e.currentTarget.value);
});

document.addEventListener('keydown', async (e) => {
  const input = document.getElementById('globalSearchInput');
  if (!input) return;

  if (e.key === 'Escape' && document.getElementById('historyDrawer')?.classList.contains('is-open')) {
    e.preventDefault();
    closeHistoryDrawer();
    return;
  }

  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    input.focus();
    input.select();
    return;
  }

  if (document.activeElement !== input) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    clearGlobalSearch();
    return;
  }
  if (!globalSearchResults.length) return;

  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    const direction = e.key === 'ArrowDown' ? 1 : -1;
    selectedGlobalSearchIndex = (selectedGlobalSearchIndex + direction + globalSearchResults.length) % globalSearchResults.length;
    renderGlobalSearchResults();
    document.querySelector('.global-search-result.is-selected')?.scrollIntoView({ block: 'nearest' });
    return;
  }
  if (e.key === 'Enter') {
    e.preventDefault();
    await executeGlobalSearchResult(selectedGlobalSearchIndex);
  }
});

document.addEventListener('click', async (e) => {
  const result = e.target.closest('[data-search-index]');
  if (result) {
    await executeGlobalSearchResult(Number(result.dataset.searchIndex));
    return;
  }

  if (!e.target.closest('#globalSearchSection')) {
    const container = document.getElementById('globalSearchResults');
    if (container) container.hidden = true;
    document.getElementById('globalSearchInput')?.setAttribute('aria-expanded', 'false');
  }
});

let draggedShortcutId = null;
document.addEventListener('dragstart', (e) => {
  const item = e.target.closest('.quick-access-item');
  if (!item) return;
  draggedShortcutId = item.dataset.shortcutId;
  item.classList.add('dragging');
  e.dataTransfer.effectAllowed = 'move';
});

document.addEventListener('dragend', (e) => {
  e.target.closest('.quick-access-item')?.classList.remove('dragging');
  document.querySelectorAll('.quick-access-item.drag-over').forEach(item => item.classList.remove('drag-over'));
  draggedShortcutId = null;
});

document.addEventListener('dragover', (e) => {
  const item = e.target.closest('.quick-access-item');
  if (!item || !draggedShortcutId || item.dataset.shortcutId === draggedShortcutId) return;
  e.preventDefault();
  item.classList.add('drag-over');
  e.dataTransfer.dropEffect = 'move';
});

document.addEventListener('dragleave', (e) => {
  e.target.closest('.quick-access-item')?.classList.remove('drag-over');
});

document.addEventListener('drop', async (e) => {
  const target = e.target.closest('.quick-access-item');
  if (!target || !draggedShortcutId || target.dataset.shortcutId === draggedShortcutId) return;
  e.preventDefault();
  const shortcuts = await getQuickAccess();
  const fromIndex = shortcuts.findIndex(shortcut => shortcut.id === draggedShortcutId);
  const targetIndex = shortcuts.findIndex(shortcut => shortcut.id === target.dataset.shortcutId);
  if (fromIndex < 0 || targetIndex < 0) return;
  const [moved] = shortcuts.splice(fromIndex, 1);
  shortcuts.splice(fromIndex < targetIndex ? targetIndex - 1 : targetIndex, 0, moved);
  await saveQuickAccess(shortcuts);
  await renderQuickAccess();
});

// ---- Archive toggle — expand/collapse the archive section ----
document.addEventListener('click', (e) => {
  const toggle = e.target.closest('#archiveToggle');
  if (!toggle) return;

  toggle.classList.toggle('open');
  const body = document.getElementById('archiveBody');
  if (body) {
    body.style.display = body.style.display === 'none' ? 'block' : 'none';
  }
});

// ---- Archive search — filter archived items as user types ----
document.addEventListener('input', async (e) => {
  if (e.target.id !== 'archiveSearch') return;

  const q = e.target.value.trim().toLowerCase();
  const archiveList = document.getElementById('archiveList');
  if (!archiveList) return;

  try {
    const { archived: allArchived } = await getSavedTabs();
    const archived = allArchived.filter(item => workspaceIdFor(item) === getActiveWorkspaceId());

    if (q.length < 2) {
      // Show all archived items
      archiveList.innerHTML = archived.map(item => renderArchiveItem(item)).join('');
      return;
    }

    // Filter by title or URL containing the query string
    const results = archived.filter(item =>
      (item.title || '').toLowerCase().includes(q) ||
      (item.url  || '').toLowerCase().includes(q) ||
      (item.note || '').toLowerCase().includes(q) ||
      normaliseTags(item.tags).join(' ').toLowerCase().includes(q)
    );

    archiveList.innerHTML = results.map(item => renderArchiveItem(item)).join('')
      || '<div style="font-size:12px;color:var(--muted);padding:8px 0">No results</div>';
  } catch (err) {
    console.warn('[tab-out] Archive search failed:', err);
  }
});


/* ----------------------------------------------------------------
   INITIALIZE
   ---------------------------------------------------------------- */
async function initialiseApp() {
  await contextRequest("state");
  await initialiseDashboardLanguage();
  await initialiseDashboardTheme();
  await initialiseWorkspaces();
  startBeijingClock();
  initialiseHistoryDrawer();
  try {
    await renderDashboard();
  } catch (error) {
    console.error('[Tab-Launch&Clear] Dashboard render failed:', error);
    showToast('Some dashboard content could not be loaded. Please reload the extension.');
  }
}

initialiseApp().catch(error => {
  console.error('[Tab-Launch&Clear] Initialisation failed', error);
  showToast('Could not load local data. No tabs were closed. Reload the extension.');
});
