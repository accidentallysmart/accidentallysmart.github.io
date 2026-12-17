'use strict';

const state = { me: null, guilds: [], selectedGuildId: '', guildData: null, view: 'ai', workspace: { revision: 0, projects: [], tasks: [], notes: [], automations: [], conversations: [], files: [], notifications: [], notificationPreferences: { workflow: true, task: true, 'hardware-alert': true } }, notifications: [], agentTasks: [], globalSearchResults: [], platform: null, desktopStatus: null, desktopJobs: [], agentStatus: null, talkSessions: [], activeChatId: '', chats: [], activeChat: null, chatsLoaded: false, chatsLoading: null, chatMode: 'chat', chatModels: null, chatPendingSend: null, pendingChatFileIds: [], chatSending: false, communityMembers: [], communityConversations: [], communityRoomMessages: [], communityMessages: [], communityActiveType: 'room', communityActiveUserId: '', communityActiveUser: null, communityLoading: null, communityLoaded: false, communitySending: false, communityPollAt: 0, minecraftServers: [], minecraftVersions: [], minecraftLoaders: [], ownerWorkspaces: [], ownerWorkspaceDetail: null, analytics: null, devices: [], notificationFilter: 'all', developerPath: '', developerEntries: [], developerFile: '', developerContent: '', developerSavedContent: '', developerRevision: '', developerDirty: false, developerTabs: [], activeDeveloperTab: '', developerSaveAllInFlight: false, developerDraftRestoreUserId: '', developerDraftWarningShown: false, developerDiffVisible: false, developerDiagnosticOutput: '', developerDiagnosticStatus: 'No diagnostics run yet.', projectAuditEvents: [], projectAuditTruncated: false, projectSyncIssues: [], projectBackups: [], projectBackupVerifications: {}, projectBackupRetentionPlan: null, hardwareHistory: null, modelUsage: null };
const API_BASE = String(window.ASS_CONFIG?.apiBase || 'https://trap-pc.tail4d9e73.ts.net').replace(/\/$/, '');
const FRONTEND_ORIGIN = String(window.ASS_CONFIG?.frontendOrigin || window.location.origin).replace(/\/$/, '');
const TOKEN_KEY = 'ass_api_token';
const BROWSER_STATE_KEY = 'ass_oauth_browser_state';
const ME_CACHE_KEY = 'ass_me_cache_v1';
const PRODUCT_PAGES = new Set(['product', 'dashboard', 'games', 'download', 'whats-new', 'social']);
const OWNER_VIEWS = new Set(["studio","automation","games","developer","desktop","system"]);
const RELEASE_REPO = 'accidentallysmart/accidentallysmart.github.io';
const INSTALLER_NAME = 'AccidentallySmartConsumer-Setup-x64.msi';
const PORTABLE_NAME = 'AccidentallySmartConsumer-win-x64.zip';
let workspaceSyncTimer = null;
let backgroundRefreshTimer = null;
let workspaceSyncBusy = false;
let globalSearchTimer = null;
let globalSearchSequence = 0;
const getApiToken = () => localStorage.getItem(TOKEN_KEY) || '';
const setApiToken = (token) => token ? localStorage.setItem(TOKEN_KEY, token) : localStorage.removeItem(TOKEN_KEY);

function makeBrowserState() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function configureLoginLinks(desktopIntent = null) {
  const loginUrl = `${API_BASE}/auth/login`;
  $$('[data-discord-login]').forEach((link) => {
    link.href = loginUrl;
    link.addEventListener('click', (event) => {
      event.preventDefault();
      if (desktopIntent) {
        // Use this website's existing Discord login. The OAuth callback will
        // deliver a one-time code directly to the desktop's loopback listener.
        const target = new URL(loginUrl);
        target.searchParams.set('client_state', desktopIntent.clientState);
        target.searchParams.set('redirect_uri', desktopIntent.redirectUri);
        target.searchParams.set('device_name', desktopIntent.deviceName);
        target.searchParams.set('device_id', desktopIntent.deviceId);
        window.location.assign(target.toString());
        return;
      }
      const browserState = makeBrowserState();
      sessionStorage.setItem(BROWSER_STATE_KEY, browserState);
      if(location.hash==='#games'){
        sessionStorage.setItem('arcade-login-state',browserState);
        sessionStorage.setItem('arcade-selection',link.id==='join-discord'?'storm':'space');
      }
      else sessionStorage.removeItem('arcade-login-state');
      window.location.assign(`${loginUrl}?client_state=${encodeURIComponent(browserState)}`);
    });
  });
}

function readDesktopLoginIntent(params) {
  if (params.get('ass_desktop_login') !== '1') return null;
  const clientState = params.get('client_state') || '';
  const redirectUri = params.get('redirect_uri') || '';
  const deviceId = params.get('device_id') || '';
  const deviceName = params.get('device_name') || 'A.S.S. desktop';
  if (!/^[A-Za-z0-9_-]{32,100}$/.test(clientState)) throw new Error('The desktop sign-in request is invalid. Start sign-in again from AccidentallySmart.');
  let target;
  try { target = new URL(redirectUri); } catch { throw new Error('The desktop callback address is invalid. Start sign-in again from AccidentallySmart.'); }
  const loopback = target.protocol === 'http:' && ['127.0.0.1', '[::1]', 'localhost'].includes(target.hostname);
  const validPort = Number(target.port) >= 1024 && Number(target.port) <= 65535;
  if (!loopback || !validPort || target.pathname !== '/auth/complete' || target.search || target.hash || target.username || target.password)
    throw new Error('The desktop callback address is not a valid local A.S.S. sign-in endpoint.');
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
  const toast = $('#app-toast') || $('#landing-alert');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.toggle('toast-error', isError);
  toast.classList.remove('hidden');
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => toast.classList.add('hidden'), 6000);
}

async function api(url, options = {}) {
  const { asBlob = false, ...requestOptions } = options;
  const targetUrl = /^https?:\/\//i.test(url) ? url : `${API_BASE}${url.startsWith('/') ? '' : '/'}${url}`;
  const headers = { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(options.headers || {}) };
  const token = getApiToken();
  if (token && !headers.Authorization && !headers.authorization) headers.Authorization = `Bearer ${token}`;
  let response;
  try {
    response = await fetch(targetUrl, { credentials: 'omit', ...requestOptions, headers, mode: 'cors', cache: 'no-store' });
  } catch (cause) {
    const error = new Error('The A.S.S. API could not be reached. Your saved login has been kept.');
    error.networkError = true;
    error.cause = cause;
    throw error;
  }
  if (response.ok && asBlob) return response.blob();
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
  clearDeveloperBuffers();
  $('#landing').classList.remove('hidden');
  $('#dashboard').classList.add('hidden');
  updateLandingSessionState();
}

function showPublicLanding() {
  if (window.location.hash !== '#product') window.location.hash = 'product';
  renderProductPage();
}

function updateLandingSessionState() {
  const signedIn = Boolean(getApiToken() && state.me?.user?.id);
  $$('[data-discord-login]').forEach((element) => element.classList.toggle('hidden', signedIn));
  $$('[data-open-dashboard]').forEach((element) => element.classList.toggle('hidden', !signedIn));
}

function renderProductPage() {
  const hash = window.location.hash.slice(1);
  const page = PRODUCT_PAGES.has(hash) ? hash : 'product';
  for (const panel of $$('[data-product-panel]')) panel.hidden = panel.dataset.productPanel !== page;
  for (const link of $$('[data-product-nav]')) {
    if (link.dataset.productNav === page) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  if (page === 'dashboard' && getApiToken() && state.me?.user?.id) {
    showDashboard();
  } else {
    $('#landing').classList.remove('hidden');
    $('#dashboard').classList.add('hidden');
    updateLandingSessionState();
  }
}

async function loadDesktopReleaseInfo() {
  const list = $('#product-downloads');
  const note = $('#product-download-note');
  const releaseStatus = $('#release-news-status');
  let releases = [];
  const localBuilds = fetch('./downloads/builds.json', { signal: AbortSignal.timeout(8000) })
    .then(response => response.ok ? response.json() : []).catch(() => []);
  try {
    const result = await fetch(`https://api.github.com/repos/${RELEASE_REPO}/releases?per_page=30`, { signal: AbortSignal.timeout(8000) });
    if (!result.ok) throw new Error('GitHub Releases is unavailable.');
    releases = (await result.json()).filter(release => !release.draft && !release.prerelease && /^v?\d+\.\d+\.\d+$/.test(release.tag_name));
    releaseStatus.textContent = releases.length ? '' : 'No release notes have been published yet.';
    for (const release of releases.slice(0, 5)) {
      const article = document.createElement('article');
      const heading = document.createElement('h2');
      const body = document.createElement('p');
      heading.textContent = release.name || release.tag_name;
      body.textContent = release.body?.trim().slice(0, 2400) || 'See GitHub Releases for package details.';
      article.append(heading, body);
      $('#release-news').append(article);
    }
  } catch { releaseStatus.textContent = 'GitHub Releases could not be reached.'; }
  const published = await localBuilds;
  const localBuild = Array.isArray(published) && published.find(build => [INSTALLER_NAME, PORTABLE_NAME].includes(build?.file));
  if (localBuild?.version && !releases.some(release => release.tag_name.replace(/^v/, '') === localBuild.version)) {
    const article = document.createElement('article');
    const heading = document.createElement('h2');
    heading.textContent = `Windows app ${localBuild.version}`;
    const notes = document.createElement('ul');
    for (const line of localBuild.notes || []) {
      const item = document.createElement('li');
      item.textContent = line;
      notes.append(item);
    }
    article.append(heading, notes);
    $('#release-news').prepend(article);
    releaseStatus.textContent = '';
  }
  const installer = releases.flatMap(release => release.assets || []).find(asset =>
    asset.name === INSTALLER_NAME && asset.browser_download_url?.startsWith(`https://github.com/${RELEASE_REPO}/releases/download/`) &&
    asset.browser_download_url.endsWith('/' + INSTALLER_NAME));
  if (installer) {
    list.insertAdjacentHTML('beforeend', downloadLink(installer.browser_download_url, 'Windows x64', 'Installer'));
    note.textContent = 'Run the MSI on Windows. Setup checks for .NET 8 Desktop Runtime and Microsoft Edge WebView2.';
    return;
  }
  try {
    for (const build of published) {
      if (build === 'x64' || build?.file === PORTABLE_NAME) list.insertAdjacentHTML('beforeend', downloadLink(`./downloads/${PORTABLE_NAME}`, 'Windows x64', 'Portable ZIP'));
      if (build === 'arm64') list.insertAdjacentHTML('beforeend', downloadLink('./downloads/AccidentallySmartConsumer-win-arm64.zip', 'Windows ARM64', 'Portable ZIP'));
      if (build?.file === INSTALLER_NAME) list.insertAdjacentHTML('afterbegin', downloadLink(`./downloads/${INSTALLER_NAME}`, 'Windows x64', 'Installer'));
    }
    if (!list.children.length) throw new Error('No downloads are listed.');
    note.textContent = 'For the portable ZIP, extract it and open AccidentallySmartConsumer.exe. Install .NET 8 Desktop Runtime (x64) and Microsoft Edge WebView2 if they are missing. Minecraft servers also require Java.';
  } catch {
    note.textContent = 'The Windows download is currently unavailable. The web dashboard is available from the Dashboard tab.';
  }
}

function downloadLink(url, label, format) {
  return `<a href="${escapeHtml(url)}" download><span class="product-feature-icon ai-icon" aria-hidden="true">↓</span><span><b>${label}</b><small>${format}</small></span><span aria-hidden="true">↓</span></a>`;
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

function showDashboard() {
  $('#landing').classList.add('hidden');
  $('#dashboard').classList.remove('hidden');
}

function guildAvatarMarkup(guild, className = 'guild-avatar') {
  const icon = guildIconUrl(guild);
  const fallback = escapeHtml((guild.name || '?').slice(0, 1).toUpperCase());
  return `<span class="${className}">${icon ? `<img src="${icon}" alt="" loading="lazy">` : fallback}</span>`;
}

function setView(view, { skipGuildLoad = false } = {}) {
  if (OWNER_VIEWS.has(view) && !state.platform?.isDesktopOwner) { showToast('This view requires the owner account.'); return; }
  if (view === 'moderation' && !state.guilds.some(guild => guild.moderationReady)) return;
  if (!document.getElementById(`view-${view}`)) return;
  if (state.view === 'developer' && view !== 'developer' && hasDirtyDeveloperTabs() && !window.confirm('You have unsaved files open in Developer Studio. Leave and keep their unsaved buffers in memory until this page is closed?')) return;
  state.view = view;
  try { localStorage.setItem('ass_last_view', view); } catch { /* Storage can be disabled. */ }
  $$('.dash-view').forEach((element) => element.classList.add('hidden'));
  $(`#view-${view}`)?.classList.remove('hidden');
  const area = { analytics: 'account', settings: 'account', favorites: 'ai', 'ai-tasks': 'ai', servers: 'community', moderation: 'community', events: 'community', notifications: 'overview', games: 'minecraft' };
  $$('.side-link').forEach(button => {
    const active = button.dataset.view === view || button.dataset.view === area[view];
    button.classList.toggle('active', active);
    if (active) button.setAttribute('aria-current', 'page'); else button.removeAttribute('aria-current');
  });
  $$('.area-links [data-open-view]').forEach(button => {
    if (button.dataset.openView === view) button.setAttribute('aria-current', 'page'); else button.removeAttribute('aria-current');
  });
  const names = { overview: 'Home', analytics: 'Usage', ai: 'AI', 'ai-tasks': 'AI / Background tasks', community: 'Discord / Messages', servers: 'Discord / Servers', events: 'Discord / Events', studio: 'Creative Studio', automation: 'Automation', notifications: 'Home / Notifications', favorites: 'AI / Saved items', minecraft: 'Minecraft', games: 'Host servers', account: 'Account', moderation: 'Discord / Moderation', projects: 'Files & Projects', developer: 'Developer Studio', desktop: 'Desktop Link', system: 'System Control Center', settings: 'Devices & preferences' };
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
  $$('[data-moderation-tab]').forEach(tab => { tab.hidden = !available.some(guild => guild.moderationReady); });
  $('#guild-total-label').textContent = `${state.me.totalGuilds} found`;

  if (!available.length) {
    grid.innerHTML = '<div class="loading-block">No Discord servers were returned for this account.</div>';
    accountList.innerHTML = '<div class="muted-empty">No connected communities yet.</div>';
    return;
  }

  grid.innerHTML = available.map((guild) => {
    const status = guild.moderationReady ? 'Moderation ready' : guild.canModerate ? 'A.S.S. bot not detected' : 'Member access';
    const tag = guild.moderationReady ? 'button' : 'div';
    const openAttrs = guild.moderationReady ? `data-select-guild="${escapeHtml(guild.id)}" type="button"` : '';
    const arrow = guild.moderationReady ? '<span class="guild-open">↗</span>' : '';
    return `<${tag} class="guild-card" ${openAttrs}>${guildAvatarMarkup(guild)}<span class="guild-card-copy"><b>${escapeHtml(guild.name)}</b><small>${escapeHtml(status)}</small></span>${arrow}</${tag}>`;
  }).join('');

  accountList.innerHTML = available.slice(0, 24).map((guild) => `<div class="account-guild-row">${guildAvatarMarkup(guild)}<span><b>${escapeHtml(guild.name)}</b><small>${guild.canAdmin ? 'Administrator access' : guild.canModerate ? 'Moderator access' : 'Member'}</small></span></div>`).join('');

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
  const balance = formatMoney(state.me.summary.balance);
  const avatar = avatarUrl(user);
  $('#top-avatar').src = avatar;
  $('#top-avatar').alt = `${displayName} avatar`;
  $('#top-username').textContent = displayName;
  $('#profile-avatar').src = avatar;
  $('#profile-avatar').alt = `${displayName} avatar`;
  $('#profile-name').textContent = displayName;
  $('#profile-handle').textContent = `@${user.username || 'discord-user'}`;
  $('#profile-id').textContent = user.id;
  $('#profile-balance').textContent = balance;
  $('#profile-warnings').textContent = formatNumber(state.me.summary.warningCount);
  $('#metric-balance').textContent = balance;
  $('#metric-servers').textContent = formatNumber(state.me.totalGuilds);
  $('#metric-warnings').textContent = formatNumber(state.me.summary.warningCount);
  $('#welcome-line').textContent = `Welcome back, ${displayName}. Here’s what’s happening across your A.S.S. workspace.`;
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
  const items = groups.flatMap(([key, type, targetView]) => (state.workspace?.[key] || []).filter((item) => item.favorite).map((item) => ({ ...item, key, type, targetView })));
  items.push(...state.chats.filter(chat => chat.favorite).map(chat => ({ ...chat, key: 'chats', type: 'Chat' })));
  items.sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
  host.innerHTML = items.length ? items.map((item) => `<article class="stack-item"><div><b>${escapeHtml(item.title)}</b><small>${escapeHtml(item.type)} · ${escapeHtml(item.description || item.body || item.status || 'Saved item')}</small></div><span class="workflow-actions"><button class="button button-secondary button-small" type="button" ${item.key === 'chats' ? 'data-open-chat="' + escapeHtml(item.id) + '"' : 'data-open-favorite="' + escapeHtml(item.targetView) + '"'}>Open</button><button class="favorite-toggle is-favorite" type="button" data-favorite-kind="${escapeHtml(item.key)}" data-favorite-id="${escapeHtml(item.id)}" aria-label="Remove from favorites">★</button></span></article>`).join('') : '<div class="muted-empty">Star a chat, task, project, note or workflow to save it here.</div>';
}

function renderNotifications() {
  renderHome();
  const list = $('#notification-list');
  const notifications = state.notifications || state.workspace?.notifications || [];
  const unread = notifications.filter((item) => !item.readAt).length;
  const navCount = $('#notification-nav-count');
  if (navCount) { navCount.textContent = String(unread); navCount.classList.toggle('hidden', unread === 0); }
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
    }).join('') : '<section class="panel"><h2>No Minecraft hosts connected yet</h2><p>Open the Windows app, sign in with this Discord account, and create a server. Your PC will appear here.</p><a class="button button-secondary" href="#download">Download the Windows app</a></section>';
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
    state.globalSearchResults = result.results || [];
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

function activeConversation() {
  return state.activeChat || null;
}

function chatFileForId(id) {
  return state.activeChat?.files?.find((file) => file.id === id) || null;
}

function renderAiWorkspace() {
  renderChatApp();
}

function formatCommunityPresence(timestamp) {
  const elapsed = Math.max(0, Date.now() - Number(timestamp || 0));
  if (elapsed < 90_000) return 'Active now';
  if (elapsed < 60 * 60_000) return `Active ${Math.floor(elapsed / 60_000)}m ago`;
  if (elapsed < 24 * 60 * 60_000) return `Active ${Math.floor(elapsed / (60 * 60_000))}h ago`;
  return `Active ${Math.floor(elapsed / (24 * 60 * 60_000))}d ago`;
}

function communityAvatarMarkup(user, className = '') {
  const initial = escapeHtml(String(user?.displayName || user?.username || '?').slice(0, 1).toUpperCase());
  if (!user?.id) return `<span class="community-avatar ${className}">${initial}</span>`;
  const image = avatarUrl({ id: user.id, avatar: user.avatar || '' }, 96);
  return `<span class="community-avatar ${className}"><img src="${escapeHtml(image)}" alt="" loading="lazy">${initial}</span>`;
}

function renderCommunityChat() {
  renderHome();
  const memberList = $('#community-member-list');
  const dmList = $('#community-dm-list');
  const feed = $('#community-thread-messages');
  if (!memberList || !dmList || !feed) return;
  const activeUserId = state.communityActiveType === 'dm' ? state.communityActiveUserId : '';
  const query = String($('#community-member-search')?.value || '').trim().toLowerCase();
  const members = (state.communityMembers || []).filter((member) => `${member.displayName || ''} ${member.username || ''}`.toLowerCase().includes(query));
  const dmScrollTop = dmList.scrollTop;
  const memberScrollTop = memberList.scrollTop;
  $('#community-member-count').textContent = `${state.communityMembers.length} member${state.communityMembers.length === 1 ? '' : 's'}`;
  $('#community-active-count').textContent = String(state.communityMembers.length);
  $('#community-dm-count').textContent = String(state.communityConversations.length);
  const unreadTotal = state.communityConversations.reduce((total, conversation) => total + Math.max(0, Number(conversation.unreadCount) || 0), Number(state.roomUnreadCount || 0));
  const navUnread = $('#community-nav-count');
  if (navUnread) { navUnread.textContent = unreadTotal > 99 ? '99+' : String(unreadTotal); navUnread.classList.toggle('hidden', unreadTotal === 0); }
  dmList.innerHTML = state.communityConversations.length ? state.communityConversations.map((conversation) => {
    const user = conversation.user || {};
    const selected = state.communityActiveType === 'dm' && user.id === activeUserId;
    const last = String(conversation.lastMessage?.content || 'Start a conversation').replace(/\s+/g, ' ').slice(0, 54);
    const unread = Math.max(0, Number(conversation.unreadCount) || 0);
    return `<button class="community-contact ${selected ? 'is-active' : ''}" type="button" data-community-dm="${escapeHtml(user.id)}" aria-current="${selected ? 'true' : 'false'}">${communityAvatarMarkup(user)}<span class="community-contact-copy"><b>${escapeHtml(user.displayName || user.username || 'Discord member')}</b><small>${escapeHtml(last)}</small></span>${unread ? `<span class="community-unread-pill">${unread > 99 ? '99+' : unread}</span>` : ''}</button>`;
  }).join('') : '<div class="community-empty-small">Your private chats will appear here.</div>';
  dmList.scrollTop = dmScrollTop;
  memberList.innerHTML = members.length ? members.map((user) => {
    const selected = state.communityActiveType === 'dm' && user.id === activeUserId;
    return `<button class="community-contact community-member-contact ${selected ? 'is-active' : ''}" type="button" data-community-dm="${escapeHtml(user.id)}" aria-current="${selected ? 'true' : 'false'}">${communityAvatarMarkup(user)}<span class="community-contact-copy"><b>${escapeHtml(user.displayName || user.username || 'Discord member')}</b><small>${escapeHtml(formatCommunityPresence(user.lastSeenAt))}</small></span><span class="community-contact-add" aria-hidden="true">＋</span></button>`;
  }).join('') : `<div class="community-empty-small">${query ? 'No matching members.' : 'No other members have opened Community Chat yet.'}</div>`;
  memberList.scrollTop = memberScrollTop;

  const isRoom = state.communityActiveType !== 'dm';
  const user = state.communityActiveUser || state.communityMembers.find((item) => item.id === activeUserId) || state.communityConversations.find((item) => item.user?.id === activeUserId)?.user || { id: activeUserId, displayName: 'Discord member' };
  $('[data-community-room]')?.classList.toggle('is-active', isRoom);
  $('#community-thread-avatar').innerHTML = isRoom ? '#' : communityAvatarMarkup(user);
  $('#community-thread-avatar').classList.toggle('is-user-avatar', !isRoom);
  $('#community-thread-kicker').textContent = isRoom ? 'SHARED CHANNEL' : 'PRIVATE CONVERSATION';
  $('#community-thread-title').textContent = isRoom ? 'Global room' : (user.displayName || user.username || 'Discord member');
  $('#community-thread-subtitle').textContent = isRoom ? 'Visible to all signed-in A.S.S. members' : 'Access is scoped to these two Discord accounts';
  $('#community-composer-hint').textContent = isRoom ? 'Messages are visible to signed-in A.S.S. members.' : 'Private between the two Discord accounts in this chat.';
  $('#community-chat-input').placeholder = isRoom ? 'Message the community…' : `Message ${user.displayName || 'this member'}…`;
  $('#community-chat-input').maxLength = isRoom ? 1000 : 2000;
  $('#community-send').disabled = state.communitySending;
  const wasAtBottom = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 100;
  const messages = isRoom ? state.communityRoomMessages : state.communityMessages;
  if (!messages.length) {
    feed.innerHTML = `<div class="community-empty-state"><span>${isRoom ? '◎' : '✦'}</span><h3>${isRoom ? 'Welcome to the room' : `Start a private chat with ${escapeHtml(user.displayName || 'this member')}`}</h3><p>${isRoom ? 'Start a conversation with the A.S.S. community.' : 'This conversation is only visible to the two Discord accounts.'}</p></div>`;
  } else {
    feed.innerHTML = messages.map((message) => {
      const author = message.author || {};
      const mine = author.id === String(state.me?.user?.id || '');
      const timestamp = Number(message.createdAt) ? new Date(message.createdAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
      return `<article class="community-message-row ${mine ? 'is-mine' : ''}">${communityAvatarMarkup(author)}<div class="community-message-bubble"><div class="community-message-meta"><b>${escapeHtml(mine ? 'You' : author.displayName || author.username || 'Discord member')}</b><time>${escapeHtml(timestamp)}</time></div><p>${escapeHtml(message.content)}</p></div></article>`;
    }).join('');
  }
  if (wasAtBottom) feed.scrollTop = feed.scrollHeight;
}

async function loadCommunityChat(quiet = false) {
  if (!getApiToken()) return;
  if (state.communityLoading) return state.communityLoading;
  state.communityLoading = (async () => {
    const data = await api('/api/community/chat', { signal: AbortSignal.timeout(10000) });
    state.communityMembers = Array.isArray(data.members) ? data.members : [];
    state.communityConversations = Array.isArray(data.conversations) ? data.conversations : [];
    state.communityRoomMessages = Array.isArray(data.roomMessages) ? data.roomMessages : [];
    state.roomUnreadCount = Number(data.roomUnreadCount || 0);
    const previousEvents = JSON.stringify(state.communityEvents);
    state.communityEvents = Array.isArray(data.events) ? data.events : [];
    if (previousEvents !== JSON.stringify(state.communityEvents)) renderEvents();
    if (state.view === 'community' && state.communityActiveType === 'dm' && state.communityActiveUserId) {
      const activeId = state.communityActiveUserId;
      const thread = await api(`/api/community/dms/${encodeURIComponent(activeId)}`);
      if (state.communityActiveType === 'dm' && state.communityActiveUserId === activeId) {
        state.communityActiveUser = thread.user;
        state.communityMessages = Array.isArray(thread.messages) ? thread.messages : [];
        state.communityConversations = state.communityConversations.map((conversation) => conversation.user?.id === activeId ? { ...conversation, unreadCount: 0 } : conversation);
      }
    }
    if (state.view === 'community' && state.communityActiveType === 'room' && state.roomUnreadCount && !document.hidden) {
      const last = state.communityRoomMessages.at(-1);
      if (last) {
        const read = await api('/api/community/room/read', { method: 'POST', body: JSON.stringify({ messageId: last.id }) });
        state.roomUnreadCount = read.roomUnreadCount;
      }
    }
    state.communityLoaded = true;
    state.communityError = false;
    renderCommunityChat();
  })();
  try { await state.communityLoading; }
  catch (error) {
    state.communityError = true;
    renderHome();
    if (!quiet) showFormMessage('#community-message', error.message, true);
    throw error;
  }
  finally {
    state.communityPollAt = Date.now();
    state.communityLoading = null;
  }
}

async function openCommunityDm(userId) {
  if (!/^\d{17,20}$/.test(String(userId || ''))) return;
  state.communityActiveType = 'dm';
  state.communityActiveUserId = String(userId);
  state.communityMessages = [];
  state.communityActiveUser = state.communityMembers.find((member) => member.id === state.communityActiveUserId) || state.communityConversations.find((item) => item.user?.id === state.communityActiveUserId)?.user || null;
  renderCommunityChat();
  try {
    const result = await api(`/api/community/dms/${encodeURIComponent(state.communityActiveUserId)}`);
    if (state.communityActiveType !== 'dm' || state.communityActiveUserId !== String(userId)) return;
    state.communityActiveUser = result.user;
    state.communityMessages = Array.isArray(result.messages) ? result.messages : [];
    state.communityConversations = state.communityConversations.map((conversation) => conversation.user?.id === String(userId) ? { ...conversation, unreadCount: 0 } : conversation);
    renderCommunityChat();
    $('#community-chat-input')?.focus();
  } catch (error) { showFormMessage('#community-message', error.message, true); }
}

async function sendCommunityMessage(event) {
  event.preventDefault();
  const input = $('#community-chat-input');
  const content = String(input?.value || '').trim();
  if (!content || state.communitySending) return;
  const isRoom = state.communityActiveType !== 'dm';
  const target = isRoom ? '/api/community/room/messages' : `/api/community/dms/${encodeURIComponent(state.communityActiveUserId)}`;
  state.communitySending = true;
  renderCommunityChat();
  try {
    await api(target, { method: 'POST', body: JSON.stringify({ content }) });
    input.value = '';
    input.style.height = 'auto';
    await loadCommunityChat(true);
    showFormMessage('#community-message', 'Message sent.', false);
  } catch (error) { showFormMessage('#community-message', error.message, true); }
  finally { state.communitySending = false; renderCommunityChat(); }
}

function renderChatApp() {
  const chat = state.activeChat;
  const favorite = $('#save-chat');
  favorite.disabled = !chat;
  favorite.textContent = chat?.favorite ? '★ Saved' : '☆ Save chat';
  favorite.setAttribute('aria-pressed', String(Boolean(chat?.favorite)));
  if (state.view === 'ai') renderAgentTasks();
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
  const linkedProject = chat?.projectId ? (state.workspace?.projects || []).find((project) => project.id === chat.projectId) : null;
  $('#chat-subtitle').textContent = chat ? `${chat.files?.length || 0} files · ${linkedProject ? `Project memory: ${linkedProject.title}` : 'Private chat workspace'}` : 'Create a chat to get started';
  const projectSelect = $('#chat-project-context');
  if (projectSelect) {
    const selectedProjectId = chat?.projectId || '';
    projectSelect.innerHTML = '<option value="">No project linked</option>' + (state.workspace?.projects || []).map((project) => `<option value="${escapeHtml(project.id)}">${escapeHtml(project.title)}</option>`).join('');
    projectSelect.value = selectedProjectId;
    projectSelect.disabled = !chat || state.chatSending;
  }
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
  renderHomeStatus();
  if (state.view === 'ai-tasks') renderAgentTasks();
}

async function loadChatSummaries() {
  const { chats } = await api('/api/chats');
  state.chats = chats || [];
  state.chatSummariesLoaded = true;
  renderHome();
  renderProjectChats();
  if (state.view === 'favorites') renderFavorites();
}

async function loadChats() {
  if (!getApiToken()) return;
  if (state.chatsLoading) return state.chatsLoading;
  state.chatsLoading = (async () => {
    await loadChatSummaries();
    if (!state.chats.length) {
      const created = await api('/api/chats', { method: 'POST', body: JSON.stringify({ title: 'New chat' }) });
      state.chats = [{ id: created.chat.id, title: created.chat.title, createdAt: created.chat.createdAt, updatedAt: created.chat.updatedAt, messageCount: 0, fileCount: 0, revision: 0 }];
      state.activeChat = created.chat;
    } else {
      const keepId = state.activeChat?.id || state.activeChatId;
      const selected = state.chats.find((item) => item.id === keepId) || state.chats[0];
      if (state.activeChat?.id !== selected.id) await openChat(selected.id, true);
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
    return chat;
  } catch (error) { showToast(error.message); }
}

function updateChatSummary(chat) {
  const index = state.chats.findIndex((item) => item.id === chat.id);
  const summary = { id: chat.id, title: chat.title, projectId: chat.projectId || '', favorite: Boolean(chat.favorite), createdAt: chat.createdAt, updatedAt: chat.updatedAt, messageCount: chat.messages?.length || 0, fileCount: chat.files?.length || 0, fileNames: chat.files?.map(file => file.name) || [], revision: chat.revision || 0 };
  if (index >= 0) state.chats[index] = summary; else state.chats.unshift(summary);
  state.chats.sort((a, b) => b.updatedAt - a.updatedAt);
  renderProjectChats();
}

async function setChatFavorite(id, favorite) {
  const { chat } = await api(`/api/chats/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ favorite }) });
  if (state.activeChat?.id === id) state.activeChat = chat;
  updateChatSummary(chat);
  renderFavorites();
  renderChatApp();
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
  if (!state.platform) {
    try { state.platform = await api('/api/platform/status'); }
    catch (error) { renderDesktopStatus(error.message); renderSystemControlCenter(error.message); return; }
  }
  if (!state.platform?.isDesktopOwner) {
    state.desktopStatus = null;
    state.desktopJobs = [];
    state.agentStatus = null;
    state.hardwareHistory = null;
    renderHardwareHistory(null);
    renderDesktopStatus();
    renderSystemControlCenter();
    return;
  }
  if (!state.platform.desktopOnline) {
    state.desktopStatus = null;
    state.desktopJobs = [];
    if (state.view === 'system') await refreshHardwareHistory().catch(() => {});
    renderDesktopStatus();
    renderJobs();
    renderSystemControlCenter();
    return;
  }
  try {
    const [status, jobs, agents] = await Promise.all([
      api('/api/desktop/status'), api('/api/desktop/jobs'), api('/api/desktop/agents'),
    ]);
    state.desktopStatus = status;
    state.desktopJobs = jobs.jobs || [];
    state.agentStatus = agents;
    if (state.view === 'system') await refreshHardwareHistory().catch(() => {});
    renderDesktopStatus();
    renderJobs();
    renderSystemControlCenter();
  } catch (error) {
    state.desktopStatus = null;
    state.desktopJobs = [];
    state.agentStatus = null;
    renderDesktopStatus(error.message);
    renderJobs(error.message);
    renderSystemControlCenter(error.message);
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

function renderDeveloperStudio() {
  const owner = Boolean(state.platform?.isDesktopOwner);
  const warning = $('#developer-owner-warning');
  const workspace = $('#developer-workspace');
  if (warning) warning.classList.toggle('hidden', owner);
  if (workspace) workspace.classList.toggle('hidden', !owner);
  const list = $('#developer-file-list');
  $('#developer-audit-panel')?.classList.toggle('hidden', !owner);
  $('#developer-sync-issues-panel')?.classList.toggle('hidden', !owner);
  $('#developer-backups-panel')?.classList.toggle('hidden', !owner);
  renderProjectBackups();
  if (!owner) {
    if (list) list.innerHTML = '<div class="muted-empty">Only the configured desktop owner can browse or edit the host project.</div>';
    return;
  }
  if ($('#developer-current-path')) $('#developer-current-path').textContent = '/' + (state.developerPath || '');
  if ($('#developer-up')) $('#developer-up').disabled = !state.developerPath;
  renderDeveloperTabs();
  if (list) {
    list.innerHTML = (state.developerEntries || []).map(entry => {
      const label = escapeHtml(entry.name);
      const size = entry.isDirectory ? '' : `<small class="developer-file-size">${formatBytes(entry.size || 0)}</small>`;
      const icon = entry.isDirectory ? '▸' : (entry.editable ? '⌘' : '·');
      const disabled = !entry.isDirectory && !entry.editable ? 'disabled title="This file type is not available in the text editor"' : '';
      const current = !entry.isDirectory && entry.path === state.developerFile;
      return `<div class="developer-file-row ${entry.isDirectory ? 'directory' : ''}" data-developer-path="${escapeHtml(entry.path)}"><button type="button" class="developer-file-open" data-developer-open="${escapeHtml(entry.path)}" data-developer-directory="${entry.isDirectory ? '1' : '0'}" ${current ? 'aria-current="true"' : ''} ${disabled}><span class="developer-file-icon">${icon}</span><span class="developer-file-name">${label}</span>${size}</button><div class="developer-file-actions"><button type="button" class="developer-file-action" data-developer-rename="${escapeHtml(entry.path)}" aria-label="Rename ${label}" title="Rename">✎</button><button type="button" class="developer-file-action is-danger" data-developer-delete="${escapeHtml(entry.path)}" aria-label="Delete ${label}" title="Delete">×</button></div></div>`;
    }).join('') || '<div class="muted-empty">This folder is empty.</div>';
    applyDeveloperFileFilter();
  }
  if ($('#developer-file-title')) $('#developer-file-title').textContent = state.developerFile ? state.developerFile.split('/').pop() : 'Select a text file';
  if ($('#developer-file-meta')) $('#developer-file-meta').textContent = state.developerFile ? `${state.developerFile} · revision ${state.developerRevision.slice(0, 12)} · saves create a recoverable backup` : 'Unsaved buffers recover locally in this browser. Host saves create backups and reject conflicting revisions.';
  const editor = $('#developer-editor-content');
  if (editor) { editor.disabled = !state.developerFile || !owner; if (editor.value !== state.developerContent) editor.value = state.developerContent; }
  const save = $('#developer-save');
  if (save) save.disabled = !owner || !state.developerFile || !state.developerDirty;
  const dirtyCount = state.developerTabs.filter(tab => tab.dirty).length;
  const saveAll = $('#developer-save-all');
  if (saveAll) {
    saveAll.disabled = !owner || dirtyCount === 0 || state.developerSaveAllInFlight;
    saveAll.textContent = state.developerSaveAllInFlight ? 'Saving all…' : (dirtyCount ? `Save all (${dirtyCount})` : 'Save all');
  }
  const reload = $('#developer-reload-file');
  if (reload) reload.disabled = !owner || !state.developerFile;
  const review = $('#developer-review-diff');
  if (review) { review.disabled = !owner || !state.developerFile || !state.developerDirty; review.textContent = state.developerDiffVisible ? 'Refresh diff' : 'Review diff'; }
  const diffPanel = $('#developer-diff-panel');
  if (diffPanel) diffPanel.classList.toggle('hidden', !state.developerDiffVisible);
  if ($('#developer-editor-state')) $('#developer-editor-state').textContent = state.developerFile ? (state.developerDirty ? 'UNSAVED CHANGES' : 'SAVED · REVISION PROTECTED') : 'No file open';
  if ($('#developer-diagnostic-status')) $('#developer-diagnostic-status').textContent = state.developerDiagnosticStatus;
  if ($('#developer-diagnostic-output')) $('#developer-diagnostic-output').textContent = state.developerDiagnosticOutput || 'Diagnostic output will appear here.';
}

function getActiveDeveloperTab() {
  return state.developerTabs.find(tab => tab.path === state.activeDeveloperTab) || null;
}

function hasDirtyDeveloperTabs() {
  return state.developerTabs.some(tab => tab.dirty);
}

let developerDraftDatabasePromise = null;
const pendingDeveloperDraftWrites = new Map();
function openDeveloperDraftDatabase() {
  if (!window.indexedDB) return Promise.reject(new Error('This browser does not support local draft recovery.'));
  if (!developerDraftDatabasePromise) {
    developerDraftDatabasePromise = new Promise((resolve, reject) => {
      const request = window.indexedDB.open('accidentally-smart-developer-drafts', 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains('drafts')) request.result.createObjectStore('drafts', { keyPath: 'id' });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Could not open local draft storage.'));
      request.onblocked = () => reject(new Error('Local draft storage is busy in another browser tab.'));
    }).catch(error => { developerDraftDatabasePromise = null; throw error; });
  }
  return developerDraftDatabasePromise;
}

function developerDraftId(userId, filePath) { return `${userId}:${filePath}`; }

async function writeDeveloperDraft(userId, tab) {
  const database = await openDeveloperDraftDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction('drafts', 'readwrite');
    transaction.objectStore('drafts').put({
      id: developerDraftId(userId, tab.path),
      userId,
      path: tab.path,
      content: tab.content,
      savedContent: tab.savedContent,
      revision: tab.revision,
      updatedAt: Date.now(),
    });
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error('Could not save the local editor draft.'));
    transaction.onabort = () => reject(transaction.error || new Error('Local editor draft save was interrupted.'));
  });
}

async function readDeveloperDrafts(userId) {
  const database = await openDeveloperDraftDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction('drafts', 'readonly');
    const request = transaction.objectStore('drafts').getAll();
    let records = [];
    request.onsuccess = () => { records = (request.result || []).filter(record => record.userId === userId); };
    transaction.oncomplete = () => resolve(records);
    transaction.onerror = () => reject(transaction.error || new Error('Could not read local editor drafts.'));
  });
}

async function removeDeveloperDraft(userId, filePath) {
  const database = await openDeveloperDraftDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction('drafts', 'readwrite');
    transaction.objectStore('drafts').delete(developerDraftId(userId, filePath));
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error('Could not remove the local editor draft.'));
  });
}

async function removeAllDeveloperDrafts(userId) {
  const database = await openDeveloperDraftDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction('drafts', 'readwrite');
    const store = transaction.objectStore('drafts');
    const request = store.getAll();
    request.onsuccess = () => (request.result || []).filter(record => record.userId === userId).forEach(record => store.delete(record.id));
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error('Could not clear local editor drafts.'));
  });
}

async function removeDeveloperDraftsExcept(userId) {
  const database = await openDeveloperDraftDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction('drafts', 'readwrite');
    const store = transaction.objectStore('drafts');
    const request = store.getAll();
    request.onsuccess = () => (request.result || []).filter(record => record.userId !== userId).forEach(record => store.delete(record.id));
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error('Could not clear drafts from other browser accounts.'));
  });
}

function cancelDeveloperDraftWrites(userId, filePath = '') {
  const prefix = `${userId}:`;
  const target = filePath ? developerDraftId(userId, filePath) : prefix;
  for (const [key, timer] of pendingDeveloperDraftWrites) {
    if (key === target || (!filePath && key.startsWith(prefix))) {
      window.clearTimeout(timer);
      pendingDeveloperDraftWrites.delete(key);
    }
  }
}

function queueDeveloperDraftWrite(tab) {
  const userId = String(state.me?.user?.id || '');
  if (!userId || !tab?.path) return;
  const id = developerDraftId(userId, tab.path);
  const previousTimer = pendingDeveloperDraftWrites.get(id);
  if (previousTimer) window.clearTimeout(previousTimer);
  if (!tab.dirty) {
    pendingDeveloperDraftWrites.delete(id);
    removeDeveloperDraft(userId, tab.path).catch(() => {});
    return;
  }
  const snapshot = { path: tab.path, content: tab.content, savedContent: tab.savedContent, revision: tab.revision };
  const timer = window.setTimeout(() => {
    pendingDeveloperDraftWrites.delete(id);
    if (String(state.me?.user?.id || '') !== userId) return;
    writeDeveloperDraft(userId, snapshot).catch(error => {
      if (state.developerDraftWarningShown) return;
      state.developerDraftWarningShown = true;
      showToast(`Local draft recovery could not save changes: ${error.message}`);
    });
  }, 350);
  pendingDeveloperDraftWrites.set(id, timer);
}

function persistDeveloperDraftsBeforeClose() {
  const userId = String(state.me?.user?.id || '');
  if (!userId) return;
  for (const tab of state.developerTabs) {
    if (!tab.dirty) continue;
    cancelDeveloperDraftWrites(userId, tab.path);
    writeDeveloperDraft(userId, { path: tab.path, content: tab.content, savedContent: tab.savedContent, revision: tab.revision }).catch(() => {});
  }
}

async function restoreDeveloperDrafts() {
  const userId = String(state.me?.user?.id || '');
  if (!userId || !state.platform?.isDesktopOwner || state.developerDraftRestoreUserId === userId) return;
  state.developerDraftRestoreUserId = userId;
  try {
    const records = (await readDeveloperDrafts(userId))
      .filter(record => typeof record.path === 'string' && typeof record.content === 'string' && typeof record.savedContent === 'string' && record.content !== record.savedContent)
      .sort((left, right) => Number(right.updatedAt || 0) - Number(left.updatedAt || 0));
    if (String(state.me?.user?.id || '') !== userId || !state.platform?.isDesktopOwner || !getApiToken() || state.developerDraftRestoreUserId !== userId) return;
    let restored = 0;
    let restoredActivePath = '';
    for (const record of records) {
      if (restored >= 15) break;
      const contentSize = new TextEncoder().encode(record.content).length;
      const savedSize = new TextEncoder().encode(record.savedContent).length;
      if (contentSize > 1024 * 1024 || savedSize > 1024 * 1024 || record.path.split('/').some(part => !part || part === '.' || part === '..')) continue;
      const existingTab = state.developerTabs.find(tab => tab.path === record.path);
      if (existingTab) {
        if (existingTab.dirty) continue;
        existingTab.content = record.content;
        existingTab.savedContent = record.savedContent;
        existingTab.revision = String(record.revision || '');
        existingTab.dirty = true;
        if (state.activeDeveloperTab === existingTab.path) restoredActivePath = existingTab.path;
      } else {
        state.developerTabs.push({ path: record.path, content: record.content, savedContent: record.savedContent, revision: String(record.revision || ''), dirty: true });
      }
      restored++;
    }
    if (!restored) return;
    if (restoredActivePath) activateDeveloperTab(restoredActivePath);
    else if (!state.activeDeveloperTab) activateDeveloperTab(state.developerTabs[0].path);
    else renderDeveloperStudio();
    showToast(`Recovered ${restored} unsaved project file${restored === 1 ? '' : 's'} from this browser. Review each tab before saving.`, false);
  } catch (error) {
    if (state.developerDraftWarningShown) return;
    state.developerDraftWarningShown = true;
    showToast(`Local draft recovery is unavailable: ${error.message}`);
  }
}

function renderDeveloperTabs() {
  const host = $('#developer-editor-tabs');
  if (!host) return;
  host.innerHTML = state.developerTabs.length ? state.developerTabs.map(tab => `
    <div class="developer-tab ${tab.path === state.activeDeveloperTab ? 'is-active' : ''} ${tab.dirty ? 'is-dirty' : ''}" role="tab" aria-selected="${tab.path === state.activeDeveloperTab}" data-developer-tab="${escapeHtml(tab.path)}">
      <button type="button" class="developer-tab-open" data-developer-activate-tab="${escapeHtml(tab.path)}" title="${escapeHtml(tab.path)}"><span>${tab.dirty ? '●' : '⌘'}</span><code>${escapeHtml(tab.path.split('/').pop())}</code></button>
      <button type="button" class="developer-tab-close" data-developer-close-tab="${escapeHtml(tab.path)}" aria-label="Close ${escapeHtml(tab.path)}" ${tab.saving ? 'disabled title="Save is in progress"' : ''}>×</button>
    </div>`).join('') : '<div class="developer-tabs-empty">Open a project file to start editing</div>';
}

function activateDeveloperTab(filePath) {
  const tab = state.developerTabs.find(item => item.path === filePath);
  if (!tab) return;
  state.activeDeveloperTab = tab.path;
  state.developerFile = tab.path;
  state.developerContent = tab.content;
  state.developerSavedContent = tab.savedContent;
  state.developerRevision = tab.revision;
  state.developerDirty = tab.dirty;
  state.developerDiffVisible = false;
  renderDeveloperStudio();
}

function closeDeveloperTab(filePath) {
  const tab = state.developerTabs.find(item => item.path === filePath);
  if (!tab) return;
  if (tab.saving) { showToast('Wait for the current save to finish before closing this tab.'); return; }
  if (tab.dirty && !window.confirm(`Close ${tab.path.split('/').pop()} and discard its unsaved changes?`)) return;
  const userId = String(state.me?.user?.id || '');
  if (userId) { cancelDeveloperDraftWrites(userId, tab.path); removeDeveloperDraft(userId, tab.path).catch(() => {}); }
  const oldIndex = state.developerTabs.indexOf(tab);
  state.developerTabs.splice(oldIndex, 1);
  if (state.activeDeveloperTab !== filePath) { renderDeveloperStudio(); return; }
  const next = state.developerTabs[Math.min(oldIndex, state.developerTabs.length - 1)];
  if (next) activateDeveloperTab(next.path);
  else {
    state.activeDeveloperTab = '';
    state.developerFile = '';
    state.developerContent = '';
    state.developerSavedContent = '';
    state.developerRevision = '';
    state.developerDirty = false;
    state.developerDiffVisible = false;
    renderDeveloperStudio();
  }
}

function applyDeveloperFileFilter() {
  const list = $('#developer-file-list');
  if (!list) return;
  const query = ($('#developer-file-filter')?.value || '').trim().toLocaleLowerCase();
  const rows = $$('.developer-file-row', list);
  let visible = 0;
  for (const row of rows) {
    const match = !query || (row.dataset.developerPath || '').toLocaleLowerCase().includes(query);
    row.hidden = !match;
    if (match) visible++;
  }
  let empty = $('.developer-filter-empty', list);
  if (query && rows.length && !visible) {
    if (!empty) { empty = document.createElement('div'); empty.className = 'muted-empty developer-filter-empty'; list.append(empty); }
    empty.textContent = 'No files match this filter.';
  } else empty?.remove();
}

async function loadDeveloperFolder(folderPath = '') {
  if (!state.platform?.isDesktopOwner) return;
  const pathValue = String(folderPath || '').replace(/^\/+|\/+$/g, '');
  const result = await api(`/api/owner/project/files?path=${encodeURIComponent(pathValue)}`);
  state.developerPath = result.path || '';
  state.developerEntries = result.entries || [];
  renderDeveloperStudio();
}

async function createDeveloperEntry(kind) {
  if (!state.platform?.isDesktopOwner) return;
  const isFolder = kind === 'create-folder';
  const label = isFolder ? 'folder' : 'file';
  const name = window.prompt(`New project ${label} name${isFolder ? '' : ' (include extension, e.g. NewClass.cs)'}:`);
  if (name == null) return;
  const cleanName = name.trim();
  if (!cleanName) { showToast('Enter a name first.'); return; }
  if (!isFolder) {
    const allowed = /\.(txt|md|json|js|cjs|mjs|ts|tsx|jsx|html|css|cs|csproj|props|targets|xml|yml|yaml|toml|ini|bat|cmd|ps1|py|sql|sh)$/i;
    if (!allowed.test(cleanName)) { showToast('Use a supported editable text-file extension.'); return; }
  }
  const result = await api('/api/owner/project/entry', {
    method: 'POST',
    body: JSON.stringify({ action: kind, name: cleanName, parentPath: state.developerPath }),
  });
  await loadDeveloperFolder(state.developerPath);
  if (!isFolder && result.path) await openDeveloperFile(result.path);
  showToast(isFolder ? 'Project folder created.' : 'Project file created.', false);
}

function isDeveloperPathWithin(candidate, root) {
  return candidate === root || candidate.startsWith(`${root}/`);
}

async function renameDeveloperEntry(filePath) {
  if (!state.platform?.isDesktopOwner) return;
  const entry = state.developerEntries.find(item => item.path === filePath);
  if (!entry) return;
  const affectedTabs = state.developerTabs.filter(tab => isDeveloperPathWithin(tab.path, filePath));
  if (affectedTabs.some(tab => tab.saving)) { showToast('Wait for the current file save to finish before renaming this item.'); return; }
  const name = window.prompt(`Rename ${entry.isDirectory ? 'folder' : 'file'}:`, entry.name);
  if (name == null) return;
  const cleanName = name.trim();
  if (!cleanName) { showToast('Enter a name first.'); return; }
  if (cleanName === entry.name) return;
  const result = await api('/api/owner/project/entry', {
    method: 'POST',
    body: JSON.stringify({ action: 'rename', path: filePath, name: cleanName }),
  });
  const newPath = result.path;
  const userId = String(state.me?.user?.id || '');
  for (const tab of affectedTabs) {
    const oldTabPath = tab.path;
    cancelDeveloperDraftWrites(userId, oldTabPath);
    if (userId) removeDeveloperDraft(userId, oldTabPath).catch(() => {});
    tab.path = `${newPath}${oldTabPath.slice(filePath.length)}`;
    if (tab.dirty) queueDeveloperDraftWrite(tab);
  }
  if (state.activeDeveloperTab && isDeveloperPathWithin(state.activeDeveloperTab, filePath)) state.activeDeveloperTab = `${newPath}${state.activeDeveloperTab.slice(filePath.length)}`;
  if (state.developerPath && isDeveloperPathWithin(state.developerPath, filePath)) state.developerPath = `${newPath}${state.developerPath.slice(filePath.length)}`;
  try {
    const recent = getRecentDeveloperFiles().map(path => isDeveloperPathWithin(path, filePath) ? `${newPath}${path.slice(filePath.length)}` : path);
    localStorage.setItem('ass.developer.recentFiles', JSON.stringify([...new Set(recent)].slice(0, 30)));
  } catch { /* Recent-file convenience is optional. */ }
  if (state.activeDeveloperTab) activateDeveloperTab(state.activeDeveloperTab);
  else renderDeveloperStudio();
  await loadDeveloperFolder(state.developerPath).catch(error => showToast(`Item renamed, but the folder list could not refresh: ${error.message}`));
  showToast(result.message || 'Project item renamed.', false);
}

async function deleteDeveloperEntry(filePath) {
  if (!state.platform?.isDesktopOwner) return;
  const entry = state.developerEntries.find(item => item.path === filePath);
  if (!entry) return;
  const affectedTabs = state.developerTabs.filter(tab => isDeveloperPathWithin(tab.path, filePath));
  if (affectedTabs.some(tab => tab.saving)) { showToast('Wait for the current file save to finish before deleting this item.'); return; }
  if (affectedTabs.some(tab => tab.dirty)) { showToast('Save or close the unsaved files inside this item before deleting it.'); return; }
  const kind = entry.isDirectory ? 'folder and everything inside it' : 'file';
  if (!window.confirm(`Delete ${entry.name} and its ${kind}? A recoverable project backup will be created first.`)) return;
  const result = await api(`/api/owner/project/entry?path=${encodeURIComponent(filePath)}`, { method: 'DELETE' });
  const removedTabs = affectedTabs.map(tab => tab.path);
  const activeWasRemoved = removedTabs.includes(state.activeDeveloperTab);
  const activeIndex = Math.max(0, state.developerTabs.findIndex(tab => tab.path === state.activeDeveloperTab));
  const userId = String(state.me?.user?.id || '');
  if (userId) for (const path of removedTabs) { cancelDeveloperDraftWrites(userId, path); removeDeveloperDraft(userId, path).catch(() => {}); }
  state.developerTabs = state.developerTabs.filter(tab => !isDeveloperPathWithin(tab.path, filePath));
  if (activeWasRemoved) {
    const next = state.developerTabs[Math.min(activeIndex, state.developerTabs.length - 1)];
    if (next) activateDeveloperTab(next.path);
    else {
      state.activeDeveloperTab = '';
      state.developerFile = '';
      state.developerContent = '';
      state.developerSavedContent = '';
      state.developerRevision = '';
      state.developerDirty = false;
      state.developerDiffVisible = false;
      renderDeveloperStudio();
    }
  }
  if (isDeveloperPathWithin(state.developerPath, filePath)) state.developerPath = filePath.includes('/') ? filePath.slice(0, filePath.lastIndexOf('/')) : '';
  await loadDeveloperFolder(state.developerPath).catch(error => showToast(`Item deleted, but the folder list could not refresh: ${error.message}`));
  showToast(result.message || 'Project item deleted and backed up.', false);
}

async function openDeveloperFile(filePath, lineNumber = 0) {
  let tab = state.developerTabs.find(item => item.path === filePath);
  if (!tab) {
    if (state.developerTabs.length >= 15) { showToast('Close an open tab before opening another file. The editor keeps at most 15 buffers in memory.'); return; }
    const result = await api(`/api/owner/project/file?path=${encodeURIComponent(filePath)}`);
    tab = { path: result.path, content: result.content || '', savedContent: result.content || '', revision: result.sha256 || '', dirty: false };
    state.developerTabs.push(tab);
    const recent = getRecentDeveloperFiles().filter(path => path !== result.path);
    try { localStorage.setItem('ass.developer.recentFiles', JSON.stringify([result.path, ...recent].slice(0, 30))); } catch { /* Recent-file convenience is optional when browser storage is unavailable. */ }
  }
  activateDeveloperTab(tab.path);
  if (Number(lineNumber) > 0) {
    const editor = $('#developer-editor-content');
    if (editor) {
      const lines = state.developerContent.split(/\r?\n/);
      const target = Math.max(0, Math.min(lines.length - 1, Number(lineNumber) - 1));
      const start = lines.slice(0, target).reduce((sum, line) => sum + line.length + 1, 0);
      editor.focus();
      editor.setSelectionRange(start, start + (lines[target] || '').length);
    }
  }
}

async function reloadDeveloperFile(filePath = state.developerFile) {
  const tab = state.developerTabs.find(item => item.path === filePath);
  if (!tab) return;
  if (tab.dirty && !window.confirm(`Discard unsaved changes in ${tab.path.split('/').pop()} and reload the current host version?`)) return;
  const result = await api(`/api/owner/project/file?path=${encodeURIComponent(tab.path)}`);
  tab.content = result.content || '';
  tab.savedContent = tab.content;
  tab.revision = result.sha256 || '';
  tab.dirty = false;
  const userId = String(state.me?.user?.id || '');
  if (userId) { cancelDeveloperDraftWrites(userId, tab.path); removeDeveloperDraft(userId, tab.path).catch(() => {}); }
  if (state.activeDeveloperTab === tab.path) activateDeveloperTab(tab.path);
  else renderDeveloperTabs();
  showToast(`Reloaded ${tab.path.split('/').pop()} from the host.`, false);
}

function getRecentDeveloperFiles() {
  try { const saved = JSON.parse(localStorage.getItem('ass.developer.recentFiles') || '[]'); return Array.isArray(saved) ? saved.filter(item => typeof item === 'string').slice(0, 30) : []; }
  catch { return []; }
}

let developerQuickOpenSearchRequest = 0;
let developerQuickOpenSearchTimer = 0;
function queueDeveloperQuickOpenSearch() {
  window.clearTimeout(developerQuickOpenSearchTimer);
  developerQuickOpenSearchRequest++;
  const query = ($('#developer-quick-open-search')?.value || '').trim();
  if (query.length < 2) { renderDeveloperQuickOpen(); return; }
  developerQuickOpenSearchTimer = window.setTimeout(renderDeveloperQuickOpen, 180);
}

function renderDeveloperQuickOpen() {
  const host = $('#developer-quick-open-results');
  if (!host) return;
  const query = ($('#developer-quick-open-search')?.value || '').trim().toLocaleLowerCase();
  const mode = $('#developer-quick-open-mode')?.value || 'name';
  const requestId = ++developerQuickOpenSearchRequest;
  const recent = getRecentDeveloperFiles().filter(file => !query || file.toLocaleLowerCase().includes(query));
  const renderRecent = () => recent.map(file => `<button type="button" class="developer-quick-open-row" data-quick-open-file="${escapeHtml(file)}"><span>↻</span><code>${escapeHtml(file)}</code><small>recent</small></button>`).join('');
  if (query.length < 2) {
    host.innerHTML = renderRecent() || '<div class="muted-empty">Type at least two characters to search the host project. Recently opened files will appear here.</div>';
    return;
  }
  host.innerHTML = `${mode === 'name' ? renderRecent() : ''}<div class="developer-quick-open-progress">${mode === 'content' ? 'Searching source text within the scan budget…' : 'Searching permitted project filenames…'}</div>`;
  api(`/api/owner/project/search?q=${encodeURIComponent(query)}&mode=${encodeURIComponent(mode)}`).then(result => {
    if (requestId !== developerQuickOpenSearchRequest || ($('#developer-quick-open-search')?.value || '').trim().toLocaleLowerCase() !== query) return;
    const recentPaths = new Set(mode === 'name' ? recent.map(file => file.toLocaleLowerCase()) : []);
    const results = (result.results || []).filter(item => !recentPaths.has(String(item.path || '').toLocaleLowerCase()));
    const rows = results.map(item => `<button type="button" class="developer-quick-open-row ${item.snippet ? 'has-snippet' : ''}" data-quick-open-file="${escapeHtml(item.path)}" data-quick-open-line="${Number(item.line) || 0}" ${item.editable ? '' : 'disabled title="This file exceeds the 1 MB editor limit"'}><span>${item.editable ? '⌘' : '·'}</span><code>${escapeHtml(item.path)}${item.line ? `:${Number(item.line)}` : ''}</code>${item.snippet ? `<small class="developer-quick-open-snippet">${escapeHtml(item.snippet)}</small>` : `<small>${escapeHtml(formatBytes(item.size || 0))}</small>`}</button>`).join('');
    const note = result.truncated ? '<div class="developer-quick-open-progress">Search stopped at its safety limit. Narrow the query to see more matches.</div>' : '';
    const recentRows = mode === 'name' ? renderRecent() : '';
    host.innerHTML = `${recentRows}${rows}${note}` || '<div class="muted-empty">No files found.</div>';
    if (!recentRows && !rows) host.innerHTML = `<div class="muted-empty">No permitted files match “${escapeHtml(query)}”.</div>${note}`;
  }).catch(error => {
    if (requestId !== developerQuickOpenSearchRequest) return;
    host.innerHTML = `${renderRecent()}<div class="muted-empty">Project search failed: ${escapeHtml(error.message)}</div>`;
  });
}

function openDeveloperQuickOpen() {
  if (!state.platform?.isDesktopOwner) return;
  const dialog = $('#developer-quick-open');
  if (!dialog) return;
  const search = $('#developer-quick-open-search');
  if (search) search.value = '';
  renderDeveloperQuickOpen();
  if (!dialog.open) dialog.showModal();
  search?.focus();
}

function reviewDeveloperDiff() {
  if (!state.platform?.isDesktopOwner || !state.developerFile || !state.developerDirty) return;
  const helper = window.ASSDeveloperDiff;
  if (!helper || typeof helper.buildLineDiff !== 'function') { showToast('The Developer Studio diff helper did not load.'); return; }
  const result = helper.buildLineDiff(state.developerSavedContent, $('#developer-editor-content')?.value ?? state.developerContent);
  state.developerDiffVisible = true;
  const panel = $('#developer-diff-panel');
  const output = $('#developer-diff-output');
  const summary = $('#developer-diff-summary');
  if (summary) summary.textContent = result.ok ? `+${result.added} additions · −${result.removed} removals` : 'Diff unavailable';
  if (output) {
    output.innerHTML = result.ok ? result.lines.map(line => {
      const prefix = line.kind === 'add' ? '+' : line.kind === 'remove' ? '−' : ' ';
      const css = line.kind === 'add' ? 'diff-add' : line.kind === 'remove' ? 'diff-remove' : 'diff-context';
      return `<span class="${css}">${prefix} ${escapeHtml(line.text || ' ')}</span>`;
    }).join('\n') : escapeHtml(result.reason);
  }
  if (panel) panel.classList.remove('hidden');
}

async function saveDeveloperFile(filePath = state.developerFile) {
  if (!state.platform?.isDesktopOwner || !filePath) return;
  const pendingTab = state.developerTabs.find(tab => tab.path === filePath);
  if (!pendingTab?.dirty) return;
  if (pendingTab?.saving) return;
  const savingPath = pendingTab.path;
  const expectedSha256 = pendingTab.revision;
  const editor = $('#developer-editor-content');
  const content = state.activeDeveloperTab === savingPath ? (editor?.value ?? pendingTab.content) : pendingTab.content;
  if (new TextEncoder().encode(content).length > 1024 * 1024) { showToast('The remote editor supports files up to 1 MB.'); return; }
  if (pendingTab) { pendingTab.saving = true; renderDeveloperTabs(); }
  const save = $('#developer-save'); if (save) save.disabled = true;
  try {
    const result = await api('/api/owner/project/file', { method: 'PUT', body: JSON.stringify({ path: savingPath, content, expectedSha256 }) });
    const tab = state.developerTabs.find(item => item.path === savingPath);
    if (tab) {
      tab.saving = false;
      tab.savedContent = content;
      tab.revision = result.sha256;
      tab.dirty = tab.content !== tab.savedContent;
      queueDeveloperDraftWrite(tab);
    }
    if (state.activeDeveloperTab === savingPath) {
      state.developerSavedContent = content;
      state.developerRevision = result.sha256;
      state.developerDirty = tab?.dirty ?? false;
      state.developerDiffVisible = false;
      state.developerDiagnosticStatus = `Saved ${savingPath}. A recoverable revision backup was created.`;
      renderDeveloperStudio();
    } else renderDeveloperStudio();
    showToast(`Saved ${savingPath.split('/').pop()} with revision protection.`, false);
    await loadDeveloperFolder(state.developerPath).catch(error => showToast(`File saved, but the folder list could not refresh: ${error.message}`));
  } catch (error) {
    const tab = state.developerTabs.find(item => item.path === savingPath);
    if (tab) { tab.saving = false; renderDeveloperTabs(); }
    if (error.status === 409) state.developerDiagnosticStatus = `Save blocked for ${savingPath}: the host file changed. Review or reload the latest host version before trying again.`;
    renderDeveloperStudio();
    throw error;
  }
}

async function saveAllDeveloperFiles() {
  if (!state.platform?.isDesktopOwner || state.developerSaveAllInFlight) return;
  const dirtyPaths = state.developerTabs.filter(tab => tab.dirty).map(tab => tab.path);
  if (!dirtyPaths.length) return;
  if (state.developerTabs.some(tab => tab.saving)) { showToast('Wait for the current file save to finish first.'); return; }
  state.developerSaveAllInFlight = true;
  renderDeveloperStudio();
  let saved = 0;
  let currentPath = dirtyPaths[0];
  try {
    for (const filePath of dirtyPaths) {
      currentPath = filePath;
      const tab = state.developerTabs.find(item => item.path === filePath);
      if (!tab?.dirty) continue;
      await saveDeveloperFile(filePath);
      saved++;
    }
    const remaining = dirtyPaths.filter(filePath => state.developerTabs.some(tab => tab.path === filePath && tab.dirty)).length;
    showToast(remaining
      ? `Saved ${saved}; ${remaining} file${remaining === 1 ? '' : 's'} still have newer unsaved edits.`
      : `Saved ${saved} changed file${saved === 1 ? '' : 's'} to the host with revision protection.`, !remaining);
  } catch (error) {
    showToast(`${saved} file${saved === 1 ? '' : 's'} saved; stopped at ${currentPath.split('/').pop() || 'the current file'}: ${error.message}`);
  } finally {
    state.developerSaveAllInFlight = false;
    renderDeveloperStudio();
  }
}

function renderProjectAudit() {
  const host = $('#developer-audit-list');
  if (!host) return;
  const events = Array.isArray(state.projectAuditEvents) ? state.projectAuditEvents : [];
  if (!events.length) {
    host.innerHTML = '<div class="muted-empty">No matching project activity was found.</div>';
    const exportButton = $('#developer-audit-export');
    if (exportButton) exportButton.disabled = true;
    return;
  }
  host.innerHTML = events.map((event) => {
    const when = event.at ? new Date(event.at).toLocaleString() : 'Unknown time';
    return `<article class="developer-audit-row"><div class="developer-audit-top"><b>${escapeHtml(event.action || 'project operation')}</b><time>${escapeHtml(when)}</time></div><div class="developer-audit-path">${escapeHtml(event.path || '(project root)')}</div>${event.summary ? `<small>${escapeHtml(event.summary)}</small>` : ''}</article>`;
  }).join('');
  const exportButton = $('#developer-audit-export');
  if (exportButton) exportButton.disabled = !events.length;
}

async function refreshProjectAudit() {
  if (!state.platform?.isDesktopOwner) return;
  const host = $('#developer-audit-list');
  if (host) host.innerHTML = '<div class="muted-empty">Loading privileged project activity…</div>';
  const query = String($('#developer-audit-search')?.value || '').trim();
  const action = String($('#developer-audit-action')?.value || '').trim();
  const params = new URLSearchParams({ limit: '200' });
  if (query) params.set('q', query);
  if (action) params.set('action', action);
  try {
    const result = await api(`/api/owner/project/audit?${params.toString()}`);
    state.projectAuditEvents = Array.isArray(result.events) ? result.events : [];
    state.projectAuditTruncated = Boolean(result.truncated);
    const status = $('#developer-audit-status');
    if (status) status.textContent = `${state.projectAuditEvents.length} event(s) loaded${result.totalMatched > state.projectAuditEvents.length ? ` · ${result.totalMatched} matched` : ''}${state.projectAuditTruncated ? ' · log scan capped for safety' : ''}.`;
    renderProjectAudit();
  } catch (error) {
    if (host) host.innerHTML = `<div class="muted-empty">${escapeHtml(error.message)}</div>`;
    const status = $('#developer-audit-status');
    if (status) status.textContent = 'Could not load project activity.';
    throw error;
  }
}

async function exportProjectAuditCsv() {
  if (!state.projectAuditEvents.length) { showToast('Load project activity before exporting.', true); return; }
  const params = new URLSearchParams({ limit: '200' });
  const query = String($('#developer-audit-search')?.value || '').trim();
  const action = String($('#developer-audit-action')?.value || '').trim();
  if (query) params.set('q', query);
  if (action) params.set('action', action);
  const button = $('#developer-audit-export');
  if (button) button.disabled = true;
  try {
    const response = await fetch(`${API_BASE}/api/owner/project/audit.csv?${params.toString()}`, {
      headers: { Authorization: `Bearer ${getApiToken()}` },
      cache: 'no-store',
    });
    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));
      throw new Error(payload.error || `Audit export failed (${response.status}).`);
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url; link.download = `accidentallysmart-project-audit-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link); link.click(); link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  } catch (error) { showToast(error.message); }
  finally { if (button) button.disabled = !state.projectAuditEvents.length; }
}

function renderProjectSyncIssues() {
  const host = $('#developer-sync-issues-list');
  if (!host) return;
  const issues = Array.isArray(state.projectSyncIssues) ? state.projectSyncIssues : [];
  if (!issues.length) { host.innerHTML = '<div class="muted-empty">No synchronization alerts match this filter.</div>'; return; }
  host.innerHTML = issues.map((issue) => {
    const kindLabel = issue.kind === 'conflict' ? 'SIMULTANEOUS EDIT' : issue.kind === 'local-deleted' ? 'LOCAL DELETION HELD' : 'REMOTE DELETION HELD';
    const statusLabel = issue.status === 'resolving' ? 'RESOLUTION QUEUED' : String(issue.status || 'active').toUpperCase();
    const seen = issue.firstSeenAt ? new Date(issue.firstSeenAt).toLocaleString() : 'Unknown';
    const hashes = [issue.baselineSha256 ? `base ${issue.baselineSha256.slice(0, 10)}` : '', issue.localSha256 ? `local ${issue.localSha256.slice(0, 10)}` : 'local absent', issue.remoteSha256 ? `remote ${issue.remoteSha256.slice(0, 10)}` : 'remote absent'].filter(Boolean).join(' · ');
    const resolution = issue.resolution;
    const resolving = issue.status === 'resolving' && resolution?.state === 'pending';
    const resolutionError = resolution?.state === 'failed' && resolution.error ? `<small class="sync-issue-error">Previous resolution failed: ${escapeHtml(resolution.error)}</small>` : '';
    let resolutionActions = '';
    if (issue.status === 'active') {
      if (issue.kind === 'conflict') {
        resolutionActions = `<button class="button button-primary button-small" type="button" data-sync-issue-resolve="keep-local" data-sync-issue-id="${escapeHtml(issue.id)}">Keep local copy</button><button class="button button-secondary button-small" type="button" data-sync-issue-resolve="keep-remote" data-sync-issue-id="${escapeHtml(issue.id)}">Keep host copy</button>`;
      } else if (issue.kind === 'local-deleted') {
        resolutionActions = `<button class="button button-danger button-small" type="button" data-sync-issue-resolve="propagate-local-delete" data-sync-issue-id="${escapeHtml(issue.id)}">Delete host copy · keep backup</button><button class="button button-secondary button-small" type="button" data-sync-issue-resolve="restore-from-remote" data-sync-issue-id="${escapeHtml(issue.id)}">Restore local copy</button>`;
      } else if (issue.kind === 'remote-deleted') {
        resolutionActions = `<button class="button button-danger button-small" type="button" data-sync-issue-resolve="propagate-remote-delete" data-sync-issue-id="${escapeHtml(issue.id)}">Delete local copy · keep backup</button><button class="button button-secondary button-small" type="button" data-sync-issue-resolve="restore-to-remote" data-sync-issue-id="${escapeHtml(issue.id)}">Restore host copy</button>`;
      }
    }
    const waiting = resolving ? `<small class="sync-issue-queued">${escapeHtml(resolution.choice || 'Resolution')} queued · waiting for the paired sync client to recheck file hashes and apply it on its next cycle.</small>` : '';
    return `<article class="sync-issue-row"><div class="sync-issue-top"><b>${escapeHtml(kindLabel)}</b><span class="sync-issue-state ${issue.status === 'active' ? 'active' : issue.status === 'resolving' ? 'resolving' : ''}">${escapeHtml(statusLabel)}</span></div><code>${escapeHtml(issue.path)}</code><small>First detected ${escapeHtml(seen)} · ${escapeHtml(issue.remoteRoot || 'project root')}</small>${hashes ? `<small>${escapeHtml(hashes)}</small>` : ''}${waiting}${resolutionError}<div class="sync-issue-actions"><button class="button button-secondary button-small" type="button" data-sync-issue-copy="${escapeHtml(issue.id)}">Copy path</button>${resolutionActions}${issue.status === 'active' ? `<button class="button button-secondary button-small" type="button" data-sync-issue-dismiss="${escapeHtml(issue.id)}">Dismiss alert</button>` : ''}</div></article>`;
  }).join('');
}

function renderProjectBackups() {
  const list = $('#developer-backups-list');
  const summary = $('#developer-backups-summary');
  if (!list) return;
  if (!state.platform?.isDesktopOwner) { list.innerHTML = '<div class="muted-empty">Only the configured desktop owner can inspect project backups.</div>'; return; }
  const backups = Array.isArray(state.projectBackups) ? state.projectBackups : [];
  const totalBytes = backups.reduce((sum, item) => sum + Math.max(0, Number(item.size) || 0), 0);
  if (summary) summary.textContent = `${backups.length} recent backup(s) · ${formatBytes(totalBytes)} represented · list is limited to the 100 newest backups`;
  if (!backups.length) { list.innerHTML = '<div class="muted-empty">No project backups found yet. Saves, deletions and synchronization replacements create recoverable versions.</div>'; return; }
  list.innerHTML = backups.map(backup => {
    const result = state.projectBackupVerifications[backup.id];
    const modeLabel = backup.integrityMode === 'sha256-manifest' ? 'SHA-256 manifest' : backup.integrityMode === 'sha256-file' ? 'SHA-256 file checksum' : 'Legacy · no checksum manifest';
    const status = result ? (result.status === 'verified' ? 'VERIFIED' : result.status === 'corrupt' ? 'FAILED' : 'LEGACY · UNVERIFIED') : 'NOT CHECKED';
    const statusClass = result?.status === 'verified' ? 'backup-integrity-good' : result?.status === 'corrupt' ? 'backup-integrity-bad' : result?.status === 'legacy-unverified' ? 'backup-integrity-legacy' : '';
    const errorList = result?.errors?.length ? `<small class="backup-integrity-errors">${escapeHtml(result.errors.slice(0, 4).map(item => `${item.path || 'backup'}: ${item.issue}`).join(' · '))}</small>` : '';
    const legacyHint = result?.status === 'legacy-unverified' ? '<small class="backup-integrity-errors">This older backup has no original per-file hashes. Its structure and size were checked, but same-size content changes cannot be ruled out.</small>' : '';
    return `<article class="developer-backup-row" data-backup-id="${escapeHtml(backup.id)}"><div class="developer-backup-copy"><div class="developer-backup-heading"><b>${escapeHtml(backup.originalPath || '(project root)')}</b><span class="backup-integrity-state ${statusClass}">${status}</span></div><small>${escapeHtml(String(backup.kind || 'backup').replace(/-/g, ' '))} · ${escapeHtml(backup.entryType || 'file')} · ${formatBytes(backup.size)}${Number.isFinite(Number(backup.entryCount)) ? ` · ${formatNumber(backup.entryCount)} entries` : ''}</small><small>${escapeHtml(backup.createdAt ? new Date(backup.createdAt).toLocaleString() : 'Unknown date')} · ${escapeHtml(modeLabel)}</small>${result?.message ? `<small class="backup-integrity-message">${escapeHtml(result.message)}</small>` : ''}${errorList}${legacyHint}</div><div class="developer-backup-actions"><button type="button" class="button button-secondary button-small" data-backup-action="verify" data-backup-id="${escapeHtml(backup.id)}">Verify</button><button type="button" class="button button-secondary button-small" data-backup-action="restore" data-backup-id="${escapeHtml(backup.id)}" ${result?.status === 'corrupt' ? 'disabled title="Verification failed; restore is blocked"' : ''}>Restore</button></div></article>`;
  }).join('');
}

async function refreshProjectBackups() {
  if (!state.platform?.isDesktopOwner) return;
  const summary = $('#developer-backups-summary');
  state.projectBackupRetentionPlan = null;
  renderBackupRetentionPlan();
  if (summary) summary.textContent = 'Loading recoverable backups…';
  const result = await api('/api/owner/project/backups');
  state.projectBackups = Array.isArray(result.backups) ? result.backups : [];
  // Keep verification results only for backups that still exist in the listing.
  const ids = new Set(state.projectBackups.map(item => item.id));
  state.projectBackupVerifications = Object.fromEntries(Object.entries(state.projectBackupVerifications || {}).filter(([id]) => ids.has(id)));
  renderProjectBackups();
}

function renderBackupRetentionPlan() {
  const panel = $('#backup-retention-plan');
  const apply = $('#backup-retention-apply');
  const plan = state.projectBackupRetentionPlan;
  if (!panel) return;
  if (!plan) {
    panel.textContent = 'No cleanup preview created.';
    if (apply) apply.disabled = true;
    return;
  }
  const protectedCounts = plan.protectedCounts || {};
  const protectedSummary = [
    ['newest backups kept', protectedCounts.retainedRecent],
    ['too recent', protectedCounts.retainedYoung],
    ['deleted/conflict recovery copies', protectedCounts.retainedRecovery],
    ['legacy or unverified', protectedCounts.retainedUnverified],
  ].filter(([, count]) => Number(count) > 0).map(([label, count]) => `${formatNumber(count)} ${label}`).join(' · ');
  const examples = (plan.candidates || []).slice(0, 8).map(item => `<div class="backup-retention-candidate"><span>${escapeHtml(item.originalPath)}</span><small>${escapeHtml(`${item.ageDays} days · ${formatBytes(item.size)}`)}</small></div>`).join('');
  const batchNote = plan.hasMoreEligible
    ? `<small class="backup-retention-batch-note">This preview is one safe batch of up to 100 backups. ${formatNumber(plan.remainingEligibleCount || 0)} additional eligible backup(s) remain; create a fresh preview after applying this batch.</small>`
    : '<small class="backup-retention-batch-note">Cleanup is limited to 100 backups per apply.</small>';
  panel.innerHTML = `<div class="backup-retention-summary"><b>${formatNumber(plan.plannedCount || 0)} backup(s) in this cleanup batch</b><span>${formatBytes(plan.plannedBytes || 0)} estimated recoverable space</span><small>${formatNumber(plan.scanned || 0)} scanned · ${formatNumber(plan.eligibleCount || 0)} eligible across all candidates</small><small>Keep ${formatNumber(plan.policy?.keepPerPath || 0)} per path · older than ${formatNumber(plan.policy?.olderThanDays || 0)} days</small>${protectedSummary ? `<small>Protected: ${escapeHtml(protectedSummary)}</small>` : ''}${batchNote}<small>Preview expires ${escapeHtml(new Date(plan.planExpiresAt).toLocaleTimeString())}. A new preview is required after expiry.</small></div>${examples ? `<div class="backup-retention-candidates">${examples}</div>` : '<small>No eligible revision backups match this policy.</small>'}`;
  if (apply) apply.disabled = !plan.planId || !Number(plan.plannedCount);
}

async function previewProjectBackupRetention() {
  if (!state.platform?.isDesktopOwner) return;
  const button = $('#backup-retention-preview');
  if (button) { button.disabled = true; button.textContent = 'Scanning…'; }
  try {
    const keepPerPath = Number($('#backup-retention-keep')?.value || 5);
    const olderThanDays = Number($('#backup-retention-age')?.value || 180);
    const plan = await api('/api/owner/project/backups/retention/preview', { method: 'POST', body: JSON.stringify({ keepPerPath, olderThanDays }) });
    state.projectBackupRetentionPlan = plan;
    renderBackupRetentionPlan();
    showToast(plan.plannedCount ? `Preview ready: ${plan.plannedCount} verified old revision backup(s) can be removed.` : 'No backups are eligible for cleanup.', false);
  } finally {
    if (button) { button.disabled = false; button.textContent = 'Preview cleanup'; }
  }
}

async function applyProjectBackupRetention() {
  const plan = state.projectBackupRetentionPlan;
  if (!plan?.planId || !state.platform?.isDesktopOwner) return;
  const count = Number(plan.plannedCount || 0);
  if (!count) return;
  const confirmed = window.confirm(`Permanently remove ${count} old, checksum-verified revision backup(s) in this batch (${formatBytes(plan.plannedBytes || 0)})?

The newest backups per path, deleted-item backups, synchronization-conflict backups, legacy backups and unverified/corrupt backups are protected. At most 100 backups are removed per apply. ${plan.hasMoreEligible ? `${plan.remainingEligibleCount} additional eligible backup(s) will remain for a later preview. ` : ''}This operation cannot be undone.`);
  if (!confirmed) return;
  const button = $('#backup-retention-apply');
  if (button) { button.disabled = true; button.textContent = 'Pruning…'; }
  try {
    const result = await api('/api/owner/project/backups/retention/apply', { method: 'POST', body: JSON.stringify({ planId: plan.planId, confirm: 'PRUNE_VERIFIED_REVISIONS' }) });
    state.projectBackupRetentionPlan = null;
    renderBackupRetentionPlan();
    await refreshProjectBackups();
    showToast(result.message || `Removed ${result.removed?.length || 0} backup(s).`, false);
  } finally {
    if (button) { button.disabled = true; button.textContent = 'Delete eligible backups'; }
  }
}

async function handleProjectBackupActionClick(event) {
  const button = event.target.closest('[data-backup-action]');
  if (!button) return;
  const id = String(button.dataset.backupId || '');
  const backup = state.projectBackups.find(item => item.id === id);
  if (!backup || !state.platform?.isDesktopOwner) return;
  const action = button.dataset.backupAction;
  if (action === 'verify') {
    button.disabled = true;
    button.textContent = 'Checking…';
    try {
      const result = await api(`/api/owner/project/backups/${encodeURIComponent(id)}/verify`, { method: 'POST', body: '{}' });
      state.projectBackupVerifications[id] = result;
      renderProjectBackups();
      showToast(result.message || 'Backup verification finished.', result.status === 'corrupt');
    } finally { button.disabled = false; }
    return;
  }
  if (action === 'restore') {
    const openTab = state.developerTabs.find(tab => tab.path === backup.originalPath);
    if (openTab?.dirty && !window.confirm(`This backup belongs to ${backup.originalPath}, which has unsaved editor changes. Discard them and restore the backup?`)) return;
    const previouslyVerified = state.projectBackupVerifications[id];
    const extraWarning = backup.integrityMode === 'legacy' && previouslyVerified?.status !== 'verified'
      ? '\n\nThis is an older backup without an original checksum manifest. Its structure/size can be checked, but same-size corruption cannot be ruled out.' : '';
    const replaceWarning = backup.kind === 'deleted' ? 'Restore the deleted item at its original path?' : 'Replace the current file with this saved version? A safety backup of the current version will be created first.';
    if (!window.confirm(`${replaceWarning}\n\n${backup.originalPath}${extraWarning}`)) return;
    button.disabled = true;
    try {
      const result = await api('/api/owner/project/restore', { method: 'POST', body: JSON.stringify({ backupId: id }) });
      showToast(result.integrityStatus === 'legacy-unverified' ? `${result.message} Warning: ${result.integrityMessage}` : (result.message || 'Backup restored.'), result.integrityStatus === 'corrupt');
      if (openTab) {
        openTab.dirty = false;
        await reloadDeveloperFile(backup.originalPath);
      }
      await Promise.all([refreshProjectBackups(), loadDeveloperFolder(state.developerPath)]);
    } finally { button.disabled = false; }
  }
}

async function refreshProjectSyncIssues() {
  if (!state.platform?.isDesktopOwner) return;
  const status = String($('#developer-sync-issues-status')?.value || 'active');
  const list = $('#developer-sync-issues-list');
  if (list) list.innerHTML = '<div class="muted-empty">Loading synchronization alerts…</div>';
  const result = await api(`/api/owner/project/sync/issues?status=${encodeURIComponent(status)}`);
  state.projectSyncIssues = Array.isArray(result.issues) ? result.issues : [];
  const label = $('#developer-sync-issues-status-text');
  if (label) label.textContent = `${state.projectSyncIssues.length} ${status === 'active' ? 'active or queued' : status} synchronization alert(s). Choose a copy to resolve an edit conflict, or explicitly confirm a deletion action. Every destructive choice requires a matching SHA-256 snapshot and creates a recovery backup.`;
  renderProjectSyncIssues();
}

async function dismissProjectSyncIssue(issueId) {
  if (!state.platform?.isDesktopOwner || !issueId) return;
  if (!window.confirm('Dismiss this synchronization alert? This does not change or delete either file.')) return;
  await api(`/api/owner/project/sync/issues/${encodeURIComponent(issueId)}/dismiss`, { method: 'POST', body: '{}' });
  await refreshProjectSyncIssues();
  showToast('Synchronization alert dismissed. The files were not changed.', false);
}

async function requestProjectSyncResolution(issueId, choice) {
  if (!state.platform?.isDesktopOwner || !issueId || !choice) return;
  const issue = state.projectSyncIssues.find(item => item.id === issueId);
  if (!issue || issue.status !== 'active') return;
  const descriptions = {
    'keep-local': 'Keep the local copy and upload it to the host. The host revision must still match the reviewed hash.',
    'keep-remote': 'Keep the host copy and download it to this paired client. The local revision must still match the reviewed hash.',
    'propagate-local-delete': 'Delete the host copy. A SHA-256-verified recovery backup will be created on the host first.',
    'restore-from-remote': 'Restore the host copy to the local folder. The download will be published only if the local path is still absent.',
    'propagate-remote-delete': 'Delete the local copy. A local recovery backup will be created and verified before deletion.',
    'restore-to-remote': 'Restore the local copy to the host. The host path must still be absent.'
  };
  const description = descriptions[choice];
  if (!description) return;
  if (!window.confirm(`${description}

File: ${issue.path}

The paired sync client must be online. If either file changed since this alert was generated, the operation will be rejected.`)) return;
  const buttons = hostButtons(issueId);
  buttons.forEach(button => { button.disabled = true; });
  try {
    await api(`/api/owner/project/sync/issues/${encodeURIComponent(issueId)}/resolve`, {
      method: 'POST', body: JSON.stringify({ choice })
    });
    await refreshProjectSyncIssues();
    showToast('Resolution queued. The paired client will apply it after checking the latest file hashes.', false);
  } finally { buttons.forEach(button => { button.disabled = false; }); }
}

function hostButtons(issueId) {
  return [...document.querySelectorAll(`[data-sync-issue-id="${CSS.escape(issueId)}"]`)];
}

async function handleProjectSyncIssueClick(event) {
  const resolve = event.target.closest('[data-sync-issue-resolve]');
  if (resolve) { await requestProjectSyncResolution(resolve.dataset.syncIssueId, resolve.dataset.syncIssueResolve); return; }
  const dismiss = event.target.closest('[data-sync-issue-dismiss]');
  if (dismiss) { await dismissProjectSyncIssue(dismiss.dataset.syncIssueDismiss); return; }
  const copy = event.target.closest('[data-sync-issue-copy]');
  if (copy) {
    const issue = state.projectSyncIssues.find((item) => item.id === copy.dataset.syncIssueCopy);
    if (!issue) return;
    try { await navigator.clipboard.writeText(issue.path); showToast('Path copied.', false); }
    catch { showToast(`Path: ${issue.path}`, false); }
  }
}

async function refreshModelProfiles() {
  const result = await api('/api/chat/models');
  state.chatModels = result;
  const installed = Array.isArray(result.installedModels) ? result.installedModels : [];
  for (const mode of ['chat', 'think', 'code']) {
    const select = $(`#model-profile-${mode}`);
    if (!select) continue;
    const selected = result.models?.[mode] || '';
    const models = [...new Set([selected, ...installed].filter(Boolean))];
    select.innerHTML = models.length ? models.map((model) => `<option value="${escapeHtml(model)}">${escapeHtml(model)}</option>`).join('') : '<option value="">No installed models found</option>';
    select.value = selected;
    select.disabled = !installed.length;
  }
  const stateLabel = $('#model-profile-runtime-state');
  if (stateLabel) stateLabel.textContent = result.runtimeOnline ? `${installed.length} installed Ollama model(s) available · ${result.profileCustomized ? 'custom account profile' : 'using host defaults'}` : 'Ollama is offline. Start the host runtime to configure models.';
  const save = $('#model-profile-save'); if (save) save.disabled = !result.runtimeOnline || !installed.length;
  renderChatApp();
}

async function saveModelProfiles() {
  const save = $('#model-profile-save');
  if (save) save.disabled = true;
  try {
    const profile = {
      chat: $('#model-profile-chat')?.value || '',
      think: $('#model-profile-think')?.value || '',
      code: $('#model-profile-code')?.value || '',
    };
    const result = await api('/api/chat/model-profile', { method: 'PUT', body: JSON.stringify(profile) });
    await refreshModelProfiles();
    showFormMessage('#model-profile-message', 'Your account model profiles were saved. New chat and background tasks will use them.', false);
  } catch (error) {
    showFormMessage('#model-profile-message', error.message, true);
  } finally { if (save) save.disabled = !state.chatModels?.runtimeOnline; }
}

function renderModelUsage(data) {
  const totals = data?.totals || {};
  $('#analytics-usage-request-count').textContent = `${formatNumber(totals.requests)} requests`;
  $('#analytics-usage-prompt-tokens').textContent = formatNumber(totals.promptTokens);
  $('#analytics-usage-completion-tokens').textContent = formatNumber(totals.completionTokens);
  const milliseconds = Number(totals.durationMs) || 0;
  $('#analytics-usage-runtime').textContent = milliseconds >= 3600000 ? `${(milliseconds / 3600000).toFixed(1)} h` : milliseconds >= 60000 ? `${(milliseconds / 60000).toFixed(1)} min` : `${(milliseconds / 1000).toFixed(1)} s`;
  $('#analytics-usage-note').textContent = `${formatNumber(totals.tokenReportedRequests)} request(s) included token counts · ${formatNumber(totals.unreportedTokenRequests)} request(s) had no token metadata. ${data?.note || ''}`;
  const models = Array.isArray(data?.models) ? data.models : [];
  $('#analytics-usage-model-list').innerHTML = models.length ? models.map((item) => `<div class="analytics-model-row"><div><b>${escapeHtml(item.model)}</b><small>${formatNumber(item.requests)} requests · ${formatNumber(item.promptTokens + item.completionTokens)} reported tokens · ${(Number(item.durationMs || 0) / 1000).toFixed(1)} s</small></div></div>`).join('') : '<div class="muted-empty">No Ollama runtime calls recorded for this period yet.</div>';
}

async function refreshModelUsage(days = Number($('#analytics-period')?.value || 30)) {
  const safeDays = [7, 30, 90, 180, 365].includes(Number(days)) ? Number(days) : 30;
  state.modelUsage = await api(`/api/analytics/model-usage?days=${safeDays}`);
  renderModelUsage(state.modelUsage);
}

async function runDeveloperDiagnostic(action) {
  if (!state.platform?.isDesktopOwner) return;
  const button = document.querySelector(`[data-dev-diagnostic="${action}"]`);
  if (button) button.disabled = true;
  state.developerDiagnosticStatus = `Running ${action} diagnostics…`;
  state.developerDiagnosticOutput = '';
  renderDeveloperStudio();
  try {
    const result = await api('/api/owner/developer/diagnostics', { method: 'POST', body: JSON.stringify({ action }) });
    state.developerDiagnosticStatus = `${result.ok ? 'PASSED' : 'FAILED'} · ${(result.durationMs / 1000).toFixed(1)} seconds`;
    state.developerDiagnosticOutput = result.output || (result.ok ? 'All checks passed.' : 'The diagnostic returned no output.');
    if (!result.ok) showToast('One or more diagnostics failed. See the output panel.');
  } catch (error) {
    state.developerDiagnosticStatus = 'Could not run diagnostics';
    state.developerDiagnosticOutput = error.message;
    showToast(error.message);
  } finally {
    if (button) button.disabled = false;
    renderDeveloperStudio();
  }
}

function renderDesktopStatus(errorMessage = '') {
  const platform = state.platform;
  const online = Boolean(platform?.desktopOnline && platform?.isDesktopOwner);
  $('#desktop-status-value').textContent = platform?.desktopOnline ? 'ONLINE' : 'OFFLINE';
  $('#desktop-status-detail').textContent = errorMessage || (platform?.isDesktopOwner ? 'Connected to your Windows app' : platform?.ownerConfigured ? 'Host reachable; owner access required' : 'Configure discord_owner_id first');
  $('#desktop-job-count').textContent = state.desktopStatus ? formatNumber(state.desktopStatus.jobCount) : '—';
  $('#desktop-model').textContent = state.desktopStatus?.model || '—';
  const hardware = state.desktopStatus?.hardware || {};
  const gpu = state.desktopStatus?.gpuTelemetry || {};
  const cpuPercent = Number(hardware.cpuPercent);
  const memoryPercent = Number(hardware.memoryPercent);
  const ramUsed = Number(hardware.memoryUsedGb);
  const ramTotal = Number(hardware.memoryTotalGb);
  $('#desktop-cpu-value').textContent = Number.isFinite(cpuPercent) ? `${cpuPercent.toFixed(1)}%` : '—';
  $('#desktop-cpu-detail').textContent = hardware.logicalProcessors ? `${hardware.logicalProcessors} logical processors` : 'Host processor usage';
  $('#desktop-ram-value').textContent = Number.isFinite(memoryPercent) ? `${memoryPercent.toFixed(1)}%` : '—';
  $('#desktop-ram-detail').textContent = Number.isFinite(ramUsed) && Number.isFinite(ramTotal) ? `${ramUsed.toFixed(1)} / ${ramTotal.toFixed(1)} GB used` : 'System RAM usage';
  $('#desktop-gpu-util-value').textContent = gpu.available && gpu.utilizationPercent != null && Number.isFinite(Number(gpu.utilizationPercent)) ? `${Number(gpu.utilizationPercent).toFixed(0)}%` : 'N/A';
  $('#desktop-gpu-util-detail').textContent = gpu.available ? `${escapeHtml(gpu.name || 'NVIDIA GPU')}${gpu.temperatureC == null ? '' : ` · ${Number(gpu.temperatureC).toFixed(0)}°C`}` : 'NVIDIA telemetry unavailable';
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
    <div class="detail-row"><span>CPU</span><b>${Number.isFinite(Number(hardware.cpuPercent)) ? `${Number(hardware.cpuPercent).toFixed(1)}%` : 'Unavailable'}</b></div>
    <div class="detail-row"><span>Memory</span><b>${Number.isFinite(Number(hardware.memoryUsedGb)) ? `${Number(hardware.memoryUsedGb).toFixed(1)} / ${Number(hardware.memoryTotalGb).toFixed(1)} GB` : 'Unavailable'}</b></div>
    <div class="detail-row"><span>GPU</span><b>${escapeHtml(gpu.name || 'Not detected')}</b></div>
    <div class="detail-row"><span>GPU utilization</span><b>${gpu.utilizationPercent == null ? 'Unavailable' : `${Number(gpu.utilizationPercent).toFixed(0)}%`}</b></div>
    <div class="detail-row"><span>GPU memory</span><b>${gpu.memoryUsedMb == null || gpu.memoryTotalMb == null ? 'Unavailable' : `${Number(gpu.memoryUsedMb).toLocaleString()} / ${Number(gpu.memoryTotalMb).toLocaleString()} MB`}</b></div>
    <div class="detail-row"><span>GPU temperature</span><b>${gpu.temperatureC == null ? 'Unavailable' : `${Number(gpu.temperatureC).toFixed(0)}°C`}</b></div>
    <div class="detail-row"><span>Free disk</span><b>${formatNumber(state.desktopStatus.diskFreeGb)} GB</b></div>
    <div class="detail-row"><span>Jobs storage</span><b>${formatNumber(state.desktopStatus.diskJobsGb)} GB</b></div>
    <div class="detail-row"><span>Model</span><b>${escapeHtml(state.desktopStatus.model || 'Not reported')}</b></div>` : `<div class="muted-empty">${escapeHtml(errorMessage || (platform?.desktopOnline ? 'Owner access is required for device details.' : 'Open AccidentallySmart on the host PC to connect.'))}</div>`;
  const gameToggle = $('#game-mode-toggle');
  if (gameToggle) {
    gameToggle.disabled = !online || !state.desktopStatus;
    gameToggle.textContent = state.desktopStatus ? (state.desktopStatus.gameMode ? 'Turn OFF' : 'Turn ON') : 'Unavailable';
  }
  const systemGameToggle = $('#system-game-mode-toggle');
  if (systemGameToggle) {
    systemGameToggle.disabled = !online || !state.desktopStatus;
    systemGameToggle.textContent = state.desktopStatus ? (state.desktopStatus.gameMode ? 'Disable Game Mode' : 'Enable Game Mode') : 'Unavailable';
  }
  $$('[data-factory-action], [data-system-action]').forEach((button) => button.disabled = !online || !state.desktopStatus);
  renderJobs(errorMessage && !platform?.desktopOnline ? errorMessage : '');
}

function renderHardwareHistory(data = state.hardwareHistory) {
  const host = $('#hardware-history-chart');
  const summary = $('#hardware-history-summary');
  if (!host) return;
  renderHardwareAlerts(data?.alerts);
  const samples = Array.isArray(data?.samples) ? data.samples : [];
  if (!samples.length) {
    host.innerHTML = '<div class="muted-empty">No hardware samples are available for this time range yet. Keep System Control Center open while the host is online.</div>';
    if (summary) summary.textContent = data?.desktopOnline === false ? 'Host is offline · showing retained history when available.' : 'Waiting for the first valid host telemetry sample.';
    return;
  }
  const width = 900; const height = 220; const left = 42; const right = 16; const top = 12; const bottom = 28;
  const chartWidth = width - left - right; const chartHeight = height - top - bottom;
  const series = [
    { key: 'cpuPercent', color: '#ff536b', label: 'CPU' },
    { key: 'memoryPercent', color: '#a88aff', label: 'Memory' },
    { key: 'gpuUtilizationPercent', color: '#e4bd70', label: 'GPU' },
  ];
  const range = Number(data.hours || 24);
  const spanMs = range * 60 * 60 * 1000;
  const chartEnd = Date.now();
  const chartStart = chartEnd - spanMs;
  const xForSample = sample => left + Math.max(0, Math.min(1, (Number(sample.at) - chartStart) / spanMs)) * chartWidth;
  const paths = series.map(item => {
    const segments = [];
    let current = [];
    for (const sample of samples) {
      const raw = sample?.[item.key];
      const value = raw === null || raw === undefined ? NaN : Number(raw);
      if (!Number.isFinite(value) || value < 0 || value > 100 || !Number.isFinite(Number(sample.at))) {
        if (current.length) segments.push(current);
        current = [];
        continue;
      }
      const x = xForSample(sample);
      const y = top + (100 - value) / 100 * chartHeight;
      current.push({ x, y });
    }
    if (current.length) segments.push(current);
    return segments.map(points => {
      if (points.length >= 2) {
        const coordinates = points.map(point => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ');
        return `<polyline points="${coordinates}" fill="none" stroke="${item.color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`;
      }
      if (points.length === 1) return `<circle cx="${points[0].x.toFixed(1)}" cy="${points[0].y.toFixed(1)}" r="3.5" fill="${item.color}"/>`;
      return '';
    }).join('');
  }).join('');
  const grid = [0, 25, 50, 75, 100].map(value => {
    const y = top + (100 - value) / 100 * chartHeight;
    return `<line x1="${left}" y1="${y.toFixed(1)}" x2="${width - right}" y2="${y.toFixed(1)}" stroke="rgba(255,255,255,.10)" stroke-width="1"/><text x="${left - 9}" y="${(y + 3).toFixed(1)}" text-anchor="end" fill="#8f8998" font-size="10">${value}%</text>`;
  }).join('');
  const xLabels = [0, 0.5, 1].map(fraction => {
    const at = chartStart + spanMs * fraction;
    const label = new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    const x = left + chartWidth * fraction;
    return `<text x="${x.toFixed(1)}" y="${height - 6}" text-anchor="${fraction === 0 ? 'start' : fraction === 1 ? 'end' : 'middle'}" fill="#8f8998" font-size="10">${escapeHtml(label)}</text>`;
  }).join('');
  const latest = samples[samples.length - 1];
  const latestAt = latest.at ? new Date(latest.at).toLocaleTimeString() : 'unknown time';
  host.innerHTML = `<svg class="hardware-history-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="CPU, memory and GPU utilization history over the last ${range} hours">${grid}${paths}${xLabels}</svg>`;
  if (summary) summary.textContent = `${formatNumber(samples.length)} samples · last sample ${latestAt} · up to 7 days retained${data.desktopOnline ? ' · host connected' : ' · host currently offline'} · gaps indicate periods without a sample`;
}

async function refreshHardwareHistory() {
  if (!state.platform?.isDesktopOwner) return;
  const hours = Number($('#hardware-history-hours')?.value || 24);
  const result = await api(`/api/desktop/hardware-history?hours=${encodeURIComponent(hours)}`);
  state.hardwareHistory = result;
  renderHardwareHistory(result);
}

function formatHardwareAlertValue(metric, value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 'unavailable';
  if (metric === 'gpuTemperatureC') return `${number.toFixed(0)}°C`;
  if (metric === 'diskFreeGb') return `${number.toFixed(1)} GB`;
  return `${number.toFixed(1)}%`;
}

function renderHardwareAlerts(alerts) {
  const form = $('#hardware-alert-form');
  const stateNode = $('#hardware-alert-state');
  const eventsNode = $('#hardware-alert-events');
  if (!alerts) return;
  const thresholds = alerts.thresholds || {};
  if (form && form.dataset.initialized !== 'true') {
    $$('[data-hardware-threshold]', form).forEach(input => {
      const value = thresholds[input.dataset.hardwareThreshold];
      input.value = value == null ? '' : String(value);
    });
    form.dataset.initialized = 'true';
  }
  const active = Array.isArray(alerts.active) ? alerts.active : [];
  const events = Array.isArray(alerts.events) ? alerts.events : [];
  if (stateNode) stateNode.textContent = active.length
    ? `${active.length} active hardware alert${active.length === 1 ? '' : 's'} · alerts are recorded here while this dashboard is connected.`
    : 'No active hardware alerts.';
  if (!eventsNode) return;
  if (!events.length) {
    eventsNode.innerHTML = '<div class="muted-empty">No threshold breaches recorded.</div>';
    return;
  }
  eventsNode.innerHTML = events.map(event => {
    const activeEvent = event.state === 'active';
    const direction = event.direction === 'below' ? 'fell below' : 'rose above';
    const when = new Date(Number(activeEvent ? event.at : event.recoveredAt || event.at)).toLocaleString();
    const value = formatHardwareAlertValue(event.metric, activeEvent ? event.value : event.recoveredValue ?? event.value);
    const threshold = formatHardwareAlertValue(event.metric, event.threshold);
    const headline = `${event.label || event.metric} ${direction} ${threshold}`;
    return `<article class="hardware-alert-event ${activeEvent ? 'is-active' : 'is-recovered'}"><div><b>${activeEvent ? 'ACTIVE' : 'RECOVERED'} · ${escapeHtml(headline)}</b><small>${escapeHtml(when)} · reading ${escapeHtml(value)}</small></div></article>`;
  }).join('');
}

function renderSystemControlCenter(errorMessage = '') {
  const status = state.desktopStatus || {};
  const platform = state.platform || {};
  const hardware = status.hardware || {};
  const gpu = status.gpuTelemetry || {};
  const online = Boolean(platform.desktopOnline && platform.isDesktopOwner && state.desktopStatus);
  const warning = $('#system-control-warning');
  if (warning) {
    warning.classList.toggle('hidden', online);
    warning.textContent = errorMessage || (!platform.isDesktopOwner ? 'System controls and host telemetry are available only to the configured desktop owner.' : !platform.desktopOnline ? 'The Windows desktop host is offline. Start AccidentallySmart on the host PC to reconnect.' : 'Waiting for the desktop host to report telemetry.');
  }
  const setValue = (id, value) => { const node = $(id); if (node) node.textContent = value; };
  const setMeter = (id, value) => { const node = $(id); if (!node) return; const number = Number(value); node.style.width = Number.isFinite(number) ? `${Math.max(0, Math.min(100, number))}%` : '0%'; };
  setValue('#system-host-state', online ? 'ONLINE' : (platform.desktopOnline ? 'OWNER ONLY' : 'OFFLINE'));
  setValue('#system-host-detail', online ? 'Authenticated connection to your Windows host' : errorMessage || 'Host telemetry unavailable');
  const cpu = Number(hardware.cpuPercent); const memory = Number(hardware.memoryPercent); const gpuPercent = Number(gpu.utilizationPercent);
  setValue('#system-cpu-value', online && Number.isFinite(cpu) ? `${cpu.toFixed(1)}%` : '—');
  setValue('#system-cpu-detail', hardware.logicalProcessors ? `${hardware.logicalProcessors} logical processors` : 'Processor telemetry unavailable'); setMeter('#system-cpu-meter', cpu);
  setValue('#system-memory-value', online && Number.isFinite(memory) ? `${memory.toFixed(1)}%` : '—');
  setValue('#system-memory-detail', Number.isFinite(Number(hardware.memoryUsedGb)) && Number.isFinite(Number(hardware.memoryTotalGb)) ? `${Number(hardware.memoryUsedGb).toFixed(1)} / ${Number(hardware.memoryTotalGb).toFixed(1)} GB used` : 'Physical memory telemetry unavailable'); setMeter('#system-memory-meter', memory);
  setValue('#system-gpu-value', online && gpu.available && Number.isFinite(gpuPercent) ? `${gpuPercent.toFixed(0)}%` : 'N/A');
  setValue('#system-gpu-detail', gpu.available ? `${gpu.name || 'GPU'}${gpu.temperatureC == null ? '' : ` · ${Number(gpu.temperatureC).toFixed(0)}°C`}` : 'GPU-specific telemetry unavailable'); setMeter('#system-gpu-meter', gpuPercent);
  const details = $('#system-control-details');
  if (details) details.innerHTML = online ? [
    ['Factory pipeline', status.factoryRunning ? 'Running' : 'Idle'],
    ['Game Mode', status.gameMode ? 'Enabled' : 'Disabled'],
    ['Logical processors', hardware.logicalProcessors ?? 'Unavailable'],
    ['Installed RAM', Number.isFinite(Number(hardware.memoryTotalGb)) ? `${Number(hardware.memoryTotalGb).toFixed(1)} GB` : 'Unavailable'],
    ['GPU', gpu.name || 'Not detected'],
    ['GPU memory', gpu.memoryUsedMb == null || gpu.memoryTotalMb == null ? 'Unavailable' : `${Number(gpu.memoryUsedMb).toLocaleString()} / ${Number(gpu.memoryTotalMb).toLocaleString()} MB`],
    ['GPU temperature', gpu.temperatureC == null ? 'Unavailable' : `${Number(gpu.temperatureC).toFixed(0)}°C`],
    ['Free disk', Number.isFinite(Number(status.diskFreeGb)) ? `${Number(status.diskFreeGb).toFixed(1)} GB` : 'Unavailable'],
    ['Pipeline storage', Number.isFinite(Number(status.diskJobsGb)) ? `${Number(status.diskJobsGb).toFixed(1)} GB` : 'Unavailable'],
    ['Configured model', status.model || 'Not reported'],
  ].map(([label, value]) => `<div class="detail-row"><span>${escapeHtml(label)}</span><b>${escapeHtml(value)}</b></div>`).join('') : `<div class="muted-empty">${escapeHtml(errorMessage || 'Host status is not available.')}</div>`;
  const agents = $('#system-control-agents');
  if (agents) agents.innerHTML = online && state.agentStatus ? [
    ['Discord webhook', state.agentStatus.discordConnected ? 'Connected' : 'Not connected'],
    ['Configured agent profiles', state.agentStatus.agentProfiles ?? 0],
    ['Enabled agents', state.agentStatus.enabledAgents ?? 0],
    ['Connected channel', state.agentStatus.channelId || 'Not configured'],
  ].map(([label, value]) => `<div class="detail-row"><span>${escapeHtml(label)}</span><b>${escapeHtml(value)}</b></div>`).join('') : '<div class="muted-empty">Agent service status unavailable.</div>';
  const jobs = $('#system-control-jobs');
  const latestJobs = (state.desktopJobs || []).slice(0, 8);
  const updated = $('#system-jobs-updated');
  if (updated) updated.textContent = online ? `Updated ${new Date().toLocaleTimeString()}` : 'Not connected';
  if (jobs) jobs.innerHTML = !online ? '<div class="muted-empty">Connect the owner desktop to list host jobs.</div>' : latestJobs.length ? latestJobs.map((job) => `<article class="job-card"><div class="job-status ${job.hasVideo ? 'job-complete' : 'job-pending'}">${job.hasVideo ? '✓' : '◷'}</div><div class="job-copy"><b>${escapeHtml(job.title || job.jobId || 'Generation job')}</b><small>${escapeHtml(job.jobId || '')} · ${escapeHtml(job.status || 'unknown')}</small></div><div class="job-actions"><button type="button" class="button button-secondary" data-job-action="resume" data-job-id="${escapeHtml(job.jobId || '')}">Resume</button></div></article>`).join('') : '<div class="muted-empty">No recent host jobs.</div>';
  renderHardwareHistory(state.hardwareHistory);
}


function formatBytesCompact(value) {
  const bytes = Math.max(0, Number(value) || 0);
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let amount = bytes / 1024;
  let index = 0;
  while (amount >= 1024 && index < units.length - 1) { amount /= 1024; index++; }
  return `${amount.toFixed(amount >= 100 ? 0 : 1)} ${units[index]}`;
}

function renderAnalytics(data) {
  const exportButton = $('#analytics-export'); if (exportButton) exportButton.disabled = !data;
  const overview = data?.overview || {};
  const taskInfo = data?.backgroundTasks || {};
  $('#analytics-conversations').textContent = formatNumber(overview.conversations);
  $('#analytics-message-count').textContent = `${formatNumber(overview.recentMessages)} user messages in the selected period · ${formatNumber(overview.messages)} total messages`;
  $('#analytics-agent-tasks').textContent = formatNumber(taskInfo.recent);
  $('#analytics-agent-success').textContent = taskInfo.successRatePercent == null ? 'No completed or failed tasks in this period' : `${taskInfo.successRatePercent}% completed successfully · ${formatNumber(taskInfo.recentFailed)} failed`;
  $('#analytics-projects').textContent = formatNumber(overview.projects);
  $('#analytics-project-detail').textContent = `${formatNumber(overview.activeProjects)} active · ${formatNumber(overview.tasks)} tasks in workspace`;
  $('#analytics-workflows').textContent = formatNumber(overview.workflowRuns);
  $('#analytics-workflow-detail').textContent = `${formatNumber(overview.workflowLastRunsInPeriod)} workflows with a run in this period`; 
  $('#analytics-active-days').textContent = `${formatNumber(overview.activeDays)} active days`;
  const comparison = data?.comparison;
  const comparisonHost = $('#analytics-comparison');
  if (comparisonHost && comparison) {
    const diff = (current, previous) => {
      const amount = Number(current || 0) - Number(previous || 0);
      return `${amount > 0 ? '+' : ''}${formatNumber(amount)} (${formatNumber(previous)} → ${formatNumber(current)})`;
    };
    comparisonHost.textContent = `Compared with the previous ${comparison.previousPeriodDays}-day period · User messages ${diff(comparison.currentUserMessages, comparison.previousUserMessages)} · Background tasks ${diff(comparison.currentBackgroundTasks, comparison.previousBackgroundTasks)} · Completed tasks ${diff(comparison.currentCompletedBackgroundTasks, comparison.previousCompletedBackgroundTasks)} · Failed tasks ${diff(comparison.currentFailedBackgroundTasks, comparison.previousFailedBackgroundTasks)}.`;
  }

  const daily = Array.isArray(data.daily) ? data.daily : [];
  const max = Math.max(1, ...daily.flatMap((item) => [Number(item.messages) || 0, Number(item.backgroundTasks) || 0, Number(item.workflowRuns) || 0]));
  $('#analytics-activity-chart').innerHTML = daily.length ? daily.map((item, index) => {
    const messages = Math.max(0, Number(item.messages) || 0);
    const tasks = Math.max(0, Number(item.backgroundTasks) || 0);
    const workflows = Math.max(0, Number(item.workflowRuns) || 0);
    const day = new Date(`${item.date}T12:00:00`);
    const label = Number.isNaN(day.getTime()) ? item.date : day.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    const showLabel = daily.length <= 14 || index % Math.ceil(daily.length / 12) === 0 || index === daily.length - 1;
    const height = (value) => `${Math.max(value > 0 ? 4 : 0, Math.round(value / max * 100))}%`;
    return `<div class="analytics-day" title="${escapeHtml(item.date)} · ${messages} messages · ${tasks} background tasks · ${workflows} workflow runs"><div class="analytics-bars"><i class="analytics-bar messages" style="height:${height(messages)}"></i><i class="analytics-bar agent" style="height:${height(tasks)}"></i><i class="analytics-bar workflows" style="height:${height(workflows)}"></i></div><small>${showLabel ? escapeHtml(label) : ''}</small></div>`;
  }).join('') : '<div class="muted-empty">No activity in this period yet.</div>';

  const models = Array.isArray(data.models) ? data.models : [];
  const modelMax = Math.max(1, ...models.map((item) => Number(item.count) || 0));
  $('#analytics-model-list').innerHTML = models.length ? models.map((item) => `<div class="analytics-model-row"><div><b>${escapeHtml(item.model)}</b><small>${formatNumber(item.count)} recorded responses</small></div><span class="analytics-model-track"><i style="width:${Math.min(100, Math.max(0, Number(item.count) || 0) / modelMax * 100)}%"></i></span></div>`).join('') : '<div class="muted-empty">No model usage recorded yet.</div>';
  const modes = Array.isArray(data.modes) ? data.modes : [];
  $('#analytics-mode-list').innerHTML = modes.length ? `<div class="section-kicker">ROUTED MODES</div>${modes.map((item) => `<div class="analytics-mode-row"><span>${escapeHtml(item.mode.toUpperCase())}</span><b>${formatNumber(item.count)}</b></div>`).join('')}` : '<div class="muted-empty">No mode usage recorded yet.</div>';

  $('#analytics-inventory').innerHTML = [
    ['Projects', overview.projects], ['Projects with memory', overview.projectsWithMemory], ['Stored project memory', `${formatNumber(overview.projectMemoryCharacters)} characters`], ['Chats linked to projects', overview.projectLinkedChats], ['Open tasks', overview.openTasks], ['Completed tasks', overview.completedTasks], ['Notes', overview.notes], ['Files', overview.files], ['Stored attachment size', formatBytesCompact(overview.fileBytes)], ['Unread notifications', overview.unreadNotifications], ['Last activity', overview.lastActivityAt ? new Date(overview.lastActivityAt).toLocaleString() : 'No activity recorded']
  ].map(([label, value]) => `<div class="detail-row"><span>${escapeHtml(label)}</span><b>${escapeHtml(value)}</b></div>`).join('');
  const statuses = taskInfo.statuses || {};
  $('#analytics-task-health').innerHTML = ['queued', 'running', 'completed', 'failed', 'cancelled', 'interrupted'].map((status) => `<div class="detail-row"><span>${escapeHtml(status.charAt(0).toUpperCase() + status.slice(1))}</span><b>${formatNumber(statuses[status])}</b></div>`).join('');
}

async function refreshAnalytics() {
  const host = $('#analytics-activity-chart');
  if (!host) return;
  host.innerHTML = '<div class="muted-empty">Loading private usage metrics…</div>';
  $('#analytics-message')?.classList.add('hidden');
  try {
    const days = Number($('#analytics-period')?.value || 30);
    state.analytics = await api(`/api/analytics/summary?days=${[7, 30, 90, 180, 365].includes(days) ? days : 30}`);
    renderAnalytics(state.analytics);
    try { await refreshModelUsage(days); } catch (usageError) { const note = $('#analytics-usage-note'); if (note) note.textContent = `Runtime usage is unavailable: ${usageError.message}`; }
  } catch (error) {
    host.innerHTML = `<div class="muted-empty">${escapeHtml(error.message)}</div>`;
    showFormMessage('#analytics-message', error.message, true);
  }
}

function exportAnalyticsCsv() {
  const data = state.analytics;
  if (!data) { showToast('Load analytics before exporting.', true); return; }
  const rows = [['Section', 'Metric', 'Value']];
  for (const [key, value] of Object.entries(data.overview || {})) rows.push(['Overview', key, value == null ? '' : value]);
  for (const [key, value] of Object.entries(data.backgroundTasks?.statuses || {})) rows.push(['Background task status', key, value]);
  for (const item of data.models || []) rows.push(['Model usage', item.model, item.count]);
  for (const item of data.modes || []) rows.push(['Mode usage', item.mode, item.count]);
  for (const item of state.modelUsage?.models || []) { rows.push(['Ollama usage', `${item.model} prompt tokens`, item.promptTokens]); rows.push(['Ollama usage', `${item.model} completion tokens`, item.completionTokens]); rows.push(['Ollama usage', `${item.model} requests`, item.requests]); }
  for (const item of data.daily || []) { rows.push(['Daily activity', `${item.date} user messages`, item.messages]); rows.push(['Daily activity', `${item.date} background tasks`, item.backgroundTasks]); rows.push(['Daily activity', `${item.date} workflow last-run markers`, item.workflowRuns]); }
  const csv = rows.map((row) => row.map((value) => `"${String(value ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const blob = new Blob([`\ufeff${csv}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a'); link.href = url; link.download = `accidentallysmart-analytics-${data.periodDays || 30}-days-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link); link.click(); link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function renderDevices() {
  const host = $('#device-session-list');
  if (!host) return;
  const devices = Array.isArray(state.devices) ? state.devices : [];
  const otherCount = devices.reduce((total, item) => total + Math.max(0, Number(item.sessionCount || 1) - (item.current ? 1 : 0)), 0);
  $('#revoke-other-devices').disabled = otherCount === 0;
  if (!devices.length) {
    host.innerHTML = '<div class="muted-empty">No active sessions were returned.</div>';
    return;
  }
  host.innerHTML = devices.map((device) => {
    const sessionCount = Math.max(1, Number(device.sessionCount || 1));
    const canRevoke = !device.current || sessionCount > 1;
    const revokeLabel = device.current ? 'Revoke other sessions' : 'Revoke device';
    const presence = device.presence || null;
    const presenceState = ['online', 'recent', 'offline'].includes(presence?.state) ? presence.state : 'unknown';
    const presenceLabel = presenceState === 'online' ? 'DESKTOP ONLINE' : presenceState === 'recent' ? 'RECENTLY SEEN' : presenceState === 'offline' ? 'DESKTOP OFFLINE' : (device.current ? 'THIS SESSION' : 'SESSION ACTIVE');
    const presenceDetails = presence ? ` · App ${presence.appVersion || 'unknown'} · ${presence.platform || 'Unknown OS'} · ${presence.architecture || 'Unknown architecture'} · Sync ${String(presence.syncState || 'stopped').toUpperCase()}${presence.lastHeartbeatAt ? ` · Heartbeat ${new Date(presence.lastHeartbeatAt).toLocaleString()}` : ''}${presence.lastSyncAt ? ` · Last sync ${new Date(presence.lastSyncAt).toLocaleString()}` : ''}` : '';
    const healthClass = presenceState === 'online' ? 'online' : presenceState === 'recent' ? 'recent' : presenceState === 'offline' ? 'offline' : '';
    return `<article class="device-session-row"><div class="device-session-icon">${device.current ? '◉' : '▣'}</div><div class="device-session-copy"><b>${escapeHtml(device.name || 'Unknown device')}</b><small>${sessionCount} active session(s) · First signed in ${device.createdAt ? escapeHtml(new Date(device.createdAt).toLocaleString()) : 'at an unknown time'} · Last active ${device.lastSeenAt ? escapeHtml(new Date(device.lastSeenAt).toLocaleString()) : 'unknown'}${escapeHtml(presenceDetails)}</small>${presence?.syncMessage ? `<small class="device-session-health-detail">${escapeHtml(presence.syncMessage)}</small>` : ''}</div><span class="device-session-state ${healthClass || (device.current ? 'current' : '')}">${presenceLabel}</span><button class="button button-secondary button-small" type="button" data-rename-device="${escapeHtml(device.id)}">Rename</button>${canRevoke ? `<button class="button button-danger button-small" type="button" data-revoke-device="${escapeHtml(device.id)}">${revokeLabel}</button>` : ''}</article>`;
  }).join('');
}

async function refreshDevices() {
  const host = $('#device-session-list');
  if (!host) return;
  host.innerHTML = '<div class="muted-empty">Loading signed-in devices…</div>';
  try {
    const result = await api('/api/devices');
    state.devices = result.devices || [];
    renderDevices();
    $('#device-session-message')?.classList.add('hidden');
  } catch (error) {
    host.innerHTML = `<div class="muted-empty">${escapeHtml(error.message)}</div>`;
  }
}

async function renameDeviceSession(deviceId) {
  const device = state.devices.find(item => item.id === deviceId);
  if (!deviceId || !device) return;
  const entered = window.prompt('Choose a name for this device. This updates all active sessions registered to the same device.', device.name || 'My device');
  if (entered === null) return;
  const name = entered.trim();
  if (!name) { showFormMessage('#device-session-message', 'Enter a device name.', true); return; }
  try {
    const result = await api(`/api/devices/${encodeURIComponent(deviceId)}/name`, { method: 'PATCH', body: JSON.stringify({ name }) });
    showFormMessage('#device-session-message', `Renamed device to “${result.name}”. Updated ${formatNumber(result.updatedSessions)} session(s).`, false);
    await refreshDevices();
  } catch (error) { showFormMessage('#device-session-message', error.message, true); }
}

async function revokeDeviceSession(deviceId) {
  if (!deviceId || !window.confirm('Revoke the other active sessions associated with this device? The current session will be preserved.')) return;
  try {
    const result = await api(`/api/devices/${encodeURIComponent(deviceId)}`, { method: 'DELETE' });
    showFormMessage('#device-session-message', `Revoked ${formatNumber(result.revoked)} session(s).`, false);
    await refreshDevices();
  } catch (error) { showFormMessage('#device-session-message', error.message, true); }
}

async function revokeOtherDevices() {
  const count = state.devices.reduce((total, item) => total + Math.max(0, Number(item.sessionCount || 1) - (item.current ? 1 : 0)), 0);
  if (!count || !window.confirm(`Sign out ${count} other session(s) across your devices? This will preserve the browser session you are using now.`)) return;
  try {
    const result = await api('/api/devices/other', { method: 'DELETE' });
    showFormMessage('#device-session-message', `Signed out ${formatNumber(result.revoked)} other session(s). Your current session is still active.`, false);
    await refreshDevices();
  } catch (error) { showFormMessage('#device-session-message', error.message, true); }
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

async function runDesktopAction(action, extra = {}, messageSelector = '#desktop-action-message') {
  try {
    const result = await api('/api/desktop/factory', { method: 'POST', body: JSON.stringify({ action, ...extra }) });
    showFormMessage(messageSelector, result.message || 'Desktop action completed.', false);
    await refreshDesktopData();
  } catch (error) {
    showFormMessage(messageSelector, error.message, true);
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
  window.addEventListener('pagehide', persistDeveloperDraftsBeforeClose);
  window.addEventListener('beforeunload', event => {
    if (!hasDirtyDeveloperTabs()) return;
    event.preventDefault();
    event.returnValue = '';
  });
  $('#year').textContent = String(new Date().getFullYear());
  $$('[data-open-dashboard]').forEach((button) => button.addEventListener('click', showDashboard));
  window.addEventListener('hashchange', renderProductPage);
  $$('[data-open-public-home]').forEach((button) => button.addEventListener('click', showPublicLanding));
  $('#global-search-input')?.addEventListener('input', () => {
    globalSearchSequence++;
    window.clearTimeout(globalSearchTimer);
    const query = $('#global-search-input').value;
    if (query.trim().length < 2) {
      $('#global-search-results')?.classList.add('hidden');
      if ($('#global-search-results')) $('#global-search-results').innerHTML = '';
      state.globalSearchResults = [];
      return;
    }
    globalSearchTimer = window.setTimeout(() => runWorkspaceSearch(query), 240);
  });
  $('#global-search-input')?.addEventListener('keydown', (event) => { if (event.key === 'Escape') $('#global-search-results')?.classList.add('hidden'); });
  document.addEventListener('click', (event) => { if (!event.target.closest('#global-search')) $('#global-search-results')?.classList.add('hidden'); });
  $('#notifications-mark-all')?.addEventListener('click', async () => {
    try { const result = await api('/api/notifications/read', { method: 'POST', body: JSON.stringify({ all: true }) }); state.notifications = result.notifications || []; renderNotifications(); showToast('All notifications marked as read.', false); }
    catch (error) { showToast(error.message); }
  });
  $('#notifications-clear-read')?.addEventListener('click', clearReadNotifications);
  $('#notifications-filter')?.addEventListener('change', event => { state.notificationFilter = event.target.value; renderNotifications(); });
  $$('.side-link').forEach((button) => button.addEventListener('click', () => setView(button.dataset.view)));
  const profileToggle = $('#profile-toggle');
  const profileOptions = $('#profile-options');
  const showProfile = open => {
    profileOptions.hidden = !open;
    profileToggle.setAttribute('aria-expanded', String(open));
  };
  profileToggle.addEventListener('click', () => showProfile(profileOptions.hidden));
  document.addEventListener('click', event => {
    if (!event.target.closest('.profile-menu') || event.target.closest('#profile-options')) showProfile(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !profileOptions.hidden) { showProfile(false); profileToggle.focus(); }
  });
  $('#agent-chat-only').addEventListener('change', () => { state.highlightTask = ''; renderAgentTasks(); });
  $('#chat-tasks').addEventListener('click', () => {
    state.highlightTask = '';
    $('#agent-chat-only').checked = true;
    $('#agent-task-link').checked = true;
    setView('ai-tasks');
  });
  $('#event-form').addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = $('button[type="submit"]', form);
    button.disabled = true;
    try {
      const startsAt = new Date($('#event-time').value).getTime();
      await api('/api/community/events', { method: 'POST', body: JSON.stringify({
        name: $('#event-name').value, description: $('#event-description').value, startsAt
      }) });
      form.reset();
      if (state.communityLoading) await state.communityLoading.catch(() => {});
      await loadCommunityChat();
      showToast('Community event created.', false);
    } catch (error) { showToast(error.message); }
    finally { button.disabled = false; }
  });
  document.addEventListener('click', async event => {
    const inbox = event.target.closest('[data-open-inbox]');
    const task = event.target.closest('[data-open-task]');
    const draft = event.target.closest('[data-draft-event]');
    const minecraft = event.target.closest('[data-open-minecraft]');
    if (task) {
      state.highlightTask = task.dataset.openTask;
      $('#agent-chat-only').checked = false;
      setView('ai-tasks');
    }
    if (inbox) {
      state.communityActiveType = 'room';
      state.communityActiveUserId = '';
      if (inbox.dataset.openInbox === 'room') setView('community');
      else {
        const opening = openCommunityDm(inbox.dataset.openInbox);
        setView('community');
        await opening;
      }
    }
    if (minecraft) {
      state.focusMinecraft = minecraft.dataset.openMinecraft;
      setView('minecraft');
    }
    if (draft) {
      const item = state.communityEvents.find(entry => entry.id === draft.dataset.draftEvent);
      if (!item) return;
      const format = draft.closest('article').querySelector('select').value;
      draft.disabled = true;
      try {
        if (state.chatsLoading) await state.chatsLoading;
        const chat = await createChat();
        if (!chat) return;
        state.chatsLoaded = true;
        setView('ai');
        const prompt = $('#chat-prompt');
        prompt.value = `Draft a ${format} for our game night, “${item.name}”, on ${new Date(item.startsAt).toLocaleString()}. ${item.description}`.trim();
        prompt.dispatchEvent(new Event('input'));
        prompt.focus();
      } catch (error) { showToast(error.message); }
      finally { draft.disabled = false; }
    }
  });
  $('#minecraft-dashboard-refresh').addEventListener('click', loadConsumerMinecraft);
  minecraftTools.bind();
  $('#minecraft-hosts').addEventListener('click', async event => {
    const tools = event.target.closest('[data-minecraft-tools]');
    if (tools) {
      const row = tools.closest('[data-host-id][data-server-id]');
      minecraftTools.open(row.dataset.hostId, row.dataset.serverId);
      return;
    }
    const button = event.target.closest('[data-host-action]');
    if (!button || minecraftActionSubmitting) return;
    const row = button.closest('[data-host-id][data-server-id]');
    const action = button.dataset.hostAction;
    const backup = action === 'restore' ? $('[data-host-backup]', row)?.value : undefined;
    if (action === 'restore' && !window.confirm(`Restore this world from ${backup}? The host will back up the current world first.`)) return;
    minecraftActionSubmitting = true;
    button.disabled = true;
    try {
      const { command } = await api(`/api/minecraft/hosts/${encodeURIComponent(row.dataset.hostId)}/actions`, {
        method: 'POST', body: JSON.stringify({ action, server: row.dataset.serverId, backup })
      });
      if (minecraftHostRequest) await minecraftHostRequest.catch(() => {});
      const host = state.consumerMinecraftHosts.find(item => item.id === row.dataset.hostId);
      if (host) host.command = command;
      renderConsumerMinecraft();
      loadConsumerMinecraft();
    } catch (error) { showToast(error.message); }
    finally { minecraftActionSubmitting = false; if (button.isConnected) button.disabled = false; }
  });
  $('#developer-refresh')?.addEventListener('click', () => loadDeveloperFolder(state.developerPath).catch(error => showToast(error.message)));
  $('#developer-new-file')?.addEventListener('click', () => createDeveloperEntry('create-file').catch(error => showToast(error.message)));
  $('#developer-new-folder')?.addEventListener('click', () => createDeveloperEntry('create-folder').catch(error => showToast(error.message)));
  $('#developer-up')?.addEventListener('click', () => loadDeveloperFolder(state.developerPath.split('/').slice(0, -1).join('/')).catch(error => showToast(error.message)));
  $('#developer-quick-open-button')?.addEventListener('click', openDeveloperQuickOpen);
  $('#developer-file-filter')?.addEventListener('input', applyDeveloperFileFilter);
  $('#developer-quick-open-search')?.addEventListener('input', queueDeveloperQuickOpenSearch);
  $('#developer-quick-open-mode')?.addEventListener('change', queueDeveloperQuickOpenSearch);
  $('#developer-quick-open-search')?.addEventListener('keydown', event => {
    if (event.key === 'ArrowDown') { event.preventDefault(); $('.developer-quick-open-row:not(:disabled)')?.focus(); }
    else if (event.key === 'Enter') {
      event.preventDefault();
      const first = $('.developer-quick-open-row:not(:disabled)');
      if (first) first.click();
    }
  });
  $('#developer-quick-open-results')?.addEventListener('keydown', event => {
    if (event.key === 'ArrowUp' && event.target === $('.developer-quick-open-row:not(:disabled)')) { event.preventDefault(); $('#developer-quick-open-search')?.focus(); }
  });
  $('#developer-quick-open-results')?.addEventListener('click', event => {
    const button = event.target.closest('[data-quick-open-file]');
    if (!button) return;
    $('#developer-quick-open')?.close();
    openDeveloperFile(button.dataset.quickOpenFile || '', Number(button.dataset.quickOpenLine || 0)).catch(error => showToast(error.message));
  });
  $('#developer-save')?.addEventListener('click', () => saveDeveloperFile().catch(error => showToast(error.message)));
  $('#developer-save-all')?.addEventListener('click', () => saveAllDeveloperFiles().catch(error => showToast(error.message)));
  $('#developer-reload-file')?.addEventListener('click', () => reloadDeveloperFile().catch(error => showToast(error.message)));
  $('#developer-review-diff')?.addEventListener('click', reviewDeveloperDiff);
  $('#developer-close-diff')?.addEventListener('click', () => { state.developerDiffVisible = false; $('#developer-diff-panel')?.classList.add('hidden'); });
  $('#developer-file-list')?.addEventListener('click', event => {
    const rename = event.target.closest('[data-developer-rename]');
    if (rename) { renameDeveloperEntry(rename.dataset.developerRename || '').catch(error => showToast(error.message)); return; }
    const remove = event.target.closest('[data-developer-delete]');
    if (remove) { deleteDeveloperEntry(remove.dataset.developerDelete || '').catch(error => showToast(error.message)); return; }
    const button = event.target.closest('[data-developer-open]'); if (!button) return;
    const targetPath = button.dataset.developerOpen || '';
    if (button.dataset.developerDirectory === '1') loadDeveloperFolder(targetPath).catch(error => showToast(error.message));
    else openDeveloperFile(targetPath).catch(error => showToast(error.message));
  });
  $('#developer-editor-tabs')?.addEventListener('click', event => {
    const close = event.target.closest('[data-developer-close-tab]');
    if (close) { event.stopPropagation(); closeDeveloperTab(close.dataset.developerCloseTab || ''); return; }
    const activate = event.target.closest('[data-developer-activate-tab]');
    if (activate) activateDeveloperTab(activate.dataset.developerActivateTab || '');
  });
  $('#developer-editor-content')?.addEventListener('input', event => {
    state.developerContent = event.currentTarget.value;
    state.developerDirty = state.developerContent !== state.developerSavedContent;
    const activeTab = getActiveDeveloperTab();
    if (activeTab) { activeTab.content = state.developerContent; activeTab.dirty = state.developerDirty; queueDeveloperDraftWrite(activeTab); }
    renderDeveloperTabs();
    if ($('#developer-editor-state')) $('#developer-editor-state').textContent = state.developerDirty ? 'UNSAVED CHANGES' : 'SAVED';
    if ($('#developer-save')) $('#developer-save').disabled = !state.developerDirty;
    const dirtyCount = state.developerTabs.filter(tab => tab.dirty).length;
    if ($('#developer-save-all')) {
      $('#developer-save-all').disabled = dirtyCount === 0 || state.developerSaveAllInFlight;
      $('#developer-save-all').textContent = state.developerSaveAllInFlight ? 'Saving all…' : (dirtyCount ? `Save all (${dirtyCount})` : 'Save all');
    }
    if ($('#developer-review-diff')) $('#developer-review-diff').disabled = !state.developerDirty;
    if (state.developerDiffVisible) reviewDeveloperDiff();
  });
  document.addEventListener('keydown', event => {
    if (!(event.ctrlKey || event.metaKey) || state.view !== 'developer') return;
    if (event.key.toLowerCase() === 'p') { event.preventDefault(); openDeveloperQuickOpen(); }
    else if (event.key.toLowerCase() === 's' && event.shiftKey) { event.preventDefault(); saveAllDeveloperFiles().catch(error => showToast(error.message)); }
    else if (event.key.toLowerCase() === 's') { event.preventDefault(); saveDeveloperFile().catch(error => showToast(error.message)); }
  });
  $$('[data-dev-diagnostic]').forEach(button => button.addEventListener('click', () => runDeveloperDiagnostic(button.dataset.devDiagnostic)));
  $('#developer-audit-refresh')?.addEventListener('click', () => refreshProjectAudit().catch(error => showToast(error.message)));
  $('#developer-sync-issues-refresh')?.addEventListener('click', () => refreshProjectSyncIssues().catch(error => showToast(error.message)));
  $('#developer-backups-refresh')?.addEventListener('click', () => refreshProjectBackups().catch(error => showToast(error.message)));
  $('#developer-backups-list')?.addEventListener('click', event => handleProjectBackupActionClick(event).catch(error => showToast(error.message)));
  $('#backup-retention-preview')?.addEventListener('click', () => previewProjectBackupRetention().catch(error => showToast(error.message)));
  $('#backup-retention-apply')?.addEventListener('click', () => applyProjectBackupRetention().catch(error => showToast(error.message)));
  $('#developer-sync-issues-status')?.addEventListener('change', () => refreshProjectSyncIssues().catch(error => showToast(error.message)));
  $('#developer-sync-issues-list')?.addEventListener('click', (event) => handleProjectSyncIssueClick(event).catch(error => showToast(error.message)));
  $('#model-profile-save')?.addEventListener('click', saveModelProfiles);
  $('#developer-audit-action')?.addEventListener('change', () => refreshProjectAudit().catch(error => showToast(error.message)));
  $('#developer-audit-search')?.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); refreshProjectAudit().catch(error => showToast(error.message)); } });
  $('#developer-audit-export')?.addEventListener('click', () => exportProjectAuditCsv());
  $('#analytics-refresh')?.addEventListener('click', refreshAnalytics);
  $('#analytics-period')?.addEventListener('change', refreshAnalytics);
  $('#analytics-export')?.addEventListener('click', exportAnalyticsCsv);
  $('#refresh-system-control')?.addEventListener('click', async () => { try { state.platform = await api('/api/platform/status'); await refreshDesktopData(); } catch (error) { renderSystemControlCenter(error.message); } });
  $('#hardware-history-refresh')?.addEventListener('click', () => refreshHardwareHistory().catch(error => showToast(error.message)));
  $('#hardware-history-hours')?.addEventListener('change', () => refreshHardwareHistory().catch(error => showToast(error.message)));
  $('#hardware-alert-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const submit = $('button[type="submit"]', form);
    if (submit) submit.disabled = true;
    try {
      const thresholds = Object.fromEntries($$('[data-hardware-threshold]', form).map(input => [input.dataset.hardwareThreshold, input.value.trim() || null]));
      const result = await api('/api/desktop/hardware-alerts', { method: 'POST', body: JSON.stringify({ thresholds }) });
      state.hardwareHistory = { ...(state.hardwareHistory || {}), alerts: result.alerts };
      renderHardwareAlerts(result.alerts);
      showToast('Hardware alert thresholds saved.', false);
    } catch (error) { showToast(error.message); }
    finally { if (submit) submit.disabled = false; }
  });
  $$('[data-system-action]').forEach((button) => button.addEventListener('click', () => runDesktopAction(button.dataset.systemAction, {}, '#system-control-message')));
  $('#system-game-mode-toggle')?.addEventListener('click', () => { if (state.desktopStatus) runDesktopAction('game-mode', { enabled: !state.desktopStatus.gameMode }, '#system-control-message'); });
  $('#devices-refresh')?.addEventListener('click', refreshDevices);
  $('#revoke-other-devices')?.addEventListener('click', revokeOtherDevices);
  $$('[data-open-view]').forEach((button) => button.addEventListener('click', () => setView(button.dataset.openView)));
  document.addEventListener('click', (event) => {
    const card = event.target.closest('[data-select-guild]');
    if (!card) return;
    const guildId = card.dataset.selectGuild;
    if (!state.guilds.some(guild => guild.id === guildId && guild.moderationReady)) return;
    const loading = loadGuild(guildId);
    setView('moderation', { skipGuildLoad: true });
    void loading;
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
  $('#automation-trigger')?.addEventListener('change', () => {
    const enableLabel = $('.automation-enable-label');
    const trigger = $('#automation-trigger').value;
    if (enableLabel) enableLabel.classList.toggle('hidden', trigger === 'manual');
    const copy = $('#automation-enable-copy');
    if (copy) copy.textContent = trigger === 'task-due' ? 'Enable when a task becomes due' : trigger === 'job-failed' ? 'Enable when a background task fails' : 'Enable when a hardware alert fires';
  });
  $('#automation-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const title = $('#automation-name').value.trim();
    if (!title) return;
    const now = Date.now();
    const trigger = $('#automation-trigger').value;
    const enabled = trigger !== 'manual' && Boolean($('#automation-enabled')?.checked);
    const description = $('#automation-description').value.trim();
    const action = $('#automation-action').value;
    const form = $('#automation-form');
    const editingId = form.dataset.editingId;
    const submit = $('#automation-submit');
    submit.disabled = true;
    let saved = false;
    if (editingId) {
      saved = await mutateWorkspace((workspace) => {
        const workflow = workspace.automations.find((item) => item.id === editingId);
        if (!workflow) return;
        workflow.versions = [...(workflow.versions || []), workflowConfigurationSnapshot(workflow, now)].slice(-20);
        Object.assign(workflow, { title, description, trigger, action, enabled, status: enabled ? 'ready' : 'draft', updatedAt: now });
      });
    } else {
      saved = await mutateWorkspace((workspace) => workspace.automations.unshift({ id: newLocalId(), title, description, trigger, action, enabled, status: enabled ? 'ready' : 'draft', createdAt: now, runCount: 0, triggeredTaskIds: [], triggeredEventIds: [], versions: [] }));
    }
    if (saved) resetWorkflowEditor();
    submit.disabled = false;
  });
  $('#automation-cancel-edit')?.addEventListener('click', resetWorkflowEditor);

  $('#notification-preferences-save')?.addEventListener('click', async (event) => {
    const button = event.currentTarget;
    const preferences = Object.fromEntries($$('[data-notification-preference]').map((input) => [input.dataset.notificationPreference, input.checked]));
    button.disabled = true;
    const saved = await mutateWorkspace((workspace) => { workspace.notificationPreferences = { ...workspace.notificationPreferences, ...preferences }; });
    const status = $('#notification-preferences-status');
    if (status) status.textContent = saved ? 'Delivery preferences saved to your account.' : 'Save failed. Your previous preferences are still active.';
    button.disabled = false;
  });
  $$('[data-notification-preference]').forEach((input) => input.addEventListener('change', () => {
    const status = $('#notification-preferences-status');
    if (status) status.textContent = 'Unsaved changes';
  }));

  $('#agent-task-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const prompt = $('#agent-task-prompt').value.trim();
    if (!prompt) return;
    const button = $('#agent-task-submit');
    button.disabled = true; button.textContent = 'Queueing…';
    try {
      const chatId = $('#agent-task-link').checked ? state.activeChat?.id : '';
      await api('/api/agent/tasks', { method: 'POST', body: JSON.stringify({ title: $('#agent-task-title').value.trim(), prompt, mode: $('#agent-task-mode').value, chatId }) });
      $('#agent-task-form').reset();
      await Promise.allSettled([loadAgentTasks(), loadNotifications()]);
      showToast('Background task queued. It will continue on the host while you use other pages.', false);
    } catch (error) { showToast(error.message); }
    finally { button.disabled = false; button.textContent = 'Queue task →'; }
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
  $('#community-chat-form')?.addEventListener('submit', sendCommunityMessage);
  $('#community-refresh')?.addEventListener('click', () => loadCommunityChat().catch(() => {}));
  $('#community-member-search')?.addEventListener('input', renderCommunityChat);
  $('#community-chat-input')?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); $('#community-chat-form')?.requestSubmit(); }
  });
  $('#community-chat-input')?.addEventListener('input', () => {
    const input = $('#community-chat-input'); input.style.height = 'auto'; input.style.height = `${Math.min(input.scrollHeight, 150)}px`;
  });
  $('[data-community-room]')?.addEventListener('click', () => {
    state.communityActiveType = 'room'; state.communityActiveUserId = ''; state.communityActiveUser = null; state.communityMessages = [];
    renderCommunityChat();
    loadCommunityChat().catch(() => {});
  });
  document.addEventListener('click', (event) => {
    const contact = event.target.closest('[data-community-dm]');
    if (contact) openCommunityDm(contact.dataset.communityDm);
  });
  $('#new-chat').addEventListener('click', createChat);
  $('#save-chat').addEventListener('click', async event => {
    const chat = state.activeChat;
    if (!chat) return;
    const button = event.currentTarget;
    button.disabled = true;
    try { await setChatFavorite(chat.id, !chat.favorite); }
    catch (error) { showToast(error.message); }
    finally { button.disabled = !state.activeChat; }
  });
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
  $('#chat-project-context')?.addEventListener('change', async (event) => {
    if (!state.activeChat) return;
    const select = event.currentTarget; select.disabled = true;
    try { const result = await api(`/api/chats/${encodeURIComponent(state.activeChat.id)}`, { method: 'PATCH', body: JSON.stringify({ projectId: select.value }) }); state.activeChat = result.chat; updateChatSummary(state.activeChat); renderChatApp(); showToast(select.value ? 'Project memory linked to this chat.' : 'Project context removed from this chat.', false); }
    catch (error) { showToast(error.message); renderChatApp(); }
  });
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
    if (openChatButton) {
      try {
        if (state.chatsLoading) await state.chatsLoading;
        await openChat(openChatButton.dataset.openChat, true);
        state.chatsLoaded = true;
        setView('ai');
      } catch (error) { showToast(error.message); }
      return;
    }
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
    const memoryHistoryButton = event.target.closest('[data-project-memory-history]');
    if (memoryHistoryButton) { await loadProjectMemoryHistory(memoryHistoryButton.dataset.projectMemoryHistory); return; }
    const restoreMemoryButton = event.target.closest('[data-restore-project-memory]');
    if (restoreMemoryButton) { await restoreProjectMemory(restoreMemoryButton.dataset.restoreProjectMemory, restoreMemoryButton.dataset.memoryVersion, restoreMemoryButton); return; }
    const workflowHistoryButton = event.target.closest('[data-workflow-history]');
    if (workflowHistoryButton) { await loadWorkflowRunHistory(workflowHistoryButton.dataset.workflowHistory); return; }
    const editWorkflowButton = event.target.closest('[data-edit-workflow]');
    if (editWorkflowButton) { editWorkflow(editWorkflowButton.dataset.editWorkflow); return; }
    const restoreWorkflowButton = event.target.closest('[data-restore-workflow-version]');
    if (restoreWorkflowButton) { restoreWorkflowVersion(restoreWorkflowButton.dataset.restoreWorkflowVersion, restoreWorkflowButton.dataset.versionId); return; }
    const saveProjectMemoryButton = event.target.closest('[data-save-project-memory]');
    if (saveProjectMemoryButton) {
      const projectId = saveProjectMemoryButton.dataset.saveProjectMemory;
      const editor = saveProjectMemoryButton.closest('.project-memory-editor');
      const memory = editor?.querySelector('textarea[data-project-memory]')?.value || '';
      saveProjectMemoryButton.disabled = true;
      await mutateWorkspace((workspace) => { const project = workspace.projects.find((item) => item.id === projectId); if (project) project.memory = memory; });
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

  document.addEventListener('click', async (event) => {
    const runWorkflowButton = event.target.closest('[data-run-workflow]');
    if (runWorkflowButton) {
      runWorkflowButton.disabled = true;
      try {
        const result = await api(`/api/workflows/${encodeURIComponent(runWorkflowButton.dataset.runWorkflow)}/run`, { method: 'POST', body: JSON.stringify({}) });
        if (result.workspace) { state.workspace = result.workspace; renderWorkspace(); }
        await Promise.allSettled([loadAgentTasks(), loadNotifications()]);
        showToast(result.message || 'Workflow executed.', false);
      } catch (error) { showToast(error.message); }
      finally { runWorkflowButton.disabled = false; }
      return;
    }
    const cancelTaskButton = event.target.closest('[data-cancel-agent-task]');
    if (cancelTaskButton) {
      cancelTaskButton.disabled = true;
      try { await api(`/api/agent/tasks/${encodeURIComponent(cancelTaskButton.dataset.cancelAgentTask)}/cancel`, { method: 'POST', body: JSON.stringify({}) }); await loadAgentTasks(); showToast('Cancellation requested.', false); }
      catch (error) { showToast(error.message); }
      finally { cancelTaskButton.disabled = false; }
      return;
    }

    const retryTaskButton = event.target.closest('[data-retry-agent-task]');
    if (retryTaskButton) {
      retryTaskButton.disabled = true;
      try { await api(`/api/agent/tasks/${encodeURIComponent(retryTaskButton.dataset.retryAgentTask)}/retry`, { method: 'POST', body: JSON.stringify({}) }); await loadAgentTasks(); await loadNotifications(); showToast('A retry has been queued.', false); }
      catch (error) { showToast(error.message); }
      finally { retryTaskButton.disabled = false; }
      return;
    }
    const favoriteButton = event.target.closest('[data-favorite-kind][data-favorite-id]');
    if (favoriteButton) {
      const key = favoriteButton.dataset.favoriteKind;
      const id = favoriteButton.dataset.favoriteId;
      if (key === 'chats') {
        try { await setChatFavorite(id, false); }
        catch (error) { showToast(error.message); }
        return;
      }
      if (!['tasks', 'projects', 'notes', 'automations'].includes(key)) return;
      mutateWorkspace((workspace) => { const item = workspace[key].find((entry) => entry.id === id); if (item) item.favorite = !item.favorite; });
      return;
    }
    const toggleWorkflowButton = event.target.closest('[data-toggle-workflow]');
    if (toggleWorkflowButton) {
      const id = toggleWorkflowButton.dataset.toggleWorkflow;
      mutateWorkspace((workspace) => {
        const workflow = workspace.automations.find((item) => item.id === id && item.trigger !== 'manual');
        if (workflow) { workflow.versions = [...(workflow.versions || []), workflowConfigurationSnapshot(workflow)].slice(-20); workflow.enabled = !workflow.enabled; workflow.status = workflow.enabled ? 'ready' : 'draft'; }
      });
      return;
    }
    const readNotificationButton = event.target.closest('[data-read-notification]');
    if (readNotificationButton) {
      readNotificationButton.disabled = true;
      try { const result = await api('/api/notifications/read', { method: 'POST', body: JSON.stringify({ id: readNotificationButton.dataset.readNotification }) }); state.notifications = result.notifications || []; renderNotifications(); }
      catch (error) { showToast(error.message); }
      finally { readNotificationButton.disabled = false; }
      return;
    }
    const deleteNotificationButton = event.target.closest('[data-delete-notification]');
    if (deleteNotificationButton) {
      deleteNotificationButton.disabled = true;
      await deleteNotification(deleteNotificationButton.dataset.deleteNotification);
      return;
    }
    const searchResultButton = event.target.closest('[data-search-result]');
    if (searchResultButton) {
      const item = state.globalSearchResults[Number(searchResultButton.dataset.searchResult)];
      $('#global-search-results')?.classList.add('hidden');
      if (!item) return;
      setView(item.targetView || 'projects');
      if (item.chatId) await openChat(item.chatId).catch((error) => showToast(error.message));
      return;
    }
    const openFavoriteButton = event.target.closest('[data-open-favorite]');
    if (openFavoriteButton) { setView(openFavoriteButton.dataset.openFavorite || 'projects'); return; }
  });

  document.addEventListener('click', async (event) => {
    const renameButton = event.target.closest('[data-rename-device]');
    if (renameButton) {
      renameButton.disabled = true;
      await renameDeviceSession(renameButton.dataset.renameDevice);
      renameButton.disabled = false;
      return;
    }
    const revokeButton = event.target.closest('[data-revoke-device]');
    if (revokeButton) {
      revokeButton.disabled = true;
      await revokeDeviceSession(revokeButton.dataset.revokeDevice);
      revokeButton.disabled = false;
    }
  });

  $('#logout-button').addEventListener('click', async () => {
    if (state.developerTabs.some(tab => tab.saving)) { showToast('Wait for the current host file save to finish before signing out.'); return; }
    if (hasDirtyDeveloperTabs() && !window.confirm('You have unsaved project files. Sign out and discard those unsaved editor buffers?')) return;
    const userId = String(state.me?.user?.id || '');
    if (userId) {
      cancelDeveloperDraftWrites(userId);
      try { await removeAllDeveloperDrafts(userId); }
      catch (error) { showToast(`The browser could not clear local recovery drafts: ${error.message}`); }
    }
    clearDeveloperBuffers();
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
  state.backendOnline = online;
  element.classList.toggle('offline', !online);
  element.innerHTML = `<i></i> ${escapeHtml(label || (online ? 'CONNECTED' : 'OFFLINE'))}`;
  const sync = $('#sync-state');
  if (sync) {
    sync.textContent = online ? 'SYNCED' : 'OFFLINE CACHE';
    sync.classList.toggle('offline', !online);
  }
  renderHomeStatus();
  renderHome();
}

function renderHomeStatus() {
  const status = $('#home-status');
  const backend = state.backendOnline === undefined ? 'checking' : state.backendOnline ? 'online' : 'offline';
  const ai = !state.backendOnline ? 'unreachable' : state.chatModels ? state.chatModels.runtimeOnline ? 'online' : 'offline' : 'checking';
  status.textContent = `Backend ${backend} · AI host ${ai}`;
}

function loadMeIntoDashboard(data, offline = false) {
  state.me = data;
  updateLandingSessionState();
  state.guilds = data.guilds || [];
  renderProfile();
  renderGuildCards();
  renderProductPage();
  setConnectionState(!offline, offline ? 'BACKEND OFFLINE' : 'API CONNECTED');
  setView('overview');
  $('#settings-account').innerHTML = `
    <div class="detail-row"><span>Discord account</span><b>${escapeHtml(data.user.global_name || data.user.username || 'Discord user')}</b></div>
    <div class="detail-row"><span>Discord user ID</span><b>${escapeHtml(data.user.id)}</b></div>
    <div class="detail-row"><span>Session expires</span><b>${data.sessionExpiresAt ? escapeHtml(new Date(data.sessionExpiresAt).toLocaleString()) : 'Managed by server'}</b></div>
    <div class="detail-row"><span>Browser login</span><b>Persistent until sign-out / expiry</b></div>`;
}

async function loadWorkspace() {
  const result = await api('/api/workspace');
  state.workspace = result.workspace || state.workspace;
  state.notifications = state.workspace.notifications || [];
  renderWorkspace();
  await Promise.allSettled([loadAgentTasks(), loadNotifications()]);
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
      state.activeChatId = activeId;
      renderWorkspace();
      showToast('Your workspace was updated from another device.', false);
    }
    const wasOffline = state.backendOnline === false;
    setConnectionState(true, 'API CONNECTED');
    if (wasOffline) { refreshPlatformStatus(); refreshHome(); }
  } catch (error) {
    if (error.networkError || error.status >= 500) setConnectionState(false, 'BACKEND OFFLINE');
  } finally { workspaceSyncBusy = false; }
}

function startWorkspaceSync() {
  if (workspaceSyncTimer) return;
  workspaceSyncTimer = window.setInterval(refreshWorkspaceFromServer, 20000);
  if (!backgroundRefreshTimer) backgroundRefreshTimer = window.setInterval(() => {
    if (document.hidden || !getApiToken()) return;
    loadAgentTasks().catch(() => {});
    loadNotifications().catch(() => {});
    if (Date.now() - state.communityPollAt >= (state.view === 'community' ? 4000 : 12000))
      loadCommunityChat(true).catch(() => {});
    if (state.view === 'minecraft') loadConsumerMinecraft();
  }, 5000);
  window.setInterval(() => {
    if (document.hidden || !getApiToken()) return;
    if (state.view === 'overview') refreshHome();
    else if (state.view === 'ai' || state.view === 'ai-tasks') loadChatModels();
  }, 20000);
  window.addEventListener('focus', refreshWorkspaceFromServer);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { refreshWorkspaceFromServer(); if (state.view === 'community') loadCommunityChat(true).catch(() => {}); } });
}

async function refreshPlatformStatus() {
  try {
    state.platform = await api('/api/platform/status');
    const userId = String(state.me?.user?.id || '');
    if (userId) {
      try { await removeDeveloperDraftsExcept(state.platform.isDesktopOwner ? userId : ''); }
      catch { /* Draft recovery is optional; keep the host status available. */ }
    }
    await restoreDeveloperDrafts();
    for (const link of $$('[data-owner-nav]')) link.classList.toggle('hidden', !state.platform.isDesktopOwner);
    if (state.view === 'developer') renderDeveloperStudio();
    const online = Boolean(state.platform.desktopOnline);
    setConnectionState(true, 'API CONNECTED');
    if ($('#ai-connection-label')) { $('#ai-connection-label').textContent = online ? (state.platform.isDesktopOwner ? 'DESKTOP ONLINE' : 'HOST ONLINE') : 'DESKTOP OFFLINE'; $('#ai-connection-label').classList.toggle('connected-chip', online); }
    if (state.platform.isDesktopOwner && online) await refreshDesktopData();
    renderDesktopStatus();
    renderSettingsServices();
    if (state.platform.isDesktopOwner) await loadOwnerWorkspaces();
  } catch (error) {
    if (error.networkError || error.status >= 500) setConnectionState(false, 'BACKEND OFFLINE');
    if ($('#ai-connection-label')) $('#ai-connection-label').textContent = 'CONNECTION UNAVAILABLE';
    renderSettingsServices(error.message);
  }
}

async function initialize() {
  bindEvents();

  const params = new URLSearchParams(window.location.search);
  let desktopIntent = null;
  try { desktopIntent = readDesktopLoginIntent(params); }
  catch (error) { showLanding(); showToast(error.message || 'Invalid desktop sign-in request.'); return; }
  configureLoginLinks(desktopIntent);
  if(!window.ASS_CONFIG?.preview)loadDesktopReleaseInfo().catch(() => {});

  if (desktopIntent) {
    if (getApiToken()) {
      try {
        await handoffExistingWebsiteSession(desktopIntent);
        return; // navigation to the desktop callback has started
      } catch (error) {
        if (error.status !== 401) {
          showLanding();
          showToast(error.networkError
            ? 'Your website login is saved, but the A.S.S. host is offline. Reopen the desktop login when the host is available.'
            : (error.message || 'Could not reuse your website login for this desktop.'));
          return;
        }
        // A stale website token is cleared by api(); let the user sign in again below.
      }
    }
    window.history.replaceState({}, '', '#dashboard');
    renderProductPage();
    showToast('Sign in with Discord on this website to finish connecting the desktop app.', false);
    return;
  }

  const fragment = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  if (params.get('login') === 'failed') showToast('Discord sign-in did not complete. Please try again.');
  if (params.get('login') === 'rate-limited') showToast('Discord is temporarily rate limiting sign-in. Wait a moment before trying again.');
  if (params.get('login') === 'not-configured') showToast('Discord login is not configured on the A.S.S. host yet. Try again when the host is available.');
  if (params.get('setup') === 'discord') showToast('Discord login is not configured on the A.S.S. host yet.');

  const handoffCode = fragment.get('oauth_code');
  const handoffState = fragment.get('oauth_state');
  if (handoffCode) {
    window.history.replaceState({}, document.title, window.location.pathname + '#dashboard');
    try {
      await exchangeOAuthCode(handoffCode, handoffState);
      if(handoffState && sessionStorage.getItem('arcade-login-state')===handoffState){
        sessionStorage.removeItem('arcade-login-state');
        sessionStorage.setItem('arcade-return',sessionStorage.getItem('arcade-selection')||'storm');
        history.replaceState({},document.title,location.pathname+'#games');
      }
      localStorage.removeItem(ME_CACHE_KEY);
      showToast('Discord account connected. Your login will persist between refreshes.', false);
    } catch (error) {
      sessionStorage.removeItem(BROWSER_STATE_KEY);
      showLanding();
      showToast(error.message || 'Could not finish Discord sign-in. Please try again.');
      return;
    }
  } else if (params.has('login') || params.has('setup')) {
    window.history.replaceState({}, document.title, window.location.pathname + '#dashboard');
  }

  renderProductPage();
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
      state.workspace = { revision: 0, projects: [], tasks: [], notes: [], automations: [], conversations: [], files: [], notifications: [] };
      renderWorkspace();
      startWorkspaceSync();
      return;
    }
    showLanding();
    if (error.status === 401 || !getApiToken()) return;
    if (error.networkError) showToast('The A.S.S. host is temporarily offline. Your login was kept; refresh when the host reconnects.');
    else showToast(error.message || 'Could not load your A.S.S. workspace. Your login was kept.');
  }
}

document.addEventListener('DOMContentLoaded', initialize);

// Keep device presence current while the account security screen is open. Desktop
// heartbeats arrive independently; this refresh only reloads their server-side status.
window.setInterval(() => {
  if (state.view === 'settings' && !document.hidden && getApiToken()) refreshDevices().catch(() => {});
}, 45_000);


// Collect one hardware sample per minute while the owner actively views the System Control Center.
window.setInterval(() => {
  if (state.view === 'system' && !document.hidden && getApiToken() && state.platform?.isDesktopOwner) {
    refreshHardwareHistory().catch(() => {});
  }
}, 60_000);
