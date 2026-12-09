# Tab-Launch&Clear

[简体中文](README.zh-CN.md)

**A local-first Chrome and Microsoft Edge new-tab workspace: organize tabs by workspace, park and resume contexts safely, recall anything with `Ctrl/Cmd+K`, and keep daily notes with optional local folder backup or Feishu sync.**

Tab-Launch&Clear is a no-build, privacy-first Manifest V3 extension derived from [Tab Out](https://github.com/zarazhangrui/tab-out). Everything works completely offline in your browser with no account, server, telemetry, or external font/favicon requests required.

## Interface overview

![Tab-Launch&Clear Dashboard](docs/images/preview-dark.png)

- **Left Floating Tab (`Daily Notes`)**: Opens the slide-out daily notebook drawer with Work/Personal sections, checkable tasks, local draft auto-saving, calendar navigation, and optional local folder or Feishu cloud sync.
- **Center Canvas (`Workspace Dashboard`)**:
  - **Top Bar**: Workspace switcher (`All`, `Inbox`, or custom workspaces), real-time clock, Day/Night theme toggles, and Chinese / English / Japanese language switcher.
  - **Context Status & Park/Resume**: Safe context parking (persisting tab snapshots before closing) and resuming without stealing other workspaces' tabs.
  - **Unified Recall (`Ctrl/Cmd+K`)**: Rapid search across active tabs, pinned shortcuts, snapshots, and 30-day local browsing history.
  - **Quick Access & Session Snapshots**: Pinned website groups and reusable named sessions.
- **Right Side Tab (`History`)**: Expands the last 7 days of browser history by date directly in-place, without opening a separate browser history tab.

## Core features

### 1. Workspace & tab context management
- **Physical tab ownership**: Open tabs are assigned to isolated workspaces (`All`, `Inbox`, and your custom workspaces). Live tab IDs stay in `chrome.storage.session`, and context mutations are serialized in [the background worker](extension/background.js).
- **Safe Park & Resume**:
  - **Park** writes a full workspace snapshot (up to 500 tabs per operation, keeping the latest 20 snapshots per workspace) *before* closing assigned tabs. Pinned tabs and other workspaces' tabs are protected by default.
  - **Resume** previews saved, already-open, and missing URLs, reuses eligible unassigned tabs without stealing from another workspace, and supports retrying partial failures without duplicating already-opened tabs.
- **Bento domain cards & Quick Access**: Group open tabs by domain, detect duplicates (`2x`), clean inbox/count noise from titles, pin quick-launch shortcuts, save tabs to a reading queue, or define personal site groups in `config.local.js`.
- **Named Sessions & 7-day History**: Save reusable URL collections (up to 200 URLs) and browse the last 7 days of browser history directly in a side drawer.
- **Unified Recall (`Ctrl/Cmd+K`)**: Search across open tabs, quick shortcuts, saved/archived reading links, named sessions, parked snapshots, and 30 days of local browser history—plus instant web search.
- **Day & Night themes + 3 languages**: Switch between Warm Paper (light) and Dark Slate (night) themes and English / Simplified Chinese / Japanese UI.

### 2. Daily notes, floating pinboard & local backups
- **Left Daily Notes drawer**: Separate **Work** and **Personal** sections with plain notes and checkable tasks, timezone-aware daily rollover (default `Asia/Shanghai`), calendar history with search, and selective carry-over of yesterday's unfinished tasks.
- **Explicit Draft vs. Commit workflow**: Typing saves a recoverable local draft in IndexedDB (~350 ms debounce) without polluting exports or cloud sync; clicking **Save Note** (`Ctrl/Cmd+Enter`) or **Save edits** creates or updates a committed revision.
- **Floating Pinboard (Document Picture-in-Picture)**: Pin important notes or tasks into an always-on-top mini window on desktop Chrome/Edge to check off tasks or draft edits while working elsewhere.
- **Optional local folder backup**: Grant a normal folder via the browser's File System Access picker to automatically write readable daily `YYYY-MM-DD.md` files, structured `YYYY-MM-DD.json` backups, and an integrity `index.json`. Never overwrites externally edited Markdown silently.

### 3. Optional multi-device Feishu sync (`service/`)
- Disabled by default; local workspaces and daily notes need no cloud account.
- If you want to aggregate daily notes from multiple computers into Feishu Docs (`YYYY-MM-DD 每日便签`), you can self-host the optional Cloudflare Worker + Durable Object coordinator in [service/](service/README.md).
- Designed for non-destructive append-only revisions (new revisions prepend to the top of Work/Personal sections in red, system metadata in gray, old revisions preserved) so mobile edits in Feishu are never overwritten.

## Privacy & data boundaries

| Feature | Where data lives | Leaves your device? |
| --- | --- | --- |
| Workspaces, shortcuts, sessions, parked snapshots | Browser `chrome.storage.local` & `chrome.storage.session` | **No** (unless you export a JSON backup) |
| Daily notes, drafts, pinboard metadata | Browser IndexedDB (`schema 1`) | **No** |
| Local folder Markdown/JSON export | User-selected folder via File System Access API | **No** |
| Browser favicons & UI fonts | Built-in `/_favicon/` API & system fonts | **No** (no Google Fonts/Favicon calls) |
| Optional Feishu sync (`service/`) | Your self-hosted Cloudflare Worker + your Feishu Drive folder | **Only if explicitly paired & enabled** (committed notes only; excludes drafts, tabs, shortcuts, history) |

See [PRIVACY.md](PRIVACY.md) and [SECURITY.md](SECURITY.md) for details.

## Architecture overview

```mermaid
flowchart LR
    UI["New Tab UI (extension/ & edge/extension/)"] -->|"Serialized context ops"| BG["Background Worker (context-core.js)"]
    BG -->|"Live tab ownership"| SS["chrome.storage.session"]
    BG -->|"Workspaces, snapshots, shortcuts"| LS["chrome.storage.local"]
    UI -->|"Notes & drafts (NotesStore)"| IDB["IndexedDB (notes & outbox)"]
    UI -->|"Document PiP"| PIP["Floating Pinboard"]
    IDB -->|"File System Access"| FS["Local Folder (.md / .json)"]
    IDB -.->|"Optional explicit sync"| CF["Self-hosted Cloudflare Worker (service/)"]
    CF -.->|"OAuth + append-only blocks"| FEI["Feishu Docs"]
```

Further design notes: [Architecture 3.0](docs/ARCHITECTURE-3.0.md), [Daily Notes Guide (ZH)](docs/DAILY-NOTES.md), [Daily Notes Decision](docs/DAILY-NOTES-DECISION.md), and [Service Setup (ZH)](service/README.md).

## Installation (Chrome & Microsoft Edge)

Requires **Chrome 112+** or **Microsoft Edge 112+** (latest desktop version recommended for Document Picture-in-Picture and File System Access).

### Option A: Download a release ZIP (recommended for everyday users)
1. Download the latest `Tab-out-Chrome-*.zip` or `Tab-out-Edge-*.zip` from [GitHub Releases](https://github.com/brook123-1/tab-launch-clear/releases).
2. Extract the ZIP to a permanent folder that you will not move or delete (for example, `Documents\Tab-Launch-Clear`).
3. Open `chrome://extensions` (Chrome) or `edge://extensions` (Edge) and enable **Developer mode**.
4. Click **Load unpacked** and select the extracted `extension` folder (the one containing `manifest.json`).
5. Open a new tab and confirm keeping the new tab page change if prompted.

### Option B: Clone this repository
```bash
git clone https://github.com/brook123-1/tab-launch-clear.git
```
- In Chrome: load `extension/` via **Load unpacked** on `chrome://extensions`.
- In Edge: load `edge/extension/` via **Load unpacked** on `edge://extensions` (Edge uses Bing for workspace command-center web search, while Chrome uses Google).

### Updating an existing installation without losing data
- **Do not uninstall** the existing extension (uninstalling removes `chrome.storage.local` and IndexedDB data).
- Copy or pull updated files **into the exact same folder path**, preserving your own `config.local.js` if present.
- Click **Reload** on `chrome://extensions` or `edge://extensions`.
- Export backups periodically from the dashboard (**Backup**) and inside Daily Notes settings.

## Development & verification

This project intentionally has **no build step** and **no npm runtime dependencies** for the browser extension. Any Node.js 20+ or 22+ runtime can run the entire test suite:

```bash
# Sync shared Chrome sources -> Edge (preserves Edge manifest & config.local.js)
node scripts/sync-edge.cjs

# Run syntax, manifest, local-asset, parity, and 51 unit/DOM tests
node scripts/verify.cjs

# Run 21 optional Feishu coordinator service unit tests
node --test service/tests/*.test.mjs
```

See [Verification 3.0](docs/VERIFICATION-3.0.md) and [Verification 3.1](docs/VERIFICATION-3.1.md) for manual browser smoke checklists.

## Behaviour limits

- Resume restores unique URLs into the current window; it does not reconstruct multi-window geometry, duplicate tabs, form inputs, or scroll positions.
- Park accepts up to 500 eligible tabs per operation; Named Sessions capture up to 200 URLs.
- Incognito windows and internal `chrome://` / `edge://` pages are excluded.
- Because `tabId` values change across browser restarts, automatic workspace recovery after a restart relies on unambiguous URL hints; ambiguous URLs stay unassigned for manual placement.

## License & acknowledgments

- Licensed under the [MIT License](LICENSE).
- Built upon [Tab Out](https://github.com/zarazhangrui/tab-out) by Zara Zhang (`Copyright (c) 2026 Zara Zhang`). All redistributed copies must preserve the included `LICENSE`.
