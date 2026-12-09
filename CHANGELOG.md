# Changelog

All notable public changes to Tab-Launch&Clear will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and version numbers follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- English (`README.md`) and Simplified Chinese (`README.zh-CN.md`) open-source documentation.
- `PRIVACY.md`, `SECURITY.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `.gitleaks.toml`, and GitHub Actions CI + issue/PR templates.
- `service/wrangler.local.jsonc` entry in `service/.gitignore` so deployment-specific IDs stay local while `service/wrangler.jsonc` keeps safe placeholders.

## [3.1.0] - 2026-10-19

### Added

- **Daily Notes drawer**: Work/Personal sections, plain notes & tasks, timezone-aware daily archive, calendar history/search, and selective carry-over of yesterday's unfinished tasks.
- **Explicit Draft vs. Commit workflow**: Typing persists a local IndexedDB recovery draft (~350 ms debounce) without entering exports or sync until explicitly committed.
- **Floating Pinboard**: Document Picture-in-Picture mini window on desktop Chrome/Edge to pin notes and check off tasks while browsing.
- **Optional Local Folder Backup**: Daily `YYYY-MM-DD.md`, structured `YYYY-MM-DD.json`, and `index.json` hash index via the browser File System Access API with external-edit conflict detection.
- **Optional Feishu Sync Coordinator (`service/`)**: Cloudflare Worker + Durable Object service for multi-device daily document aggregation, top-prepend revision formatting, and `/admin/network-check` diagnostics.

## [3.0.0] - 2026-10-01

### Added

- **Physical Tab Workspace Context**: Per-tab workspace ownership in `chrome.storage.session`, serialized mutations in `background.js`, and All / Inbox / custom workspace switching.
- **Safe Park & Resume**: Snapshot-before-close protection (up to 500 tabs, latest 20 snapshots per workspace), pinned tab protection, preview diff, non-stealing tab reuse, and retryable partial restores.
- **Unified Recall (`Ctrl/Cmd+K`)**: Instant search across open tabs, shortcuts, saved/archived links, named sessions, parked snapshots, and 30 days of browser history.
- **Local Assets & Edge Parity**: Local `/_favicon/` and system font fallbacks (removing external Google favicon/font calls), plus `scripts/sync-edge.cjs` and `scripts/verify.cjs`.

## [1.x - 2.1.0] - 2026-07-15 to 2026-08-01

### Added

- Forked from [Tab Out](https://github.com/zarazhangrui/tab-out) (`MIT`).
- Quick Access section, custom `config.local.js`, Day/Night themes, Named Sessions, JSON backup/restore, ZH/EN/JA i18n, Microsoft Edge build, and 7-day history drawer.
