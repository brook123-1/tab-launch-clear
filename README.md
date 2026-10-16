# Tab-Launch&Clear 3.1.0

A local-first browser workspace: assign tabs, park a context, recall pages, and resume missing URLs.

## What changed

- Daily notes in a left drawer: work/personal paragraphs and tasks, autosave, history/search, timezone-aware archive and opt-in carry, multi-tab revision checks and recoverable backups.
- Optional folder saving writes daily Markdown + JSON through File System Access, with permission recovery and external-change detection.
- Optional Feishu service coordinates one document per day across devices, durable retries and non-destructive revision append. Real account setup and acceptance remain pending; local use needs no cloud account.
- [Daily notes guide (Chinese)](docs/DAILY-NOTES.md), [optional Feishu setup](service/README.md), [3.1 verification](docs/VERIFICATION-3.1.md).

- Workspace ownership belongs to each physical tab. Switch between current workspace, unassigned and all tabs.
- Move selected tabs between workspaces or claim unassigned tabs from the current window.
- Park saves a complete snapshot before closing assigned tabs; pinned tabs are protected by default.
- Resume previews saved / already open / missing URLs, reuses eligible pages, and retries partial restores without duplicating successful pages.
- Keep the latest 20 parked snapshots per workspace, alongside existing named Sessions.
- Unified Recall searches all open tabs, shortcuts, saved and archived links, sessions, parked snapshots and 30 days of local history.
- History drawer retains its seven-day view and can save an old page to the active workspace's reading queue.
- Favicons use the browser's local API. Fonts use local fallbacks. The dashboard no longer makes automatic Google favicon/font requests.
- Chinese, English and Japanese UI; no build, account or server required.

## Install or update

Chrome loads `extension/`; Edge loads `edge/extension/`. Both builds are version `3.1.0`, requiring Chromium 112 or later (current Chrome/Edge recommended for folder APIs).

For an existing installation, update files **at the same folder path**, preserve `config.local.js`, then click **Reload** on `chrome://extensions` or `edge://extensions`. Keep the existing extension installed so its local data remains available.

This checkout is already the Windows project path. Reload the existing installation after updating; no uninstall, data reset, or script double-click is required. The earlier 3.0 preview's updater is not included in this checkout. Any future updater must use a CMD entry point with logs and a final pause, preserving config.local.js and user note directories.

## Behaviour and limits

Resume restores unique URLs to the current window. Snapshots record title, URL, pin state, order and original window metadata; this release does not reconstruct original window layout, duplicate copies, form values or scroll positions. Existing pages owned by a different workspace are never stolen.

Tab IDs live only in `chrome.storage.session`. URL ownership hints persist locally; after restart or extension reload only unambiguous matches recover automatically. Some browser startup timing can leave restored tabs unassigned; use Move tabs or Resume. Incognito and internal browser pages are excluded.

Park accepts up to 500 eligible tabs per operation and refuses oversized snapshots before closing anything. Named Sessions retain the prior 200-URL capture limit. Backup schema v3 covers workspaces, shortcuts, saved links, named sessions and parked snapshots, with v1/v2 import compatibility. Runtime IDs are never exported.

## Development

```sh
node scripts/sync-edge.cjs
node scripts/verify.cjs
```

The shared modules are plain local scripts to preserve the original no-build architecture. Module responsibilities and data contracts are described in [architecture](docs/ARCHITECTURE-3.0.md) and the [notes decision](docs/DAILY-NOTES-DECISION.md). Run `node --test service/tests/*.test.mjs` separately for the optional service. Verification distinguishes browser tests from mocks; see [current report](docs/VERIFICATION-3.1.md).

## License

Modified derivative of Tab Out under the included MIT LICENSE. Workspace data stays local. Notes stay local unless optional Feishu sync is explicitly connected; backup files are user-controlled.
