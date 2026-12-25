'use strict';

const state = { me: null, guilds: [], selectedGuildId: '', guildData: null, view: 'ai', workspace: { revision: 0, projects: [], tasks: [], notes: [], automations: [], conversations: [], files: [], notifications: [], notificationPreferences: { workflow: true, task: true, 'hardware-alert': true } }, notifications: [], agentTasks: [], globalSearchResults: [], platform: null, desktopStatus: null, desktopJobs: [], agentStatus: null, talkSessions: [], activeChatId: '', chats: [], activeChat: null, chatsLoaded: false, chatsLoading: null, chatMode: 'chat', chatModels: null, chatPendingSend: null, pendingChatFileIds: [], chatSending: false, communityMembers: [], communityConversations: [], communityRoomMessages: [], communityMessages: [], communityActiveType: 'room', communityActiveUserId: '', communityActiveUser: null, communityLoading: null, communityLoaded: false, communitySending: false, communityPollAt: 0, minecraftServers: [], minecraftVersions: [], minecraftLoaders: [], ownerWorkspaces: [], ownerWorkspaceDetail: null, analytics: null, devices: [], notificationFilter: 'all', developerPath: '', developerEntries: [], developerFile: '', developerContent: '', developerSavedContent: '', developerRevision: '', developerDirty: false, developerTabs: [], activeDeveloperTab: '', developerSaveAllInFlight: false, developerDraftRestoreUserId: '', developerDraftWarningShown: false, developerDiffVisible: false, developerDiagnosticOutput: '', developerDiagnosticStatus: 'No diagnostics run yet.', projectAuditEvents: [], projectAuditTruncated: false, projectSyncIssues: [], projectBackups: [], projectBackupVerifications: {}, projectBackupRetentionPlan: null, hardwareHistory: null, modelUsage: null };
const API_BASE = String(window.ASS_CONFIG?.apiBase || 'https://trap-pc.tail4d9e73.ts.net').replace(/\/$/, '');
const FRONTEND_ORIGIN = String(window.ASS_CONFIG?.frontendOrigin || window.location.origin).replace(/\/$/, '');
const TOKEN_KEY = 'ass_api_token';
const BROWSER_STATE_KEY = 'ass_oauth_browser_state';
const ME_CACHE_KEY = 'ass_me_cache_v1';
let workspaceSyncTimer = null;
let backgroundRefreshTimer = null;
let workspaceSyncBusy = false;
let globalSearchTimer = null;
let globalSearchSequence = 0;
const getApiToken = () => localStorage.getItem(TOKEN_KEY) || '';
const setApiToken = (token) => token ? localStorage.setItem(TOKEN_KEY, token) : localStorage.removeItem(TOKEN_KEY);

function readDesktopLoginIntent(params) {
  if (params.get('ass_desktop_login') !== '1') return null;
  const clientState = params.get('client_state') || '';
  const redirectUri = params.get('redirect_uri') || '';
  const deviceId = params.get('device_id') || '';
  const deviceName = params.get('device_name') || 'AccidentallySmart desktop';
  if (!/^[A-Za-z0-9_-]{32,100}$/.test(clientState)) throw new Error('The desktop sign-in request is invalid. Start sign-in again from AccidentallySmart.');
  let target;
  try { target = new URL(redirectUri); } catch { throw new Error('The desktop callback address is invalid. Start sign-in again from AccidentallySmart.'); }
  const loopback = target.protocol === 'http:' && ['127.0.0.1', '[::1]', 'localhost'].includes(target.hostname);
  const validPort = Number(target.port) >= 1024 && Number(target.port) <= 65535;
  if (!loopback || !validPort || target.pathname !== '/auth/complete' || target.search || target.hash || target.username || target.password)
    throw new Error('The desktop callback address is not a valid local AccidentallySmart sign-in endpoint.');
  return { clientState, redirectUri: target.origin + target.pathname, deviceId: deviceId.slice(0, 80), deviceName: deviceName.slice(0, 80) };
}

async function handoffExistingWebsiteSession(intent) {
  const result = await api('/auth/desktop-handoff', {
    method: 'POST',
    body: JSON.stringify({
      clientState: intent.clientState,
      redirectUri: intent.redirectUri,
      deviceId: intent.deviceId,
      deviceName: intent.deviceName
    })
  });
  if (!result.code || result.clientState !== intent.clientState) throw new Error('The website could not create a valid desktop sign-in handoff. Please try again.');
  const callback = new URL(intent.redirectUri);
  callback.searchParams.set('oauth_code', result.code);
  callback.searchParams.set('oauth_state', intent.clientState);
  window.location.replace(callback.toString());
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

function formatMoney(value) {
  const amount = Number(value || 0);
  return '$' + (Number.isFinite(amount) ? amount : 0).toFixed(2);
}

function workflowTriggerLabel(value) {
  return ({ manual: 'Run manually', 'task-due': 'When a task is due', 'job-failed': 'When a background task fails', 'server-alert': 'When a hardware threshold is exceeded' })[value] || 'Run manually';
}

function workflowActionLabel(value) {
  return ({ review: 'Create a review task', 'create-task': 'Create a task', 'create-note': 'Create a note', notify: 'Send an inbox notification', summarize: 'Queue an AI summary' })[value] || 'Create a review task';
}

function showToast(message, isError = true) {
  const toast = $('#app-toast');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.toggle('toast-error', isError);
  toast.classList.remove('hidden');
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => toast.classList.add('hidden'), 6000);
}

async function readChatStream(body, onText) {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '', result;
  try {
    while (true) {
      const { done, value } = await reader.read();
      const lines = (buffer + (value || '')).split('\n');
      buffer = done ? '' : lines.pop();
      for (const line of lines) {
        if (!line.trim()) continue;
        const event = JSON.parse(line);
        if (event.error) throw new Error(event.error);
        if (event.delta) onText(event.delta);
        if (event.ok && event.chat) result = event;
      }
      if (done) break;
    }
  } finally {
    reader.releaseLock();
  }
  if (!result) throw new Error('The AI response was interrupted.');
  return result;
}

async function api(url, options = {}) {
  const { asBlob = false, onText, ...requestOptions } = options;
  const targetUrl = /^https?:\/\//i.test(url) ? url : `${API_BASE}${url.startsWith('/') ? '' : '/'}${url}`;
  const headers = { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(options.headers || {}) };
  const token = getApiToken();
  if (onText && typeof TextDecoderStream === 'function') headers.Accept = 'application/x-ndjson';
  if (token && !headers.Authorization && !headers.authorization) headers.Authorization = `Bearer ${token}`;
  let response;
  try {
    response = await fetch(targetUrl, { credentials: 'omit', ...requestOptions, headers, mode: 'cors', cache: 'no-store' });
  } catch (cause) {
    const error = new Error('The AccidentallySmart API could not be reached. Your saved login has been kept. See /status/ for connection and browser permission help.');
    error.networkError = true;
    error.cause = cause;
    throw error;
  }
  if (response.ok && asBlob) return response.blob();
  if (response.ok && onText && response.headers.get('Content-Type')?.startsWith('application/x-ndjson')) {
    return readChatStream(response.body, onText);
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && url !== '/auth/exchange') {
      const hadSession = Boolean(getApiToken());
      setApiToken('');
      localStorage.removeItem(ME_CACHE_KEY);
      showSignIn();
      if (hadSession) showToast(payload.error || 'Your session expired. Please sign in again.');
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

const navigation = [
  ['Workspace', [
    ['overview', 'Home', 'M3 11 12 3l9 8v10h-6v-7H9v7H3Z'],
    ['ai', 'AI Chat', 'm10 3 2.5 6.5L19 12l-6.5 2.5L10 21l-2.5-6.5L1 12l6.5-2.5ZM19 2v5m-2.5-2.5h5'],
    ['projects', 'Projects & Files', 'M2 6q0-2 2-2h6l2 3h8q2 0 2 2v9q0 2-2 2H4q-2 0-2-2Zm0 4h20'],
    ['pastebin', 'Pastebin', 'M8 5H4v16h16V5h-4M8 3h8v4H8ZM8 12h8m-8 4h6']
  ]],
  ['Community', [
    ['servers', 'Discord Hub', 'M4 20v-3a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v3M6 7a4 4 0 1 0 8 0 4 4 0 0 0-8 0Zm12-3q6 3 0 6m1 4q3 1 3 6'],
    ['community', 'Community Chat', 'M3 4h18v13H9l-6 4ZM7 9h10m-10 4h6'],
    ['events', 'Events', 'M3 5h18v16H3ZM7 3v4m10-4v4M3 10h18']
  ]],
  ['Host & Gaming', [
    ['minecraft', 'Minecraft Servers', 'M12 2 2 7v10l10 5 10-5V7ZM2 7l10 5 10-5M12 12v10'],
    ['studio', 'Creative Studio', 'M3 4h18v16H3Zm0 13 5-5 3 3 5-6 5 6M8 8h.1'],
    ['automation', 'Automation', 'M14 2 4 14h7l-1 8 10-12h-7Z']
  ]],
  ['System', [
    ['system', 'System Control Center', 'M2 12h5l3-9 4 18 3-9h5'],
    ['desktop', 'Desktop Link', 'M2 3h20v14H2ZM12 17v4m-5 0h10'],
    ['developer', 'Developer Studio', 'm7 6-6 6 6 6m10-12 6 6-6 6m-3-15-4 18']
  ]]
];
const memberViews = new Set(['domains','plugins','ai','projects','pastebin','community','account','settings','analytics','ai-tasks','favorites']);
const canOpen = view => state.ownerVerified === true || memberViews.has(view);

function renderNavigation() {
  const nav = $('#workspace-nav');
  nav.replaceChildren();
  function link([view, label, path]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'side-link';
    button.dataset.view = view;
    button.innerHTML = `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${path}"/></svg>`;
    button.append(label);
    if (view === 'community') {
      const badge = document.createElement('span');
      badge.id = 'community-nav-count';
      badge.className = 'nav-count hidden';
      button.append(badge);
    }
    button.addEventListener('click', () => setView(view));
    return button;
  }
  for (const [name, entries] of navigation) {
    const views = entries.filter(([view]) => canOpen(view));
    if (!views.length) continue;
    const group = document.createElement('details');
    group.open = ['Workspace','Community'].includes(name);
    const heading = document.createElement('summary');
    heading.textContent = name;
    group.append(heading, ...views.map(link));
    nav.append(group);
  }
  nav.append(link(['domains', 'My Domains', 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M3 12h18M12 3q-8 9 0 18q8-9 0-18']));
  nav.append(link(['plugins', 'Plugins', 'M7 3v5m10-5v5M5 8h14v3a7 7 0 0 1-14 0zM12 18v4']));
  nav.append(link(['account', 'My Account', 'M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2M8 7a4 4 0 1 0 8 0 4 4 0 0 0-8 0Z']));
  for (const element of $$('[data-owner-nav]')) element.classList.toggle('hidden', !state.ownerVerified);
  for (const element of $$('[data-open-view]')) {
    if (!element.hasAttribute('data-moderation-tab')) element.hidden = !canOpen(element.dataset.openView);
  }
  $('#view-community .area-links').hidden = !state.ownerVerified;
}

function showSignIn() {
  window.AssDomains?.reset();
  window.AssPlugins?.reset();
  window.CodeStudio?.reset();
  clearDeveloperBuffers();
  state.ownerVerified = false;
  state.platform = null;
  state.me = null;
  $('#workspace-nav').replaceChildren();
  $('#sign-in').classList.remove('hidden');
  $('#dashboard').classList.add('hidden');
  $('#sign-in-status').textContent = 'Sign in to access your chats, projects, and saved pastes.';
  $('[data-discord-login]').classList.remove('hidden');
}

function clearDeveloperBuffers() {
  state.developerTabs = [];
  state.activeDeveloperTab = '';
  state.developerFile = '';
  state.developerContent = '';
  state.developerSavedContent = '';
  state.developerRevision = '';
  state.developerDirty = false;
  state.developerSaveAllInFlight = false;
  state.developerDraftRestoreUserId = '';
  state.developerDraftWarningShown = false;
  state.developerDiffVisible = false;
  const editor = $('#developer-editor-content');
  if (editor) { editor.value = ''; editor.disabled = true; }
  const diffOutput = $('#developer-diff-output');
  if (diffOutput) diffOutput.textContent = '';
  $('#developer-diff-panel')?.classList.add('hidden');
  if ($('#developer-file-title')) $('#developer-file-title').textContent = 'Select a text file';
  if ($('#developer-file-meta')) $('#developer-file-meta').textContent = 'Unsaved changes are kept in this browser’s local recovery store and cleared when you sign out.';
  if ($('#developer-editor-state')) $('#developer-editor-state').textContent = 'No file open';
  if ($('#developer-save')) $('#developer-save').disabled = true;
  if ($('#developer-save-all')) { $('#developer-save-all').disabled = true; $('#developer-save-all').textContent = 'Save all'; }
  if ($('#developer-reload-file')) $('#developer-reload-file').disabled = true;
  if ($('#developer-review-diff')) $('#developer-review-diff').disabled = true;
  renderDeveloperTabs();
}

function guildAvatarMarkup(guild, className = 'guild-avatar') {
  const icon = guildIconUrl(guild);
  const fallback = escapeHtml((guild.name || '?').slice(0, 1).toUpperCase());
  return `<span class="${className}">${icon ? `<img draggable="false" src="${icon}" alt="" loading="lazy">` : fallback}</span>`;
}

function setView(view, { skipGuildLoad = false } = {}) {
  if (!state.me || !canOpen(view)) return;
  if (view === 'moderation' && !state.guilds.some(guild => guild.moderationReady)) return;
  if (!document.getElementById(`view-${view}`)) return;
  if (state.ownerVerified && state.view === 'developer' && view !== 'developer' && hasDirtyDeveloperTabs() && !window.confirm('You have unsaved files open in Developer Studio. Leave and keep their unsaved buffers in memory until this page is closed?')) return;
  state.view = view;
  $('#menu-toggle').setAttribute('aria-expanded', 'false');
  try { localStorage.setItem('ass_last_view', view); } catch { /* Storage can be disabled. */ }
  $$('.dash-view').forEach((element) => element.classList.add('hidden'));
  $(`#view-${view}`)?.classList.remove('hidden');
  const area = { analytics: 'account', settings: 'account', favorites: 'ai', 'ai-tasks': 'ai', moderation: 'servers', notifications: 'overview', games: 'minecraft' };
  $$('.side-link').forEach(button => {
    const active = button.dataset.view === view || button.dataset.view === area[view];
    button.classList.toggle('active', active);
    if (active) {
      button.setAttribute('aria-current', 'page');
      const group = button.closest('details');
      if (group) group.open = true;
    } else button.removeAttribute('aria-current');
  });
  $$('.area-links [data-open-view]').forEach(button => {
    if (button.dataset.openView === view) button.setAttribute('aria-current', 'page'); else button.removeAttribute('aria-current');
  });
  const names = { domains: 'My Domains', plugins: 'Plugins', overview: 'Home', analytics: 'Usage', ai: 'AI Chat', pastebin: 'Pastebin', 'ai-tasks': 'AI / Background tasks', community: 'Discord / Messages', servers: 'Discord / Servers', events: 'Discord / Events', studio: 'Creative Studio', automation: 'Automation', notifications: 'Home / Notifications', favorites: 'AI / Saved items', minecraft: 'Minecraft', games: 'Host servers', account: 'Account', moderation: 'Discord / Moderation', projects: 'Projects & Files', developer: 'Developer Studio', desktop: 'Desktop Link', system: 'System Control Center', settings: 'Devices & preferences' };
  $('#current-breadcrumb').textContent = names[view] || 'Home';
  if (view === 'desktop' || view === 'system') refreshDesktopData();
  if (view === 'studio') refreshDesktopJobs();
  if (view === 'games') refreshMinecraft();
  if (view === 'ai') { renderAiWorkspace(); loadChats().catch((error) => showToast(error.message)); }
  if (view === 'overview') { renderHome(); refreshHome(); }
  if (view === 'community' || view === 'events') loadCommunityChat().catch(() => {});
  if (view === 'minecraft') { renderConsumerMinecraft(); loadConsumerMinecraft(); }
  if (view === 'moderation' && !skipGuildLoad && state.selectedGuildId && !state.guildData) loadGuild(state.selectedGuildId);
  if (view === 'projects') { renderWorkspace(); loadChatSummaries().catch(error => showToast(error.message)); }
  if (view === 'developer') { renderDeveloperStudio(); loadDeveloperFolder(state.developerPath).catch(error => showToast(error.message)); refreshProjectAudit().catch(error => showToast(error.message)); refreshProjectSyncIssues().catch(error => showToast(error.message)); refreshProjectBackups().catch(error => showToast(error.message)); }
  if (view === 'pastebin') loadPastes();
  if (view === 'domains') window.AssDomains.mount($('#view-domains'),payload=>api('/api/domains',{method:'POST',body:JSON.stringify(payload)}));
  if (view === 'domains' && state.ownerVerified) window.ownerDomainTest($('#view-domains'),api);
  if (view === 'plugins') window.AssPlugins.mount($('#view-plugins'), {
    api:payload=>api('/api/plugins',{method:'POST',body:JSON.stringify(payload)}),
    open:url=>{
      const destination=new URL(url);
      if(destination.protocol!=='https:'||!['github.com','gitlab.com','slack.com','linear.app','accounts.google.com','login.microsoftonline.com'].includes(destination.host))
        throw Error('Unknown account provider.');
      window.open(destination.href,'_blank','noopener,noreferrer');
    },
    draft:cmd=>{
      const input=$('#chat-prompt');
      if(input.value.trim()||state.pendingChatFileIds.length||state.chatSending)throw Error('Finish your current chat draft first.');
      setView('ai');input.value=cmd;input.focus();
    }
  });
  else if (location.hash.startsWith('#paste=')) history.replaceState({}, '', location.pathname);
  if (view === 'automation') renderWorkspace();
  if (view === 'ai-tasks') { renderAgentTasks(); loadAgentTasks().catch(error => showToast(error.message)); }
  if (view === 'notifications') loadNotifications().catch((error) => showToast(error.message));
  if (view === 'favorites') { renderFavorites(); loadChatSummaries().catch(error => showToast(error.message)); }
  if (view === 'analytics') refreshAnalytics();
  if (view === 'settings') { refreshDevices(); refreshModelProfiles().catch(error => showFormMessage('#model-profile-message', error.message, true)); }
}

function renderGuildCards() {
  const grid = $('#guild-grid');
  const accountList = $('#account-guild-list');
  const available = state.guilds;
  $$('[data-moderation-tab]').forEach(tab => { tab.hidden = !state.ownerVerified || !available.some(guild => guild.moderationReady); });
  $('#guild-total-label').textContent = state.me.savedGuilds?'Last Discord sign-in':`${state.me.totalGuilds} found`;

  if (!available.length) {
    grid.innerHTML = '<div class="loading-block">No Discord servers were returned for this account.</div>';
    accountList.innerHTML = state.me.savedGuilds
      ? '<div class="muted-empty"><a href="/account/">Sign in with Discord</a> to refresh communities.</div>'
      : '<div class="muted-empty">No connected communities yet.</div>';
    return;
  }

  grid.innerHTML = available.map((guild) => {
    const status = state.me.savedGuilds ? 'Sign in with Discord to refresh' : guild.moderationReady ? 'Moderation ready' : guild.canModerate ? 'AccidentallySmart bot not detected' : 'Member access';
    const tag = guild.moderationReady ? 'button' : 'div';
    const openAttrs = guild.moderationReady ? `data-select-guild="${escapeHtml(guild.id)}" type="button"` : '';
    const arrow = guild.moderationReady ? '<span class="guild-open">↗</span>' : '';
    return `<${tag} class="guild-card" ${openAttrs}>${guildAvatarMarkup(guild)}<span class="guild-card-copy"><b>${escapeHtml(guild.name)}</b><small>${escapeHtml(status)}</small></span>${arrow}</${tag}>`;
  }).join('');

  accountList.innerHTML = available.slice(0, 24).map((guild) => `<div class="account-guild-row">${guildAvatarMarkup(guild)}<span><b>${escapeHtml(guild.name)}</b><small>${state.me.savedGuilds ? 'Last Discord sign-in' : guild.canAdmin ? 'Administrator access' : guild.canModerate ? 'Moderator access' : 'Member'}</small></span></div>`).join('');

  const manageable = available.filter((guild) => guild.moderationReady);

  const previous = state.selectedGuildId;
  if (!manageable.some((guild) => guild.id === previous)) state.selectedGuildId = manageable.length === 1 ? manageable[0].id : '';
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
  const balance = formatMoney(state.me.summary?.balance || 0);
  const avatar = avatarUrl(user);
  for (const image of [$('#top-avatar'), $('#profile-avatar')]) {
    image.onerror = () => { image.onerror = null; image.src = '/art/mark.svg'; };
  }
  $('#top-avatar').src = avatar;
  $('#top-avatar').alt = `${displayName} avatar`;
  $('#top-username').textContent = displayName;
  $('#profile-avatar').src = avatar;
  $('#profile-avatar').alt = `${displayName} avatar`;
  $('#profile-name').textContent = displayName;
  $('#profile-handle').textContent = `@${user.username || 'discord-user'}`;
  $('#profile-id').textContent = user.id;
  $('#profile-balance').textContent = balance;
  $('#profile-warnings').textContent = formatNumber(state.me.summary?.warningCount || 0);
  $('#metric-balance').textContent = balance;
  $('#metric-servers').textContent = formatNumber(state.me.totalGuilds);
  $('#metric-warnings').textContent = formatNumber(state.me.summary?.warningCount || 0);
  $('#welcome-line').textContent = `Welcome back, ${displayName}. Here’s what’s happening across your AccidentallySmart workspace.`;
  const today = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date());
  $('#today-label').textContent = today.toUpperCase();
}

async function loadGuild(guildId) {
  setComposerGuild(null);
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
    if (guildId !== state.selectedGuildId) return;
    state.guildData = data;
    renderGuildWorkspace();
  } catch (error) {
    if (guildId !== state.selectedGuildId) return;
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
  setComposerGuild(data);
  const guild = data.guild;
  const bannerIcon = $('#active-guild-icon');
  const icon = guildIconUrl(guild, 96);
  bannerIcon.innerHTML = icon ? `<img draggable="false" src="${icon}" alt="">` : escapeHtml(guild.name.slice(0, 1).toUpperCase());
  $('#active-guild-name').textContent = guild.name;
  $('#active-guild-subtitle').textContent = guild.memberCount ? `${formatNumber(guild.memberCount)} members · AccidentallySmart connected` : 'AccidentallySmart connected · Moderator tools ready';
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
  return { revision: 0, updatedAt: null, projects: [], tasks: [], notes: [], automations: [], conversations: [], files: [], notifications: [], notificationPreferences: { workflow: true, task: true, 'hardware-alert': true } };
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
  state.notifications = workspace.notifications || state.notifications || [];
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
        <button class="favorite-toggle ${task.favorite ? 'is-favorite' : ''}" type="button" data-favorite-kind="tasks" data-favorite-id="${escapeHtml(task.id)}" aria-label="${task.favorite ? 'Remove from favorites' : 'Add to favorites'}">★</button>
        <button class="icon-action" type="button" data-delete-task="${escapeHtml(task.id)}" aria-label="Delete task">×</button>
      </article>`).join('') : '<div class="muted-empty">No tasks yet. Add your first task above.</div>';
  }
  const projects = $('#project-list');
  if (projects) {
    projects.innerHTML = workspace.projects.length ? workspace.projects.slice().sort((a, b) => b.createdAt - a.createdAt).map((project) => `
      <article class="stack-item project-stack-item"><div class="project-stack-main"><b>${escapeHtml(project.title)}</b><small>${escapeHtml(project.description || 'No description')} · ${escapeHtml(project.status || 'active')} · ${String(project.memory || '').trim() ? 'Memory saved' : 'No project memory yet'}</small><div class="project-linked-chats" data-project-chats="${escapeHtml(project.id)}"></div><details class="project-memory-editor"><summary>Project memory · ${String(project.memory || '').length.toLocaleString()} characters</summary><textarea data-project-memory="${escapeHtml(project.id)}" rows="4" maxlength="12000" placeholder="Durable project context: goals, architecture, decisions, constraints, terminology…">${escapeHtml(project.memory || '')}</textarea><div class="project-memory-actions"><button class="button button-secondary button-small" type="button" data-save-project-memory="${escapeHtml(project.id)}">Save project memory</button><button class="button button-secondary button-small" type="button" data-project-memory-history="${escapeHtml(project.id)}">Version history</button></div><div class="project-memory-history-list" data-project-memory-history-list="${escapeHtml(project.id)}" aria-live="polite"></div></details></div><button class="favorite-toggle ${project.favorite ? 'is-favorite' : ''}" type="button" data-favorite-kind="projects" data-favorite-id="${escapeHtml(project.id)}" aria-label="${project.favorite ? 'Remove from favorites' : 'Add to favorites'}">★</button><button class="icon-action" type="button" data-delete-project="${escapeHtml(project.id)}" aria-label="Delete project">×</button></article>`).join('') : '<div class="muted-empty">No projects yet.</div>';
  }
  const notes = $('#note-list');
  if (notes) {
    notes.innerHTML = workspace.notes.length ? workspace.notes.slice().sort((a, b) => b.createdAt - a.createdAt).map((note) => `
      <article class="note-card"><div class="note-card-head"><b>${escapeHtml(note.title)}</b><span><button class="favorite-toggle ${note.favorite ? 'is-favorite' : ''}" type="button" data-favorite-kind="notes" data-favorite-id="${escapeHtml(note.id)}" aria-label="${note.favorite ? 'Remove from favorites' : 'Add to favorites'}">★</button><button class="icon-action" type="button" data-delete-note="${escapeHtml(note.id)}" aria-label="Delete note">×</button></span></div><p>${escapeHtml(note.body || '')}</p><small>${new Date(note.createdAt).toLocaleString()}</small></article>`).join('') : '<div class="muted-empty">No notes saved yet.</div>';
  }
  const automations = $('#automation-list');
  if (automations) {
    automations.innerHTML = workspace.automations.length ? workspace.automations.slice().sort((a, b) => b.createdAt - a.createdAt).map((item) => `
      <article class="stack-item workflow-item"><div><b>${escapeHtml(item.title)}</b><small>${escapeHtml(workflowTriggerLabel(item.trigger))} · ${escapeHtml(workflowActionLabel(item.action))} · ${escapeHtml(item.status || 'draft')}${item.trigger !== 'manual' ? ` · ${item.enabled ? 'AUTOMATIC' : 'PAUSED'}` : ''}${item.runCount ? ` · Ran ${formatNumber(item.runCount)}×` : ''}</small>${item.description ? `<small>${escapeHtml(item.description)}</small>` : ''}${item.lastRunAt ? `<small>Last run: ${escapeHtml(new Date(item.lastRunAt).toLocaleString())}</small>` : ''}${item.versions?.length ? `<details class="workflow-version-history"><summary>Edit history · ${formatNumber(item.versions.length)} versions</summary><div class="workflow-version-list">${item.versions.slice().sort((a, b) => b.editedAt - a.editedAt).map((version, index) => `<div class="workflow-version-row"><span><b>Version ${item.versions.length - index}</b><small>${escapeHtml(new Date(version.editedAt).toLocaleString())} · ${escapeHtml(workflowTriggerLabel(version.trigger))} · ${escapeHtml(workflowActionLabel(version.action))}</small></span><button class="button button-secondary button-small" type="button" data-restore-workflow-version="${escapeHtml(item.id)}" data-version-id="${escapeHtml(version.id)}">Restore</button></div>`).join('')}</div></details>` : ''}<div class="workflow-run-history" data-workflow-run-list="${escapeHtml(item.id)}" aria-live="polite"></div></div><span class="workflow-actions"><button class="favorite-toggle ${item.favorite ? 'is-favorite' : ''}" type="button" data-favorite-kind="automations" data-favorite-id="${escapeHtml(item.id)}" aria-label="${item.favorite ? 'Remove from favorites' : 'Add to favorites'}">★</button><button class="button button-secondary button-small" type="button" data-edit-workflow="${escapeHtml(item.id)}">Edit</button><button class="button button-secondary button-small" type="button" data-workflow-history="${escapeHtml(item.id)}">Runs</button>${item.trigger !== 'manual' ? `<button class="button button-secondary button-small" type="button" data-toggle-workflow="${escapeHtml(item.id)}">${item.enabled ? 'Pause' : 'Enable'}</button>` : ''}${item.trigger === 'manual' ? `<button class="button button-secondary button-small" type="button" data-run-workflow="${escapeHtml(item.id)}">Run now</button>` : ''}<button class="icon-action" type="button" data-delete-automation="${escapeHtml(item.id)}" aria-label="Delete workflow">×</button></span></article>`).join('') : '<div class="muted-empty">No workflows yet. Create one to get started.</div>';
  }
  const files = $('#workspace-file-list');
  if (files) {
    files.innerHTML = workspace.files?.length ? workspace.files.slice().sort((a, b) => b.createdAt - a.createdAt).map((file) => `
      <article class="file-item"><span class="file-type-icon">${escapeHtml((file.name.split('.').pop() || 'FILE').slice(0, 4).toUpperCase())}</span><span class="file-copy"><b>${escapeHtml(file.name)}</b><small>${formatBytes(file.size)} · ${new Date(file.createdAt).toLocaleString()}</small></span><button class="button button-secondary button-small" type="button" data-download-file="${escapeHtml(file.id)}">Download</button><button class="icon-action" type="button" data-delete-file="${escapeHtml(file.id)}" aria-label="Delete file">×</button></article>`).join('') : '<div class="muted-empty">No files uploaded yet. Add documents or assets to keep them with your account.</div>';
  }
  renderAiWorkspace();
  renderNotifications();
  renderNotificationPreferences();
  renderFavorites();
  renderProjectChats();
}

function renderNotificationPreferences() {
  const preferences = state.workspace?.notificationPreferences || { workflow: true, task: true, 'hardware-alert': true };
  $$('[data-notification-preference]').forEach((input) => { input.checked = preferences[input.dataset.notificationPreference] !== false; });
}

function workflowConfigurationSnapshot(workflow, editedAt = Date.now()) {
  return { id: newLocalId(), title: workflow.title, description: workflow.description || '', trigger: workflow.trigger || 'manual', action: workflow.action || 'review', enabled: Boolean(workflow.enabled), editedAt };
}

function resetWorkflowEditor() {
  const form = $('#automation-form');
  if (!form) return;
  form.reset();
  delete form.dataset.editingId;
  $('#automation-form-heading').textContent = 'Create a workflow';
  $('#automation-submit').textContent = 'Save workflow →';
  $('#automation-cancel-edit').classList.add('hidden');
  $('.automation-enable-label')?.classList.add('hidden');
}

function editWorkflow(workflowId) {
  const workflow = state.workspace.automations.find((item) => item.id === workflowId);
  if (!workflow) return;
  const form = $('#automation-form');
  form.dataset.editingId = workflow.id;
  $('#automation-name').value = workflow.title || '';
  $('#automation-description').value = workflow.description || '';
  $('#automation-trigger').value = workflow.trigger || 'manual';
  $('#automation-action').value = workflow.action || 'review';
  $('#automation-trigger').dispatchEvent(new Event('change', { bubbles: true }));
  $('#automation-enabled').checked = Boolean(workflow.enabled);
  $('#automation-form-heading').textContent = `Edit workflow · ${workflow.title}`;
  $('#automation-submit').textContent = 'Save changes →';
  $('#automation-cancel-edit').classList.remove('hidden');
  $('#automation-name').focus();
  $('#automation-form-heading').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function restoreWorkflowVersion(workflowId, versionId) {
  const workflow = state.workspace.automations.find((item) => item.id === workflowId);
  const version = workflow?.versions?.find((item) => item.id === versionId);
  if (!workflow || !version) return;
  if (!window.confirm(`Restore workflow “${workflow.title}” to the saved version from ${new Date(version.editedAt).toLocaleString()}? The current configuration will be added to history first.`)) return;
  const now = Date.now();
  mutateWorkspace((workspace) => {
    const current = workspace.automations.find((item) => item.id === workflowId);
    const selected = current?.versions?.find((item) => item.id === versionId);
    if (!current || !selected) return;
    current.versions = [...(current.versions || []), workflowConfigurationSnapshot(current, now)].slice(-20);
    Object.assign(current, { title: selected.title, description: selected.description, trigger: selected.trigger, action: selected.action, enabled: selected.trigger === 'manual' ? false : selected.enabled, status: selected.trigger !== 'manual' && selected.enabled ? 'ready' : 'draft', updatedAt: now });
  });
  showToast('Workflow version restored. The previous configuration is in history.', false);
}

async function loadProjectMemoryHistory(projectId) {
  const host = document.querySelector(`[data-project-memory-history-list="${projectId}"]`);
  if (!host) return;
  host.innerHTML = '<div class="muted-empty">Loading saved project-memory versions…</div>';
  try {
    const result = await api(`/api/projects/${encodeURIComponent(projectId)}/memory/history`);
    const versions = result.versions || [];
    host.innerHTML = versions.length ? versions.map((version, index) => `
      <details class="project-memory-version"><summary>Version ${versions.length - index} · ${escapeHtml(new Date(version.createdAt).toLocaleString())} · ${formatNumber(version.charCount)} characters · ${escapeHtml(version.source)}</summary>
        <pre>${escapeHtml(version.memory || '')}</pre><small>SHA-256 ${escapeHtml(String(version.sha256 || '').slice(0, 20))}… · ${version.verified ? 'Integrity verified' : 'Integrity check failed'}</small>
        <button class="button button-secondary button-small" type="button" data-restore-project-memory="${escapeHtml(projectId)}" data-memory-version="${escapeHtml(version.id)}" ${version.verified ? '' : 'disabled'}>Restore this version</button>
      </details>`).join('') : '<div class="muted-empty">No saved memory versions yet. Save project memory to start a history.</div>';
  } catch (error) { host.innerHTML = `<div class="muted-empty">${escapeHtml(error.message)}</div>`; }
}

async function restoreProjectMemory(projectId, versionId, button) {
  const project = state.workspace.projects.find((item) => item.id === projectId);
  if (!project || !versionId) return;
  if (!window.confirm(`Restore an earlier memory version for “${project.title}”? The current memory will be saved as a safety version first.`)) return;
  if (button) button.disabled = true;
  try {
    const result = await api(`/api/projects/${encodeURIComponent(projectId)}/memory/restore`, {
      method: 'POST',
      body: JSON.stringify({ versionId, expectedRevision: Number(state.workspace.revision || 0) }),
    });
    state.workspace = result.workspace || state.workspace;
    renderWorkspace();
    await loadProjectMemoryHistory(projectId);
    showToast('Project memory restored. The previous version was preserved in history.', false);
  } catch (error) {
    if (button) button.disabled = false;
    showToast(error.message);
  }
}

async function loadWorkflowRunHistory(workflowId) {
  const host = document.querySelector(`[data-workflow-run-list="${workflowId}"]`);
  if (!host) return;
  host.innerHTML = '<div class="muted-empty">Loading workflow runs…</div>';
  try {
    const result = await api(`/api/workflows/${encodeURIComponent(workflowId)}/runs`);
    const runs = result.runs || [];
    host.innerHTML = runs.length ? `<div class="workflow-run-history-heading">RECENT EXECUTIONS · ${runs.length}</div>` + runs.map((run) => `
      <article class="workflow-run-row"><div><b>${escapeHtml(String(run.status || 'unknown').toUpperCase())}</b><small>${escapeHtml(new Date(run.startedAt).toLocaleString())} · ${escapeHtml(run.trigger)} · ${escapeHtml(run.action)}</small>${run.message ? `<small>${escapeHtml(run.message)}</small>` : ''}</div></article>`).join('') : '<div class="muted-empty">No executions have been recorded for this workflow.</div>';
  } catch (error) { host.innerHTML = `<div class="muted-empty">${escapeHtml(error.message)}</div>`; }
}

function renderFavorites() {
  const host = $('#favorites-list');
  if (!host) return;
  const groups = [
    ['tasks', 'Task', 'projects'], ['projects', 'Project', 'projects'],
    ['notes', 'Note', 'projects'], ['automations', 'Workflow', 'automation'],
  ];
  const items = groups.filter(([, , view]) => canOpen(view)).flatMap(([key, type, targetView]) => (state.workspace?.[key] || []).filter((item) => item.favorite).map((item) => ({ ...item, key, type, targetView })));
  items.push(...state.chats.filter(chat => chat.favorite).map(chat => ({ ...chat, key: 'chats', type: 'Chat' })));
  items.sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
  host.innerHTML = items.length ? items.map((item) => `<article class="stack-item"><div><b>${escapeHtml(item.title)}</b><small>${escapeHtml(item.type)} · ${escapeHtml(item.description || item.body || item.status || 'Saved item')}</small></div><span class="workflow-actions"><button class="button button-secondary button-small" type="button" ${item.key === 'chats' ? 'data-open-chat="' + escapeHtml(item.id) + '"' : 'data-open-favorite="' + escapeHtml(item.targetView) + '"'}>Open</button><button class="favorite-toggle is-favorite" type="button" data-favorite-kind="${escapeHtml(item.key)}" data-favorite-id="${escapeHtml(item.id)}" aria-label="Remove from favorites">★</button></span></article>`).join('') : '<div class="muted-empty">Star a chat, task, project or note to save it here.</div>';
}

function renderNotifications() {
  renderHome();
  const list = $('#notification-list');
  const notifications = state.notifications || state.workspace?.notifications || [];
  const unread = notifications.filter((item) => !item.readAt).length;
  for (const navCount of $$('[data-notification-count]')) {
    navCount.textContent = String(unread);
    navCount.classList.toggle('hidden', unread === 0);
  }
  const label = $('#notification-unread-label');
  if (label) label.textContent = `${unread} unread · ${notifications.length} total`;
  if (!list) return;
  const filter = ['all', 'unread', 'read'].includes(state.notificationFilter) ? state.notificationFilter : 'all';
  const visible = notifications.filter(item => filter === 'all' || (filter === 'unread' ? !item.readAt : Boolean(item.readAt)));
  const clearButton = $('#notifications-clear-read');
  if (clearButton) clearButton.disabled = !notifications.some(item => Number(item.readAt) > 0);
  list.innerHTML = visible.length ? visible.slice().sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0)).map((item) => `
    <article class="notification-item ${item.readAt ? 'is-read' : 'is-unread'}"><span class="notification-dot"></span><div class="notification-copy"><b>${escapeHtml(item.title)}</b><p>${escapeHtml(item.message || '')}</p><small>${escapeHtml(new Date(item.createdAt).toLocaleString())} · ${escapeHtml(item.type || 'activity')}</small></div><div class="notification-actions">${item.readAt ? '<span class="notification-read-label">READ</span>' : `<button class="button button-secondary button-small" type="button" data-read-notification="${escapeHtml(item.id)}">Mark read</button>`}<button class="button button-danger button-small" type="button" data-delete-notification="${escapeHtml(item.id)}" aria-label="Delete notification">Delete</button></div></article>`).join('') : `<div class="muted-empty">${notifications.length ? 'No notifications match this filter.' : 'No notifications yet. Workflow runs and background agent tasks will appear here.'}</div>`;
}

async function deleteNotification(notificationId) {
  if (!notificationId) return;
  try {
    const result = await api(`/api/notifications/${encodeURIComponent(notificationId)}`, { method: 'DELETE' });
    state.notifications = result.notifications || [];
    renderNotifications();
    showToast('Notification deleted.', false);
  } catch (error) { showToast(error.message); }
}

async function clearReadNotifications() {
  const readCount = (state.notifications || []).filter(item => Number(item.readAt) > 0).length;
  if (!readCount || !window.confirm(`Delete ${readCount} read notification(s)? Unread notifications will be kept.`)) return;
  const button = $('#notifications-clear-read');
  if (button) button.disabled = true;
  try {
    const result = await api('/api/notifications/read', { method: 'DELETE' });
    state.notifications = result.notifications || [];
    renderNotifications();
    showToast(`Deleted ${formatNumber(result.deleted)} read notification(s).`, false);
  } catch (error) { showToast(error.message); }
  finally { if (button) button.disabled = false; }
}

function renderAgentTasks() {
  const chatTasksButton = $('#chat-tasks');
  const chatTasks = state.agentTasks.filter(task => task.chatId && task.chatId === state.activeChat?.id);
  chatTasksButton.disabled = !state.activeChat;
  chatTasksButton.textContent = chatTasks.length ? `Background tasks (${chatTasks.length})` : 'Background tasks';
  const host = $('#agent-task-list');
  if (!host) return;
  const tasks = state.agentTasks.filter(task => !$('#agent-chat-only').checked ||
    (task.chatId && task.chatId === state.activeChat?.id));
  if (state.highlightTask) {
    const index = tasks.findIndex(task => task.id === state.highlightTask);
    if (index > 0) tasks.unshift(...tasks.splice(index, 1));
  }
  const expanded = new Set($$('.agent-task-result[open]', host).map(item => item.dataset.taskResult));
  const labels = { queued: 'QUEUED', running: 'RUNNING', completed: 'COMPLETED', failed: 'FAILED', cancelled: 'CANCELLED', interrupted: 'INTERRUPTED' };
  host.innerHTML = tasks.length ? tasks.slice(0, 30).map((task) => `
    <article class="agent-task-item task-${escapeHtml(task.status)}"><div class="agent-task-status"><span>${escapeHtml(labels[task.status] || task.status.toUpperCase())}</span><small>${escapeHtml(task.stage || '')}</small></div><div class="agent-task-copy"><b>${escapeHtml(task.title)}</b><small>${escapeHtml(task.routedMode || task.requestedMode || 'auto')} · ${escapeHtml(task.model || 'Waiting for model')} · ${new Date(task.createdAt).toLocaleString()}</small>${task.chatId && state.chats.some(chat => chat.id === task.chatId) ? "<button class=\"button button-secondary button-small\" type=\"button\" data-open-chat=\"" + escapeHtml(task.chatId) + "\">Open linked chat</button>" : ""}${task.taskCategory ? `<small>Task type: ${escapeHtml(task.taskCategory)}</small>` : ''}${task.routeReason ? `<small>${escapeHtml(task.routeReason)}</small>` : ''}${task.error ? `<p class="task-error-text">${escapeHtml(task.error)}</p>` : ''}${task.result ? `<details class="agent-task-result" data-task-result="${escapeHtml(task.id)}"${expanded.has(task.id) || task.id === state.highlightTask ? " open" : ""}><summary>View result</summary><pre>${escapeHtml(task.result)}</pre></details>` : ''}</div><div class="agent-task-actions">${['queued', 'running'].includes(task.status) ? `<button class="button button-secondary button-small" type="button" data-cancel-agent-task="${escapeHtml(task.id)}">Cancel</button>` : ['failed', 'cancelled', 'interrupted'].includes(task.status) ? `<button class="button button-secondary button-small" type="button" data-retry-agent-task="${escapeHtml(task.id)}">Retry</button>` : ''}</div></article>`).join('') : '<div class="muted-empty">No matching background tasks.</div>';
}

async function loadAgentTasks() {
  const result = await api('/api/agent/tasks');
  state.agentTasks = result.tasks || [];
  renderAgentTasks();
  renderHome();
}

function renderProjectChats() {
  for (const host of $$('[data-project-chats]')) {
    const chats = state.chats.filter(chat => chat.projectId === host.dataset.projectChats);
    host.innerHTML = chats.length ? chats.map(chat => `<div class="project-chat"><button class="button button-secondary button-small" type="button" data-open-chat="${escapeHtml(chat.id)}">${escapeHtml(chat.title)}</button><small>${chat.fileNames?.length ? escapeHtml(chat.fileNames.join(', ')) : 'No attachments'}</small></div>`).join('') : '<small>No linked chats.</small>';
  }
}

function renderHome() {
  const chats = $('#home-chats');
  const messages = $('#home-unread');
  const activity = $('#home-activity');
  if (!chats || state.view !== 'overview') return;
  const empty = text => `<p class="muted-empty">${escapeHtml(text)}</p>`;
  const row = (title, attrs, detail) => `<button class="activity-row" type="button" ${attrs}><b>${escapeHtml(title)}</b><small>${escapeHtml(detail)}</small></button>`;
  const date = value => new Date(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
  const recent = state.chats.filter(chat => chat.messageCount || chat.fileCount).slice(0, 5);
  chats.innerHTML = recent.map(chat => row(chat.title, `data-open-chat="${escapeHtml(chat.id)}"`, date(chat.updatedAt))).join('') ||
    empty(!state.backendOnline ? 'Recent chats are unavailable.' : state.chatSummariesLoaded ? 'No recent chats.' : 'Loading chats…');
  const unread = state.communityConversations.filter(conversation => conversation.unreadCount > 0);
  messages.innerHTML = (state.roomUnreadCount ? row('Community room', 'data-open-inbox="room"', `${state.roomUnreadCount} unread`) : '') +
    unread.slice(0, 5).map(conversation => row(conversation.user.displayName, `data-open-inbox="${escapeHtml(conversation.user.id)}"`, `${conversation.unreadCount} unread`)).join('');
  if (!messages.innerHTML) messages.innerHTML = empty(!state.backendOnline || state.communityError
    ? 'Community messages are unavailable.'
    : state.communityLoaded ? 'You’re caught up.' : 'Loading community messages…');
  const userId = state.me?.user?.id;
  const entries = [
    ...state.communityConversations.filter(item => item.lastMessage?.author?.id !== userId).map(item => ({
      title: `Message from ${item.user.displayName}`, attrs: `data-open-inbox="${escapeHtml(item.user.id)}"`, at: item.updatedAt
    })),
    ...state.communityRoomMessages.filter(item => item.author?.id !== userId).slice(-5).map(item => ({
      title: `Community message from ${item.author.displayName}`, attrs: 'data-open-inbox="room"', at: item.createdAt
    })),
    ...state.agentTasks.filter(item => item.status === 'completed').map(item => ({
      title: item.title, attrs: `data-open-task="${escapeHtml(item.id)}"`, at: item.completedAt
    })),
    ...state.notifications.filter(item => item.type === 'minecraft').map(item => ({
      title: `${item.title} · ${item.message}`, attrs: `data-open-minecraft="${escapeHtml(item.relatedId)}"`, at: item.createdAt
    }))
  ];
  activity.innerHTML = entries.sort((a, b) => b.at - a.at).slice(0, 12).map(item => row(item.title, item.attrs, date(item.at))).join('') ||
    empty(state.backendOnline ? 'No activity yet.' : 'Activity is unavailable.');
}

let minecraftHostRequest;
let minecraftHostSignature = '';
let minecraftActionSubmitting = false;
function renderConsumerMinecraft() {
  const hostList = $('#minecraft-hosts');
  const hosts = state.consumerMinecraftHosts || [];
  const signature = JSON.stringify(hosts.map(host => ({ ...host, lastSeenAt: host.online ? 0 : host.lastSeenAt })));
  if (signature !== minecraftHostSignature) {
    minecraftHostSignature = signature;
    const previousSelection = new Map($$('[data-host-backup]', hostList).map(select => [select.dataset.hostBackup, select.value]));
    const actionButton = (action, label, disabled) => `<button class="button button-secondary button-small" type="button" data-host-action="${action}" ${disabled ? 'disabled' : ''}>${label}</button>`;
    hostList.innerHTML = hosts.length ? hosts.map(host => {
      const busy = ['queued', 'running'].includes(host.command?.status);
      const unavailable = !host.ready || busy;
      const servers = host.servers.map(server => {
        const identifier = `${host.id}:${server.id}`;
        const lan = server.lanAddresses.length ? server.lanAddresses.join(', ') : 'No LAN IPv4 address reported';
        const stateLabel = host.online ? (server.running ? 'Running' : 'Stopped') : (server.running ? 'Last seen running' : 'Last seen stopped');
        const command = host.command?.server === server.id ? host.command : null;
        const operation = { start: 'Start', stop: 'Stop', backup: 'Back up', restore: 'Restore' };
        const status = command && operation[command.action] ? command.status === 'failed' ? command.message :
          command.status === 'queued' ? `${operation[command.action]} queued` :
          command.status === 'running' ? `${operation[command.action]} in progress…` :
          command.action === 'start' || command.action === 'stop' ? `${operation[command.action]} requested` : `${operation[command.action]} completed` : '';
        return `<article class="minecraft-host-server" data-host-id="${escapeHtml(host.id)}" data-server-id="${escapeHtml(server.id)}" tabindex="-1">
          <h3>${escapeHtml(server.name)}</h3><p>${escapeHtml(server.minecraftVersion)} · ${escapeHtml(server.loader)} · ${formatNumber(server.ramMb)} MB · <b>${stateLabel}</b></p>
          <p>Game port ${server.port}${host.online && !server.running ? (server.portAvailable ? ' · available' : ' · unavailable') : ''}</p>
          <p>LAN address · <code>${escapeHtml(lan)}</code></p>
          ${server.eulaAccepted ? '' : '<p>Accept the Minecraft EULA from the Windows app before starting.</p>'}
          <div class="minecraft-host-actions">
            <button class="button button-secondary button-small" type="button" data-minecraft-tools ${host.toolbox ? '' : 'disabled'}>Console &amp; files</button>
            ${server.running ? actionButton('stop', 'Stop', unavailable) : actionButton('start', 'Start', unavailable || !server.eulaAccepted)}
            ${actionButton('backup', 'Back up world', unavailable || server.running)}
            ${server.backups.length ? `<label>Backup <select data-host-backup="${escapeHtml(identifier)}">${server.backups.map(name => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join('')}</select></label>${actionButton('restore', 'Restore world', unavailable || server.running)}` : ''}
          </div>${host.online && !host.toolbox ? '<p>Update the Windows app on this PC to use the console and files.</p>' : ''}
          <p class="minecraft-action-result" aria-live="polite">${escapeHtml(status)}</p></article>`;
      }).join('');
      return `<section class="panel minecraft-host"><div class="panel-heading"><div><h2>${escapeHtml(host.name)}</h2><p>${host.online ? (busy || !host.ready ? 'Online · busy' : 'Online') : 'Offline · open the Windows app on this PC'}${!host.online && host.lastSeenAt ? ' · last seen ' + escapeHtml(new Date(host.lastSeenAt).toLocaleString()) : ''}</p></div></div>
        <div class="minecraft-host-servers">${servers || '<p>Create a server in the Windows app to see it here.</p>'}</div></section>`;
    }).join('') : '<section class="panel"><h2>No Minecraft hosts connected yet</h2><p>Open the Windows app, sign in with this Discord account, and create a server. Your PC will appear here.</p><a draggable="false" class="button button-secondary" href="/download/">Download the Windows app</a></section>';
    for (const select of $$('[data-host-backup]', hostList)) {
      const value = previousSelection.get(select.dataset.hostBackup);
      if ([...select.options].some(option => option.value === value)) select.value = value;
    }
  }
  minecraftTools.sync();
  if (state.focusMinecraft) {
    const row = $$('[data-server-id]', hostList).find(element => element.dataset.serverId === state.focusMinecraft ||
      element.dataset.hostId + ':' + element.dataset.serverId === state.focusMinecraft);
    if (row) {
      state.focusMinecraft = '';
      row.scrollIntoView({ block: 'center' });
      row.focus({ preventScroll: true });
    }
  }
}

async function loadConsumerMinecraft() {
  if (minecraftHostRequest || !getApiToken()) return;
  const status = $('#minecraft-dashboard-status');
  minecraftHostRequest = api('/api/minecraft/hosts');
  try {
    const result = await minecraftHostRequest;
    state.consumerMinecraftHosts = Array.isArray(result.hosts) ? result.hosts : [];
    status.textContent = '';
    renderConsumerMinecraft();
  } catch (error) {
    status.textContent = error.message;
    if (state.consumerMinecraftHosts?.length) {
      state.consumerMinecraftHosts = state.consumerMinecraftHosts.map(host => ({ ...host, online: false, ready: false }));
      renderConsumerMinecraft();
    }
  } finally { minecraftHostRequest = null; }
}

let homeRefresh;
function refreshHome() {
  if (homeRefresh || !getApiToken()) return;
  homeRefresh = Promise.allSettled([loadChatSummaries(), loadCommunityChat(true), loadChatModels()])
    .finally(() => { homeRefresh = null; });
}

function renderEvents() {
  $('#event-list').innerHTML = (state.communityEvents || []).map(event => `<article class="community-event"><h3>${escapeHtml(event.name)}</h3><p>${escapeHtml(new Date(event.startsAt).toLocaleString())} · ${escapeHtml(event.host.displayName)}</p><p>${escapeHtml(event.description)}</p><label>Draft type <select><option>announcement</option><option>rules</option><option>build challenge</option></select></label> <button class="button button-secondary button-small" type="button" data-draft-event="${escapeHtml(event.id)}">Draft with AI</button></article>`).join('') || '<p class="muted-empty">No upcoming events.</p>';
}

async function loadNotifications() {
  const result = await api('/api/notifications');
  state.notifications = result.notifications || [];
  renderNotifications();
}

async function runWorkspaceSearch(query) {
  const resultsHost = $('#global-search-results');
  if (!resultsHost) return;
  const term = String(query || '').trim();
  const sequence = ++globalSearchSequence;
  if (term.length < 2) { resultsHost.classList.add('hidden'); resultsHost.innerHTML = ''; state.globalSearchResults = []; return; }
  try {
    const result = await api(`/api/search?q=${encodeURIComponent(term)}`);
    if (sequence !== globalSearchSequence || $('#global-search-input')?.value.trim() !== term) return;
    state.globalSearchResults = (result.results || []).filter(item => canOpen(item.targetView || 'projects'));
    resultsHost.innerHTML = state.globalSearchResults.length ? state.globalSearchResults.map((item, index) => `<button class="global-search-result" type="button" data-search-result="${index}"><span class="search-result-type">${escapeHtml(item.type)}</span><span class="search-result-copy"><b>${escapeHtml(item.title)}</b><small>${escapeHtml(item.excerpt || '')}</small></span></button>`).join('') : '<div class="muted-empty">No matching chats, files or workspace items.</div>';
    resultsHost.classList.remove('hidden');
  } catch (error) { if (sequence !== globalSearchSequence) return; resultsHost.innerHTML = `<div class="muted-empty">${escapeHtml(error.message)}</div>`; resultsHost.classList.remove('hidden'); }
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
  } catch { throw new Error('The AccidentallySmart host could not be reached.'); }
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    if (response.status === 401) { setApiToken(''); localStorage.removeItem(ME_CACHE_KEY); showSignIn(); }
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
  return saveWorkspace().then(() => {
    renderWorkspace();
    showToast('Workspace changes saved and synchronized.', false);
    return true;
  }).catch((error) => {
    state.workspace = snapshot;
    renderWorkspace();
    if (sync) sync.textContent = 'SYNC ERROR';
    showToast(error.status === 409 ? 'This workspace changed in another browser. Refresh the page to load the latest version.' : `Could not sync this change: ${error.message}`);
    return false;
  });
}
