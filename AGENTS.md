# Tab-Launch&Clear — Developer Notes

## Local installation

Load `extension/` through Chrome's **Load unpacked** command on
`chrome://extensions`, or load `edge/extension/` through Microsoft Edge's
**Load unpacked** command on `edge://extensions`. Reload the chosen extension
after code changes.

## Product principles

- Keep all tab and shortcut data local in `chrome.storage.local`.
- Request only the Chrome permissions the product needs.
- Keep the new-tab page fast: no build step and no server dependency.
- Preserve the upstream MIT `LICENSE` in every distributed copy.

## Main files

- `extension/manifest.json`: extension configuration and permissions
- `extension/index.html`: new-tab structure
- `extension/style.css`: visual design
- `extension/app.js`: dashboard behaviour
- `extension/background.js`: toolbar badge service worker

## Verification

Run `node --check extension/app.js` and validate `manifest.json` as JSON before
reloading the extension in Chrome.

## Version 3.0 modules

Shared source lives in `extension/modules/`; `context-core.js` is also loaded by
`background.js`. Context mutations must go through its worker queue. Keep tab IDs
in session storage, never in portable backups. A Park operation must commit its
full snapshot before calling `chrome.tabs.remove`.

Run `node scripts/sync-edge.cjs` after shared edits, then
`node scripts/verify.cjs` for syntax, manifests, parity and API/DOM simulation
checks. Real-browser smoke tests are listed in `docs/VERIFICATION-3.0.md`.

## Version 3.1 daily notes

Notes use separate IndexedDB schema 1 and their own persistent outbox; do not put
network requests in the context queue. All note mutations use NotesStore
transactions and revision checks. Directory handles are structured-cloned into
IDB, not JSON. Never overwrite externally modified generated files silently.
The optional `service/` owns Feishu secrets and a stable collection coordinator;
the extension never receives the App Secret or Feishu refresh token. Cloud
revisions append rather than overwrite mobile edits. Unknown remote creation
results must pause or reconcile, not blindly create again.

Also run `node --test service/tests/*.test.mjs` and follow
`docs/VERIFICATION-3.1.md`. Real browser directory tests need a normal test
subfolder; Chromium deliberately blocks selecting AppData/Temp. Use only isolated
test profiles, not the user's normal browser, for automation.
