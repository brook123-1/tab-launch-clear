# Verification — 3.0.0

Date: 2026-10-01 (Asia/Shanghai). Source: user's uploaded 2.1.0 project snapshot.

## Completed

`node scripts/verify.cjs`: **25 tests passed, 0 failed**.

| Check | Result / evidence |
| --- | --- |
| JavaScript syntax | Both extension trees, all scripts pass `node --check` |
| Manifest / local asset references | Valid JSON, MV3, version 3.0.0, minimum Chromium 112, scripts/styles exist |
| Permissions | Original tabs / activeTab / storage / history / favicon only |
| Chrome / Edge parity | Byte-for-byte shared source parity, identities remain separate |
| Automatic remote assets | No Google favicon or Google Fonts URLs; no inline onerror handlers |
| Migration | Original records retained, normalised schema 3, future schemas refused |
| Tab membership | Physical ID assignment, opener inheritance, removal/replacement, worker restart, URL hint recovery |
| Park failure boundaries | Save-before-close, failed storage causes zero closes, stale preview rejected, complete snapshot retained after partial failure |
| Pinned tabs | Protected by default; optional included pin state restores |
| Oversized operation | 501 eligible tabs refused without closing or truncating |
| Resume | Other-workspace same URL stays independent, unassigned page reuse, repeated restore and partial retry do not duplicate successes |
| Concurrent context requests | Serialized assignments preserve both pages' changes |
| JSON backup | v2/v3 merging, current records win, invalid schemes excluded, no live-ID import |
| Dashboard integration | HTML's actual script order executes in a minimal DOM harness; migration, scope, Park/Resume UI bridge pass |
| Recall | Sessions, snapshots, archived links, shortcuts and local history returned with source labels |
| Rendering security | Hostile title/ID/note inputs remain escaped; unsafe hrefs cannot render into links |
| Languages | Chinese and Japanese context dialog labels verified |
| Named sessions | Reuse and workspace isolation rules shared with Resume |

The DOM harness checks script integration and generated markup. It does **not** measure layout, browser CSP enforcement, screen rendering, native dialog focus, extension installation or real Chrome API implementation behavior.

## Local browser smoke test — 2026-10-01

The installed Chrome 153 and Edge 154 each loaded the corresponding unpacked 3.0.0 extension in an isolated temporary browser profile. Both new-tab overrides opened the extension page without page-script errors. Screenshots were visually reviewed at a 1440 × 900 viewport.

- Chrome: created two workspaces, assigned two local test pages to A and one to B, parked A, confirmed its two tabs closed while B stayed open, then resumed A and confirmed both pages reopened. Reopening the test profile retained the workspaces and parked snapshot; the history drawer displayed recent local pages.
- Edge: created a workspace, assigned a local test page, parked and resumed it, and switched the interface to Japanese. The restored tab appeared and no page-script errors were observed.
- Both browsers used a temporary HTTP server and temporary browser profiles. The user's normal browser profiles and tabs were not changed.

The earlier test environment could not install a browser, and its report stopped at API/DOM simulation. That limitation was resolved for the above smoke flows on this machine.

## Still to verify with the existing installation

The isolated smoke tests did not migrate the user's real 2.1 browser storage, exercise every item in the checklist below, or confirm company-managed Edge behavior. The Windows update helper has not been rerun during this verification.

The 2026-10-06 Edge distribution uses Bing for web search. The Chrome distribution uses Google. Both use the shared search module, which selects the provider from the extension manifest identity.

The clean Edge distribution folder was loaded in the installed Edge 154 using a temporary profile. The new-tab override and Chinese/English/Japanese Bing result labels passed. Clicking web search navigated to Bing with the original Chinese text, ampersand and plus sign correctly preserved in the query. The test intercepted the destination response; no external search was submitted. No page-script errors were observed.

## Local acceptance checklist

Use ordinary test pages before trying a large working session.

1. Reload the existing extension at the same directory path; open a new tab. Check quick links, saved items, sessions, language and theme are retained.
2. Create Work A and Work B. Add three pages to A, two to B. Switch workspaces and confirm each view isolates its pages.
3. Open the same URL once in each workspace. Close or park A; B's instance must remain open.
4. Pin one assigned tab. Park A with default settings; pin stays open, complete snapshot appears, other selected pages close.
5. Resume A; preview counts make sense. Repeat Resume; no additional copies appear.
6. Test optional “include pinned tabs”; check the restored tab is pinned.
7. Move one physical tab to B; inspect both workspaces and the All / Unassigned views.
8. Open a child tab from an owned webpage; check opener inheritance when the browser provides openerTabId.
9. Restart browser or reload extension. Check unique URL ownership recovers; ambiguous URLs can be moved manually.
10. Search a known page across tabs, saved/archived items, named sessions, park history and browser history. Check source labels and Ctrl+K navigation.
11. Open the history drawer, use `+`, and verify the page lands in the active workspace's reading queue.
12. Export v3 JSON, merge it again, and import an old v2 JSON. Verify no duplicate resource records or lost existing records.
13. Switch Chinese / English / Japanese and light / dark themes. Check desktop and narrow-window overflow, modal centering, text readability, and keyboard cancellation.
14. Confirm all this independently in Chrome and Edge; their local data stores are separate.

## Rollback

`Update-Local.ps1` creates a timestamped source backup beside the target directory. Restoring its source files returns the UI to the earlier version, but does not erase schema-3 browser storage. Old 2.1 reads its original keys and ignores the added snapshot keys. Export a portable JSON backup before a full data reset. Git baseline and implementation commits can be recovered from the included `history.bundle` without replacing the existing `.git` folder.
