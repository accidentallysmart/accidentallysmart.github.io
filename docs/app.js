'use strict';

const state = { me: null, guilds: [], selectedGuildId: '', guildData: null, view: 'overview' };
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
  const toast = $('#landing-alert');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.toggle('toast-error', isError);
  toast.classList.remove('hidden');
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => toast.classList.add('hidden'), 6000);
}

async function api(url, options = {}) {
  const response = await fetch(url, {
    credentials: 'same-origin',
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && url !== '/api/me') showLanding();
    throw new Error(payload.error || `Request failed (${response.status}).`);
  }
  return payload;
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
  $$('.dash-view').forEach((element) => element.classList.add('hidden'));
  $(`#view-${view}`)?.classList.remove('hidden');
  $$('.side-link').forEach((button) => button.classList.toggle('active', button.dataset.view === view));
  const names = { overview: 'Overview', account: 'My account', moderation: 'Moderation' };
  $('#current-breadcrumb').textContent = names[view] || 'Overview';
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

  const picker = $('#guild-picker');
  const previous = state.selectedGuildId;
  picker.innerHTML = '<option value="">Choose a server</option>' + manageable.map((guild) => `<option value="${escapeHtml(guild.id)}">${escapeHtml(guild.name)}</option>`).join('');
  if (manageable.some((guild) => guild.id === previous)) picker.value = previous;
  else if (manageable.length === 1) picker.value = manageable[0].id;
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
  $('#welcome-line').textContent = `Welcome back, ${displayName}. Here’s what’s happening across your communities.`;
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
  $('#guild-picker').value = guild.id;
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
  $('#guild-picker').addEventListener('change', (event) => loadGuild(event.target.value));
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

  $('#logout-button').addEventListener('click', async () => {
    try { await api('/auth/logout', { method: 'POST', body: JSON.stringify({}) }); }
    catch { /* local cookie is still cleared by the endpoint where possible */ }
    window.location.assign('/');
  });
}

async function initialize() {
  bindEvents();
  const params = new URLSearchParams(window.location.search);
  if (params.get('login') === 'failed') showToast('Discord sign-in did not complete. Please try again.');
  if (params.get('setup') === 'discord') showToast('Discord login is not configured yet. Copy website/.env.example to website/.env and add your OAuth application ID and secret.');
  if (params.has('login') || params.has('setup')) window.history.replaceState({}, document.title, '/');
  try {
    const data = await api('/api/me');
    state.me = data;
    state.guilds = data.guilds || [];
    renderProfile();
    renderGuildCards();
    showDashboard();
    setView('overview');
    if ($('#guild-picker').value) await loadGuild($('#guild-picker').value);
  } catch (error) {
    showLanding();
    if (error.message && error.message !== 'Please sign in with Discord to continue.') {
      // The landing page stays usable when OAuth is not configured yet.
      if (error.message.includes('not configured')) showToast(error.message);
    }
  }
}

document.addEventListener('DOMContentLoaded', initialize);
