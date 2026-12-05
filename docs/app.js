'use strict';

const state = { me: null, guilds: [], selectedGuildId: '', guildData: null, view: 'ai', workspace: { revision: 0, projects: [], tasks: [], notes: [], automations: [], conversations: [], files: [] }, platform: null, desktopStatus: null, desktopJobs: [], agentStatus: null, talkSessions: [], activeChatId: '', chats: [], activeChat: null, chatsLoaded: false, chatsLoading: null, chatMode: 'chat', chatModels: null, chatPendingSend: null, pendingChatFileIds: [], chatSending: false, minecraftServers: [], minecraftVersions: [], minecraftLoaders: [], ownerWorkspaces: [], ownerWorkspaceDetail: null };
const API_BASE = String(window.ASS_CONFIG?.apiBase || 'https://trap-pc.tail4d9e73.ts.net').replace(/\/$/, '');
const FRONTEND_ORIGIN = String(window.ASS_CONFIG?.frontendOrigin || window.location.origin).replace(/\/$/, '');
const TOKEN_KEY = 'ass_api_token';
const BROWSER_STATE_KEY = 'ass_oauth_browser_state';
const ME_CACHE_KEY = 'ass_me_cache_v1';
let workspaceSyncTimer = null;
let workspaceSyncBusy = false;
const getApiToken = () => localStorage.getItem(TOKEN_KEY) || '';
const setApiToken = (token) => token ? localStorage.setItem(TOKEN_KEY, token) : localStorage.removeItem(TOKEN_KEY);

function makeBrowserState() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function configureLoginLinks() {
  const loginUrl = `${API_BASE}/auth/login`;
  $$('[data-discord-login]').forEach((link) => {
    link.href = loginUrl;
    link.addEventListener('click', (event) => {
      event.preventDefault();
      const browserState = makeBrowserState();
      sessionStorage.setItem(BROWSER_STATE_KEY, browserState);
      window.location.assign(`${loginUrl}?client_state=${encodeURIComponent(browserState)}`);
    });
  });
}
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

function avatarUrl(user, size = 128) {
  if (user?.avatar) return `https://cdn.discordapp.com/avatars/${encodeURIComponent(user.id)}/${encodeURIComponent(user.avatar)}.png?size=${size}`;
  try {
    const index = Number((BigInt(user?.id || '0') >> 22n) % 6n);
    return `https://cdn.discordapp.com/embed/avatars/${index}.png`;
  } catch { return 'https://cdn.discordapp.com/embed/avatars/0.png'; }
}

function guildIconUrl(guild, size = 96) {
  return guild?.icon ? `https://cdn.discordapp.com/icons/${encodeURIComponent(guild.id)}/${encodeURIComponent(guild.icon)}.png?size=${size}` : '';
}

function formatNumber(value) {
  return new Intl.NumberFormat().format(Number(value || 0));
}

function showToast(message, isError = true) {
  const toast = $('#app-toast') || $('#landing-alert');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.toggle('toast-error', isError);
  toast.classList.remove('hidden');
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => toast.classList.add('hidden'), 6000);
}

async function api(url, options = {}) {
  const targetUrl = /^https?:\/\//i.test(url) ? url : `${API_BASE}${url.startsWith('/') ? '' : '/'}${url}`;
  const headers = { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(options.headers || {}) };
  const token = getApiToken();
  if (token && !headers.Authorization && !headers.authorization) headers.Authorization = `Bearer ${token}`;
  let response;
  try {
    response = await fetch(targetUrl, { credentials: 'omit', ...options, headers, mode: 'cors', cache: 'no-store' });
  } catch (cause) {
    const error = new Error('The A.S.S. API could not be reached. Your saved login has been kept.');
    error.networkError = true;
    error.cause = cause;
    throw error;
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && url !== '/auth/exchange') {
      const hadSession = Boolean(getApiToken());
      setApiToken('');
      localStorage.removeItem(ME_CACHE_KEY);
      showLanding();
      if (hadSession) showToast(payload.error || 'Your Discord session expired. Please sign in again.');
    }
    const error = new Error(payload.error || `Request failed (${response.status}).`);
    error.status = response.status;
    throw error;
  }
  return payload;
}

async function exchangeOAuthCode(code, clientState) {
  const expectedState = sessionStorage.getItem(BROWSER_STATE_KEY) || '';
  if (!expectedState || !clientState || expectedState !== clientState) throw new Error('This Discord sign-in was started in a different browser session. Please try again.');
  const result = await api('/auth/exchange', { method: 'POST', body: JSON.stringify({ code, clientState }), headers: {} });
  sessionStorage.removeItem(BROWSER_STATE_KEY);
  if (!result.accessToken) throw new Error('The backend did not return a sign-in token. Please try again.');
  setApiToken(result.accessToken);
}

function showLanding() {
  $('#landing').classList.remove('hidden');
  $('#dashboard').classList.add('hidden');
}

function showDashboard() {
  $('#landing').classList.add('hidden');
  $('#dashboard').classList.remove('hidden');
}

function guildAvatarMarkup(guild, className = 'guild-avatar') {
  const icon = guildIconUrl(guild);
  const fallback = escapeHtml((guild.name || '?').slice(0, 1).toUpperCase());
  return `<span class="${className}">${icon ? `<img src="${icon}" alt="" loading="lazy">` : fallback}</span>`;
}

function setView(view) {
  state.view = view;
  try { localStorage.setItem('ass_last_view', view); } catch { /* Storage can be disabled. */ }
  $$('.dash-view').forEach((element) => element.classList.add('hidden'));
  $(`#view-${view}`)?.classList.remove('hidden');
  $$('.side-link').forEach((button) => button.classList.toggle('active', button.dataset.view === view));
  const names = { overview: 'Command Center', ai: 'AI Chat', studio: 'Creative Studio', automation: 'Automation', games: 'Game Servers', account: 'My account', moderation: 'Discord Hub', projects: 'Projects & Files', desktop: 'Desktop Link', settings: 'Settings' };
  $('#current-breadcrumb').textContent = names[view] || 'Command Center';
  if (view === 'desktop') refreshDesktopData();
  if (view === 'studio') refreshDesktopJobs();
  if (view === 'games') refreshMinecraft();
  if (view === 'ai') { renderAiWorkspace(); loadChats().catch((error) => showToast(error.message)); }
  if (view === 'projects') renderWorkspace();
}

function renderGuildCards() {
  const grid = $('#guild-grid');
  const accountList = $('#account-guild-list');
  const sidebar = $('#sidebar-servers');
  const available = state.guilds;
  $('#server-count').textContent = String(available.length);
  $('#guild-total-label').textContent = `${state.me.totalGuilds} found`;

  if (!available.length) {
    grid.innerHTML = '<div class="loading-block">No Discord servers were returned for this account.</div>';
    accountList.innerHTML = '<div class="muted-empty">No connected communities yet.</div>';
    sidebar.innerHTML = '<div class="sidebar-empty">No servers found.</div>';
    return;
  }

  grid.innerHTML = available.slice(0, 18).map((guild) => {
    const status = guild.moderationReady ? 'Moderation ready' : guild.canModerate ? 'A.S.S. bot not detected' : 'Member access';
    const tag = guild.moderationReady ? 'button' : 'div';
    const openAttrs = guild.moderationReady ? `data-select-guild="${escapeHtml(guild.id)}" type="button"` : '';
    const arrow = guild.moderationReady ? '<span class="guild-open">↗</span>' : '';
    return `<${tag} class="guild-card" ${openAttrs}>${guildAvatarMarkup(guild)}<span class="guild-card-copy"><b>${escapeHtml(guild.name)}</b><small>${escapeHtml(status)}</small></span>${arrow}</${tag}>`;
  }).join('');

  accountList.innerHTML = available.slice(0, 24).map((guild) => `<div class="account-guild-row">${guildAvatarMarkup(guild)}<span><b>${escapeHtml(guild.name)}</b><small>${guild.canAdmin ? 'Administrator access' : guild.canModerate ? 'Moderator access' : 'Member'}</small></span></div>`).join('');

  const manageable = available.filter((guild) => guild.moderationReady);
  sidebar.innerHTML = manageable.length
    ? manageable.slice(0, 30).map((guild) => `<button class="sidebar-guild ${state.selectedGuildId === guild.id ? 'selected' : ''}" data-select-guild="${escapeHtml(guild.id)}">${guildAvatarMarkup(guild, 'sidebar-guild-icon')}<span>${escapeHtml(guild.name)}</span></button>`).join('')
    : '<div class="sidebar-empty">No servers with moderator access and A.S.S. installed.</div>';

  const previous = state.selectedGuildId;
  if (!manageable.some((guild) => guild.id === previous) && manageable.length === 1) state.selectedGuildId = manageable[0].id;
  const selected = manageable.find((guild) => guild.id === state.selectedGuildId);
  const currentIcon = selected ? guildAvatarMarkup(selected, 'picker-server-icon') : '<span class="picker-server-icon picker-server-fallback">⬡</span>';
  $('#guild-picker-button').innerHTML = `${currentIcon}<span class="picker-current-name">${escapeHtml(selected?.name || 'Choose a server')}</span><span class="picker-chevron">⌄</span>`;
  $('#guild-picker-button').setAttribute('aria-expanded', 'false');
  $('#guild-picker-menu').classList.add('hidden');
  $('#guild-picker-menu').innerHTML = manageable.map((guild) => `<button class="guild-picker-option ${selected?.id === guild.id ? 'selected' : ''}" type="button" role="option" aria-selected="${selected?.id === guild.id}" data-select-guild="${escapeHtml(guild.id)}">${guildAvatarMarkup(guild, 'picker-server-icon')}<span>${escapeHtml(guild.name)}</span>${selected?.id === guild.id ? '<span class="picker-check">✓</span>' : ''}</button>`).join('') || '<div class="guild-picker-empty">No servers available</div>';
}

function renderProfile() {
  const user = state.me.user;
  const displayName = user.global_name || user.username || 'Discord user';
  const balance = formatNumber(state.me.summary.balance);
  const avatar = avatarUrl(user);
  $('#top-avatar').src = avatar;
  $('#top-avatar').alt = `${displayName} avatar`;
  $('#top-username').textContent = displayName;
  $('#profile-avatar').src = avatar;
  $('#profile-avatar').alt = `${displayName} avatar`;
  $('#profile-name').textContent = displayName;
  $('#profile-handle').textContent = `@${user.username || 'discord-user'}`;
  $('#profile-id').textContent = user.id;
  $('#profile-balance').textContent = `${balance} ✦`;
  $('#profile-warnings').textContent = formatNumber(state.me.summary.warningCount);
  $('#metric-balance').textContent = `${balance} ✦`;
  $('#metric-servers').textContent = formatNumber(state.me.totalGuilds);
  $('#metric-warnings').textContent = formatNumber(state.me.summary.warningCount);
  $('#welcome-line').textContent = `Welcome back, ${displayName}. Here’s what’s happening across your A.S.S. workspace.`;
  const today = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date());
  $('#today-label').textContent = today.toUpperCase();
}

async function loadGuild(guildId) {
  state.selectedGuildId = guildId || '';
  state.guildData = null;
  renderGuildCards();
  $('#moderation-empty').classList.remove('hidden');
  $('#moderation-workspace').classList.add('hidden');
  if (!guildId) return;
  $('#moderation-empty').classList.add('hidden');
  $('#moderation-workspace').classList.remove('hidden');
  $('#active-guild-name').textContent = 'Loading server…';
  $('#active-guild-subtitle').textContent = 'Checking server access and bot permissions';
  try {
    const data = await api(`/api/guilds/${encodeURIComponent(guildId)}`);
    state.guildData = data;
    renderGuildWorkspace();
  } catch (error) {
    $('#moderation-workspace').classList.add('hidden');
    $('#moderation-empty').classList.remove('hidden');
    $('#moderation-empty h2').textContent = 'Server unavailable';
    $('#moderation-empty p').textContent = error.message;
    state.selectedGuildId = '';
    renderGuildCards();
  }
}

function renderGuildWorkspace() {
  const data = state.guildData;
  const guild = data.guild;
  const bannerIcon = $('#active-guild-icon');
  const icon = guildIconUrl(guild, 96);
  bannerIcon.innerHTML = icon ? `<img src="${icon}" alt="">` : escapeHtml(guild.name.slice(0, 1).toUpperCase());
  $('#active-guild-name').textContent = guild.name;
  $('#active-guild-subtitle').textContent = guild.memberCount ? `${formatNumber(guild.memberCount)} members · A.S.S. connected` : 'A.S.S. connected · Moderator tools ready';
  $('#server-settings-panel').classList.toggle('hidden', !data.permissions.canAdmin);
  $('#moderation-message').classList.add('hidden');
  $('#settings-message').classList.add('hidden');
  $('#warning-results').innerHTML = '<div class="muted-empty">No member selected.</div>';

  $('#mod-log-channel').innerHTML = '<option value="">No log channel</option>' + data.channels.map((channel) => `<option value="${escapeHtml(channel.id)}">#${escapeHtml(channel.name)}</option>`).join('');
  $('#mod-log-channel').value = data.config.modLogChannelId || '';
  $('#economy-enabled').checked = data.config.economyEnabled !== false;
  renderRoleOptions('mod-role-options', data.roles, data.config.modRoleIds || []);
  renderRoleOptions('admin-role-options', data.roles, data.config.adminRoleIds || []);
  $$('.sidebar-guild').forEach((button) => button.classList.toggle('selected', button.dataset.selectGuild === guild.id));
}

function renderRoleOptions(containerId, roles, selectedIds) {
  const container = $(`#${containerId}`);
  if (!roles.length) {
    container.innerHTML = '<span class="muted-empty">No assignable roles.</span>';
    return;
  }
  const selected = new Set(selectedIds);
  container.innerHTML = roles.slice().sort((a, b) => b.position - a.position).map((role) => `
    <label class="role-check"><input type="checkbox" value="${escapeHtml(role.id)}" ${selected.has(role.id) ? 'checked' : ''}><span>${escapeHtml(role.name)}</span></label>
  `).join('');
}

function selectedRoleIds(containerId) {
  return $$('input[type="checkbox"]:checked', $(`#${containerId}`)).map((input) => input.value);
}

function showFormMessage(selector, message, isError = false) {
  const element = $(selector);
  element.textContent = message;
  element.classList.toggle('error', isError);
  element.classList.remove('hidden');
}

async function loadWarnings() {
  const targetId = $('#warning-lookup-id').value.trim();
  if (!state.selectedGuildId) return showFormMessage('#moderation-message', 'Choose a server first.', true);
  if (!/^\d{17,20}$/.test(targetId)) return showFormMessage('#moderation-message', 'Enter a valid Discord user ID.', true);
  const target = $('#warning-results');
  target.innerHTML = '<div class="muted-empty">Loading warnings…</div>';
  try {
    const result = await api(`/api/guilds/${state.selectedGuildId}/warnings/${targetId}`);
    if (!result.warnings.length) {
      target.innerHTML = '<div class="muted-empty">No warnings found for this member in this server.</div>';
      return;
    }
    target.innerHTML = result.warnings.map((warning) => `<article class="warning-item"><b>Warning</b><p>${escapeHtml(warning.reason)}</p><small>${escapeHtml(new Date(warning.createdAt).toLocaleString())} · Moderator ${escapeHtml(warning.moderatorId)}</small></article>`).join('');
  } catch (error) {
    target.innerHTML = `<div class="muted-empty">${escapeHtml(error.message)}</div>`;
  }
}

function newLocalId() {
  return globalThis.crypto?.randomUUID ? crypto.randomUUID() : makeBrowserState();
}

function emptyWorkspaceState() {
  return { revision: 0, updatedAt: null, projects: [], tasks: [], notes: [], automations: [], conversations: [], files: [] };
}

async function saveWorkspace() {
  const result = await api('/api/workspace', {
    method: 'PUT',
    body: JSON.stringify({ ...state.workspace, expectedRevision: Number(state.workspace.revision || 0) }),
  });
  state.workspace = result.workspace || state.workspace;
  const syncLabel = $('#workspace-sync-label');
  if (syncLabel) {
    syncLabel.textContent = 'SYNCED';
    syncLabel.classList.add('connected-chip');
  }
  return state.workspace;
}

function renderWorkspace() {
  const workspace = state.workspace || emptyWorkspaceState();
  const sync = $('#workspace-sync-label');
  if (sync) {
    sync.textContent = workspace.updatedAt ? `SYNCED · ${new Date(workspace.updatedAt).toLocaleTimeString()}` : 'SYNCED';
    sync.classList.add('connected-chip');
  }
  const tasks = $('#task-list');
  if (tasks) {
    tasks.innerHTML = workspace.tasks.length ? workspace.tasks.slice().sort((a, b) => Number(a.done) - Number(b.done) || b.createdAt - a.createdAt).map((task) => `
      <article class="task-item ${task.done ? 'is-done' : ''}">
        <button class="task-check" type="button" data-toggle-task="${escapeHtml(task.id)}" aria-label="${task.done ? 'Mark incomplete' : 'Mark complete'}">${task.done ? '✓' : ''}</button>
        <div class="task-copy"><b>${escapeHtml(task.title)}</b>${task.description ? `<small>${escapeHtml(task.description)}</small>` : ''}</div>
        <button class="icon-action" type="button" data-delete-task="${escapeHtml(task.id)}" aria-label="Delete task">×</button>
      </article>`).join('') : '<div class="muted-empty">No tasks yet. Add your first task above.</div>';
  }
  const projects = $('#project-list');
  if (projects) {
    projects.innerHTML = workspace.projects.length ? workspace.projects.slice().sort((a, b) => b.createdAt - a.createdAt).map((project) => `
      <article class="stack-item"><div><b>${escapeHtml(project.title)}</b><small>${escapeHtml(project.description || 'No description')} · ${escapeHtml(project.status || 'active')}</small></div><button class="icon-action" type="button" data-delete-project="${escapeHtml(project.id)}" aria-label="Delete project">×</button></article>`).join('') : '<div class="muted-empty">No projects yet.</div>';
  }
  const notes = $('#note-list');
  if (notes) {
    notes.innerHTML = workspace.notes.length ? workspace.notes.slice().sort((a, b) => b.createdAt - a.createdAt).map((note) => `
      <article class="note-card"><div class="note-card-head"><b>${escapeHtml(note.title)}</b><button class="icon-action" type="button" data-delete-note="${escapeHtml(note.id)}" aria-label="Delete note">×</button></div><p>${escapeHtml(note.body || '')}</p><small>${new Date(note.createdAt).toLocaleString()}</small></article>`).join('') : '<div class="muted-empty">No notes saved yet.</div>';
  }
  const automations = $('#automation-list');
  if (automations) {
    automations.innerHTML = workspace.automations.length ? workspace.automations.slice().sort((a, b) => b.createdAt - a.createdAt).map((item) => `
      <article class="stack-item"><div><b>${escapeHtml(item.title)}</b><small>When: ${escapeHtml(item.trigger)} · Then: ${escapeHtml(item.action)} · Draft only</small>${item.description ? `<small>${escapeHtml(item.description)}</small>` : ''}</div><button class="icon-action" type="button" data-delete-automation="${escapeHtml(item.id)}" aria-label="Delete automation draft">×</button></article>`).join('') : '<div class="muted-empty">No workflow drafts yet.</div>';
  }
  const files = $('#workspace-file-list');
  if (files) {
    files.innerHTML = workspace.files?.length ? workspace.files.slice().sort((a, b) => b.createdAt - a.createdAt).map((file) => `
      <article class="file-item"><span class="file-type-icon">${escapeHtml((file.name.split('.').pop() || 'FILE').slice(0, 4).toUpperCase())}</span><span class="file-copy"><b>${escapeHtml(file.name)}</b><small>${formatBytes(file.size)} · ${new Date(file.createdAt).toLocaleString()}</small></span><button class="button button-secondary button-small" type="button" data-download-file="${escapeHtml(file.id)}">Download</button><button class="icon-action" type="button" data-delete-file="${escapeHtml(file.id)}" aria-label="Delete file">×</button></article>`).join('') : '<div class="muted-empty">No files uploaded yet. Add documents or assets to keep them with your account.</div>';
  }
  renderAiWorkspace();
}

function formatBytes(value) {
  const bytes = Math.max(0, Number(value) || 0);
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function uploadWorkspaceFile(file) {
  if (!file) return;
  if (file.size > 8 * 1024 * 1024) throw new Error('Each file must be smaller than 8 MB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = '';
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + chunkSize, bytes.length)));
  }
  const dataBase64 = btoa(binary);
  const result = await api('/api/workspace/files', { method: 'POST', body: JSON.stringify({ name: file.name, dataBase64 }) });
  state.workspace = result.workspace || state.workspace;
  renderWorkspace();
}

async function downloadWorkspaceFile(id) {
  const token = getApiToken();
  let response;
  try {
    response = await fetch(`${API_BASE}/api/workspace/files/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${token}` }, mode: 'cors', cache: 'no-store' });
  } catch { throw new Error('The A.S.S. host could not be reached.'); }
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    if (response.status === 401) { setApiToken(''); localStorage.removeItem(ME_CACHE_KEY); showLanding(); }
    throw new Error(payload.error || `Download failed (${response.status}).`);
  }
  const blob = await response.blob();
  const disposition = response.headers.get('Content-Disposition') || '';
  const encodedName = disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  const fallback = state.workspace.files?.find((file) => file.id === id)?.name || 'ass-file';
  const filename = encodedName ? decodeURIComponent(encodedName) : fallback;
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl; link.download = filename; document.body.appendChild(link); link.click(); link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
}

function mutateWorkspace(mutator) {
  const snapshot = JSON.parse(JSON.stringify(state.workspace || emptyWorkspaceState()));
  mutator(state.workspace);
  renderWorkspace();
  const sync = $('#workspace-sync-label');
  if (sync) sync.textContent = 'SAVING…';
  saveWorkspace().then(() => {
    renderWorkspace();
    showToast('Workspace changes saved and synchronized.', false);
  }).catch((error) => {
    state.workspace = snapshot;
    renderWorkspace();
    if (sync) sync.textContent = 'SYNC ERROR';
    showToast(error.status === 409 ? 'This workspace changed in another browser. Refresh the page to load the latest version.' : `Could not sync this change: ${error.message}`);
  });
}

function activeConversation() {
  return state.activeChat || null;
}

function chatFileForId(id) {
  return state.activeChat?.files?.find((file) => file.id === id) || null;
}

function renderAiWorkspace() {
  renderChatApp();
}

function renderChatApp() {
  const chat = state.activeChat;
  const list = $('#chat-list');
  const feed = $('#chat-message-feed');
  if (!list || !feed) return;
  const filter = String($('#chat-filter')?.value || '').trim().toLowerCase();
  const visibleChats = (state.chats || []).filter((item) => !filter || String(item.title || '').toLowerCase().includes(filter));
  list.innerHTML = visibleChats.length ? visibleChats.map((item) => `
    <div class="chat-list-row ${item.id === chat?.id ? 'selected' : ''}">
      <button class="chat-list-open" type="button" data-open-chat="${escapeHtml(item.id)}"><span class="chat-list-title">${escapeHtml(item.title || 'New chat')}</span><small>${Number(item.messageCount || 0)} messages</small></button>
      <button class="chat-list-delete" type="button" data-delete-chat="${escapeHtml(item.id)}" aria-label="Delete chat" title="Delete chat">×</button>
    </div>`).join('') : '<div class="chat-list-empty">No matching conversations.</div>';

  $('#chat-title').textContent = chat?.title || 'New chat';
  $('#chat-subtitle').textContent = chat ? `${chat.files?.length || 0} files · Private chat workspace` : 'Create a chat to get started';
  $('#chat-export').disabled = !chat;
  $('#chat-mode-label').textContent = ({ chat: 'ABLITERATED CHAT', think: 'REASONING MODE', code: 'CODING MODE' })[state.chatMode] || 'CHAT';
  $$('[data-chat-mode]').forEach((button) => button.classList.toggle('selected', button.dataset.chatMode === state.chatMode));
  const modelName = state.chatModels?.models?.[state.chatMode] || (state.chatMode === 'chat' ? 'mannix/llama3.1-8b-abliterated:q4_k_m' : state.chatMode === 'think' ? 'deepseek-r1:8b' : 'qwen2.5-coder:7b');
  const modelReady = state.chatModels?.ready?.[state.chatMode];
  $('#chat-model-label').textContent = `${modelName}${modelReady === false ? ' · NOT INSTALLED' : ''}`;
  $('#chat-runtime-state').textContent = state.chatModels ? (state.chatModels.runtimeOnline ? 'HOST AI ONLINE' : 'HOST AI OFFLINE') : 'CHECKING AI';
  $('#chat-runtime-state').classList.toggle('is-online', Boolean(state.chatModels?.runtimeOnline));

  if (!chat || !chat.messages?.length) {
    feed.innerHTML = `<div class="chat-welcome-card"><div class="chat-welcome-mark">A<span>.</span>S<span>.</span>S<span>.</span></div><div class="chat-welcome-kicker">YOUR PRIVATE AI WORKSPACE</div><h2>What are we working on?</h2><p>Ask anything, build something, or drop files into this chat. Your files stay in this chat's private workspace. Other users cannot open it; the configured A.S.S. owner can administer workspaces.</p><div class="chat-prompt-suggestions"><button type="button" data-chat-suggestion="Help me plan a new project from scratch.">Plan a project</button><button type="button" data-chat-suggestion="Review this code and help me improve it.">Review some code</button><button type="button" data-chat-suggestion="Explain this document in plain language.">Understand a document</button></div></div>`;
  } else {
    feed.innerHTML = chat.messages.map((message) => {
      const files = (message.fileIds || []).map((id) => chatFileForId(id)).filter(Boolean);
      const modelTag = message.role === 'assistant' && message.model ? `<small class="message-model">${escapeHtml(message.model)}</small>` : '';
      const attachmentMarkup = files.length ? `<div class="message-attachments">${files.map((file) => `<span class="message-attachment">▧ ${escapeHtml(file.name)}</span>`).join('')}</div>` : '';
      return `<article class="chat-message ${message.role === 'assistant' ? 'assistant-message' : 'user-message'}"><div class="chat-message-meta"><b>${message.role === 'assistant' ? 'A.S.S.' : 'YOU'}</b>${modelTag}<small>${new Date(message.createdAt || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</small></div><p>${escapeHtml(message.content)}</p>${attachmentMarkup}</article>`;
    }).join('');
    if (state.chatSending) feed.insertAdjacentHTML('beforeend', '<div class="chat-thinking"><span></span><span></span><span></span> Thinking…</div>');
  }
  feed.scrollTop = feed.scrollHeight;

  const pendingFiles = $('#chat-pending-files');
  if (pendingFiles) {
    const files = (state.pendingChatFileIds || []).map((id) => chatFileForId(id)).filter(Boolean);
    pendingFiles.innerHTML = files.map((file) => `<span class="pending-file-chip">${escapeHtml(file.name)}<button type="button" data-remove-pending-file="${escapeHtml(file.id)}" aria-label="Remove ${escapeHtml(file.name)}">×</button></span>`).join('');
  }
  const refs = $('#chat-approved-references');
  if (refs) {
    const references = chat?.references || [];
    refs.innerHTML = references.map((ref) => `<span class="reference-chip">↗ ${escapeHtml(ref.sourceTitle)}<button type="button" data-remove-chat-reference="${escapeHtml(ref.id)}" aria-label="Remove reference">×</button></span>`).join('');
  }
  const vault = $('#chat-file-vault');
  if (vault) {
    const files = chat?.files || [];
    vault.innerHTML = files.length ? `<div class="chat-file-vault-heading"><b>Workspace files</b><small>${files.length} file(s) · private to this chat</small></div><div class="chat-file-vault-list">${files.map((file) => `<div class="chat-file-vault-item"><button type="button" data-download-chat-file="${escapeHtml(file.id)}" title="Download ${escapeHtml(file.name)}">↧ ${escapeHtml(file.name)}</button><small>${Math.max(1, Math.round((Number(file.size) || 0) / 1024))} KB</small><button type="button" data-delete-chat-file="${escapeHtml(file.id)}" aria-label="Delete ${escapeHtml(file.name)}" title="Delete file">×</button></div>`).join('')}</div>` : '';
  }
}

async function loadChatModels() {
  try { state.chatModels = await api('/api/chat/models'); }
  catch { state.chatModels = null; }
  renderChatApp();
}

async function loadChats() {
  if (!getApiToken()) return;
  if (state.chatsLoading) return state.chatsLoading;
  state.chatsLoading = (async () => {
    const result = await api('/api/chats');
    state.chats = result.chats || [];
    if (!state.chats.length) {
      const created = await api('/api/chats', { method: 'POST', body: JSON.stringify({ title: 'New chat' }) });
      state.chats = [{ id: created.chat.id, title: created.chat.title, createdAt: created.chat.createdAt, updatedAt: created.chat.updatedAt, messageCount: 0, fileCount: 0, revision: 0 }];
      state.activeChat = created.chat;
    } else {
      const keepId = state.activeChat?.id || state.activeChatId;
      const selected = state.chats.find((item) => item.id === keepId) || state.chats[0];
      await openChat(selected.id, true);
    }
    state.chatsLoaded = true;
    renderChatApp();
    await loadChatModels();
  })();
  try { await state.chatsLoading; } finally { state.chatsLoading = null; }
}

async function openChat(id, quiet = false) {
  if (!id) return;
  try {
    const result = await api(`/api/chats/${encodeURIComponent(id)}`);
    state.activeChat = result.chat;
    state.activeChatId = result.chat.id;
    state.pendingChatFileIds = [];
    state.chatPendingSend = null;
    renderChatApp();
  } catch (error) { if (!quiet) showToast(error.message); throw error; }
}

async function createChat() {
  try {
    const result = await api('/api/chats', { method: 'POST', body: JSON.stringify({ title: 'New chat' }) });
    const chat = result.chat;
    state.chats.unshift({ id: chat.id, title: chat.title, createdAt: chat.createdAt, updatedAt: chat.updatedAt, messageCount: 0, fileCount: 0, revision: 0 });
    state.activeChat = chat;
    state.activeChatId = chat.id;
    state.pendingChatFileIds = [];
    state.chatPendingSend = null;
    renderChatApp();
    $('#chat-prompt')?.focus();
  } catch (error) { showToast(error.message); }
}

function updateChatSummary(chat) {
  const index = state.chats.findIndex((item) => item.id === chat.id);
  const summary = { id: chat.id, title: chat.title, createdAt: chat.createdAt, updatedAt: chat.updatedAt, messageCount: chat.messages?.length || 0, fileCount: chat.files?.length || 0, revision: chat.revision || 0 };
  if (index >= 0) state.chats[index] = summary; else state.chats.unshift(summary);
  state.chats.sort((a, b) => b.updatedAt - a.updatedAt);
}

async function uploadChatFiles(fileList) {
  if (!state.activeChat) await createChat();
  const files = [...(fileList || [])].slice(0, 12);
  if (!state.activeChat || !files.length) return;
  for (const file of files) {
    if (file.size > 8 * 1024 * 1024) { showToast(`${file.name} is larger than the 8 MB per-file limit.`); continue; }
    const bytes = new Uint8Array(await file.arrayBuffer());
    let binary = '';
    for (let offset = 0; offset < bytes.length; offset += 0x8000) binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + 0x8000, bytes.length)));
    try {
      const result = await api(`/api/chats/${encodeURIComponent(state.activeChat.id)}/files`, { method: 'POST', body: JSON.stringify({ name: file.name, dataBase64: btoa(binary) }) });
      state.activeChat = result.chat;
      state.pendingChatFileIds.push(result.file.id);
      updateChatSummary(state.activeChat);
      renderChatApp();
    } catch (error) { showToast(`${file.name}: ${error.message}`); }
  }
  const input = $('#chat-file-input'); if (input) input.value = '';
}

async function submitChatMessage(content, mode, fileIds) {
  if (!state.activeChat) await createChat();
  if (!state.activeChat) return;
  state.chatSending = true;
  renderChatApp();
  $('#chat-send').disabled = true;
  try {
    const result = await api(`/api/chats/${encodeURIComponent(state.activeChat.id)}/messages`, { method: 'POST', body: JSON.stringify({ content, mode, fileIds }) });
    state.activeChat = result.chat;
    state.activeChatId = result.chat.id;
    state.pendingChatFileIds = state.pendingChatFileIds.filter((id) => !(fileIds || []).includes(id));
    updateChatSummary(state.activeChat);
    state.chatModels = state.chatModels || { models: {} };
    state.chatModels.models = { ...(state.chatModels.models || {}), [mode]: result.model };
    renderChatApp();
  } catch (error) {
    showToast(error.message);
    // The API stores the user's message before invoking Ollama. Reload so a model
    // outage does not make the submitted prompt appear to disappear.
    try {
      const refreshed = await api(`/api/chats/${encodeURIComponent(state.activeChat.id)}`);
      state.activeChat = refreshed.chat;
      updateChatSummary(state.activeChat);
    } catch { /* Keep the local view if the refresh itself is unavailable. */ }
    state.chatSending = false;
    renderChatApp();
  } finally {
    state.chatSending = false;
    $('#chat-send').disabled = false;
    $('#chat-send').textContent = 'Send ↗';
    renderChatApp();
  }
}

function renderCrossChatChoice(matches) {
  const box = $('#chat-reference-choice');
  if (!box) return;
  const cards = (matches || []).slice(0, 3).map((match) => {
    const count = (match.messages?.length || 0) + (match.files?.length || 0);
    const excerpts = (match.messages || []).slice(0, 2).map((message) => `<li>${escapeHtml(message.role)}: ${escapeHtml(message.excerpt)}</li>`).join('');
    const filenames = (match.files || []).map((file) => `<li>File: ${escapeHtml(file.name)}</li>`).join('');
    return `<article class="reference-match"><div><b>${escapeHtml(match.title || 'Previous chat')}</b><small>${count} matched item(s) · only your own chat history</small><ul>${excerpts}${filenames}</ul></div><button class="button button-primary button-small" type="button" data-use-chat-context="${escapeHtml(match.sourceChatId)}">Use this context</button></article>`;
  }).join('');
  box.innerHTML = `<div class="reference-question"><div><b>I found related material in your other chats.</b><small>Nothing is shared with this chat unless you approve one of these references.</small></div>${cards}<div class="reference-actions"><button class="button button-secondary button-small" type="button" data-skip-chat-context>Continue without it</button></div></div>`;
  box.classList.remove('hidden');
}

async function requestChatSend() {
  const content = $('#chat-prompt').value.trim();
  const fileIds = [...state.pendingChatFileIds];
  if (!content && !fileIds.length) return;
  const pending = { content, mode: state.chatMode, fileIds };
  $('#chat-prompt').value = '';
  const referenceBox = $('#chat-reference-choice');
  if (referenceBox) { referenceBox.classList.add('hidden'); referenceBox.innerHTML = ''; }
  if (content.length >= 4 && state.activeChat) {
    try {
      const result = await api(`/api/chats/${encodeURIComponent(state.activeChat.id)}/search-context`, { method: 'POST', body: JSON.stringify({ query: content }) });
      if (result.matches?.length) {
        state.chatPendingSend = pending;
        renderCrossChatChoice(result.matches);
        return;
      }
    } catch { /* A history-search failure must not block a normal chat request. */ }
  }
  await submitChatMessage(pending.content, pending.mode, pending.fileIds);
}

async function resolveChatContext(sourceChatId) {
  const pending = state.chatPendingSend;
  const matchResult = await api(`/api/chats/${encodeURIComponent(state.activeChat.id)}/search-context`, { method: 'POST', body: JSON.stringify({ query: pending?.content || '' }) });
  const match = (matchResult.matches || []).find((item) => item.sourceChatId === sourceChatId);
  if (!match) throw new Error('That matching chat is no longer available.');
  const result = await api(`/api/chats/${encodeURIComponent(state.activeChat.id)}/references`, { method: 'POST', body: JSON.stringify({ sourceChatId, messageIds: (match.messages || []).map((item) => item.messageId), fileIds: (match.files || []).map((item) => item.fileId) }) });
  state.activeChat = result.chat;
  updateChatSummary(state.activeChat);
  state.chatPendingSend = null;
  $('#chat-reference-choice').classList.add('hidden');
  await submitChatMessage(pending.content, pending.mode, pending.fileIds);
}

async function downloadChatFile(fileId) {
  if (!state.activeChat || !fileId) return;
  const response = await fetch(`${API_BASE}/api/chats/${encodeURIComponent(state.activeChat.id)}/files/${encodeURIComponent(fileId)}`, { headers: { Authorization: `Bearer ${getApiToken()}` }, mode: 'cors', cache: 'no-store' });
  if (!response.ok) { const payload = await response.json().catch(() => ({})); throw new Error(payload.error || `File download failed (${response.status}).`); }
  const blob = await response.blob();
  const file = chatFileForId(fileId);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a'); link.href = url; link.download = file?.name || 'workspace-file'; document.body.appendChild(link); link.click(); link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

async function downloadChatExport() {
  if (!state.activeChat) return;
  const response = await fetch(`${API_BASE}/api/chats/${encodeURIComponent(state.activeChat.id)}/export.zip`, { headers: { Authorization: `Bearer ${getApiToken()}` }, mode: 'cors', cache: 'no-store' });
  if (!response.ok) { const payload = await response.json().catch(() => ({})); throw new Error(payload.error || `ZIP export failed (${response.status}).`); }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a'); link.href = url; link.download = `A-S-S-${(state.activeChat.title || 'chat').replace(/[^a-z0-9-_]+/gi, '-').slice(0, 40)}.zip`; document.body.appendChild(link); link.click(); link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function renderOwnerWorkspaces() {
  const panel = $('#owner-workspace-admin');
  if (!panel) return;
  const isOwner = Boolean(state.platform?.isDesktopOwner);
  panel.classList.toggle('hidden', !isOwner);
  if (!isOwner) return;
  const list = $('#owner-workspace-list');
  const users = state.ownerWorkspaces || [];
  if (!users.length) { list.innerHTML = '<div class="muted-empty">No user chat workspaces have been created yet.</div>'; return; }
  list.innerHTML = users.map((user) => `<section class="owner-user-group"><header><b>Discord user ${escapeHtml(user.userId)}</b><small>${user.chatCount} chat(s)</small></header>${(user.chats || []).map((chat) => `<div class="owner-chat-row"><div><b>${escapeHtml(chat.title || 'New chat')}</b><small>${chat.messageCount} messages · ${chat.fileCount} files · ${new Date(chat.updatedAt).toLocaleString()}</small></div><div class="owner-chat-actions"><button type="button" class="button button-secondary button-small" data-owner-view="${escapeHtml(user.userId)}" data-owner-chat="${escapeHtml(chat.id)}">View</button><button type="button" class="button button-secondary button-small" data-owner-export="${escapeHtml(user.userId)}" data-owner-chat="${escapeHtml(chat.id)}">ZIP</button><button type="button" class="button button-danger button-small" data-owner-delete="${escapeHtml(user.userId)}" data-owner-chat="${escapeHtml(chat.id)}">Delete</button></div></div>`).join('')}</section>`).join('');
}

async function loadOwnerWorkspaces() {
  if (!state.platform?.isDesktopOwner) return;
  try {
    const result = await api('/api/owner/workspaces');
    state.ownerWorkspaces = result.users || [];
    renderOwnerWorkspaces();
  } catch (error) {
    const list = $('#owner-workspace-list');
    if (list) list.innerHTML = `<div class="muted-empty">${escapeHtml(error.message)}</div>`;
  }
}

async function viewOwnerWorkspace(userId, chatId) {
  const result = await api(`/api/owner/workspaces/${encodeURIComponent(userId)}/${encodeURIComponent(chatId)}`);
  state.ownerWorkspaceDetail = { userId, chat: result.chat };
  const detail = $('#owner-workspace-detail');
  if (!detail) return;
  const chat = result.chat;
  detail.innerHTML = `<div class="panel-heading"><div><div class="section-kicker">OWNER READ-ONLY VIEW · ${escapeHtml(userId)}</div><h3>${escapeHtml(chat.title || 'Untitled chat')}</h3><p>${chat.messages.length} messages · ${chat.files.length} files · Chat ID ${escapeHtml(chat.id)}</p></div><button type="button" class="button button-secondary button-small" data-owner-close-detail>Close</button></div><div class="owner-detail-files"><b>Workspace files</b><span>${chat.files.length ? chat.files.map((file) => escapeHtml(file.name)).join(' · ') : 'No files'}</span></div><div class="owner-detail-messages">${chat.messages.map((message) => `<article><b>${message.role === 'assistant' ? 'A.S.S.' : 'USER'}</b><p>${escapeHtml(message.content)}</p></article>`).join('') || '<div class="muted-empty">No messages in this chat yet.</div>'}</div>`;
  detail.classList.remove('hidden');
}

async function downloadOwnerWorkspace(userId, chatId) {
  const response = await fetch(`${API_BASE}/api/owner/workspaces/${encodeURIComponent(userId)}/${encodeURIComponent(chatId)}/export.zip`, { headers: { Authorization: `Bearer ${getApiToken()}` }, mode: 'cors', cache: 'no-store' });
  if (!response.ok) { const payload = await response.json().catch(() => ({})); throw new Error(payload.error || `Owner ZIP export failed (${response.status}).`); }
  const blob = await response.blob(); const url = URL.createObjectURL(blob);
  const link = document.createElement('a'); link.href = url; link.download = `A-S-S-owner-${userId}-${chatId.slice(0, 8)}.zip`; document.body.appendChild(link); link.click(); link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function renderTalkSessions(errorMessage = '') {
  const list = $('#talk-session-list');
  if (!list) return;
  if (errorMessage) { list.innerHTML = `<div class="muted-empty">${escapeHtml(errorMessage)}</div>`; return; }
  if (!state.platform?.isDesktopOwner) { list.innerHTML = '<div class="muted-empty">Desktop chat history is available to the configured desktop owner.</div>'; return; }
  if (!state.platform?.desktopOnline) { list.innerHTML = '<div class="muted-empty">Open AccidentallySmart on the host PC to load desktop chats.</div>'; return; }
  if (!state.talkSessions.length) { list.innerHTML = '<div class="muted-empty">No saved desktop chats were found.</div>'; return; }
  list.innerHTML = state.talkSessions.map((session) => {
    const imported = state.workspace.conversations?.some((chat) => chat.sourceSessionId === session.id);
    return `<article class="talk-session-item"><span class="talk-session-copy"><b>${escapeHtml(session.title || 'Desktop chat')}</b><small>${session.messages?.length || 0} messages · ${session.updatedAt ? escapeHtml(new Date(session.updatedAt).toLocaleString()) : 'Saved on desktop'}</small></span><button type="button" class="button button-secondary button-small" data-import-talk-session="${escapeHtml(session.id)}">${imported ? 'Import again' : 'Import'}</button></article>`;
  }).join('');
}

async function refreshTalkSessions() {
  if (!state.platform) {
    try { state.platform = await api('/api/platform/status'); }
    catch (error) { renderTalkSessions(error.message); return; }
  }
  if (!state.platform.isDesktopOwner || !state.platform.desktopOnline) { renderTalkSessions(); return; }
  try {
    const result = await api('/api/desktop/talk/sessions');
    state.talkSessions = result.sessions || [];
    renderTalkSessions();
  } catch (error) { renderTalkSessions(error.message); }
}

async function refreshDesktopData() {
  if (!state.platform?.isDesktopOwner) {
    renderDesktopStatus();
    return;
  }
  if (!state.platform.desktopOnline) {
    state.desktopStatus = null;
    state.desktopJobs = [];
    renderDesktopStatus();
    renderJobs();
    return;
  }
  try {
    const [status, jobs, agents] = await Promise.all([
      api('/api/desktop/status'), api('/api/desktop/jobs'), api('/api/desktop/agents'),
    ]);
    state.desktopStatus = status;
    state.desktopJobs = jobs.jobs || [];
    state.agentStatus = agents;
    renderDesktopStatus();
    renderJobs();
  } catch (error) {
    renderDesktopStatus(error.message);
    renderJobs(error.message);
  }
}

async function refreshDesktopJobs() {
  if (!state.platform) {
    try { state.platform = await api('/api/platform/status'); } catch (error) { renderJobs(error.message); return; }
  }
  if (!state.platform.isDesktopOwner) { renderJobs('Only the configured desktop owner can view local generation jobs.'); return; }
  if (!state.platform.desktopOnline) { renderJobs('The A.S.S. desktop app is offline.'); return; }
  try {
    const result = await api('/api/desktop/jobs');
    state.desktopJobs = result.jobs || [];
    renderJobs();
  } catch (error) { renderJobs(error.message); }
}

function renderJobs(errorMessage = '') {
  const list = $('#studio-jobs-list');
  if (!list) return;
  const completed = state.desktopJobs.filter((job) => job.hasVideo).length;
  $('#studio-job-count').textContent = state.desktopJobs.length ? String(state.desktopJobs.length) : (errorMessage ? '—' : '0');
  $('#studio-completed-count').textContent = state.desktopJobs.length ? String(completed) : (errorMessage ? '—' : '0');
  $('#studio-desktop-status').textContent = state.platform?.desktopOnline ? 'ONLINE' : 'OFFLINE';
  $('#studio-jobs-updated').textContent = errorMessage || `Updated ${new Date().toLocaleTimeString()}`;
  if (errorMessage) { list.innerHTML = `<div class="muted-empty">${escapeHtml(errorMessage)}</div>`; return; }
  if (!state.desktopJobs.length) { list.innerHTML = '<div class="muted-empty">No generation jobs found on the desktop host.</div>'; return; }
  list.innerHTML = state.desktopJobs.map((job) => `
    <article class="job-card"><div class="job-status ${job.hasVideo ? 'job-complete' : 'job-pending'}">${job.hasVideo ? '✓' : '◷'}</div><div class="job-copy"><b>${escapeHtml(job.title || job.jobId)}</b><small>${escapeHtml(job.jobId)} · ${escapeHtml(job.status || 'unknown')}</small>${job.factCheck ? `<p>${escapeHtml(job.factCheck)}</p>` : ''}</div><div class="job-actions"><button type="button" class="button button-secondary" data-job-action="resume" data-job-id="${escapeHtml(job.jobId)}">Resume</button>${job.hasVideo ? `<button type="button" class="button button-primary" data-job-action="keep" data-job-id="${escapeHtml(job.jobId)}">Approve</button>` : ''}<button type="button" class="icon-action" data-job-action="trash" data-job-id="${escapeHtml(job.jobId)}" aria-label="Reject job">×</button></div></article>`).join('');
}

function renderDesktopStatus(errorMessage = '') {
  const platform = state.platform;
  const online = Boolean(platform?.desktopOnline && platform?.isDesktopOwner);
  $('#desktop-status-value').textContent = platform?.desktopOnline ? 'ONLINE' : 'OFFLINE';
  $('#desktop-status-detail').textContent = errorMessage || (platform?.isDesktopOwner ? 'Connected to your Windows app' : platform?.ownerConfigured ? 'Host reachable; owner access required' : 'Configure discord_owner_id first');
  $('#desktop-job-count').textContent = state.desktopStatus ? formatNumber(state.desktopStatus.jobCount) : '—';
  $('#desktop-model').textContent = state.desktopStatus?.model || '—';
  const warning = $('#desktop-owner-warning');
  warning.classList.toggle('hidden', Boolean(platform?.isDesktopOwner));
  renderOwnerWorkspaces();
  if (!platform?.isDesktopOwner) warning.textContent = platform?.ownerConfigured
    ? 'This Discord account is not configured as the A.S.S. desktop owner. Local computer and AI controls are restricted to the owner account.'
    : 'Desktop controls are locked until you set discord_owner_id in %APPDATA%\\.ASS\\web-backend\\settings.json to your Discord user ID.';
  const detail = $('#desktop-detail-list');
  if (detail) detail.innerHTML = state.desktopStatus ? `
    <div class="detail-row"><span>Factory</span><b>${state.desktopStatus.factoryRunning ? 'Running' : 'Idle'}</b></div>
    <div class="detail-row"><span>Game Mode</span><b>${state.desktopStatus.gameMode ? 'Enabled' : 'Disabled'}</b></div>
    <div class="detail-row"><span>Free disk</span><b>${formatNumber(state.desktopStatus.diskFreeGb)} GB</b></div>
    <div class="detail-row"><span>Jobs storage</span><b>${formatNumber(state.desktopStatus.diskJobsGb)} GB</b></div>
    <div class="detail-row"><span>Model</span><b>${escapeHtml(state.desktopStatus.model || 'Not reported')}</b></div>` : `<div class="muted-empty">${escapeHtml(errorMessage || (platform?.desktopOnline ? 'Owner access is required for device details.' : 'Open AccidentallySmart on the host PC to connect.'))}</div>`;
  const gameToggle = $('#game-mode-toggle');
  if (gameToggle) {
    gameToggle.disabled = !online || !state.desktopStatus;
    gameToggle.textContent = state.desktopStatus ? (state.desktopStatus.gameMode ? 'Turn OFF' : 'Turn ON') : 'Unavailable';
  }
  $$('[data-factory-action]').forEach((button) => button.disabled = !online);
  renderJobs(errorMessage && !platform?.desktopOnline ? errorMessage : '');
}

function renderSettingsServices(errorMessage = '') {
  const host = $('#settings-services');
  if (!host) return;
  host.innerHTML = `
    <div class="detail-row"><span>A.S.S. API</span><b class="${errorMessage ? 'state-bad' : 'state-good'}">${errorMessage ? 'Unavailable' : 'Connected'}</b></div>
    <div class="detail-row"><span>Desktop host</span><b class="${state.platform?.desktopOnline ? 'state-good' : 'state-bad'}">${state.platform?.desktopOnline ? 'Online' : 'Offline'}</b></div>
    <div class="detail-row"><span>Desktop ownership</span><b>${state.platform?.isDesktopOwner ? 'Verified' : state.platform?.ownerConfigured ? 'Not this account' : 'Not configured'}</b></div>
    <div class="detail-row"><span>Workspace sync</span><b class="state-good">Server-backed</b></div>
    ${errorMessage ? `<small class="settings-security-note">${escapeHtml(errorMessage)}</small>` : ''}`;
}

async function refreshMinecraft() {
  const list = $('#minecraft-server-list');
  if (!list) return;
  if (!state.platform) {
    try { state.platform = await api('/api/platform/status'); }
    catch (error) { list.innerHTML = `<div class="muted-empty">${escapeHtml(error.message)}</div>`; return; }
  }
  if (!state.platform.isDesktopOwner) {
    list.innerHTML = '<div class="muted-empty">Only the configured desktop owner can manage local game servers.</div>';
    $('#mc-create-button').disabled = true;
    return;
  }
  if (!state.platform.desktopOnline) {
    list.innerHTML = '<div class="muted-empty">The A.S.S. desktop app is offline. Open it on the host PC to connect.</div>';
    $('#mc-create-button').disabled = true;
    return;
  }
  $('#mc-create-button').disabled = false;
  try {
    const result = await api('/api/desktop/minecraft');
    state.minecraftServers = result.servers || [];
    renderMinecraftServers();
    if (!state.minecraftVersions.length) await loadMinecraftCatalog();
  } catch (error) {
    list.innerHTML = `<div class="muted-empty">${escapeHtml(error.message)}</div>`;
  }
}

function renderMinecraftServers() {
  const list = $('#minecraft-server-list');
  if (!list) return;
  if (!state.minecraftServers.length) {
    list.innerHTML = '<div class="muted-empty">No Minecraft servers yet. Create one using the form.</div>';
    return;
  }
  list.innerHTML = state.minecraftServers.map((server) => `
    <article class="minecraft-card"><div class="minecraft-card-top"><div><b>${escapeHtml(server.name || server.id)}</b><small>${escapeHtml(server.minecraftVersion || 'Unknown version')} · ${escapeHtml(server.loader || 'Vanilla')} · ${formatNumber(server.ramMb || 0)} MB</small></div><span class="minecraft-state ${server.running ? 'state-good' : 'state-idle'}">${server.running ? 'RUNNING' : 'STOPPED'}</span></div>
    <div class="minecraft-actions"><button type="button" class="button button-secondary" data-mc-action="${server.running ? 'stop' : 'start'}" data-mc-id="${escapeHtml(server.id)}">${server.running ? 'Stop server' : 'Start server'}</button><button type="button" class="button button-secondary" data-mc-action="backup" data-mc-id="${escapeHtml(server.id)}" ${server.running ? 'disabled title="Stop the server before backing up"' : ''}>Create backup</button></div>
    ${server.running ? `<form class="minecraft-console-form" data-mc-console="${escapeHtml(server.id)}"><input name="command" maxlength="300" placeholder="Minecraft console command (e.g. list)" required><button class="button button-secondary" type="submit">Send</button></form>` : '<small class="minecraft-hint">Stop the server before creating a backup.</small>'}</article>`).join('');
}

async function loadMinecraftCatalog() {
  const versionSelect = $('#mc-version');
  versionSelect.innerHTML = '<option value="">Loading versions…</option>';
  try {
    const result = await api('/api/desktop/minecraft/catalog');
    state.minecraftVersions = result.versions || [];
    versionSelect.innerHTML = state.minecraftVersions.map((version) => `<option value="${escapeHtml(version.id)}">${escapeHtml(version.id)} · ${escapeHtml(version.type || '')}</option>`).join('') || '<option value="">No versions available</option>';
    if (state.minecraftVersions.length) await loadMinecraftLoaders(versionSelect.value);
  } catch (error) {
    versionSelect.innerHTML = '<option value="">Could not load versions</option>';
    showFormMessage('#minecraft-message', error.message, true);
  }
}

async function loadMinecraftLoaders(version) {
  const select = $('#mc-loader');
  select.innerHTML = '<option value="">Checking compatible loaders…</option>';
  try {
    const result = await api('/api/desktop/minecraft/loaders', { method: 'POST', body: JSON.stringify({ version }) });
    state.minecraftLoaders = result.loaders || [];
    select.innerHTML = state.minecraftLoaders.map((loader) => `<option value="${escapeHtml(loader.name)}|${escapeHtml(loader.version || '')}">${escapeHtml(loader.name)}${loader.version ? ` · ${escapeHtml(loader.version)}` : ''}</option>`).join('') || '<option value="">No compatible server builds found</option>';
  } catch (error) { select.innerHTML = '<option value="">Loader check failed</option>'; showFormMessage('#minecraft-message', error.message, true); }
}

async function runMinecraftAction(id, action, command = '') {
  if (action === 'stop' && !window.confirm('Stop this Minecraft server?')) return;
  if (action === 'backup' && !window.confirm('Create a backup archive? The server must be stopped.')) return;
  try {
    const result = await api('/api/desktop/minecraft/action', { method: 'POST', body: JSON.stringify({ id, action, command }) });
    showFormMessage('#minecraft-message', result.message || 'Minecraft action completed.', false);
    if (result.servers?.servers) state.minecraftServers = result.servers.servers;
    else await refreshMinecraft();
    renderMinecraftServers();
  } catch (error) { showFormMessage('#minecraft-message', error.message, true); }
}

async function runDesktopAction(action, extra = {}) {
  const message = $('#desktop-action-message');
  try {
    const result = await api('/api/desktop/factory', { method: 'POST', body: JSON.stringify({ action, ...extra }) });
    showFormMessage('#desktop-action-message', result.message || 'Desktop action completed.', false);
    await refreshDesktopData();
  } catch (error) {
    showFormMessage('#desktop-action-message', error.message, true);
  }
}

async function handleJobAction(jobId, action) {
  const confirmation = action === 'trash' ? 'Reject this job? This may permanently delete its files depending on your desktop settings.' : action === 'keep' ? 'Approve and export this finished job?' : 'Resume this generation job?';
  if (!window.confirm(confirmation)) return;
  try {
    await api('/api/desktop/jobs/action', { method: 'POST', body: JSON.stringify({ jobId, action }) });
    showToast(`Job action '${action}' submitted.`, false);
    await refreshDesktopJobs();
  } catch (error) { showToast(error.message); }
}


function bindEvents() {
  $('#year').textContent = String(new Date().getFullYear());
  $$('.side-link').forEach((button) => button.addEventListener('click', () => setView(button.dataset.view)));
  $$('[data-open-view]').forEach((button) => button.addEventListener('click', () => setView(button.dataset.openView)));
  document.addEventListener('click', (event) => {
    const card = event.target.closest('[data-select-guild]');
    if (!card) return;
    const guildId = card.dataset.selectGuild;
    setView('moderation');
    loadGuild(guildId);
  });
  $('#guild-picker-button').addEventListener('click', () => {
    const menu = $('#guild-picker-menu');
    const open = menu.classList.contains('hidden');
    menu.classList.toggle('hidden', !open);
    $('#guild-picker-button').setAttribute('aria-expanded', String(open));
  });
  document.addEventListener('click', (event) => {
    if (event.target.closest('#guild-picker')) return;
    $('#guild-picker-menu').classList.add('hidden');
    $('#guild-picker-button').setAttribute('aria-expanded', 'false');
  });
  $('#mod-action').addEventListener('change', (event) => $('#duration-field').classList.toggle('hidden', event.target.value !== 'timeout'));
  $('#load-warnings').addEventListener('click', loadWarnings);
  $('#warning-lookup-id').addEventListener('keydown', (event) => { if (event.key === 'Enter') loadWarnings(); });

  $('#moderation-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!state.selectedGuildId) return showFormMessage('#moderation-message', 'Choose a server first.', true);
    const action = $('#mod-action').value;
    const targetUserId = $('#target-id').value.trim();
    const reason = $('#mod-reason').value.trim();
    if (['ban', 'kick'].includes(action) && !window.confirm(`Are you sure you want to ${action} this member?`)) return;
    const button = $('#moderation-submit');
    button.disabled = true;
    button.textContent = 'Submitting…';
    try {
      const result = await api(`/api/guilds/${state.selectedGuildId}/moderation`, {
        method: 'POST',
        body: JSON.stringify({ action, targetUserId, reason, durationMinutes: Number($('#duration-minutes').value) }),
      });
      showFormMessage('#moderation-message', result.message, false);
      $('#warning-lookup-id').value = targetUserId;
      if (action === 'warn') loadWarnings();
    } catch (error) {
      showFormMessage('#moderation-message', error.message, true);
    } finally {
      button.disabled = false;
      button.innerHTML = 'Submit action <span>→</span>';
    }
  });

  $('#save-settings').addEventListener('click', async () => {
    if (!state.selectedGuildId || !state.guildData) return;
    const button = $('#save-settings');
    button.disabled = true;
    button.textContent = 'Saving…';
    const payload = {
      modRoleIds: selectedRoleIds('mod-role-options'),
      adminRoleIds: selectedRoleIds('admin-role-options'),
      modLogChannelId: $('#mod-log-channel').value || null,
      economyEnabled: $('#economy-enabled').checked,
    };
    try {
      const result = await api(`/api/guilds/${state.selectedGuildId}/settings`, { method: 'PATCH', body: JSON.stringify(payload) });
      state.guildData.config = result.config;
      showFormMessage('#settings-message', 'Server settings saved.', false);
    } catch (error) {
      showFormMessage('#settings-message', error.message, true);
    } finally {
      button.disabled = false;
      button.innerHTML = 'Save server settings <span>→</span>';
    }
  });

  $('#task-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const title = $('#task-title').value.trim();
    if (!title) return;
    const now = Date.now();
    mutateWorkspace((workspace) => workspace.tasks.unshift({ id: newLocalId(), title, description: $('#task-description').value.trim(), done: false, createdAt: now }));
    $('#task-form').reset();
  });
  $('#project-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const title = $('#project-title').value.trim();
    if (!title) return;
    const now = Date.now();
    mutateWorkspace((workspace) => workspace.projects.unshift({ id: newLocalId(), title, description: $('#project-description').value.trim(), status: 'active', createdAt: now }));
    $('#project-form').reset();
  });
  $('#note-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const title = $('#note-title').value.trim();
    if (!title) return;
    const now = Date.now();
    mutateWorkspace((workspace) => workspace.notes.unshift({ id: newLocalId(), title, body: $('#note-body').value.trim(), createdAt: now }));
    $('#note-form').reset();
  });
  $('#automation-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const title = $('#automation-name').value.trim();
    if (!title) return;
    const now = Date.now();
    mutateWorkspace((workspace) => workspace.automations.unshift({ id: newLocalId(), title, description: $('#automation-description').value.trim(), trigger: $('#automation-trigger').value, action: $('#automation-action').value, enabled: false, status: 'draft', createdAt: now }));
    $('#automation-form').reset();
  });

  $('#workspace-file-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const input = $('#workspace-file-input');
    const file = input.files?.[0];
    if (!file) return;
    const button = $('#workspace-file-submit');
    button.disabled = true; button.textContent = 'Uploading…';
    showFormMessage('#workspace-file-message', 'Uploading your file securely…', false);
    try {
      await uploadWorkspaceFile(file);
      input.value = '';
      showFormMessage('#workspace-file-message', 'File uploaded and synchronized.', false);
    } catch (error) { showFormMessage('#workspace-file-message', error.message, true); }
    finally { button.disabled = false; button.textContent = 'Upload file'; }
  });

  $('#chat-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    await requestChatSend();
  });
  $('#new-chat').addEventListener('click', createChat);
  $('#chat-plus-button').addEventListener('click', () => $('#chat-file-input').click());
  $('#chat-file-input').addEventListener('change', (event) => uploadChatFiles(event.target.files));
  $('#chat-filter').addEventListener('input', renderChatApp);
  $('#chat-export').addEventListener('click', async () => {
    const button = $('#chat-export'); button.disabled = true;
    try { await downloadChatExport(); } catch (error) { showToast(error.message); }
    finally { button.disabled = false; }
  });
  $('#chat-prompt').addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); $('#chat-form').requestSubmit(); }
  });
  $('#chat-prompt').addEventListener('input', () => {
    const input = $('#chat-prompt'); input.style.height = 'auto'; input.style.height = `${Math.min(input.scrollHeight, 180)}px`;
  });
  $$('[data-chat-mode]').forEach((button) => button.addEventListener('click', () => { state.chatMode = button.dataset.chatMode; renderChatApp(); }));
  const chatDropZone = $('#chat-main');
  chatDropZone.addEventListener('dragover', (event) => { event.preventDefault(); chatDropZone.classList.add('is-dragging'); });
  chatDropZone.addEventListener('dragleave', (event) => { if (!chatDropZone.contains(event.relatedTarget)) chatDropZone.classList.remove('is-dragging'); });
  chatDropZone.addEventListener('drop', (event) => { event.preventDefault(); chatDropZone.classList.remove('is-dragging'); uploadChatFiles(event.dataTransfer?.files); });

  $('#refresh-desktop').addEventListener('click', async () => {
    try { state.platform = await api('/api/platform/status'); await refreshDesktopData(); renderDesktopStatus(); }
    catch (error) { showFormMessage('#desktop-action-message', error.message, true); }
  });
  $('#owner-workspaces-refresh').addEventListener('click', loadOwnerWorkspaces);
  $('#refresh-jobs').addEventListener('click', refreshDesktopJobs);
  $('#refresh-minecraft').addEventListener('click', refreshMinecraft);
  $('#mc-version').addEventListener('change', (event) => loadMinecraftLoaders(event.target.value));
  $('#minecraft-create-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const [loader, loaderVersion = ''] = $('#mc-loader').value.split('|');
    const button = $('#mc-create-button');
    button.disabled = true;
    button.textContent = 'Creating…';
    try {
      const result = await api('/api/desktop/minecraft/create', { method: 'POST', body: JSON.stringify({ name: $('#mc-name').value.trim(), version: $('#mc-version').value, loader, loaderVersion, ramMb: Number($('#mc-ram').value) }) });
      showFormMessage('#minecraft-message', result.message || 'Minecraft server created.', false);
      $('#mc-name').value = '';
      await refreshMinecraft();
    } catch (error) { showFormMessage('#minecraft-message', error.message, true); }
    finally { button.disabled = false; button.textContent = 'Create server →'; }
  });
  document.addEventListener('submit', async (event) => {
    const form = event.target.closest('[data-mc-console]');
    if (!form) return;
    event.preventDefault();
    const id = form.dataset.mcConsole;
    const command = new FormData(form).get('command')?.toString() || '';
    await runMinecraftAction(id, 'command', command);
    form.reset();
  });
  document.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-mc-action]');
    if (button) await runMinecraftAction(button.dataset.mcId, button.dataset.mcAction);
  });
  $$('[data-factory-action]').forEach((button) => button.addEventListener('click', () => runDesktopAction(button.dataset.factoryAction)));
  $('#game-mode-toggle').addEventListener('click', () => {
    if (!state.desktopStatus) return;
    runDesktopAction('game-mode', { enabled: !state.desktopStatus.gameMode });
  });
  $('#settings-logout').addEventListener('click', () => $('#logout-button').click());

  document.addEventListener('click', async (event) => {
    const ownerViewButton = event.target.closest('[data-owner-view]');
    if (ownerViewButton) { try { await viewOwnerWorkspace(ownerViewButton.dataset.ownerView, ownerViewButton.dataset.ownerChat); } catch (error) { showToast(error.message); } return; }
    const ownerExportButton = event.target.closest('[data-owner-export]');
    if (ownerExportButton) { try { await downloadOwnerWorkspace(ownerExportButton.dataset.ownerExport, ownerExportButton.dataset.ownerChat); } catch (error) { showToast(error.message); } return; }
    const ownerDeleteButton = event.target.closest('[data-owner-delete]');
    if (ownerDeleteButton) {
      if (!window.confirm(`Permanently delete this chat workspace for Discord user ${ownerDeleteButton.dataset.ownerDelete}? This cannot be undone.`)) return;
      try { await api(`/api/owner/workspaces/${encodeURIComponent(ownerDeleteButton.dataset.ownerDelete)}/${encodeURIComponent(ownerDeleteButton.dataset.ownerChat)}`, { method: 'DELETE' }); state.ownerWorkspaceDetail = null; $('#owner-workspace-detail').classList.add('hidden'); await loadOwnerWorkspaces(); showToast('Workspace deleted.', false); }
      catch (error) { showToast(error.message); }
      return;
    }
    if (event.target.closest('[data-owner-close-detail]')) { state.ownerWorkspaceDetail = null; $('#owner-workspace-detail').classList.add('hidden'); return; }
    const openChatButton = event.target.closest('[data-open-chat]');
    if (openChatButton) { await openChat(openChatButton.dataset.openChat); return; }
    const deleteChatButton = event.target.closest('[data-delete-chat]');
    if (deleteChatButton) {
      if (!window.confirm('Delete this chat and all files in its private workspace? This cannot be undone.')) return;
      try {
        await api(`/api/chats/${encodeURIComponent(deleteChatButton.dataset.deleteChat)}`, { method: 'DELETE' });
        state.chats = state.chats.filter((item) => item.id !== deleteChatButton.dataset.deleteChat);
        if (state.activeChat?.id === deleteChatButton.dataset.deleteChat) state.activeChat = null;
        if (!state.chats.length) await createChat();
        else if (!state.activeChat) await openChat(state.chats[0].id);
        renderChatApp();
      } catch (error) { showToast(error.message); }
      return;
    }
    const useContext = event.target.closest('[data-use-chat-context]');
    if (useContext) {
      useContext.disabled = true;
      try { await resolveChatContext(useContext.dataset.useChatContext); }
      catch (error) { showToast(error.message); }
      return;
    }
    if (event.target.closest('[data-skip-chat-context]')) {
      const pending = state.chatPendingSend;
      state.chatPendingSend = null;
      $('#chat-reference-choice').classList.add('hidden');
      if (pending) await submitChatMessage(pending.content, pending.mode, pending.fileIds);
      return;
    }
    const downloadChatFileButton = event.target.closest('[data-download-chat-file]');
    if (downloadChatFileButton) { try { await downloadChatFile(downloadChatFileButton.dataset.downloadChatFile); } catch (error) { showToast(error.message); } return; }
    const deleteChatFileButton = event.target.closest('[data-delete-chat-file]');
    if (deleteChatFileButton) {
      if (!window.confirm('Delete this file from this chat workspace?')) return;
      try {
        const result = await api(`/api/chats/${encodeURIComponent(state.activeChat.id)}/files/${encodeURIComponent(deleteChatFileButton.dataset.deleteChatFile)}`, { method: 'DELETE' });
        state.activeChat = result.chat;
        state.pendingChatFileIds = state.pendingChatFileIds.filter((id) => id !== deleteChatFileButton.dataset.deleteChatFile);
        updateChatSummary(state.activeChat); renderChatApp();
      } catch (error) { showToast(error.message); }
      return;
    }
    const removePending = event.target.closest('[data-remove-pending-file]');
    if (removePending) { state.pendingChatFileIds = state.pendingChatFileIds.filter((id) => id !== removePending.dataset.removePendingFile); renderChatApp(); return; }
    const removeReference = event.target.closest('[data-remove-chat-reference]');
    if (removeReference) {
      try { const result = await api(`/api/chats/${encodeURIComponent(state.activeChat.id)}/references/${encodeURIComponent(removeReference.dataset.removeChatReference)}`, { method: 'DELETE' }); state.activeChat = result.chat; renderChatApp(); }
      catch (error) { showToast(error.message); }
      return;
    }
    const suggestion = event.target.closest('[data-chat-suggestion]');
    if (suggestion) { $('#chat-prompt').value = suggestion.dataset.chatSuggestion; $('#chat-prompt').focus(); return; }
    const toggleTask = event.target.closest('[data-toggle-task]');
    if (toggleTask) {
      const task = state.workspace.tasks.find((item) => item.id === toggleTask.dataset.toggleTask);
      if (task) mutateWorkspace((workspace) => { const found = workspace.tasks.find((item) => item.id === task.id); if (found) found.done = !found.done; });
      return;
    }
    const deleteMap = [
      ['[data-delete-task]', 'tasks'], ['[data-delete-project]', 'projects'],
      ['[data-delete-note]', 'notes'], ['[data-delete-automation]', 'automations'],
    ];
    for (const [selector, key] of deleteMap) {
      const button = event.target.closest(selector);
      if (button) {
        const keyName = selector.match(/data-delete-([a-z]+)/)[1];
        const id = button.getAttribute(`data-delete-${keyName}`);
        mutateWorkspace((workspace) => { workspace[key] = workspace[key].filter((item) => item.id !== id); });
        return;
      }
    }
    const downloadButton = event.target.closest('[data-download-file]');
    if (downloadButton) {
      downloadButton.disabled = true;
      try { await downloadWorkspaceFile(downloadButton.dataset.downloadFile); }
      catch (error) { showToast(error.message); }
      finally { downloadButton.disabled = false; }
      return;
    }
    const deleteFileButton = event.target.closest('[data-delete-file]');
    if (deleteFileButton) {
      if (!window.confirm('Delete this file from your A.S.S. workspace?')) return;
      deleteFileButton.disabled = true;
      try {
        const result = await api(`/api/workspace/files/${encodeURIComponent(deleteFileButton.dataset.deleteFile)}`, { method: 'DELETE' });
        state.workspace = result.workspace || state.workspace;
        renderWorkspace();
        showToast('File deleted.', false);
      } catch (error) { showToast(error.message); deleteFileButton.disabled = false; }
      return;
    }
    const jobButton = event.target.closest('[data-job-action]');
    if (jobButton) { await handleJobAction(jobButton.dataset.jobId, jobButton.dataset.jobAction); return; }
  });

  $('#logout-button').addEventListener('click', async () => {
    try { await api('/auth/logout', { method: 'POST', body: JSON.stringify({}) }); }
    catch { /* clear the browser token locally even if the backend is offline */ }
    setApiToken('');
    localStorage.removeItem(ME_CACHE_KEY);
    localStorage.removeItem('ass_last_view');
    window.location.assign(FRONTEND_ORIGIN + '/');
  });
}

function cacheMe(data) {
  try { localStorage.setItem(ME_CACHE_KEY, JSON.stringify({ token: getApiToken(), data, savedAt: Date.now() })); } catch { /* Cache is optional. */ }
}

function restoreCachedMe() {
  try {
    const cached = JSON.parse(localStorage.getItem(ME_CACHE_KEY) || 'null');
    if (cached && cached.token && cached.token === getApiToken() && cached.data?.user?.id) return cached.data;
  } catch { /* Ignore damaged cache. */ }
  return null;
}

function setConnectionState(online, label) {
  const element = $('#connection-state');
  if (!element) return;
  element.classList.toggle('offline', !online);
  element.innerHTML = `<i></i> ${escapeHtml(label || (online ? 'CONNECTED' : 'OFFLINE'))}`;
  const sync = $('#sync-state');
  if (sync) {
    sync.textContent = online ? 'SYNCED' : 'OFFLINE CACHE';
    sync.classList.toggle('offline', !online);
  }
}

function loadMeIntoDashboard(data, offline = false) {
  state.me = data;
  state.guilds = data.guilds || [];
  renderProfile();
  renderGuildCards();
  showDashboard();
  setView('ai');
  setConnectionState(!offline, offline ? 'RECONNECTING' : 'CONNECTED');
  $('#settings-account').innerHTML = `
    <div class="detail-row"><span>Discord account</span><b>${escapeHtml(data.user.global_name || data.user.username || 'Discord user')}</b></div>
    <div class="detail-row"><span>Discord user ID</span><b>${escapeHtml(data.user.id)}</b></div>
    <div class="detail-row"><span>Session expires</span><b>${data.sessionExpiresAt ? escapeHtml(new Date(data.sessionExpiresAt).toLocaleString()) : 'Managed by server'}</b></div>
    <div class="detail-row"><span>Browser login</span><b>Persistent until sign-out / expiry</b></div>`;
}

async function loadWorkspace() {
  const result = await api('/api/workspace');
  state.workspace = result.workspace || state.workspace;
  renderWorkspace();
  await loadChats();
}

async function refreshWorkspaceFromServer() {
  if (!getApiToken() || document.hidden || workspaceSyncBusy) return;
  workspaceSyncBusy = true;
  try {
    const result = await api('/api/workspace');
    const incoming = result.workspace;
    if (incoming && Number(incoming.revision || 0) > Number(state.workspace?.revision || 0)) {
      const activeId = state.activeChatId;
      state.workspace = incoming;
      state.activeChatId = incoming.conversations?.some((chat) => chat.id === activeId) ? activeId : (incoming.conversations?.[0]?.id || '');
      renderWorkspace();
      showToast('Your workspace was updated from another device.', false);
    }
    setConnectionState(true, 'CONNECTED');
  } catch (error) {
    if (error.networkError) setConnectionState(false, 'RECONNECTING');
  } finally { workspaceSyncBusy = false; }
}

function startWorkspaceSync() {
  if (workspaceSyncTimer) return;
  workspaceSyncTimer = window.setInterval(refreshWorkspaceFromServer, 20000);
  window.addEventListener('focus', refreshWorkspaceFromServer);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshWorkspaceFromServer(); });
}

async function refreshPlatformStatus() {
  try {
    state.platform = await api('/api/platform/status');
    const online = Boolean(state.platform.desktopOnline);
    setConnectionState(true, 'API CONNECTED');
    if ($('#ai-connection-label')) { $('#ai-connection-label').textContent = online ? (state.platform.isDesktopOwner ? 'DESKTOP ONLINE' : 'HOST ONLINE') : 'DESKTOP OFFLINE'; $('#ai-connection-label').classList.toggle('connected-chip', online); }
    if (state.platform.isDesktopOwner && online) await refreshDesktopData();
    renderDesktopStatus();
    renderSettingsServices();
    if (state.platform.isDesktopOwner) await loadOwnerWorkspaces();
  } catch (error) {
    setConnectionState(false, 'RECONNECTING');
    if ($('#ai-connection-label')) $('#ai-connection-label').textContent = 'CONNECTION UNAVAILABLE';
    renderSettingsServices(error.message);
  }
}

async function initialize() {
  bindEvents();
  configureLoginLinks();

  const params = new URLSearchParams(window.location.search);
  const fragment = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  if (params.get('login') === 'failed') showToast('Discord sign-in did not complete. Please try again.');
  if (params.get('login') === 'not-configured') showToast('Discord login is not configured on the A.S.S. host yet. Open AccidentallySmart → MODE 04 and save your Discord OAuth credentials.');
  if (params.get('setup') === 'discord') showToast('Discord login is not configured on the A.S.S. host yet.');

  const handoffCode = fragment.get('oauth_code');
  const handoffState = fragment.get('oauth_state');
  if (handoffCode) {
    window.history.replaceState({}, document.title, FRONTEND_ORIGIN + '/');
    try {
      await exchangeOAuthCode(handoffCode, handoffState);
      localStorage.removeItem(ME_CACHE_KEY);
      showToast('Discord account connected. Your login will persist between refreshes.', false);
    } catch (error) {
      sessionStorage.removeItem(BROWSER_STATE_KEY);
      showLanding();
      showToast(error.message || 'Could not finish Discord sign-in. Please try again.');
      return;
    }
  } else if (params.has('login') || params.has('setup')) {
    window.history.replaceState({}, document.title, FRONTEND_ORIGIN + '/');
  }

  if (!getApiToken()) {
    showLanding();
    return;
  }

  try {
    const data = await api('/api/me');
    cacheMe(data);
    loadMeIntoDashboard(data, false);
    try { await loadWorkspace(); startWorkspaceSync(); } catch (error) { showToast(`Workspace sync is temporarily unavailable: ${error.message}`); startWorkspaceSync(); }
    await refreshPlatformStatus();
  } catch (error) {
    const cached = restoreCachedMe();
    if (getApiToken() && cached && error.status !== 401) {
      loadMeIntoDashboard(cached, true);
      showToast('Your saved Discord session is still here. The A.S.S. host is unreachable, so this view is read-only until it reconnects.');
      state.workspace = { revision: 0, projects: [], tasks: [], notes: [], automations: [], conversations: [], files: [] };
      renderWorkspace();
      return;
    }
    showLanding();
    if (error.status === 401 || !getApiToken()) return;
    if (error.networkError) showToast('The A.S.S. host is temporarily offline. Your login was kept; refresh when the host reconnects.');
    else showToast(error.message || 'Could not load your A.S.S. workspace. Your login was kept.');
  }
}

document.addEventListener('DOMContentLoaded', initialize);
