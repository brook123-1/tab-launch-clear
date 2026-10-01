function getActiveWorkspaceId() {
  return activeWorkspaceId || DEFAULT_WORKSPACE.id;
}

function workspaceIdFor(item) {
  return item?.workspaceId || DEFAULT_WORKSPACE.id;
}

function normaliseTags(value) {
  const values = Array.isArray(value) ? value : String(value || '').split(',');
  return [...new Set(values.map(tag => String(tag).trim()).filter(Boolean))].slice(0, 8);
}

async function getWorkspaces() {
  const { [WORKSPACES_STORAGE_KEY]: stored = [] } = await chrome.storage.local.get(WORKSPACES_STORAGE_KEY);
  const workspaces = Array.isArray(stored) ? stored : [];
  const unique = new Map();
  unique.set(DEFAULT_WORKSPACE.id, DEFAULT_WORKSPACE);
  for (const workspace of workspaces) {
    if (!workspace?.id || !workspace?.name || unique.has(workspace.id)) continue;
    unique.set(workspace.id, { id: String(workspace.id), name: String(workspace.name).trim().slice(0, 32) });
  }
  return [...unique.values()];
}

async function renderWorkspaceSwitcher() {
  const select = document.getElementById('workspaceSelect');
  if (!select) return;
  const workspaces = await getWorkspaces();
  if (!workspaces.some(workspace => workspace.id === activeWorkspaceId)) activeWorkspaceId = DEFAULT_WORKSPACE.id;
  select.replaceChildren(...workspaces.map(workspace => {
    const option = document.createElement('option');
    option.value = workspace.id;
    option.textContent = workspace.id === DEFAULT_WORKSPACE.id ? t('personal_workspace') : workspace.name;
    return option;
  }));
  select.value = activeWorkspaceId;
}

async function initialiseWorkspaces() {
  const workspaces = await getWorkspaces();
  const { [ACTIVE_WORKSPACE_STORAGE_KEY]: storedActiveWorkspaceId } = await chrome.storage.local.get(ACTIVE_WORKSPACE_STORAGE_KEY);
  activeWorkspaceId = workspaces.some(workspace => workspace.id === storedActiveWorkspaceId)
    ? storedActiveWorkspaceId
    : DEFAULT_WORKSPACE.id;
  await chrome.storage.local.set({ [WORKSPACES_STORAGE_KEY]: workspaces, [ACTIVE_WORKSPACE_STORAGE_KEY]: activeWorkspaceId });
  await renderWorkspaceSwitcher();
}

async function switchWorkspace(workspaceId) {
  const workspaces = await getWorkspaces();
  activeWorkspaceId = workspaces.some(workspace => workspace.id === workspaceId)
    ? workspaceId
    : DEFAULT_WORKSPACE.id;
  await chrome.storage.local.set({ [ACTIVE_WORKSPACE_STORAGE_KEY]: activeWorkspaceId });
  await renderWorkspaceSwitcher();
  hideQuickAccessForm();
  hideDeferredEditor();
  hideSessionForm();
  await renderDashboard();
}

function showWorkspaceForm() {
  const form = document.getElementById('workspaceForm');
  if (!form) return;
  form.style.display = 'flex';
  document.getElementById('workspaceName')?.focus();
}

function hideWorkspaceForm() {
  const form = document.getElementById('workspaceForm');
  if (!form) return;
  form.reset();
  form.style.display = 'none';
}
