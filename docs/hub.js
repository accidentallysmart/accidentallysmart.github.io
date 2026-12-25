'use strict';

// Keep desktop sign-in, old OAuth callbacks and previously shared replays working.
function route() {
  const query = new URLSearchParams(location.search);
  if (query.has('twTicket') || query.has('twReplay')) {
    location.replace('/games/twisters/' + location.search);
    return true;
  }
  const legacyPages = {'#games':'/games/','#games/':'/games/','#download':'/download/','#download/':'/download/','#social':'/community/','#social/':'/community/'};
  if (legacyPages[location.hash]) {
    location.replace(legacyPages[location.hash] + location.search);
    return true;
  }
  if (location.hash === '#dashboard' || new URLSearchParams(location.hash.slice(1)).has('oauth_code')
      || query.has('ass_desktop_login') || query.has('login') || query.has('setup')) {
    location.replace('/dashboard/' + location.search + location.hash);
    return true;
  }
  if (location.hash === '#whats-new') {
    const notes = document.querySelector('#whats-new');
    if (notes) notes.open = true;
  }
  for (const link of document.querySelectorAll('nav a')) {
    if (link.pathname === location.pathname && (!link.hash || link.hash === location.hash)) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  return false;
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
    status.textContent = window.ASS_CONFIG.preview ? 'Local' : 'Live';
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
  const boards = document.querySelectorAll('[data-board]');
  const refresh = () => {
    if (!document.hidden) boards.forEach(updateBoard);
  };
  refresh();
  setInterval(refresh, 60000);
  document.addEventListener('visibilitychange', refresh);
}
