# Contributing

Thank you for helping improve Tab-Launch&Clear. Small, well-tested pull requests that preserve the no-build, local-first architecture are easiest to review.

## Getting started

1. Fork the repository on GitHub and clone your fork.
2. Create a topic branch (for example, `fix/pinboard-focus`).
3. Make scoped changes in `extension/` (do not introduce a bundler or runtime npm dependencies for the extension).
4. Sync shared extension files to Edge and run all automated checks:

   ```bash
   node scripts/sync-edge.cjs
   node scripts/verify.cjs
   node --test service/tests/*.test.mjs
   ```

5. If you modified UI or browser-API behaviour, test in an **isolated** Chrome or Edge test profile with `Load unpacked` (never automate against your primary personal browser profile).

## Never submit

- `extension/config.local.js`, `edge/extension/config.local.js`, `service/wrangler.local.jsonc`, `.dev.vars`, or `.env*` files;
- personal `FEISHU_APP_ID`, `FEISHU_APP_SECRET`, `ADMIN_TOKEN`, `COLLECTION_ID`, cookies, bearer tokens, or private `workers.dev` URLs;
- personal notes, real browsing history exports, or absolute local paths containing your username;
- non-MIT-compatible third-party assets or libraries.

## Architecture rules

- **No-build extension**: Keep `extension/` and `edge/extension/` as plain HTML/CSS/JS scripts and keep them in sync via `node scripts/sync-edge.cjs`.
- **Serialize context mutations**: Workspace/tab ownership mutations must go through `context-core.js` in `extension/background.js`; Park must persist its snapshot before calling `chrome.tabs.remove`.
- **Isolate daily notes**: Keep daily notes in their dedicated IndexedDB schema and outbox—never put network calls into the tab-context queue.
- **License preservation**: Every distributed copy must retain `LICENSE` (MIT, preserving the upstream copyright notice).

By submitting a pull request, you agree that your contributions will be licensed under the repository's [MIT License](LICENSE).
