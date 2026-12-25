'use strict';

function makeBrowserState() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function configureLoginLinks(desktopIntent = null, game = null) {
  const loginUrl = `${window.ASS_CONFIG.apiBase.replace(/\/$/, '')}/auth/login`;
  document.querySelectorAll('[data-discord-login]').forEach((link) => {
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
      sessionStorage.setItem('ass_oauth_browser_state', browserState);
      if(game){
        sessionStorage.setItem('arcade-login-state',browserState);
        sessionStorage.setItem('arcade-selection',game);
      }
      else sessionStorage.removeItem('arcade-login-state');
      if (location.hash==='#domains'||/^#paste=[a-f0-9]{64}$/.test(location.hash)) sessionStorage.setItem('paste-return',location.hash);
      else sessionStorage.removeItem('paste-return');
      window.location.assign(`${loginUrl}?client_state=${encodeURIComponent(browserState)}`);
    });
  });
}
