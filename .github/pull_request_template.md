## Summary

Describe the user-visible change and keep the PR focused on one scoped task.

## Privacy & data boundaries

State whether storage (`chrome.storage.*`, IndexedDB), File System Access exports, extension permissions, or optional `service/` sync payloads change.

## Verification

- [ ] Ran `node scripts/sync-edge.cjs` when editing shared files in `extension/`.
- [ ] Ran `node scripts/verify.cjs` (syntax, manifests, Edge parity, and 51 tests pass).
- [ ] Ran `node --test service/tests/*.test.mjs` when editing `service/`.
- [ ] Confirmed no `config.local.js`, `wrangler.local.jsonc`, `.dev.vars`, tokens, secrets, or personal paths/URLs are included.
- [ ] Retained the MIT `LICENSE` notice in all distributed copies.
