# Privacy Model

Tab-Launch&Clear is a local-first browser extension with an optional self-hosted sync service (`service/`). The maintainers do not operate any hosted server, account database, analytics endpoint, or telemetry collector for this project.

## What stays on your device

By default, **100% of your data remains local**:

- **Workspaces, shortcuts, reading queue, named sessions, and parked snapshots** are stored in `chrome.storage.local`.
- **Live physical tab ownership (`tabId` mappings)** is stored only in `chrome.storage.session` and is never exported in portable backups.
- **Daily notes, unsaved recovery drafts, and pinboard metadata** are stored locally in your browser's IndexedDB.
- **Local folder backups** (when you explicitly pick a folder via the browser File System Access dialog) are written directly by your browser to that chosen folder. The extension never receives raw file paths outside the granted directory handle.
- **Icons and fonts**: The dashboard uses the browser's built-in `/_favicon/` API and local system fonts. It does not make automatic background requests to external favicon or font CDNs.

## External network requests

Tab-Launch&Clear makes outbound network requests **only** in two user-initiated scenarios:

1. **Command-center web search**: When you submit a web search in `Ctrl/Cmd+K`, the browser opens a search tab to Google (Chrome build) or Bing (Edge build).
2. **Optional Feishu sync (`service/`)**: Only if you deploy your own Cloudflare Worker (`service/`), grant the browser `optional_host_permissions` for that service origin, and pair your device with a one-time pair code.
   - Only **committed** daily note entries (date, section, text/task state, revision, device label) are sent to your self-hosted coordinator.
   - **Never sent**: unsaved note drafts, pinned board state, open tabs, workspace names, shortcuts, named sessions, or browsing history.
   - **Secrets isolation**: The Feishu App Secret, Feishu OAuth tokens, and admin token stay inside your Cloudflare Worker and Durable Object storage; the browser extension only holds its own revocable device bearer token.

## Self-hosting responsibility

If you deploy `service/` on Cloudflare Workers or another runtime, you control and are responsible for your Worker URL, `COLLECTION_ID`, `FEISHU_APP_ID`, secrets (`FEISHU_APP_SECRET`, `ADMIN_TOKEN`), allowed extension origins, and your Feishu Drive folder permissions.

## Backups and deletion

- Uninstalling the extension deletes browser-local `chrome.storage.local` and IndexedDB data.
- Local folder exports remain in your chosen folder until you delete them.
- JSON exports from the dashboard and daily-notes drawer are user-initiated files stored wherever you save them.
