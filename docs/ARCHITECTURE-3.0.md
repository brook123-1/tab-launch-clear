# Architecture — 3.0

## Modules

`index.html` loads plain local scripts in a fixed order. Existing dashboard functions retain shared lexical bindings; this is an incremental split, not a complete ESM conversion.

| Module | Responsibility |
| --- | --- |
| context-core | Shared schema, validation, context service and serialized worker mutations |
| tabs | Browser queries, focus and scoped cleanup |
| storage | Saved items, shortcuts and storage constants |
| i18n | Existing language dictionary and translation application |
| workspaces | Workspace selection and creation helpers |
| quick-access | Theme, URL helpers, safe templates and shortcut import/export |
| sessions | Named snapshots and backup bridge |
| search | Recall results, command palette and keyboard selection |
| ui | Toast, animations and date helpers |
| history | Seven-day drawer, local favicon helper and browser history API |
| titles | Greeting, clock and page-title heuristics |
| dashboard | Domain grouping and escaped templates |
| context-ui | Ownership view, move / park / resume dialogs and worker bridge |
| app | Existing event handlers and initialisation |

`background.js` owns one `ContextCore.createService(chrome)` instance. Its queue serializes membership changes, Park, Resume, named-session restoration and backup merges from all dashboard pages. Existing shortcut/saved-item edit operations retain their original page-side storage path; global transactional storage has not been introduced.

## Storage

| Key | Storage area | Purpose |
| --- | --- | --- |
| schemaVersion | local | 3; newer versions refuse migration |
| migrationBaselineV2 | local | Original pre-migration records retained before conversion |
| workspaces / activeWorkspaceId | local | Existing metadata and selected workspace |
| quickAccess / deferred / workspaceSessions | local | Existing resources and named sessions |
| workspaceSnapshots | local | Park snapshots, latest 20 per workspace |
| workspaceStates | local | parked / active / partial / parking and last operation |
| workspaceOpenPages | local | URL and workspace hints for restart; no tab IDs |
| tabWorkspaceOwners | session | Physical tab ID → workspace ID |
| ownershipHydrated | session | Prevent repeated restart matching during a runtime |

A Park snapshot records all selected physical tabs including duplicates, URL, title, pin state, index and original window key. Recovery uses unique URLs in the current window, while other-workspace ownership stays independent. URL hints reattach only unambiguous saved associations; ambiguous shared URLs remain unassigned.

## Mutation contract

Messages use type `tab-launch:context` and actions `state`, `assign`, `preview`, `park`, `resume`, `open-session`, `merge-backup`. Response is `{ok:true,data}` or `{ok:false,error}`. Worker checks extension sender identity. Child-tab opener inheritance, removed IDs, replaced IDs and URL hint updates are handled by worker events.

Park previews include a sorted signature of ID / URL / pinned state. Commit re-queries the browser, validates that signature, writes the entire snapshot and parking state, then closes tabs individually after another URL/pin check. A storage failure before that write closes nothing. Partial close/reopen failures keep saved evidence. A crash after the write may leave `parking`; the snapshot still supports recovery.

Backup merges accept formats 1–3. Only explicit known data collections are merged; records with unsafe URL schemes are discarded; current records win by key. Invalid schemes render as `#`. Text and attribute interpolations are escaped. Images use the local `/_favicon/` API, with event-driven error fallbacks compatible with extension CSP.

## Verification and browser references

- [Chrome storage reference](https://developer.chrome.com/docs/extensions/reference/api/storage): local/session lifecycle and permissions.
- [Chrome tabs reference](https://developer.chrome.com/docs/extensions/reference/api/tabs): per-session tab IDs, opener, pin state, removal and replacement events.
- [Local favicons](https://developer.chrome.com/docs/extensions/how-to/ui/favicons): `favicon` permission and `/_favicon/` endpoint.

No new permissions, build dependency or remote runtime has been added. The minimum Chromium version is 112 for the session storage behavior and quota baseline used here.
