async function saveTabForLater(tab) {
  const { deferred = [] } = await chrome.storage.local.get('deferred');
  deferred.push({
    id:        createShortcutId(),
    url:       tab.url,
    title:     tab.title,
    savedAt:   new Date().toISOString(),
    completed: false,
    dismissed: false,
    workspaceId: tab.workspaceId || getActiveWorkspaceId(),
    tags: [],
    note: '',
  });
  await chrome.storage.local.set({ deferred });
}

/**
 * getSavedTabs()
 *
 * Returns all saved tabs from chrome.storage.local.
 * Filters out dismissed items (those are gone for good).
 * Splits into active (not completed) and archived (completed).
 */
async function getSavedTabs() {
  const { deferred = [] } = await chrome.storage.local.get('deferred');
  const visible = deferred.filter(t => !t.dismissed);
  return {
    active:   visible.filter(t => !t.completed),
    archived: visible.filter(t => t.completed),
  };
}

/**
 * checkOffSavedTab(id)
 *
 * Marks a saved tab as completed (checked off). It moves to the archive.
 */
async function checkOffSavedTab(id) {
  const { deferred = [] } = await chrome.storage.local.get('deferred');
  const tab = deferred.find(t => t.id === id);
  if (tab) {
    tab.completed = true;
    tab.completedAt = new Date().toISOString();
    await chrome.storage.local.set({ deferred });
  }
}

/**
 * dismissSavedTab(id)
 *
 * Marks a saved tab as dismissed (removed from all lists).
 */
async function dismissSavedTab(id) {
  const { deferred = [] } = await chrome.storage.local.get('deferred');
  const tab = deferred.find(t => t.id === id);
  if (tab) {
    tab.dismissed = true;
    await chrome.storage.local.set({ deferred });
  }
}


/* ----------------------------------------------------------------
   QUICK ACCESS — personal launchpad shortcuts

   Chrome intentionally does not expose the shortcuts a person pins to its
   built-in new-tab page. These are therefore stored by Tab Out itself, fully
   locally, under the "quickAccess" key.
   ---------------------------------------------------------------- */

async function getQuickAccess() {
  const { quickAccess = [] } = await chrome.storage.local.get('quickAccess');
  return Array.isArray(quickAccess) ? quickAccess : [];
}

async function saveQuickAccess(shortcuts) {
  await chrome.storage.local.set({ quickAccess: shortcuts });
}

const DASHBOARD_THEME_KEY = 'dashboardTheme';
const WORKSPACES_STORAGE_KEY = 'workspaces';
const ACTIVE_WORKSPACE_STORAGE_KEY = 'activeWorkspaceId';
const SESSION_STORAGE_KEY = 'workspaceSessions';
const WORKSPACE_BACKUP_FORMAT = 'tab-launch-clear-workspace-backup';
const WORKSPACE_BACKUP_VERSION = 3;
const MAX_SESSIONS = 100;
const MAX_SESSION_TABS = 200;
const DEFAULT_WORKSPACE = { id: 'personal', name: 'Personal' };
