importScripts('modules/context-core.js');
const contextService = ContextCore.createService(chrome);
// Notes have their own IDB transactions and outbox; never use the tab context queue.
importScripts('modules/notes-core.js', 'modules/notes-store.js', 'modules/notes-sync.js');
const notesAlarm = 'tabout-notes-sync';
chrome.alarms.create(notesAlarm, { periodInMinutes: 1 });
chrome.alarms.onAlarm.addListener(alarm => {
  if (alarm.name === notesAlarm) NotesSync.drain().catch(error => console.warn('[Notes] Background sync unavailable:', error.message));
});
chrome.runtime.onStartup.addListener(() => NotesSync.drain().catch(() => {}));
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message?.type !== 'tab-launch:notes-sync') return;
  if (sender.id !== chrome.runtime.id) { respond({ ok: false, error: 'INVALID_SENDER' }); return; }
  NotesSync.drain({ manual: message.action === 'manual' }).then(data => respond({ ok: true, data }), error => respond({ ok: false, error: error.message }));
  return true;
});
/**
 * background.js — Service Worker for Badge Updates
 *
 * Chrome's "always-on" background script for Tab Out.
 * Its only job: keep the toolbar badge showing the current open tab count.
 *
 * Since we no longer have a server, we query chrome.tabs directly.
 * The badge counts real web tabs (skipping chrome:// and extension pages).
 *
 * Color coding gives a quick at-a-glance health signal:
 *   Green  (#3d7a4a) → 1–10 tabs  (focused, manageable)
 *   Amber  (#b8892e) → 11–20 tabs (getting busy)
 *   Red    (#b35a5a) → 21+ tabs   (time to cull!)
 */

// ─── Badge updater ────────────────────────────────────────────────────────────

/**
 * updateBadge()
 *
 * Counts open real-web tabs and updates the extension's toolbar badge.
 * "Real" tabs = not chrome://, not extension pages, not about:blank.
 */
async function updateBadge() {
  try {
    const tabs = await chrome.tabs.query({});

    // Only count actual web pages — skip browser internals and extension pages
    const count = tabs.filter(t => {
      const url = t.url || '';
      return (
        !url.startsWith('chrome://') &&
        !url.startsWith('chrome-extension://') &&
        !url.startsWith('about:') &&
        !url.startsWith('edge://') &&
        !url.startsWith('brave://')
      );
    }).length;

    // Don't show "0" — an empty badge is cleaner
    await chrome.action.setBadgeText({ text: count > 0 ? String(count) : '' });

    if (count === 0) return;

    // Pick badge color based on workload level
    let color;
    if (count <= 10) {
      color = '#3d7a4a'; // Green — you're in control
    } else if (count <= 20) {
      color = '#b8892e'; // Amber — things are piling up
    } else {
      color = '#b35a5a'; // Red — time to focus and close some tabs
    }

    await chrome.action.setBadgeBackgroundColor({ color });

  } catch {
    // If something goes wrong, clear the badge rather than show stale data
    chrome.action.setBadgeText({ text: '' });
  }
}

// ─── Event listeners ──────────────────────────────────────────────────────────

// Update badge when the extension is first installed
chrome.runtime.onInstalled.addListener(() => {
  updateBadge();
});

// Update badge when Chrome starts up
chrome.runtime.onStartup.addListener(() => {
  updateBadge();
});

// Update badge whenever a tab is opened
chrome.tabs.onCreated.addListener(() => {
  updateBadge();
});

// Update badge whenever a tab is closed
chrome.tabs.onRemoved.addListener(() => {
  updateBadge();
});

// Update badge when a tab's URL changes (e.g. navigating to/from chrome://)
chrome.tabs.onUpdated.addListener(() => {
  updateBadge();
});

// The new-tab override asks the service worker for tabs first. This avoids a
// browser-specific limitation where the page itself cannot query tabs even
// though the extension has the required permission.
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== 'tab-launch:get-open-tabs') return;

  chrome.tabs.query({}, tabs => {
    const error = chrome.runtime.lastError;
    if (error) {
      sendResponse({ error: error.message });
      return;
    }
    sendResponse({ tabs });
  });

  return true;
});

// ─── Initial run ─────────────────────────────────────────────────────────────

// Run once immediately when the service worker first loads
updateBadge();

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type !== 'tab-launch:context') return;
  if (sender.id !== chrome.runtime.id) { sendResponse({ ok: false, error: 'INVALID_SENDER' }); return; }
  contextService.dispatch(message).then(data => sendResponse({ ok: true, data }), error => sendResponse({ ok: false, error: error.message }));
  return true;
});
const reportContextError = error => console.warn('[Tab-Launch&Clear] Context event:', error.message);
chrome.tabs.onCreated.addListener(tab => contextService.inherit(tab).catch(reportContextError));
chrome.tabs.onRemoved.addListener(tabId => contextService.removeOwner(tabId).catch(reportContextError));
chrome.tabs.onReplaced.addListener((added, removed) => contextService.replaceOwner(added, removed).catch(reportContextError));

chrome.tabs.onUpdated.addListener((_tabId, changes) => { if (changes.url) contextService.refreshOwnership().catch(reportContextError); });
