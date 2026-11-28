'use strict';

// A.S.S. dashboard backend. Uses Node's built-in modules only.
// Secrets stay server-side; the browser never receives the Discord bot token or client secret.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');

const ROOT = __dirname;

function loadDotEnv() {
  const envPath = path.join(ROOT, '.env');
  if (!fs.existsSync(envPath)) return;
  for (const rawLine of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const splitAt = line.indexOf('=');
    if (splitAt < 1) continue;
    const key = line.slice(0, splitAt).trim();
    let value = line.slice(splitAt + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    if (!(key in process.env)) process.env[key] = value;
  }
}

loadDotEnv();
const PUBLIC_DIR = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT || 3000);
const APP_ORIGIN = (process.env.APP_ORIGIN || `http://localhost:${PORT}`).replace(/\/$/, '');
const CLIENT_ID = (process.env.DISCORD_CLIENT_ID || '').trim();
const CLIENT_SECRET = (process.env.DISCORD_CLIENT_SECRET || '').trim();
const PROJECT_SETTINGS_PATH = path.resolve(ROOT, '..', 'settings.json');
let settingsBotToken = '';
try { settingsBotToken = JSON.parse(fs.readFileSync(PROJECT_SETTINGS_PATH, 'utf8')).discord_bot_token || ''; } catch { /* project settings are optional */ }
const BOT_TOKEN = (process.env.DISCORD_BOT_TOKEN || settingsBotToken || '').trim();
const REDIRECT_URI = (process.env.DISCORD_REDIRECT_URI || `${APP_ORIGIN}/auth/callback`).trim();
const SESSION_SECRET = process.env.SESSION_SECRET || '';
const IS_PRODUCTION = process.env.NODE_ENV === 'production';
if (IS_PRODUCTION && SESSION_SECRET.length < 32) throw new Error('SESSION_SECRET must be at least 32 characters in production.');
const COOKIE_NAME = 'ass_session';
const STATE_COOKIE = 'ass_oauth_state';
const SESSION_MAX_AGE = 7 * 24 * 60 * 60 * 1000;
const API_BASE = 'https://discord.com/api/v10';
const OAUTH_TOKEN_URL = `${API_BASE}/oauth2/token`;
const OAUTH_REVOKE_URL = `${API_BASE}/oauth2/token/revoke`;

if (SESSION_SECRET.length < 32) {
  console.warn('[A.S.S. Dashboard] Set SESSION_SECRET to a random string of at least 32 characters before using Discord login.');
}
if (!CLIENT_ID || !CLIENT_SECRET || !BOT_TOKEN) {
  console.warn('[A.S.S. Dashboard] Discord OAuth or bot credentials are not configured. Public page will work; API actions will not.');
}

const SESSION_KEY = crypto.scryptSync(SESSION_SECRET || 'development-only-change-this-secret', 'A.S.S.-dashboard-session-v1', 32);
const DATA_DIR = process.env.ASS_BOT_DATA_DIR || (process.env.LOCALAPPDATA
  ? path.join(process.env.LOCALAPPDATA, '.ASS', 'discord-bot')
  : path.join(os.homedir(), '.ASS', 'discord-bot'));
fs.mkdirSync(DATA_DIR, { recursive: true });

const PERM = {
  KICK_MEMBERS: 1n << 1n,
  BAN_MEMBERS: 1n << 2n,
  ADMINISTRATOR: 1n << 3n,
  MANAGE_GUILD: 1n << 5n,
  MANAGE_MESSAGES: 1n << 13n,
  MODERATE_MEMBERS: 1n << 40n,
};

const rateBuckets = new Map();

function enforceRateLimit(key, limit, windowMs) {
  const now = Date.now();
  const current = rateBuckets.get(key);
  if (!current || current.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }
  if (current.count >= limit) throw new HttpError(429, 'Too many dashboard changes in a short period. Please wait a moment and try again.');
  current.count += 1;
}

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function parseCookies(header = '') {
  const result = {};
  for (const item of header.split(';')) {
    const index = item.indexOf('=');
    if (index < 0) continue;
    const key = item.slice(0, index).trim();
    const value = item.slice(index + 1).trim();
    try { result[key] = decodeURIComponent(value); } catch { result[key] = ''; }
  }
  return result;
}

function cookieOptions(maxAgeSeconds, httpOnly = true) {
  return [
    'Path=/',
    `Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`,
    'SameSite=Lax',
    ...(httpOnly ? ['HttpOnly'] : []),
    ...(IS_PRODUCTION ? ['Secure'] : []),
  ].join('; ');
}

function appendCookie(res, value) {
  const current = res.getHeader('Set-Cookie');
  const list = current ? (Array.isArray(current) ? current : [current]) : [];
  list.push(value);
  res.setHeader('Set-Cookie', list);
}

function sealSession(session) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', SESSION_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(session), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv, tag, encrypted].map((part) => part.toString('base64url')).join('.');
}

function openSession(value) {
  if (!value || value.length > 12000) return null;
  try {
    const [ivText, tagText, encryptedText] = value.split('.');
    if (!ivText || !tagText || !encryptedText) return null;
    const decipher = crypto.createDecipheriv('aes-256-gcm', SESSION_KEY, Buffer.from(ivText, 'base64url'));
    decipher.setAuthTag(Buffer.from(tagText, 'base64url'));
    const plain = Buffer.concat([decipher.update(Buffer.from(encryptedText, 'base64url')), decipher.final()]).toString('utf8');
    const session = JSON.parse(plain);
    if (!session || !session.expiresAt || session.expiresAt < Date.now()) return null;
    return session;
  } catch { return null; }
}

function saveSession(res, session) {
  const remaining = Math.min(SESSION_MAX_AGE, Math.max(0, session.expiresAt - Date.now()));
  appendCookie(res, `${COOKIE_NAME}=${encodeURIComponent(sealSession(session))}; ${cookieOptions(remaining / 1000)}`);
}

function clearSession(res) {
  appendCookie(res, `${COOKIE_NAME}=; ${cookieOptions(0)}`);
}

function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const aa = Buffer.from(a);
  const bb = Buffer.from(b);
  return aa.length === bb.length && crypto.timingSafeEqual(aa, bb);
}

function json(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function redirect(res, location) {
  res.writeHead(302, { Location: location, 'Cache-Control': 'no-store' });
  res.end();
}

function publicErrorMessage(error) {
  if (error instanceof HttpError) return error.message;
  if (error && error.status === 429) return 'Discord is rate limiting this request. Please try again shortly.';
  if (error && error.status >= 500) return 'Discord is temporarily unavailable. Please try again shortly.';
  return 'Something went wrong while contacting Discord.';
}

async function readBody(req, limit = 32 * 1024) {
  const chunks = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    if (length > limit) throw new HttpError(413, 'Request body is too large.');
    chunks.push(chunk);
  }
  if (!length) return {};
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw new HttpError(400, 'Invalid JSON request.'); }
}

function assertSameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin || origin.replace(/\/$/, '') !== APP_ORIGIN) {
    throw new HttpError(403, 'Request origin could not be verified. Reload the dashboard and try again.');
  }
}

async function discordRequest(route, options = {}) {
  const { token, authType = 'Bot', method = 'GET', body, reason, headers = {} } = options;
  if (!token) throw new HttpError(503, 'Discord credentials are not configured on the dashboard server.');
  const response = await fetch(route.startsWith('https://') ? route : `${API_BASE}${route}`, {
    method,
    headers: {
      Authorization: `${authType} ${token}`,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(reason ? { 'X-Audit-Log-Reason': encodeURIComponent(reason.slice(0, 480)) } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let data = null;
  if (text) {
    try { data = JSON.parse(text); } catch { data = null; }
  }
  if (!response.ok) {
    const error = new HttpError(response.status, data?.message || `Discord API returned ${response.status}.`);
    error.discordCode = data?.code;
    throw error;
  }
  return data;
}

async function refreshSession(session, res) {
  if (session.accessToken && session.accessExpiresAt > Date.now() + 60_000) return session;
  if (!session.refreshToken || !CLIENT_ID || !CLIENT_SECRET) throw new HttpError(401, 'Your Discord session expired. Please sign in again.');
  const form = new URLSearchParams({
    client_id: CLIENT_ID,
    client_secret: CLIENT_SECRET,
    grant_type: 'refresh_token',
    refresh_token: session.refreshToken,
  });
  const response = await fetch(OAUTH_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form,
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new HttpError(401, 'Your Discord session expired. Please sign in again.');
  session.accessToken = payload.access_token;
  session.refreshToken = payload.refresh_token || session.refreshToken;
  session.accessExpiresAt = Date.now() + Number(payload.expires_in || 0) * 1000;
  session.expiresAt = Date.now() + SESSION_MAX_AGE;
  saveSession(res, session);
  return session;
}

async function requireSession(req, res) {
  const cookies = parseCookies(req.headers.cookie || '');
  let session = openSession(cookies[COOKIE_NAME]);
  if (!session) throw new HttpError(401, 'Please sign in with Discord to continue.');
  session = await refreshSession(session, res);
  return session;
}

function readJsonFile(filename, fallback) {
  try {
    const value = JSON.parse(fs.readFileSync(path.join(DATA_DIR, filename), 'utf8'));
    return value && typeof value === 'object' ? value : structuredClone(fallback);
  } catch { return structuredClone(fallback); }
}

function writeJsonFile(filename, value) {
  const target = path.join(DATA_DIR, filename);
  const temp = `${target}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(temp, `${JSON.stringify(value, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(temp, target);
}

function getGuildConfig(guildId) {
  const root = readJsonFile('guild-config.json', { guilds: {} });
  const cfg = root.guilds?.[guildId] || {};
  return {
    modRoleIds: Array.isArray(cfg.modRoleIds) ? cfg.modRoleIds : [],
    adminRoleIds: Array.isArray(cfg.adminRoleIds) ? cfg.adminRoleIds : [],
    economyEnabled: cfg.economyEnabled !== false,
    modLogChannelId: cfg.modLogChannelId || null,
  };
}

function putGuildConfig(guildId, patch) {
  const root = readJsonFile('guild-config.json', { guilds: {} });
  root.guilds ||= {};
  root.guilds[guildId] = { ...getGuildConfig(guildId), ...patch };
  writeJsonFile('guild-config.json', root);
  return root.guilds[guildId];
}

function hasPermission(permissionBits, required) {
  let value;
  try { value = BigInt(permissionBits || '0'); } catch { value = 0n; }
  return (value & required) === required;
}

function aggregatePermissions(roleIds, roles, everyoneId) {
  const ids = new Set([everyoneId, ...(roleIds || [])]);
  let permissions = 0n;
  for (const role of roles) {
    if (ids.has(role.id)) {
      try { permissions |= BigInt(role.permissions || '0'); } catch { /* ignore malformed permission field */ }
    }
  }
  return permissions;
}

function highestRolePosition(roleIds, roles, everyoneId) {
  const ids = new Set([everyoneId, ...(roleIds || [])]);
  return roles.filter((role) => ids.has(role.id)).reduce((highest, role) => Math.max(highest, Number(role.position) || 0), 0);
}

function hasAnyRole(memberRoleIds, configuredIds) {
  const roles = new Set(memberRoleIds || []);
  return (configuredIds || []).some((id) => roles.has(id));
}

async function fetchMyGuilds(session) {
  return discordRequest('/users/@me/guilds?with_counts=true', { token: session.accessToken, authType: 'Bearer' });
}

async function fetchGuildContext(session, guildId, requireLevel = 'user') {
  if (!/^\d{17,20}$/.test(String(guildId))) throw new HttpError(400, 'Invalid server ID.');
  const [user, userGuilds] = await Promise.all([
    discordRequest('/users/@me', { token: session.accessToken, authType: 'Bearer' }),
    fetchMyGuilds(session),
  ]);
  const userGuild = userGuilds.find((guild) => guild.id === guildId);
  if (!userGuild) throw new HttpError(403, 'You are not a member of this Discord server.');

  const config = getGuildConfig(guildId);
  let userMember;
  try {
    userMember = await discordRequest(`/users/@me/guilds/${guildId}/member`, { token: session.accessToken, authType: 'Bearer' });
  } catch {
    throw new HttpError(403, 'Discord did not provide your server roles. Sign out and sign in again, making sure to approve the requested server access.');
  }

  const [guild, roles, channels, botUser] = await Promise.all([
    discordRequest(`/guilds/${guildId}?with_counts=true`, { token: BOT_TOKEN }),
    discordRequest(`/guilds/${guildId}/roles`, { token: BOT_TOKEN }),
    discordRequest(`/guilds/${guildId}/channels`, { token: BOT_TOKEN }),
    discordRequest('/users/@me', { token: BOT_TOKEN }),
  ]);
  const botMember = await discordRequest(`/guilds/${guildId}/members/${botUser.id}`, { token: BOT_TOKEN });

  const userRoleIds = Array.isArray(userMember.roles) ? userMember.roles : [];
  const userPermissions = aggregatePermissions(userRoleIds, roles, guildId);
  const botRoleIds = Array.isArray(botMember.roles) ? botMember.roles : [];
  const botPermissions = aggregatePermissions(botRoleIds, roles, guildId);
  const isGuildOwner = guild.owner_id === user.id || userGuild.owner === true;
  const isDiscordAdmin = isGuildOwner || hasPermission(userPermissions, PERM.ADMINISTRATOR);
  const isAdmin = isDiscordAdmin || hasPermission(userPermissions, PERM.MANAGE_GUILD) || hasAnyRole(userRoleIds, config.adminRoleIds);
  const hasNativeMod = [PERM.KICK_MEMBERS, PERM.BAN_MEMBERS, PERM.MODERATE_MEMBERS, PERM.MANAGE_MESSAGES].some((flag) => hasPermission(userPermissions, flag));
  const isModerator = isAdmin || hasNativeMod || hasAnyRole(userRoleIds, config.modRoleIds);

  if (requireLevel === 'mod' && !isModerator) throw new HttpError(403, 'You do not have moderator access in this server.');
  if (requireLevel === 'admin' && !isAdmin) throw new HttpError(403, 'Only a server administrator or configured A.S.S. admin can change these settings.');

  return {
    user, userGuild, userMember, guild, roles, channels, botUser, botMember,
    userRoleIds, botRoleIds, userPermissions, botPermissions,
    config, isGuildOwner, isDiscordAdmin, isAdmin, isModerator,
    userTopRole: highestRolePosition(userRoleIds, roles, guildId),
    botTopRole: highestRolePosition(botRoleIds, roles, guildId),
  };
}

async function listDashboardGuilds(session) {
  const [user, userGuilds] = await Promise.all([
    discordRequest('/users/@me', { token: session.accessToken, authType: 'Bearer' }),
    fetchMyGuilds(session),
  ]);
  const candidates = userGuilds.slice(0, 60);
  const output = [];
  let index = 0;
  const workers = Array.from({ length: 4 }, async () => {
    while (index < candidates.length) {
      const guild = candidates[index++];
      const cfg = getGuildConfig(guild.id);
      let memberRoles = [];
      const directPerms = BigInt(guild.permissions || '0');
      const directAdmin = Boolean(guild.owner) || (directPerms & PERM.ADMINISTRATOR) !== 0n || (directPerms & PERM.MANAGE_GUILD) !== 0n;
      const directMod = directAdmin || [PERM.KICK_MEMBERS, PERM.BAN_MEMBERS, PERM.MODERATE_MEMBERS, PERM.MANAGE_MESSAGES].some((flag) => (directPerms & flag) !== 0n);
      if (!directMod && (cfg.modRoleIds.length || cfg.adminRoleIds.length)) {
        try {
          const member = await discordRequest(`/users/@me/guilds/${guild.id}/member`, { token: session.accessToken, authType: 'Bearer' });
          memberRoles = member.roles || [];
        } catch { /* scope may not be granted in an existing stale session */ }
      }
      const customAdmin = hasAnyRole(memberRoles, cfg.adminRoleIds);
      const customMod = customAdmin || hasAnyRole(memberRoles, cfg.modRoleIds);
      const canModerate = directMod || customMod;
      let botPresent = false;
      if (canModerate && BOT_TOKEN) {
        try { await discordRequest(`/guilds/${guild.id}?with_counts=true`, { token: BOT_TOKEN }); botPresent = true; }
        catch { botPresent = false; }
      }
      output.push({
        id: guild.id,
        name: guild.name,
        icon: guild.icon,
        owner: Boolean(guild.owner),
        approximateMemberCount: guild.approximate_member_count || null,
        canModerate,
        canAdmin: directAdmin || customAdmin,
        botPresent,
        moderationReady: canModerate && botPresent,
      });
    }
  });
  await Promise.all(workers);
  output.sort((a, b) => a.name.localeCompare(b.name));
  return { user, guilds: output, totalGuilds: userGuilds.length };
}

function userSummary(userId) {
  const economy = readJsonFile('economy.json', { users: {} });
  const warnings = readJsonFile('warnings.json', { guilds: {} });
  const wallet = economy.users?.[userId] || { balance: 0, lifetimeEarned: 0 };
  let warningCount = 0;
  for (const guildWarnings of Object.values(warnings.guilds || {})) {
    warningCount += Array.isArray(guildWarnings?.[userId]) ? guildWarnings[userId].length : 0;
  }
  return {
    balance: Math.max(0, Number(wallet.balance) || 0),
    lifetimeEarned: Math.max(0, Number(wallet.lifetimeEarned) || 0),
    warningCount,
  };
}

function targetHighestPosition(member, roles, everyoneId) {
  return highestRolePosition(Array.isArray(member.roles) ? member.roles : [], roles, everyoneId);
}

async function sendModerationLog(ctx, title, details) {
  const channelId = ctx.config.modLogChannelId;
  if (!channelId) return;
  const channel = ctx.channels.find((item) => item.id === channelId && [0, 5].includes(item.type));
  if (!channel) return;
  const embed = {
    title: `A.S.S. • ${title}`,
    description: String(details || 'No details provided.').slice(0, 3500),
    color: 0xff2a3c,
    timestamp: new Date().toISOString(),
    footer: { text: 'A.S.S. Moderation Dashboard' },
  };
  try {
    await discordRequest(`/channels/${channelId}/messages`, { token: BOT_TOKEN, method: 'POST', body: { embeds: [embed], allowed_mentions: { parse: [] } } });
  } catch (error) {
    console.warn(`[A.S.S. Dashboard] Could not post moderation log: ${error.message}`);
  }
}

async function handleModeration(req, res, guildId) {
  const session = await requireSession(req, res);
  assertSameOrigin(req);
  enforceRateLimit(`mod:${session.userId}:${guildId}`, 8, 60_000);
  const ctx = await fetchGuildContext(session, guildId, 'mod');
  const payload = await readBody(req);
  const action = String(payload.action || '').toLowerCase();
  const targetId = String(payload.targetUserId || '').trim();
  const reason = String(payload.reason || '').trim().slice(0, 450) || 'No reason provided.';
  if (!['warn', 'timeout', 'kick', 'ban'].includes(action)) throw new HttpError(400, 'Choose a supported moderation action.');
  if (!/^\d{17,20}$/.test(targetId)) throw new HttpError(400, 'Enter a valid Discord user ID.');
  if (targetId === ctx.user.id) throw new HttpError(400, 'You cannot moderate your own account from this dashboard.');

  let target;
  try { target = await discordRequest(`/guilds/${guildId}/members/${targetId}`, { token: BOT_TOKEN }); }
  catch { throw new HttpError(404, 'That user is not a member of this server, or the bot cannot access their member record.'); }

  const targetTop = targetHighestPosition(target, ctx.roles, guildId);
  if (!ctx.isGuildOwner && !hasPermission(ctx.userPermissions, PERM.ADMINISTRATOR) && ctx.userTopRole <= targetTop) {
    throw new HttpError(403, 'Your highest role must be above the target member’s highest role.');
  }
  if (ctx.botTopRole <= targetTop) throw new HttpError(403, 'The bot’s highest role must be above the target member’s highest role.');

  if (action === 'warn') {
    const root = readJsonFile('warnings.json', { guilds: {} });
    root.guilds ||= {};
    root.guilds[guildId] ||= {};
    root.guilds[guildId][targetId] ||= [];
    root.guilds[guildId][targetId].push({
      id: crypto.randomUUID(),
      reason,
      moderatorId: ctx.user.id,
      createdAt: new Date().toISOString(),
      source: 'dashboard',
    });
    writeJsonFile('warnings.json', root);
  } else if (action === 'timeout') {
    if (!hasPermission(ctx.botPermissions, PERM.MODERATE_MEMBERS) && !hasPermission(ctx.botPermissions, PERM.ADMINISTRATOR)) {
      throw new HttpError(403, 'The bot needs the Moderate Members permission to time out members.');
    }
    const minutes = Number(payload.durationMinutes);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 40320) throw new HttpError(400, 'Timeout duration must be between 1 minute and 28 days.');
    await discordRequest(`/guilds/${guildId}/members/${targetId}`, {
      token: BOT_TOKEN, method: 'PATCH', reason,
      body: { communication_disabled_until: new Date(Date.now() + minutes * 60_000).toISOString() },
    });
  } else if (action === 'kick') {
    if (!hasPermission(ctx.botPermissions, PERM.KICK_MEMBERS) && !hasPermission(ctx.botPermissions, PERM.ADMINISTRATOR)) {
      throw new HttpError(403, 'The bot needs the Kick Members permission to kick members.');
    }
    await discordRequest(`/guilds/${guildId}/members/${targetId}`, { token: BOT_TOKEN, method: 'DELETE', reason });
  } else if (action === 'ban') {
    if (!hasPermission(ctx.botPermissions, PERM.BAN_MEMBERS) && !hasPermission(ctx.botPermissions, PERM.ADMINISTRATOR)) {
      throw new HttpError(403, 'The bot needs the Ban Members permission to ban members.');
    }
    await discordRequest(`/guilds/${guildId}/bans/${targetId}`, { token: BOT_TOKEN, method: 'PUT', reason, body: { delete_message_seconds: 0 } });
  }

  await sendModerationLog(ctx, `${action.toUpperCase()} action`, `**Target:** <@${targetId}> (\`${targetId}\`)\n**Moderator:** <@${ctx.user.id}>\n**Reason:** ${reason}${action === 'timeout' ? `\n**Duration:** ${Number(payload.durationMinutes)} minutes` : ''}`);
  json(res, 200, { ok: true, message: action === 'warn' ? 'Warning saved.' : `${action[0].toUpperCase()}${action.slice(1)} action completed.` });
}

async function handleGuildSettings(req, res, guildId) {
  const session = await requireSession(req, res);
  assertSameOrigin(req);
  enforceRateLimit(`settings:${session.userId}:${guildId}`, 12, 60_000);
  const ctx = await fetchGuildContext(session, guildId, 'admin');
  const payload = await readBody(req);
  const roleIds = (value) => {
    if (!Array.isArray(value)) throw new HttpError(400, 'Role selections must be a list.');
    if (value.length > 30) throw new HttpError(400, 'Select no more than 30 roles in each list.');
    const available = new Set(ctx.roles.map((role) => role.id));
    const normalized = [...new Set(value.map(String))];
    if (normalized.some((id) => !available.has(id) || id === guildId)) throw new HttpError(400, 'One or more selected roles are not valid for this server.');
    return normalized;
  };

  const patch = {};
  if (payload.modRoleIds !== undefined) patch.modRoleIds = roleIds(payload.modRoleIds);
  if (payload.adminRoleIds !== undefined) patch.adminRoleIds = roleIds(payload.adminRoleIds);
  if (payload.economyEnabled !== undefined) {
    if (typeof payload.economyEnabled !== 'boolean') throw new HttpError(400, 'Economy setting must be true or false.');
    patch.economyEnabled = payload.economyEnabled;
  }
  if (payload.modLogChannelId !== undefined) {
    const id = payload.modLogChannelId ? String(payload.modLogChannelId) : null;
    if (id && !ctx.channels.some((channel) => channel.id === id && [0, 5].includes(channel.type))) {
      throw new HttpError(400, 'Choose a text channel from this server for moderation logs.');
    }
    patch.modLogChannelId = id;
  }
  const updated = putGuildConfig(guildId, patch);
  json(res, 200, { ok: true, config: updated });
}

async function handleGuildData(req, res, guildId) {
  const session = await requireSession(req, res);
  const ctx = await fetchGuildContext(session, guildId, 'mod');
  const channels = ctx.channels.filter((channel) => [0, 5].includes(channel.type)).map((channel) => ({ id: channel.id, name: channel.name, type: channel.type }));
  json(res, 200, {
    guild: {
      id: ctx.guild.id,
      name: ctx.guild.name,
      icon: ctx.guild.icon,
      memberCount: ctx.guild.approximate_member_count || ctx.guild.member_count || null,
    },
    roles: ctx.roles.filter((role) => role.id !== guildId && !role.managed).map((role) => ({ id: role.id, name: role.name, position: role.position, color: role.color })),
    channels,
    config: ctx.config,
    permissions: { canAdmin: ctx.isAdmin, canModerate: ctx.isModerator },
  });
}

async function handleWarnings(req, res, guildId, targetId) {
  const session = await requireSession(req, res);
  await fetchGuildContext(session, guildId, 'mod');
  if (!/^\d{17,20}$/.test(targetId)) throw new HttpError(400, 'Invalid user ID.');
  const root = readJsonFile('warnings.json', { guilds: {} });
  const items = root.guilds?.[guildId]?.[targetId] || [];
  json(res, 200, { warnings: items.slice(-30).reverse() });
}

function setSecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; img-src 'self' https://cdn.discordapp.com https://media.discordapp.net data:; connect-src 'self'; font-src 'self' https://fonts.gstatic.com; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self' https://discord.com");
}

async function route(req, res) {
  setSecurityHeaders(res);
  const url = new URL(req.url, APP_ORIGIN);
  const pathname = decodeURIComponent(url.pathname);

  if (req.method === 'GET' && pathname === '/api/health') {
    return json(res, 200, { ok: true, oauthConfigured: Boolean(CLIENT_ID && CLIENT_SECRET), botConfigured: Boolean(BOT_TOKEN), appName: 'A.S.S.' });
  }

  if (req.method === 'GET' && pathname === '/auth/login') {
    if (!CLIENT_ID || !CLIENT_SECRET) return redirect(res, `${APP_ORIGIN}/?setup=discord`);
    const state = crypto.randomBytes(32).toString('base64url');
    const codeVerifier = crypto.randomBytes(32).toString('base64url');
    const statePayload = Buffer.from(JSON.stringify({ state, codeVerifier })).toString('base64url');
    const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
    appendCookie(res, `${STATE_COOKIE}=${encodeURIComponent(statePayload)}; ${cookieOptions(600)}`);
    const params = new URLSearchParams({
      client_id: CLIENT_ID,
      redirect_uri: REDIRECT_URI,
      response_type: 'code',
      scope: 'identify guilds guilds.members.read',
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
    });
    return redirect(res, `https://discord.com/oauth2/authorize?${params.toString()}`);
  }

  if (req.method === 'GET' && pathname === '/auth/callback') {
    const cookies = parseCookies(req.headers.cookie || '');
    let statePayload = null;
    try { statePayload = JSON.parse(Buffer.from(cookies[STATE_COOKIE] || '', 'base64url').toString('utf8')); } catch { statePayload = null; }
    appendCookie(res, `${STATE_COOKIE}=; ${cookieOptions(0)}`);
    const code = url.searchParams.get('code');
    const state = url.searchParams.get('state') || '';
    const issuer = url.searchParams.get('iss');
    if (!code || !statePayload?.state || !statePayload?.codeVerifier || !safeEqual(state, statePayload.state) || (issuer && issuer !== 'https://discord.com')) {
      return redirect(res, `${APP_ORIGIN}/?login=failed`);
    }
    const form = new URLSearchParams({
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET,
      grant_type: 'authorization_code',
      code,
      redirect_uri: REDIRECT_URI,
      code_verifier: statePayload.codeVerifier,
    });
    const response = await fetch(OAUTH_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form,
    });
    const tokenData = await response.json().catch(() => ({}));
    if (!response.ok || !tokenData.access_token) return redirect(res, `${APP_ORIGIN}/?login=failed`);
    const user = await discordRequest('/users/@me', { token: tokenData.access_token, authType: 'Bearer' });
    const session = {
      userId: user.id,
      user,
      accessToken: tokenData.access_token,
      refreshToken: tokenData.refresh_token,
      accessExpiresAt: Date.now() + Number(tokenData.expires_in || 0) * 1000,
      expiresAt: Date.now() + SESSION_MAX_AGE,
    };
    saveSession(res, session);
    return redirect(res, `${APP_ORIGIN}/?login=success`);
  }

  if (req.method === 'POST' && pathname === '/auth/logout') {
    assertSameOrigin(req);
    const cookies = parseCookies(req.headers.cookie || '');
    const session = openSession(cookies[COOKIE_NAME]);
    if (session?.accessToken) {
      const form = new URLSearchParams({
        token: session.accessToken,
        token_type_hint: 'access_token',
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
      });
      fetch(OAUTH_REVOKE_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form,
      }).catch(() => {});
    }
    clearSession(res);
    return json(res, 200, { ok: true });
  }

  if (req.method === 'GET' && pathname === '/api/me') {
    const session = await requireSession(req, res);
    const result = await listDashboardGuilds(session);
    return json(res, 200, { user: result.user, summary: userSummary(result.user.id), guilds: result.guilds, totalGuilds: result.totalGuilds });
  }

  const guildMatch = pathname.match(/^\/api\/guilds\/(\d{17,20})$/);
  if (req.method === 'GET' && guildMatch) return handleGuildData(req, res, guildMatch[1]);

  const settingsMatch = pathname.match(/^\/api\/guilds\/(\d{17,20})\/settings$/);
  if (req.method === 'PATCH' && settingsMatch) return handleGuildSettings(req, res, settingsMatch[1]);

  const moderationMatch = pathname.match(/^\/api\/guilds\/(\d{17,20})\/moderation$/);
  if (req.method === 'POST' && moderationMatch) return handleModeration(req, res, moderationMatch[1]);

  const warningsMatch = pathname.match(/^\/api\/guilds\/(\d{17,20})\/warnings\/(\d{17,20})$/);
  if (req.method === 'GET' && warningsMatch) return handleWarnings(req, res, warningsMatch[1], warningsMatch[2]);

  if (req.method === 'GET' && pathname === '/') {
    return serveStatic('/index.html', res);
  }
  if (pathname.startsWith('/api/') || pathname.startsWith('/auth/')) throw new HttpError(404, 'Route not found.');
  if (req.method === 'GET') return serveStatic(pathname, res);
  throw new HttpError(404, 'Route not found.');
}

function serveStatic(pathname, res) {
  const relative = path.normalize(pathname).replace(/^([/\\]|\.\.(?:[/\\]|$))+/, '');
  const fullPath = path.resolve(PUBLIC_DIR, relative || 'index.html');
  if (!fullPath.startsWith(`${PUBLIC_DIR}${path.sep}`) && fullPath !== path.join(PUBLIC_DIR, 'index.html')) {
    throw new HttpError(403, 'Not allowed.');
  }
  let filePath = fullPath;
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) filePath = path.join(PUBLIC_DIR, 'index.html');
  if (!fs.existsSync(filePath)) throw new HttpError(404, 'Page not found.');
  const content = fs.readFileSync(filePath);
  res.writeHead(200, {
    'Content-Type': mimeTypes[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
    'Cache-Control': path.extname(filePath) === '.html' ? 'no-store' : 'public, max-age=3600',
    'Content-Length': content.length,
  });
  res.end(content);
}

const server = http.createServer(async (req, res) => {
  try {
    await route(req, res);
  } catch (error) {
    const status = error instanceof HttpError ? error.status : 500;
    if (status >= 500) console.error('[A.S.S. Dashboard]', error);
    if (res.headersSent) return res.end();
    json(res, status, { error: publicErrorMessage(error) });
  }
});

server.listen(PORT, () => {
  console.log(`[A.S.S. Dashboard] Listening on ${APP_ORIGIN} (port ${PORT})`);
  console.log(`[A.S.S. Dashboard] Shared bot data: ${DATA_DIR}`);
});

process.on('SIGINT', () => server.close(() => process.exit(0)));
process.on('SIGTERM', () => server.close(() => process.exit(0)));
