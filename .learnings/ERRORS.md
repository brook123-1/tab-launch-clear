# Test environment notes

## ERR-20261016-001 native-directory-smoke

Logged: 2026-10-16. Priority: medium. Status: resolved (automation remains timing-sensitive). Area: tests.

Initial native picker automation searched only root UIA windows and selected an
AppData/Temp directory, which Chromium refuses as sensitive. The picker is a
brokered descendant of the isolated browser. Use a normal test subdirectory and
target its native filename Edit 1152 and confirmation Button 1; do not type into
an arbitrary foreground window. Chrome's first-install new-tab confirmation can
mask the permission bubble. Await real IDB/files, not an automation click result.
Actual Chrome and Edge file writes and external-conflict checks passed. Directory
prompt automation may still need explicit confirmation. Wait for drawer animation
to finish before asserting bounds; off-screen Edge windows can throttle frames.

Related: scripts/browser-notes-smoke.cjs, scripts/select-test-folder.ps1,
docs/VERIFICATION-3.1.md.
