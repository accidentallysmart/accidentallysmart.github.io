'use strict';

// Keep desktop sign-in, old OAuth callbacks and previously shared replays working.
function route() {
  const query = new URLSearchParams(location.search);
  if (query.has('twTicket') || query.has('twReplay')) {
    location.replace('/games/twisters/' + location.search);
    return true;
  }
  if (location.hash === '#dashboard' || new URLSearchParams(location.hash.slice(1)).has('oauth_code')
      || query.has('ass_desktop_login') || query.has('login') || query.has('setup')) {
    location.replace('/dashboard/' + location.search + location.hash);
    return true;
  }
  if (location.hash === '#whats-new') document.querySelector('#whats-new').open = true;
  for (const link of document.querySelectorAll('nav a')) {
    if (link.hash === (location.hash || '#product')) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
  return false;
}

async function readJSON(url) {
  const response = await fetch(url, { credentials:'omit', cache:'no-store', signal:AbortSignal.timeout(6000) });
  if (!response.ok) throw new Error('Request failed');
  return response.json();
}

const repository = 'accidentallysmart/accidentallysmart.github.io';
function windowsAsset(release) {
  const assets = (release.assets || []).filter(asset =>
    asset.browser_download_url?.startsWith('https://github.com/' + repository + '/releases/download/') &&
    !/arm64|ia32|x86(?![_-]64)|symbols|debug/i.test(asset.name));
  return assets.find(asset => /\.msi$/i.test(asset.name))
    || assets.find(asset => /setup.*\.exe$/i.test(asset.name))
    || assets.find(asset => /(?:win|portable|x64).*\.zip$/i.test(asset.name));
}

async function updateReleases() {
  const data = await readJSON('https://api.github.com/repos/' + repository + '/releases?per_page=30').catch(() => []);
  const releases = data.filter(item => item.tag_name && !item.draft && !item.prerelease);
  const latest = releases.find(windowsAsset);
  const notes = document.querySelector('#notes');
  if (latest) {
    const asset = windowsAsset(latest);
    for (const link of document.querySelectorAll('[data-installer]')) link.href = asset.browser_download_url;
    document.querySelector('#version').textContent = latest.tag_name + ' · ' + asset.name.split('.').pop().toUpperCase();
    notes.replaceChildren();
  } else {
    // Consumer-Installer.ps1 also stages builds directly on Pages, independently of Releases.
    const builds = await readJSON('/downloads/builds.json').catch(() => []);
    const build = builds.find(item => item.file === 'AccidentallySmartConsumer-Setup-x64.msi');
    if (build?.version && build.notes?.length) {
      document.querySelector('#version').textContent = 'v' + build.version + ' · x64 MSI';
      notes.querySelector('h3').textContent = 'Version ' + build.version;
      notes.querySelector('p').textContent = build.notes.join('\n');
      for (const link of document.querySelectorAll('[data-installer]')) {
        link.href = '/downloads/' + build.file + '?v=' + encodeURIComponent(build.version);
      }
    }
  }
  for (const release of releases.slice(0, 5)) {
    const title = document.createElement('h3');
    title.textContent = release.name || release.tag_name;
    const body = document.createElement('p');
    body.textContent = release.body?.trim().slice(0, 2400) || 'See GitHub Releases for package details.';
    notes.append(title, body);
  }
}

async function updateBoard(panel) {
  const wind = panel.dataset.board === 'twisters';
  const list = panel.querySelector('ol');
  const note = panel.querySelector('p');
  const status = panel.querySelector('summary span');
  try {
    const data = await readJSON(window.ASS_CONFIG.apiBase + (wind ? '/api/twisters/scores' : '/api/arcade/scores'));
    const rows = wind ? data.scores : [
      ...data.discord.map(entry => ({...entry, source:'Discord'})),
      ...data.guests.map(entry => ({...entry, source:'Guest'}))
    ];
    const top = rows.filter(row => row.name && Number.isFinite(row.score))
      .sort((a,b) => b.score - a.score).slice(0, 5);
    list.replaceChildren();
    for (const row of top) {
      const item = document.createElement('li');
      const score = document.createElement('b');
      item.textContent = row.name;
      if (!wind) {
        const source = document.createElement('small');
        source.textContent = row.source;
        item.append(source);
      }
      score.textContent = row.score.toLocaleString();
      item.append(score);
      list.append(item);
    }
    status.textContent = 'Live';
    note.textContent = wind ? 'Opt in before joining a chase to post the first record.' : 'Publish a flight to take the first spot.';
    note.hidden = top.length > 0;
  } catch {
    status.textContent = '';
    note.hidden = false;
    note.textContent = list.childElementCount ? 'Showing the last available scores.' : 'Scores are offline. This board will reconnect automatically.';
  }
}

if (!route()) {
  window.addEventListener('hashchange', route);
  // Both the installer and its changelog are part of the static site.
  updateReleases().catch(() => {});
  const boards = document.querySelectorAll('[data-board]');
  const refresh = () => {
    if (!document.hidden) boards.forEach(updateBoard);
  };
  refresh();
  setInterval(refresh, 60000);
  document.addEventListener('visibilitychange', refresh);
}
