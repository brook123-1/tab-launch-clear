# Security Policy

## Supported versions

Security fixes are applied to the `main` branch and reflected in the latest release ZIPs (`extension/` and `edge/extension/`).

## Reporting a vulnerability privately

Please **do not** open a public GitHub Issue for vulnerabilities involving authentication, Feishu OAuth tokens, Cloudflare Worker admin controls, XSS/HTML injection in extension templates, or unauthorized file access.

Use GitHub **Security -> Advisories -> Report a vulnerability** (Private Vulnerability Reporting) on this repository. Include only minimal, sanitized reproduction steps—never attach real tokens, cookies, personal notes, `config.local.js`, or private `wrangler` configuration files.

## Secret & configuration hygiene

- **Extension local config**: Keep personal site rules in `extension/config.local.js` or `edge/extension/config.local.js` (both are gitignored).
- **Cloudflare Worker secrets**: Store `FEISHU_APP_SECRET` and `ADMIN_TOKEN` only via `wrangler secret put` (or `.dev.vars` locally, which is gitignored).
- **Cloudflare `wrangler.jsonc`**: Keep placeholder values in the tracked `service/wrangler.jsonc`. Put real deployment identifiers in `service/wrangler.local.jsonc` (gitignored) when deploying manually.
- **Never** paste `ADMIN_TOKEN`, Feishu App Secrets, or bearer tokens into extension UI inputs, screenshots, or issues.

## Browser extension permission boundaries

- **Required permissions**: `tabs`, `activeTab`, `storage`, `history`, `favicon`, `alarms`.
- **Optional host permissions** (`https://*/*`, `http://localhost/*`, `http://127.0.0.1/*`): Requested only at runtime when you explicitly connect a self-hosted Daily Notes sync service URL.
- All dynamic titles, URLs, notes, and snapshot entries rendered into DOM templates must be escaped or built via safe DOM APIs (verified by `tests/dashboard.test.cjs`).
