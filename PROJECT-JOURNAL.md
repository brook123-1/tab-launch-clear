# Tab-Launch&Clear — Project Journal

This file preserves the decisions and outcomes from the original project
conversation in a form that travels with the codebase. The native Codex thread
remains the full conversational record; this is the project-facing summary.

## 2026-07-15 — Product starting point

- Starting point: the open-source Tab Out Chrome new-tab extension.
- Product need: keep the tab grouping and bulk-close dashboard while restoring
  a one-click list of personally chosen websites.
- Decision: build a local, editable **Quick access** section above the open-tab
  dashboard.

## 2026-07-15 — Quick access implementation

- Added local shortcuts stored in `chrome.storage.local`.
- Added shortcut creation, deletion, duplicate URL prevention, favicon display,
  and drag-to-reorder behaviour.
- Kept existing open-tab grouping, duplicate cleanup, bulk close, and
  Saved for later features.
- Important limitation: browsers do not expose a user's customised built-in
  new-tab shortcuts to extensions, so shortcuts are entered once in this
  product rather than imported from Chrome.

## 2026-07-15 — Attribution and project understanding

- Confirmed that the upstream project uses the MIT license.
- UI attribution was not required by the MIT license, but the copyright notice
  and license text must remain with distributed copies.
- The project is a Manifest V3 extension written in HTML, CSS, vanilla
  JavaScript, and Chrome extension APIs; it has no application server.

## 2026-07-15 — Tab-Launch&Clear redesign

- Renamed the product to **Tab-Launch&Clear**.
- Changed the paper background to `rgb(248, 248, 244)`.
- Added a live Beijing time display with seconds.
- Replaced the extension PNG icons with 16px, 48px, and 128px transparent
  exports based on the supplied sweep artwork.
- Replaced the linked upstream footer with the plain watermark
  `Personal Coding Project`.
- Changed the Saved for later layout so the sidebar hides whenever no active
  saved items remain; archived history stays in local storage and reappears
  once a new saved item is present.

## 2026-07-15 — Microsoft Edge edition

- Added an Edge-specific local-load edition under `edge/`.
- The code remains Manifest V3 compatible; the Edge manifest is named
  `Tab-Launch&Clear for Edge`.
- Added Chinese instructions for copying the folder to a USB drive and loading
  it with Edge Developer mode.

## 2026-07-18 – Project consolidation

- Consolidated the Chrome version, Edge version, installation notes, license,
  icon asset, and this journal under one project root.
- The root directory is intended to be the single source of truth for future
  edits and releases.

## 2026-07-19 – Quick access editing, export, and themes

- Added edit controls for existing Quick access shortcuts.
- Added TXT export containing every shortcut name and address.
- Added a persistent light / deep-blue dark theme switch.
- Bumped Chrome and Edge extension manifests to version 1.3.0.

## 2026-07-19 – Reliability fixes

- Separated URL validation from shortcut-save errors and added a fallback ID
  generator for Chromium environments without `crypto.randomUUID()`.
- Moved the primary open-tab query to the extension service worker, with a
  direct page-query fallback for older Chromium builds.

## 2026-07-19 – Quick access import

- Added TXT import beside Export. It reads the product's exported name and
  website-address format, ignores invalid rows, and skips duplicate URLs.

## 2026-07-19 – Search-first workspace

- Added global workspace search for open tabs, Quick access, and Saved for
  later entries, plus Google web search as a fallback.
- Added `Ctrl/Cmd + K` keyboard focus, result navigation, and command mode
  (`>`): refresh the dashboard, switch theme, close duplicate tabs, or jump
  to the reading queue.

## 2026-07-19 – Workspaces and project context

- Added local workspaces, starting with Personal. Quick access and Saved for
  later items are filtered by the selected workspace; existing data remains
  safely visible in Personal.
- Added editable tags and notes to shortcuts and saved links. Search now finds
  tags, notes, and entries across all workspaces.
- Expanded Quick access TXT export/import to retain tags and notes while
  remaining compatible with the earlier two-column export format.

## 2026-07-19 – Search defaults and hierarchy

- Changed unmatched workspace searches to use Google.
- Redesigned the search area as a distinct Workspace command center panel with
  a gentle amber-and-sage accent, descriptive label, and command hint so it is
  clearly separate from the Quick access section without breaking the existing
  visual language.
- Bumped Chrome and Edge extension manifests to version 1.5.1.

## 2026-07-19 – v2.0 local workspace continuity

- Added named Session snapshots to each workspace. Capture the current web
  tabs, then later reopen only the pages that are not already open.
- Added complete JSON backup and merge-restore for workspaces, Quick access,
  Saved for later, and sessions. The data remains local unless the user
  explicitly downloads or imports a backup file.
- Added command-palette entries for capturing sessions, opening the session
  library, and exporting a workspace backup.
- Bumped Chrome and Edge extension manifests to version 2.0.0.

## 2026-07-19 – v2.0.1 language switcher

- Added a persistent three-way language switcher: Chinese, English, and
  Japanese. The first visit follows the browser language where possible.
- Localized the static interface, greetings and dates, search and commands,
  sessions, workspace controls, and dynamic dashboard text. Personal content
  such as shortcut titles and notes remains unchanged.
- Bumped Chrome and Edge extension manifests to version 2.0.1.

## 2026-08-01 – v2.1 recent-history drawer

- Added a right-edge Recent history drawer that opens from its visible handle
  or by moving the pointer into the browser page's right-edge trigger zone.
- The drawer remains open while hovered and retracts shortly after the pointer
  leaves; Escape and the close button also dismiss it.
- Reads up to 80 HTTP/HTTPS pages from the last seven days through Chromium's
  local History API, grouped into Today, Yesterday, and Earlier.
- Added Chinese, English, and Japanese drawer translations and the minimum
  required `history` permission. No history entries are copied into extension
  storage or sent to a server.
- Bumped Chrome and Edge extension manifests to version 2.1.0.


## 2026-10-01 — 3.0 context workflow implementation

User approved advancing multiple roadmap stages and provided the local project
path `<your-local-repo-path>`. Work was implemented on the
uploaded source snapshot; no direct Windows filesystem connection was available.

Implemented incremental module extraction, schema-3 migration with original-data
retention, local favicons and typography, escaped dynamic templates, Recall across
sessions / snapshots / local history, physical tab workspace ownership,
worker-serialized Park / Resume, pin protection, preview diff, partial-failure retry,
20 parked snapshots per workspace and compatible JSON merge backups. Chrome/Edge
shared source parity is verified with a reproducible script.

Important implementation boundaries: no AI or automatic destructive switching;
Resume opens unique URLs in the current window rather than full browser state.
Runtime IDs use session storage; local URL hints recover unambiguous ownership
across restarts. Browser startup ordering can leave pages unassigned. Core and DOM
simulation checks pass; real Chrome/Edge loading and visual validation are pending
because the browser download in the execution environment failed.
