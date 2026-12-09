/* Floating reminder board backed by the existing local-first notes store. */
(() => {
  'use strict';
  let translate = key => key;
  let onError = error => console.error('Pinned notes failed', error);
  let onReturn = () => {};
  let pinnedIds = new Set();
  let pipWindow = null;
  let pipRoot = null;
  let pipList = null;
  let pipEmpty = null;
  let pipCount = null;
  let boardReady = Promise.resolve();
  let pipStates = new Map();
  let buttons = new Map();
  let renderSerial = 0;
  let sourceClosing = false;
  let suppressAutoReturn = false;
  const editorMinHeight = 32;
  const editorMaxHeight = 220;

  const store = () => globalThis.NotesStore;
  const make = (doc, tag, className, content) => {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    if (content !== undefined) node.textContent = content;
    return node;
  };

  function fitEditor(textarea) {
    textarea.style.height = 'auto';
    const contentHeight = textarea.scrollHeight || editorMinHeight;
    const height = Math.max(editorMinHeight, Math.min(editorMaxHeight, contentHeight));
    textarea.style.height = `${height}px`;
    textarea.style.overflowY = contentHeight > editorMaxHeight ? 'auto' : 'hidden';
  }

  function refreshButtons() {
    for (const [id, collection] of buttons) {
      for (const button of collection) {
        if (!button.isConnected) { collection.delete(button); continue; }
        const pinned = pinnedIds.has(id);
        const key = pinned ? 'notes_unpin_record' : 'notes_pin_record';
        button.setAttribute('aria-pressed', String(pinned));
        button.setAttribute('aria-label', translate(key));
        button.title = translate(key);
      }
      if (!collection.size) buttons.delete(id);
    }
  }

  function setPinned(values) {
    pinnedIds = new Set(Array.isArray(values) ? values : []);
    refreshButtons();
  }

  function createToggleButton(noteId, fail = onError) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'notes-item-pin';
    button.setAttribute('aria-pressed', String(pinnedIds.has(noteId)));
    button.setAttribute('aria-label', translate(pinnedIds.has(noteId) ? 'notes_unpin_record' : 'notes_pin_record'));
    button.title = button.getAttribute('aria-label');
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('viewBox', '0 0 16 16'); icon.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M6 1.8h4l.8 3 2.2 2.1-.9 1.4-2.3-.5v5.5l-.8.9-.8-.9V7.8l-2.3.5L5 6.9l2.2-2.1z');
    icon.append(path); button.append(icon);
    if (!buttons.has(noteId)) buttons.set(noteId, new Set());
    buttons.get(noteId).add(button);
    button.addEventListener('click', async () => {
      const next = !pinnedIds.has(noteId);
      try {
        // Invoke requestWindow before the first await so the click's user activation is preserved.
        const opening = next ? openBoard() : null;
        if (opening) await opening;
        setPinned(await store().updatePinnedNotes(noteId, next));
        await renderBoard();
      } catch (error) { fail(error); }
    });
    return button;
  }

  function resourceUrl(file) {
    if (globalThis.chrome?.runtime?.getURL) return globalThis.chrome.runtime.getURL(file);
    return new URL(file, location.href).href;
  }

  function addStylesheet(doc, file) {
    const link = doc.createElement('link');
    link.rel = 'stylesheet'; link.href = resourceUrl(file);
    const loaded = new Promise(resolve => {
      link.addEventListener('load', resolve, { once: true });
      link.addEventListener('error', resolve, { once: true });
    });
    doc.head.append(link);
    return loaded;
  }

  function syncEnvironment() {
    if (!pipWindow || pipWindow.closed) return;
    const win = pipWindow;
    const source = document.documentElement, target = pipWindow.document.documentElement;
    target.lang = source.lang || 'zh-CN';
    target.dataset.theme = source.dataset.theme || 'light';
    pipWindow.document.title = translate('notes_pin_title');
    if (pipRoot) {
      pipRoot.querySelector('[data-pinboard-title]').textContent = translate('notes_pin_title');
      pipRoot.querySelector('[data-pinboard-kicker]').textContent = translate('notes_title');
      pipRoot.querySelector('[data-pinboard-close]').title = translate('notes_pin_close');
      pipRoot.querySelector('[data-pinboard-close]').setAttribute('aria-label', translate('notes_pin_close'));
      pipRoot.querySelector('[data-pinboard-hint]').textContent = translate('notes_pin_hint');
      if (pipEmpty) pipEmpty.textContent = translate('notes_pin_empty');
    }
    refreshButtons();
    boardReady.then(() => { if (pipWindow === win && !win.closed) return renderBoard(); }).catch(onError);
  }

  function buildBoard(win) {
    const doc = win.document;
    doc.head.replaceChildren();
    const viewport = doc.createElement('meta'); viewport.name = 'viewport'; viewport.content = 'width=device-width, initial-scale=1'; doc.head.append(viewport);
    const stylesReady = Promise.all([addStylesheet(doc, 'style.css'), addStylesheet(doc, 'notes.css')]);
    doc.documentElement.lang = document.documentElement.lang || 'zh-CN';
    doc.documentElement.dataset.theme = document.documentElement.dataset.theme || 'light';
    doc.title = translate('notes_pin_title');
    doc.body.className = 'notes-pinboard-body';
    const shell = make(doc, 'main', 'notes-pinboard');
    const header = make(doc, 'header', 'notes-pinboard-header');
    const heading = make(doc, 'div', 'notes-pinboard-heading');
    const kicker = make(doc, 'span', 'notes-pinboard-kicker', translate('notes_title')); kicker.dataset.pinboardKicker = '';
    const title = make(doc, 'h1', '', translate('notes_pin_title')); title.dataset.pinboardTitle = '';
    pipCount = make(doc, 'p', 'notes-pinboard-count');
    heading.append(kicker, title, pipCount);
    const close = make(doc, 'button', 'notes-pinboard-close', '×'); close.type = 'button'; close.dataset.pinboardClose = '';
    close.setAttribute('aria-label', translate('notes_pin_close')); close.title = translate('notes_pin_close');
    close.addEventListener('click', async () => {
      try { await persistBoardDrafts(); await transferBoardDrafts(); } catch (error) { onError(error); return; }
      try { globalThis.window.focus(); } catch { /* The browser remains in charge of focus. */ }
      win.close();
    });
    header.append(heading, close);
    pipList = make(doc, 'section', 'notes-pinboard-list'); pipList.setAttribute('aria-label', translate('notes_pin_title'));
    pipEmpty = make(doc, 'p', 'notes-pinboard-empty', translate('notes_pin_empty'));
    const hint = make(doc, 'p', 'notes-pinboard-hint', translate('notes_pin_hint')); hint.dataset.pinboardHint = '';
    pipList.append(pipEmpty); shell.append(header, pipList, hint); doc.body.replaceChildren(shell); pipRoot = shell;
    return stylesReady.then(() => new Promise(resolve => win.requestAnimationFrame(() => resolve())));
  }

  function openBoard() {
    const api = globalThis.documentPictureInPicture;
    if (!api || typeof api.requestWindow !== 'function') return Promise.reject(new Error(translate('notes_pin_unsupported')));
    const existing = api.window;
    if (existing && !existing.closed) {
      pipWindow = existing;
      if (!pipRoot) boardReady = buildBoard(existing);
      try { existing.focus(); } catch { /* The browser may keep its own focus policy. */ }
      return Promise.resolve(boardReady).then(() => existing);
    }
    let request;
    try { request = api.requestWindow({ width: 390, height: 560 }); }
    catch (error) { return Promise.reject(error); }
    return Promise.resolve(request).then(win => {
      pipWindow = win; pipStates = new Map(); pipRoot = null;
      boardReady = buildBoard(win);
      win.addEventListener('pagehide', () => {
        const closingIds = [...pinnedIds];
        const shouldReturn = !suppressAutoReturn;
        const transferring = transferBoardDrafts();
        suppressAutoReturn = false;
        pipWindow = null; pipRoot = null; pipList = null; pipEmpty = null; pipCount = null; pipStates.clear(); boardReady = Promise.resolve();
        if (shouldReturn && !sourceClosing && closingIds.length) {
          const id = closingIds[closingIds.length - 1];
          transferring.then(() => store().getEntry(id)).then(note => { if (note && !note.deleted) onReturn(note.date, id); }).catch(onError);
        }
      }, { once: true });
      return boardReady.then(() => {
        if (pipWindow === win && !win.closed) syncEnvironment();
        return win;
      });
    });
  }

  function updateCard(state, note) {
    const active = pipWindow?.document.activeElement === state.textarea;
    if (!state.dirty && !state.saving && !state.doneBusy && !state.composing && !active) {
      state.note = note;
      if (state.textarea.value !== note.text) state.textarea.value = note.text;
      state.done.checked = Boolean(note.done);
    } else if (note.revision !== state.note.revision && !state.saving && !state.doneBusy && (state.dirty || state.composing)) {
      state.latest = note; state.conflict.hidden = false;
    }
    const editable = note.deviceId === state.deviceId;
    state.textarea.disabled = !state.restored; state.textarea.readOnly = !editable || Boolean(state.saving);
    state.doneLabel.hidden = note.type !== 'task'; state.done.disabled = !editable || state.doneBusy;
    state.card.classList.toggle('notes-pinboard-card-done', Boolean(note.done && note.type === 'task'));
    state.date.textContent = `${note.date} · ${translate(note.section === 'work' ? 'notes_work' : 'notes_personal')}${note.type === 'task' ? ` · ${translate('notes_task')}` : ''}`;
    state.textarea.setAttribute('aria-label', translate('notes_body'));
    state.doneLabel.lastElementChild.textContent = translate('notes_complete');
    state.remove.title = translate('notes_unpin_record'); state.remove.setAttribute('aria-label', translate('notes_unpin_record'));
    state.save.textContent = translate('notes_save_changes'); state.discard.textContent = translate('notes_discard_changes');
    state.editActions.hidden = !state.dirty; state.save.disabled = state.saving || state.composing || state.conflict;
    state.discard.disabled = state.saving; state.status.textContent = state.dirty ? translate('notes_pin_draft') : state.status.textContent;
    state.returnButton.textContent = translate('notes_pin_return');
    state.conflictMessage.textContent = translate('notes_remote_change');
    state.reload.textContent = translate('notes_pin_reload'); state.copy.textContent = translate('notes_save_copy');
    // Height-only updates are safe while focused and keep the first rendered card content-sized.
    fitEditor(state.textarea);
  }

  function createCard(note, deviceId, doc) {
    const card = make(doc, 'article', 'notes-pinboard-card');
    const head = make(doc, 'header', 'notes-pinboard-card-head');
    const date = make(doc, 'span', 'notes-pinboard-date');
    const remove = make(doc, 'button', 'notes-pinboard-unpin', '×'); remove.type = 'button';
    head.append(date, remove);
    const textarea = make(doc, 'textarea', 'notes-pinboard-editor'); textarea.rows = 1; textarea.maxLength = NotesCore.LIMITS.text;
    textarea.disabled = true;
    const editActions = make(doc, 'div', 'notes-pinboard-edit-actions'); editActions.hidden = true;
    const save = make(doc, 'button', 'notes-pinboard-edit-action', translate('notes_save_changes')); save.type = 'button';
    const discard = make(doc, 'button', 'notes-pinboard-edit-action', translate('notes_discard_changes')); discard.type = 'button';
    editActions.append(save, discard);
    const doneLabel = make(doc, 'label', 'notes-pinboard-done'); const done = make(doc, 'input'); done.type = 'checkbox';
    doneLabel.append(done, make(doc, 'span'));
    const status = make(doc, 'span', 'notes-pinboard-save-state');
    const controls = make(doc, 'div', 'notes-pinboard-controls');
    const returnButton = make(doc, 'button', 'notes-pinboard-return', translate('notes_pin_return')); returnButton.type = 'button';
    controls.append(doneLabel, status, returnButton);
    const conflict = make(doc, 'div', 'notes-pinboard-conflict'); conflict.hidden = true;
    const conflictMessage = make(doc, 'p', '', translate('notes_remote_change'));
    const reload = make(doc, 'button', 'notes-pinboard-conflict-action', translate('notes_pin_reload')); reload.type = 'button';
    const copy = make(doc, 'button', 'notes-pinboard-conflict-action', translate('notes_save_copy')); copy.type = 'button';
    conflict.append(conflictMessage, reload, copy);
    card.append(head, textarea, editActions, controls, conflict);
    const state = { card, date, remove, textarea, editActions, save, discard, doneLabel, done, status, returnButton, conflict, conflictMessage, reload, copy,
      note, deviceId, dirty: false, saving: null, doneBusy: false, composing: false, generation: 0, persistedGeneration: 0, timer: null, latest: null,
      scratchSaving: null, restored: false, restoring: null, draftKey: store().entryDraftKey(note.id, 'pinboard') };
    const queue = () => { clearTimeout(state.timer); state.timer = setTimeout(() => persistCardDraft(state).catch(onError), 350); };
    textarea.addEventListener('compositionstart', () => { state.composing = true; clearTimeout(state.timer); });
    textarea.addEventListener('compositionend', () => { state.composing = false; queue(); });
    textarea.addEventListener('input', () => { state.dirty = textarea.value !== state.note.text; state.generation++; fitEditor(state.textarea); if (!state.composing) queue(); updateCard(state, state.note); });
    textarea.addEventListener('blur', () => { if (!state.composing && state.dirty) persistCardDraft(state).catch(onError); });
    save.addEventListener('click', () => saveCard(state).catch(onError));
    discard.addEventListener('click', () => discardCardDraft(state).catch(onError));
    done.addEventListener('change', () => saveCompletion(state).catch(onError));
    remove.addEventListener('click', async () => {
      try { await persistBoardDrafts(); await transferBoardDrafts(); setPinned(await store().updatePinnedNotes(note.id, false)); await renderBoard(); }
      catch (error) { onError(error); }
    });
    returnButton.addEventListener('click', async () => {
      const targetDate = state.note.date, targetId = state.note.id;
      try {
        clearTimeout(state.timer); await persistCardDraft(state); await transferBoardDrafts();
      } catch (error) { onError(error); return; }
      suppressAutoReturn = true;
      try { globalThis.window.focus(); } catch { /* Best effort; closing the PiP itself is always allowed. */ }
      pipWindow?.close();
      onReturn(targetDate, targetId).catch(onError);
    });
    reload.addEventListener('click', async () => {
      const latest = state.latest || await store().getEntry(state.note.id);
      if (!latest || latest.deleted) return;
      await store().deleteMeta(state.draftKey);
      state.note = latest; state.latest = null; state.dirty = false; state.generation++; state.persistedGeneration = state.generation; state.conflict.hidden = true;
      state.textarea.value = latest.text; fitEditor(state.textarea); state.done.checked = Boolean(latest.done); state.status.textContent = '';
    });
    copy.addEventListener('click', async () => {
      try {
        const created = await store().create({ date: state.note.date, section: state.note.section, type: state.note.type, text: state.textarea.value, clearDraftKey: state.draftKey });
        await store().updatePinnedNotes(state.note.id, false); setPinned(await store().updatePinnedNotes(created.id, true));
        state.dirty = false; state.generation++; state.persistedGeneration = state.generation; state.conflict.hidden = true; await renderBoard();
      } catch (error) { onError(error); }
    });
    return state;
  }

  async function restoreCardDraft(state, note) {
    if (!state.restoring) state.restoring = (async () => {
      try {
        const saved = await store().getMeta(state.draftKey);
        if (saved && typeof saved.text === 'string' && saved.text !== note.text) {
          state.textarea.value = saved.text; state.dirty = true; state.generation = 1; state.persistedGeneration = 1;
          if (saved.baseRevision != null && saved.baseRevision !== note.revision) { state.latest = note; state.conflict.hidden = false; }
        } else if (saved) await store().deleteMeta(state.draftKey);
      } catch (error) { onError(error); }
      finally { state.restored = true; state.textarea.disabled = false; fitEditor(state.textarea); }
    })();
    await state.restoring;
  }
  async function queueCardDraft(state) {
    clearTimeout(state.timer); state.timer = setTimeout(() => persistCardDraft(state).catch(onError), 350);
  }
  async function persistCardDraft(state, force = false) {
    if (!state || state.composing) return;
    if (state.scratchSaving) { await state.scratchSaving; if (force || state.persistedGeneration !== state.generation) return persistCardDraft(state, force); return; }
    if (!force && state.persistedGeneration === state.generation) return;
    const generation = state.generation, text = state.textarea.value;
    const saving = (async () => {
      try {
        if (text !== state.note.text) await store().setMeta(state.draftKey, { text, baseRevision: state.note.revision, updatedAt: new Date().toISOString() });
        else await store().deleteMeta(state.draftKey);
        if (state.generation === generation) state.persistedGeneration = generation;
      } finally { if (state.scratchSaving === saving) state.scratchSaving = null; }
    })();
    state.scratchSaving = saving; await saving;
    if (state.persistedGeneration !== state.generation && !state.composing) queueCardDraft(state);
    state.status.textContent = state.dirty ? translate('notes_pin_draft') : state.status.textContent;
  }
  async function persistBoardDrafts() {
    for (const state of [...pipStates.values()]) {
      clearTimeout(state.timer);
      if (state.composing) throw new Error(translate('notes_composition_wait'));
      if (state.dirty) await persistCardDraft(state);
    }
  }
  async function transferBoardDrafts() {
    for (const state of [...pipStates.values()]) {
      if (state.composing) continue;
      if (state.dirty) await persistCardDraft(state);
      const saved = await store().getMeta(state.draftKey);
      if (saved) {
        await store().setMeta(store().entryDraftKey(state.note.id, 'panel'), saved);
        await store().deleteMeta(state.draftKey);
      }
    }
  }
  async function discardCardDraft(state, latest = null) {
    clearTimeout(state.timer);
    const current = latest || state.latest || await store().getEntry(state.note.id);
    if (!current || current.deleted) return;
    await store().deleteMeta(state.draftKey);
    state.note = current; state.latest = null; state.dirty = false; state.generation++; state.persistedGeneration = state.generation; state.conflict.hidden = true;
    state.textarea.value = current.text; state.done.checked = Boolean(current.done); state.status.textContent = ''; fitEditor(state.textarea); updateCard(state, current);
  }
  async function saveCard(state) {
    if (!state.dirty || state.composing || !state.note || state.textarea.readOnly) return;
    if (state.conflict && !state.conflict.hidden) return;
    if (state.saving) { await state.saving; if (state.dirty) return saveCard(state); return; }
    clearTimeout(state.timer); await persistCardDraft(state);
    if (!state.dirty || state.conflict) return;
    const generation = state.generation, text = state.textarea.value;
    state.status.textContent = translate('notes_pin_saving');
    state.textarea.readOnly = true;
    state.saving = (async () => {
      try {
        state.note = await store().update(state.note.id, { text }, state.note.revision, { clearDraftKey: state.draftKey });
        if (state.generation === generation) state.dirty = false;
        state.persistedGeneration = generation; state.latest = null; state.conflict.hidden = true; state.status.textContent = translate('notes_pin_saved');
      } catch (error) {
        if (error?.code === 'CONFLICT' || error?.name === 'ConflictError') {
          state.latest = error.current || await store().getEntry(state.note.id);
          state.conflict.hidden = false; state.status.textContent = translate('notes_conflict_short');
        } else {
          state.status.textContent = translate('notes_pin_save_error'); onError(error);
        }
      }
    })();
    await state.saving; state.saving = null; state.textarea.readOnly = state.note.deviceId !== state.deviceId;
    renderBoard().catch(onError);
  }
  async function saveCompletion(state) {
    if (!state || state.doneBusy || state.textarea.readOnly) return;
    clearTimeout(state.timer); if (state.dirty) await persistCardDraft(state);
    const done = state.done.checked; state.doneBusy = true;
    try {
      state.note = await store().update(state.note.id, { done }, state.note.revision);
      state.done.checked = Boolean(state.note.done); state.latest = null; state.conflict.hidden = true;
      if (state.dirty) await persistCardDraft(state, true);
    } catch (error) {
      state.done.checked = Boolean(state.note.done);
      if (error?.code === 'CONFLICT' || error?.name === 'ConflictError') { state.latest = error.current || await store().getEntry(state.note.id); state.conflict.hidden = false; state.status.textContent = translate('notes_conflict_short'); }
      else onError(error);
    } finally { state.doneBusy = false; renderBoard().catch(onError); }
  }

  async function renderBoard() {
    const win = pipWindow;
    if (!win || win.closed || !pipList) return;
    const request = ++renderSerial;
    const ids = await store().getPinnedNotes();
    const [entries, device] = await Promise.all([store().list({ includeForeign: true, includeDeleted: true }), store().getDevice()]);
    if (request !== renderSerial || win !== pipWindow || win.closed) return;
    setPinned(ids);
    const byId = new Map(entries.map(note => [note.id, note]));
    const removed = ids.filter(id => !byId.has(id) || byId.get(id).deleted);
    for (const id of removed) store().updatePinnedNotes(id, false).catch(onError);
    const active = ids.map(id => byId.get(id)).filter(note => note && !note.deleted);
    pipCount.textContent = translate(active.length === 1 ? 'notes_pin_count_one' : 'notes_pin_count_many', { count: active.length });
    pipEmpty.hidden = active.length > 0;
    for (const [id, state] of pipStates) if (!active.some(note => note.id === id)) { clearTimeout(state.timer); state.card.remove(); pipStates.delete(id); }
    for (const note of active.slice().reverse()) {
      let state = pipStates.get(note.id);
      if (!state) { state = createCard(note, device.id, win.document); pipStates.set(note.id, state); pipList.append(state.card); }
      await restoreCardDraft(state, note);
      updateCard(state, note); pipList.append(state.card);
    }
  }

  function init(options = {}) {
    translate = typeof options.translate === 'function' ? options.translate : translate;
    onError = typeof options.onError === 'function' ? options.onError : onError;
    onReturn = typeof options.onReturn === 'function' ? options.onReturn : onReturn;
    return store().getPinnedNotes().then(values => {
      setPinned(values);
      store().subscribe(message => {
        if (message?.kind === 'meta' && message.key === 'pinnedNotes') store().getPinnedNotes().then(setPinned).then(renderBoard).catch(onError);
        else if (message?.kind === 'entries' || message?.kind === 'restore') renderBoard().catch(onError);
      });
      new MutationObserver(syncEnvironment).observe(document.documentElement, { attributes: true, attributeFilter: ['lang', 'data-theme'] });
      window.addEventListener('pagehide', () => { sourceClosing = true; }, { once: true });
    });
  }

  globalThis.NotesPinboard = Object.freeze({ init, createToggleButton, isSupported: () => Boolean(globalThis.documentPictureInPicture?.requestWindow) });
})();
