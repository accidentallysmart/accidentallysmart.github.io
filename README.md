# A.S.S. Web Dashboard

A dark, responsive member and moderation dashboard for the Accidentally Smart Stuff Discord bot. The dashboard uses Discord OAuth2 Authorization Code Grant. The browser never receives the Discord client secret or bot token.

## What is included

- Public landing page branded **A.S.S.**
- Discord sign-in (`identify`, `guilds`, `guilds.members.read` scopes)
- Member dashboard with Discord profile, server list, shared wallet balance, and warning count
- Moderator dashboard with warning, timeout, kick, and ban actions
- Server-specific A.S.S. moderator/admin role settings
- Per-guild moderation-log channel and economy enabled/disabled setting
- Server-side checks for guild membership, A.S.S. role access, bot permissions, and role hierarchy
- Reads and writes the same `guild-config.json`, `economy.json`, and `warnings.json` files as the existing Discord bot when both processes share a data directory

## Requirements

- Node.js 18 or newer
- Your Discord application ID and OAuth2 client secret
- Your existing Discord bot token
- The bot must already be installed in the Discord servers you want to manage

No npm packages are required by the dashboard backend.

## Local setup

1. In the Discord Developer Portal, open your bot application and add this exact OAuth2 redirect URI:

   `http://localhost:3000/auth/callback`

2. Copy `.env.example` to `.env`.
3. Set `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, and a long random `SESSION_SECRET` in `.env`.
4. The dashboard reads `discord_bot_token` from the project-root `settings.json` if `DISCORD_BOT_TOKEN` is not set. Alternatively, set `DISCORD_BOT_TOKEN` in `.env`.
5. Start the dashboard:

   ```bash
   npm start
   ```

   Or run `run-dashboard.bat` on Windows.

6. Open `http://localhost:3000` and choose **Login with Discord**.

The dashboard requests only `identify`, `guilds`, and `guilds.members.read`. The last scope is used to verify a signed-in user's role IDs in a server before showing server tools. Discord's OAuth2 authorization-code flow and scopes are documented at <https://discord.com/developers/docs/topics/oauth2>.

## Discord bot permissions

The bot needs to be installed in the server and have the specific permissions for each action. Do not give it Administrator unless you have a separate reason to do so. Suggested minimum permissions for the dashboard actions are:

- View Channels
- Send Messages and Embed Links (for moderation log posts)
- Kick Members
- Ban Members
- Moderate Members

The bot's highest role must be above members it needs to moderate. The dashboard checks the bot's permission bitfield and role position before attempting each action; Discord remains the final authority.

## Role access

- Users with Discord Administrator or Manage Server access can open server settings.
- Users with the bot's configured A.S.S. admin roles can open server settings.
- Users with the bot's configured A.S.S. moderator roles, or relevant Discord moderation permissions, can open moderation tools.
- Every write request rechecks the user's current membership, role IDs, guild configuration, bot permissions, and role hierarchy on the server.

The server settings UI edits the existing A.S.S. `guild-config.json` structure (`modRoleIds`, `adminRoleIds`, `economyEnabled`, and `modLogChannelId`).

## Shared A.S.S. data

By default, the dashboard uses the same data location as the Discord bot:

- Windows: `%LOCALAPPDATA%\\.ASS\\discord-bot`
- Linux/macOS: `~/.ASS/discord-bot`

It reads/writes:

- `guild-config.json`
- `economy.json`
- `warnings.json`

If you host the web dashboard and bot on separate machines, they will **not** share local files automatically. Set `ASS_BOT_DATA_DIR` to a shared persistent data mount, or connect both services to a shared database before relying on cross-service wallet/settings consistency. Do not expose this directory to the public web server.

## Hosting and GitHub Pages

GitHub Pages can host the static landing page, but it cannot run the OAuth callback, keep the Discord client secret private, or execute moderation API requests. This project is therefore built as one small Node service that serves both the web page and its private API from the same origin. For a fully working dashboard, deploy the `website` folder to a Node.js host (or run it on the same machine as the bot) and configure:

- `NODE_ENV=production`
- `APP_ORIGIN=https://your-dashboard-domain.example`
- `DISCORD_REDIRECT_URI=https://your-dashboard-domain.example/auth/callback`
- `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DISCORD_BOT_TOKEN`, and `SESSION_SECRET` as private environment variables
- `ASS_BOT_DATA_DIR` as a persistent directory shared with the bot process

Register the production redirect URI in the Discord Developer Portal too. Use HTTPS in production. Never commit `.env`, OAuth client secrets, bot tokens, session secrets, or the bot's data files.

## Important deployment note

The included session cookie is authenticated and encrypted with AES-256-GCM. It is suitable for this small single-service setup. For a high-traffic public deployment, add a persistent session store, structured audit retention, rate limiting at the edge, and monitoring before opening it to a large user base. Keep bot tokens and data files on the server only.
