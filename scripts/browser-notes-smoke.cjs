/* Optional real-browser test. Supply PLAYWRIGHT_MODULE; no browser automation library ships in the extension. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const root = path.resolve(__dirname, '..');
const browserName = process.argv.includes('--edge') ? 'Edge' : 'Chrome';
const folderTest = process.argv.includes('--pick-folder');
const source = path.join(root, browserName === 'Edge' ? 'edge/extension' : 'extension');
const executablePath = browserName === 'Edge' ? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' : 'C:/Program Files/Google/Chrome/Application/chrome.exe';
async function until(test, timeout = 15000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) { if (await test()) return; await new Promise(resolve => setTimeout(resolve, 100)); }
  throw Error('Timed out waiting for a confirmed asynchronous result');
}
async function launch(profile) {
  const context = await chromium.launchPersistentContext(profile, { headless: false, executablePath, ignoreDefaultArgs: ['--disable-extensions'], viewport: { width: 1600, height: 1000 }, args: ['--window-position=100,100', '--disable-features=CalculateNativeWinOcclusion', '--enable-unsafe-extension-debugging'] });
  const cdp = await context.browser().newBrowserCDPSession();
  const { id } = await cdp.send('Extensions.loadUnpacked', { path: source });
  return { context, cdp, id };
}
async function run() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tabout-notes-profile-'));
  // Chromium deliberately blocks selecting AppData/Temp as a save directory.
  const folder = fs.mkdtempSync(path.join(root, '.tabout-notes-test-files-'));
  const { context, cdp, id } = await launch(profile);
  const errors = [], checks = [];
  let second;
  const page = context.pages()[0];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.goto(browserName === 'Edge' ? 'edge://newtab/' : 'chrome://newtab/');
    await page.locator('#notesToggle').waitFor();
    assert(page.url().startsWith(`chrome-extension://${id}/`));
    assert(await page.locator('#notesPanel').isHidden());
    await page.locator('#notesToggle').click();
    await page.waitForFunction(() => document.documentElement.lang === 'zh-CN');
    const work = page.locator('.notes-section-work');
    await work.getByRole('radio', { name: '待办', exact: true }).click();
    await work.locator('.notes-new-text').fill('检查建筑方案\n第二行工作说明');
    await until(() => page.evaluate(async () => (await NotesStore.getMeta(NotesStore.composerDraftKey(NotesCore.today(), 'work')))?.text.includes('第二行')));
    assert.equal(await page.evaluate(async () => (await NotesStore.list()).length), 0, 'typing must not create an archived note');
    assert.equal(await page.evaluate(async () => (await NotesStore.pending()).length), 0, 'typing must not enter the Feishu outbox');
    assert.equal(JSON.stringify(await page.evaluate(() => NotesStore.exportBackup())).includes('第二行工作说明'), false, 'scratch drafts are excluded from backups');
    await page.reload(); await page.locator('#notesToggle').waitFor(); await page.locator('#notesToggle').click();
    await until(async () => (await page.locator('.notes-section-work .notes-new-text').inputValue()).includes('第二行'));
    await work.locator('.notes-primary').click();
    await until(() => page.evaluate(async () => (await NotesStore.list()).some(x => x.text.includes('第二行'))));
    await page.locator('.notes-section-personal .notes-new-text').fill('私人感想\n不必填写标题');
    await until(() => page.evaluate(async () => (await NotesStore.getMeta(NotesStore.composerDraftKey(NotesCore.today(), 'personal')))?.text.includes('私人感想')));
    assert.equal(await page.evaluate(async () => (await NotesStore.list()).some(x => x.text.includes('私人感想'))), false);
    await page.locator('.notes-section-personal .notes-primary').click();
    await until(() => page.evaluate(async () => (await NotesStore.list()).some(x => x.text.includes('私人感想'))));
    const taskOriginal = '检查建筑方案\n第二行工作说明';
    const taskId = await page.evaluate(async () => (await NotesStore.list()).find(x => x.type === 'task').id);
    await page.locator('.notes-section-work .notes-item-pin').first().click();
    await until(() => page.evaluate(() => Boolean(globalThis.documentPictureInPicture?.window?.document.querySelector('.notes-pinboard-card'))));
    assert.equal(await page.evaluate(() => documentPictureInPicture.window.document.querySelectorAll('.notes-pinboard-card').length), 1);
    const taskPresentation = await page.evaluate(() => {
      const doc = documentPictureInPicture.window.document;
      return { headerHeight: doc.querySelector('.notes-pinboard-header').getBoundingClientRect().height, emptyHidden: doc.querySelector('.notes-pinboard-empty').hidden, taskControlHidden: doc.querySelector('.notes-pinboard-done').hidden };
    });
    assert(taskPresentation.headerHeight < 60, `pinboard header should stay compact, got ${taskPresentation.headerHeight}px`);
    assert.deepEqual({ emptyHidden: taskPresentation.emptyHidden, taskControlHidden: taskPresentation.taskControlHidden }, { emptyHidden: true, taskControlHidden: false });
    await page.evaluate(() => {
      const editor = documentPictureInPicture.window.document.querySelector('.notes-pinboard-editor');
      editor.value = '检查建筑方案（浮窗修改）\n第二行工作说明';
      editor.dispatchEvent(new InputEvent('input', { bubbles: true }));
    });
    await until(() => page.evaluate(async id => (await NotesStore.getMeta(NotesStore.entryDraftKey(id, 'pinboard')))?.text.includes('浮窗修改'), taskId));
    assert.equal((await page.evaluate(async id => NotesStore.getEntry(id), taskId)).text, taskOriginal, 'pinboard typing must remain a local draft');
    await page.evaluate(() => {
      const done = documentPictureInPicture.window.document.querySelector('.notes-pinboard-done input');
      done.checked = true; done.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await until(async () => { const note = await page.evaluate(id => NotesStore.getEntry(id), taskId); return note.done; });
    assert.equal((await page.evaluate(id => NotesStore.getEntry(id), taskId)).text, taskOriginal, 'completion is a separate explicit action');
    await page.evaluate(() => documentPictureInPicture.window.document.querySelector('.notes-pinboard-edit-action').click());
    await until(async () => (await page.evaluate(id => NotesStore.getEntry(id), taskId)).text.includes('浮窗修改'));
    assert.equal(await page.evaluate(id => NotesStore.getMeta(NotesStore.entryDraftKey(id, 'pinboard')), taskId), undefined);
    assert.deepEqual(await page.evaluate(() => NotesStore.getPinnedNotes()), [taskId]);
    await page.evaluate(() => documentPictureInPicture.window.close());
    await until(() => page.evaluate(() => documentPictureInPicture.window === null));
    await page.locator('.notes-section-work .notes-item-pin[aria-pressed="true"]').click();
    await until(() => page.evaluate(async () => (await NotesStore.getPinnedNotes()).length === 0));
    await page.locator('.notes-section-personal .notes-item-pin').first().click();
    await until(() => page.evaluate(() => Boolean(documentPictureInPicture.window?.document.querySelector('.notes-pinboard-card'))));
    const personalCard = await page.evaluate(() => {
      const doc = documentPictureInPicture.window.document;
      const card = doc.querySelector('.notes-pinboard-card');
      return { emptyHidden: doc.querySelector('.notes-pinboard-empty').hidden, doneHidden: card.querySelector('.notes-pinboard-done').hidden, height: card.querySelector('.notes-pinboard-editor').getBoundingClientRect().height };
    });
    assert.deepEqual({ emptyHidden: personalCard.emptyHidden, doneHidden: personalCard.doneHidden }, { emptyHidden: true, doneHidden: true });
    assert(personalCard.height < 50, `short personal note editor should stay compact, got ${personalCard.height}px`);
    await page.evaluate(() => {
      const editor = documentPictureInPicture.window.document.querySelector('.notes-pinboard-editor');
      editor.value = '短随记'; editor.dispatchEvent(new InputEvent('input', { bubbles: true }));
    });
    const personalId = await page.evaluate(async () => (await NotesStore.list()).find(x => x.section === 'personal').id);
    await until(() => page.evaluate(async id => (await NotesStore.getMeta(NotesStore.entryDraftKey(id, 'pinboard')))?.text === '短随记', personalId));
    assert.equal((await page.evaluate(id => NotesStore.getEntry(id), personalId)).text, '私人感想\n不必填写标题');
    const shortHeight = await page.evaluate(() => documentPictureInPicture.window.document.querySelector('.notes-pinboard-editor').getBoundingClientRect().height);
    assert(shortHeight < personalCard.height, `editor should shrink with shorter content (${personalCard.height}px -> ${shortHeight}px)`);
    await page.evaluate(() => documentPictureInPicture.window.document.querySelector('.notes-pinboard-edit-action').click());
    await until(async () => (await page.evaluate(id => NotesStore.getEntry(id), personalId)).text === '短随记');
    await page.evaluate(() => {
      const editor = documentPictureInPicture.window.document.querySelector('.notes-pinboard-editor');
      editor.value = '浮窗暂存'; editor.dispatchEvent(new InputEvent('input', { bubbles: true }));
      documentPictureInPicture.window.document.querySelector('[data-pinboard-close]').click();
    });
    await until(() => page.evaluate(() => documentPictureInPicture.window === null));
    await until(() => page.evaluate(async id => (await NotesStore.getMeta(NotesStore.entryDraftKey(id, 'panel')))?.text === '浮窗暂存', personalId));
    assert.equal((await page.evaluate(id => NotesStore.getEntry(id), personalId)).text, '短随记');
    await until(async () => (await page.locator('.notes-section-personal .notes-item-text').first().inputValue()) === '浮窗暂存');
    await page.locator('.notes-section-personal .notes-edit-actions .notes-primary').click();
    await until(async () => (await page.evaluate(id => NotesStore.getEntry(id), personalId)).text === '浮窗暂存');
    await page.locator('.notes-section-personal .notes-item-pin[aria-pressed="true"]').click();
    await until(() => page.evaluate(async () => (await NotesStore.getPinnedNotes()).length === 0));
    await page.locator('.notes-section-personal .notes-item-pin[aria-pressed="false"]').click();
    await until(() => page.evaluate(() => Boolean(documentPictureInPicture.window?.document.querySelector('.notes-pinboard-card'))));
    await page.locator('.notes-section-personal .notes-item-pin[aria-pressed="true"]').click();
    await until(() => page.evaluate(async () => (await NotesStore.getPinnedNotes()).length === 0));
    const emptyHeight = await page.evaluate(() => documentPictureInPicture.window.document.querySelector('.notes-pinboard-empty').getBoundingClientRect().height);
    assert(emptyHeight <= 50, `empty state should not occupy the whole board, got ${emptyHeight}px`);
    await page.evaluate(() => documentPictureInPicture.window.close());
    await until(() => page.evaluate(() => documentPictureInPicture.window === null));
    checks.push('Document PiP text remains a draft until explicit save; close returns the draft to the side panel; task completion is separate');
    await page.reload();
    await page.locator('#notesToggle').waitFor(); await page.locator('#notesToggle').click();
    await until(() => page.evaluate(async () => (await NotesStore.list()).length === 2));
    assert((await page.locator('#notesPanel').innerText()).includes('每日便签'));
    checks.push('offline/unconnected multiline/task notes persist after reload');
    await page.getByRole('button', { name: '历史', exact: true }).click();
    await page.getByRole('button', { name: '查看日期', exact: true }).click();
    await page.locator('.notes-calendar').waitFor({ state: 'visible' });
    assert(await page.locator('.notes-calendar-day.has-notes').count() > 0);
    await page.locator('.notes-calendar-day.has-notes').last().click();
    await page.locator('.notes-section-work').waitFor();
    await page.locator('#notesCloseRail').click(); assert(await page.locator('#notesPanel').isHidden());
    await page.locator('#notesToggle').click(); await page.mouse.click(1400, 950);
    await until(() => page.locator('#notesPanel').isHidden());
    await page.locator('#notesToggle').click();
    checks.push('history month calendar opens note dates; edge close control and outside-click dismissal work');
    const editor = page.locator('.notes-section-personal .notes-item-text');
    await editor.fill('撤销基线'); await editor.press('End'); await page.keyboard.type(' added');
    await page.keyboard.press('Control+z');
    const undone = await editor.inputValue(); assert(undone.startsWith('撤销基线') && undone.length < '撤销基线 added'.length);
    await until(() => page.evaluate(async id => (await NotesStore.getMeta(NotesStore.entryDraftKey(id, 'panel')))?.text === '撤销基线', personalId));
    assert.equal((await page.evaluate(id => NotesStore.getEntry(id), personalId)).text, '短随记', 'editing an existing note must not auto-commit');
    await editor.evaluate(node => { node.focus(); node.setSelectionRange(2, 2); node.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true })); node.value = '组合输入未结束'; node.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true })); });
    await page.waitForTimeout(500);
    assert.equal((await page.evaluate(id => NotesStore.getEntry(id), personalId)).text, '短随记');
    await editor.evaluate(node => node.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true })));
    await until(() => page.evaluate(async id => (await NotesStore.getMeta(NotesStore.entryDraftKey(id, 'panel')))?.text === '组合输入未结束', personalId));
    await page.locator('.notes-section-personal .notes-edit-actions .notes-primary').click();
    await until(async () => (await page.evaluate(id => NotesStore.getEntry(id), personalId)).text === '组合输入未结束');
    await editor.evaluate(node => { node.focus(); node.setSelectionRange(2, 2); });
    await page.evaluate(() => NotesStore.setMeta('smoke-render', Date.now())); await page.waitForTimeout(200);
    assert.equal(await editor.evaluate(node => node.selectionStart), 2);
    checks.push('composer and edit drafts stay local until explicit save; drafts recover after reload and IME composition never auto-commits');
    const identity = await page.evaluate(async () => ({ device: await NotesStore.getDevice(), today: NotesCore.today(), entries: await NotesStore.list() }));
    second = await context.newPage(); second.on('pageerror', error => errors.push(error.message));
    await second.goto(`chrome-extension://${id}/index.html`); await second.locator('#notesToggle').waitFor();
    const task = identity.entries.find(x => x.type === 'task');
    const edits = await Promise.all([
      page.evaluate(async e => { try { await NotesStore.update(e.id, { text: '页面一修改' }, e.revision); return 'saved'; } catch (error) { return error.code; } }, task),
      second.evaluate(async e => { try { await NotesStore.update(e.id, { text: '页面二修改' }, e.revision); return 'saved'; } catch (error) { return error.code; } }, task)
    ]);
    assert.deepEqual(edits.sort(), ['CONFLICT', 'saved']);
    const seeded = await page.evaluate(async () => {
      const today = NotesCore.today(), previous = NotesCore.previousDate(today), earlier = NotesCore.previousDate(previous);
      const tasks = [];
      for (let i = 0; i < 3; i++) tasks.push(await NotesStore.create({ date: previous, section: 'work', type: 'task', text: `昨日事项 ${i}` }));
      await NotesStore.create({ date: earlier, section: 'personal', type: 'text', text: '更早的随记' });
      await NotesStore.rollover(today); return { today, previous, tasks };
    });
    const carried = await Promise.all([page.evaluate(s => NotesStore.carry(s.id, s.date), { id: seeded.tasks[0].id, date: seeded.today }), second.evaluate(s => NotesStore.carry(s.id, s.date), { id: seeded.tasks[0].id, date: seeded.today })]);
    assert.equal(carried[0].id, carried[1].id);
    const old = await page.evaluate(d => NotesStore.list({ date: d }), seeded.previous);
    assert.equal(old.length, 3); assert.equal(old.filter(x => x.archivedAtDate).length, 3);
    assert.equal(old.filter(x => x.carriedTo.includes(seeded.today)).length, 1);
    checks.push('two-page revision conflict and idempotent carry; yesterday preserved and archived');
    const stale = await page.evaluate(async id => {
      const before = await NotesStore.getEntry(id); await NotesStore.update(id, { text: before.text + ' 最新' }, before.revision);
      const acked = await NotesStore.ack(id, before.revision, { documentId: 'test-old-response' });
      return { acked, pending: (await NotesStore.pending()).find(x => x.entryId === id) };
    }, task.id);
    assert.equal(stale.acked, false); assert(stale.pending);
    await page.locator('.notes-pin').click();
    await until(() => page.evaluate(async () => (await NotesStore.getSettings()).pinned === true));
    await page.reload(); await page.locator('#notesPanel').waitFor();
    assert.equal(await page.locator('.notes-pin').getAttribute('aria-pressed'), 'true');
    const beforeWorkspace = await page.evaluate(async () => (await NotesStore.list()).map(x => x.id).sort());
    await page.evaluate(() => switchWorkspace('personal'));
    assert.deepEqual(await page.evaluate(async () => (await NotesStore.list()).map(x => x.id).sort()), beforeWorkspace);
    checks.push('pin preference and workspace independence; stale sync acknowledgement preserves newer queue');
    const backup = await page.evaluate(() => NotesStore.exportBackup());
    const recoverProfile = fs.mkdtempSync(path.join(os.tmpdir(), 'tabout-notes-recover-'));
    const recovered = await launch(recoverProfile);
    try {
      const restore = recovered.context.pages()[0]; await restore.goto(`chrome-extension://${recovered.id}/index.html`); await restore.locator('#notesToggle').waitFor();
      const imported = await restore.evaluate(async data => { const result = await NotesStore.importBackup(data, { mode: 'archive' }); return { result, entries: await NotesStore.list({ includeForeign: true }), pending: await NotesStore.pending() }; }, backup);
      assert.equal(imported.entries.length, backup.entries.length); assert.equal(imported.pending.length, 0);
      assert.deepEqual(imported.entries.map(x => x.id).sort(), backup.entries.map(x => x.id).sort());
      const denied = await restore.evaluate(async id => { try { await NotesStore.update(id, { text: 'cannot take over' }); return false; } catch (error) { return error.code; } }, backup.entries[0].id);
      assert.equal(denied, 'FOREIGN_DEVICE'); checks.push('isolated backup archive restore preserves IDs and cannot upload/edit another device');
    } finally { await recovered.context.close(); }
    if (folderTest) {
      await second.close(); second = null;
      await page.bringToFront();
      await page.getByRole('button', { name: '设置', exact: true }).click();
      const helper = spawn('C:/Windows/System32/WindowsPowerShell/v1.0/powershell.exe', ['-NoProfile', '-File', path.join(__dirname, 'select-test-folder.ps1'), '-ProfilePath', profile, '-Folder', folder], { windowsHide: true });
      let helperOutput = ''; helper.stdout.on('data', chunk => { helperOutput += chunk; }); helper.stderr.on('data', chunk => { helperOutput += chunk; });
      const helperDone = new Promise(resolve => helper.on('exit', code => resolve({ code, output: helperOutput })));
      await page.getByRole('button', { name: '选择本地保存文件夹', exact: true }).click();
      console.log('picker requested', { profile, folder });
      const selection = await helperDone; console.log('folder selection', selection);
      assert.equal(selection.code, 0);
      try { await until(() => page.evaluate(async () => (await NotesFiles.getStatus(NotesCore.today())).state === 'saved'), 20000); }
      catch (error) { console.log('file status', await page.evaluate(() => NotesFiles.describe()), await page.locator('#notesPanel').innerText()); throw error; }
      const device = await page.evaluate(() => NotesStore.getDevice());
      console.log('actual selected directory', await page.evaluate(() => NotesFiles.describe()));
      assert.equal(await page.evaluate(async () => (await NotesStore.getHandle('notesDirectory')).name), path.basename(folder));
      const dailyPath = path.join(folder, 'Tab-out-Notes', device.id, seeded.today.slice(0, 4), seeded.today.slice(5, 7), seeded.today);
      assert(fs.readFileSync(dailyPath + '.md', 'utf8').includes('工作事项'));
      assert(JSON.parse(fs.readFileSync(dailyPath + '.json', 'utf8')).entries.length > 0);
      const preserved = fs.readFileSync(dailyPath + '.md', 'utf8') + '\n外部编辑保留\n'; fs.writeFileSync(dailyPath + '.md', preserved);
      await page.evaluate(async id => { const current = await NotesStore.getEntry(id); await NotesStore.update(id, { text: '本地新版本仍保留' }, current.revision); }, task.id);
      const failure = await page.evaluate(async () => { try { await NotesFiles.flush(); return null; } catch (error) { return error.code; } });
      assert.equal(failure, 'FILE_CONFLICT'); assert.equal(fs.readFileSync(dailyPath + '.md', 'utf8'), preserved);
      assert.equal((await page.evaluate(() => NotesFiles.getStatus(NotesCore.today()))).state, 'conflict');
      await page.reload(); await page.locator('#notesPanel').waitFor();
      assert.equal(await page.evaluate(async () => (await NotesStore.getHandle('notesDirectory')).name), path.basename(folder));
      checks.push('native directory picker writes real Markdown/JSON/index; external changes preserved; IDB handle survives reload');
    }
    await page.setViewportSize({ width: 520, height: 900 });
    await page.locator('#notesPanel').waitFor(); await page.locator('.notes-pin').focus();
    await until(async () => { const bounds = await page.locator('#notesPanel').boundingBox(); return bounds.x >= 0 && bounds.x + bounds.width <= 520; });
    await page.keyboard.press('Escape'); await page.locator('#notesToggle').waitFor();
    checks.push('narrow drawer fits viewport and Escape restores notes entry');
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.locator('#notesToggle').click();
    const backToday = page.getByRole('button', { name: '回到今天', exact: true });
    if (await backToday.isEnabled()) await backToday.click();
    await page.locator('.notes-section-work').waitFor();
    const images = [];
    for (const theme of ['light', 'dark']) {
      if (await page.evaluate(() => document.documentElement.dataset.theme || 'light') !== theme) await page.locator('#themeToggle').dispatchEvent('click');
      const imagePath = path.join(os.tmpdir(), `tabout-notes-${browserName}-${theme}.png`);
      await page.waitForTimeout(300); await page.screenshot({ path: imagePath, animations: 'disabled' }); images.push(imagePath);
    }
    await page.locator('[data-language="ja"]').dispatchEvent('click');
    await page.waitForFunction(() => document.documentElement.lang === 'ja');
    assert((await page.locator('#notesPanel').innerText()).includes('毎日のメモ'));
    await page.locator('[data-language="zh"]').dispatchEvent('click');
    await page.locator('#historyDrawerToggle').dispatchEvent('click');
    assert.equal(await page.locator('#historyDrawer').getAttribute('aria-hidden'), 'false');
    assert(await page.locator('#notesPanel').isVisible());
    checks.push('light/dark screenshots, live Japanese switch and both history/notes drawers');
    await context.route('https://tabout-smoke.invalid/**', route => route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>Isolated tab test</title><p>Local intercepted test page</p>' }));
    const regression = await page.evaluate(async () => {
      const before = (await NotesStore.list()).map(x => x.id).sort();
      const { workspaces } = await chrome.storage.local.get('workspaces');
      await chrome.storage.local.set({ workspaces: [...workspaces, { id: 'notes-test-a', name: 'Test A' }, { id: 'notes-test-b', name: 'Test B' }] });
      const tabs = [];
      for (let i = 0; i < 3; i++) tabs.push(await chrome.tabs.create({ url: 'https://tabout-smoke.invalid/' + i, active: false }));
      await contextRequest('assign', { workspaceId: 'notes-test-a', tabIds: tabs.slice(0, 2).map(t => t.id) });
      await contextRequest('assign', { workspaceId: 'notes-test-b', tabIds: [tabs[2].id] });
      const preview = await contextRequest('preview', { workspaceId: 'notes-test-a' });
      const parked = await contextRequest('park', { workspaceId: 'notes-test-a', signature: preview.signature });
      const other = await chrome.tabs.get(tabs[2].id);
      const resumed = await contextRequest('resume', { workspaceId: 'notes-test-a', windowId: other.windowId });
      const again = await contextRequest('resume', { workspaceId: 'notes-test-a', windowId: other.windowId });
      return { parked, resumed, again, other: other.id, original: tabs[2].id, notesUnchanged: JSON.stringify(before) === JSON.stringify((await NotesStore.list()).map(x => x.id).sort()) };
    });
    assert.equal(regression.parked.closed, 2); assert.equal(regression.resumed.opened, 2); assert.equal(regression.again.opened, 0);
    assert.equal(regression.other, regression.original); assert(regression.notesUnchanged);
    checks.push('real worker Park/Resume closes only its workspace, restores without duplicates, notes unchanged');
    assert.equal(errors.length, 0, errors.join('\n'));
    console.log(JSON.stringify({ browser: browserName, version: (await cdp.send('Browser.getVersion')).product, profile, folder: folderTest ? folder : null, checks, images, pageErrors: errors }, null, 2));
  } finally { await context.close(); }
}
run().catch(error => { console.error(error.stack); process.exitCode = 1; });
