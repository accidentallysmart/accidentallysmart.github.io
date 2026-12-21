const room = document.querySelector('#game-room');
const storm = room.dataset.game === 'twisters';
if (window.ASS_CONFIG.preview) {
  const tag = document.createElement('span');
  tag.textContent = 'Local preview';
  tag.className = 'preview-label';
  room.querySelector('.game-switch').prepend(tag);
}
configureLoginLinks(null, room.dataset.game);
const wide = room.querySelector('#game-wide');

function expand(on) {
  room.classList.toggle('wide', on);
  document.documentElement.classList.toggle('playing-wide', on);
  wide.setAttribute('aria-label', wide.title = on ? 'Exit expanded view' : 'Expand game');
  wide.setAttribute('aria-pressed', on);
  wide.querySelector('path').setAttribute('d', on ? 'M3 9h6V3m12 6h-6V3M3 15h6v6m12-6h-6v6' : 'M9 3H3v6m12-6h6v6M3 15v6h6m6 0h6v-6');
  window.dispatchEvent(new Event('resize'));
}
wide.onclick = () => expand(!room.classList.contains('wide'));
document.addEventListener('keydown', e => {
  if(e.key!=='Escape'||e.repeat||room.querySelector('dialog[open]'))return;
  // The active game consumes Escape for its topmost layer first.
  if(!room.querySelector('#storm:not([hidden]) :is(#weather-map,#feed-panel,#photo-panel):not([hidden])'))expand(false);
});

expand(true);
try {
  const game = await (storm ? import('./storm.js') : import('./space.js'));
  game.createGame().show();
} catch (error) {
  console.error(error);
  room.querySelector(storm ? '#dispatch' : '#rank-mode').textContent = storm
    ? 'The 3D scene needs WebGL 2. Enable hardware graphics in your browser and reload.'
    : 'Unable to load this game. Please refresh.';
}
