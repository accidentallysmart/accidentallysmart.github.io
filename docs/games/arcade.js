const room = document.querySelector('#game-room');
if(window.ASS_CONFIG?.preview){
  const tag=document.createElement('span');tag.textContent='LOCAL PREVIEW';
  tag.className='preview-label';room.querySelector('.game-switch').prepend(tag);
  document.querySelectorAll('.product-nav a:not([data-product-nav=games]), .product-brand').forEach(a=>{
    a.href=new URL(a.getAttribute('href'),'https://accidentallysmart.github.io/').href;
    a.target='_blank';a.rel='noopener';
  });
}
const wide = room.querySelector('#game-wide');
let current = 'storm', active, loading = 0;
try {
  if(sessionStorage.getItem('arcade-return')==='space')current='space';
  sessionStorage.removeItem('arcade-return');
}catch{}
if(/[?&](twReplay|twTicket)=/.test(location.search))current='storm';
const games = {};
function expand(on) {
  room.classList.toggle('wide', on);
  document.documentElement.classList.toggle('playing-wide', on);
  wide.setAttribute('aria-label', wide.title = on ? 'Exit expanded view' : 'Expand game');
  wide.setAttribute('aria-pressed', on);
  window.dispatchEvent(new Event('resize'));
}
wide.onclick = () => expand(!room.classList.contains('wide'));
document.addEventListener('keydown', e => {
  if(e.key!=='Escape'||e.repeat||room.querySelector('dialog[open]'))return;
  // The active game consumes Escape for its topmost layer first.
  if(!room.querySelector('#storm:not([hidden]) :is(#weather-map,#feed-panel,#photo-panel):not([hidden])'))expand(false);
});
async function show(name) {
  if (!room.hidden && name===current && active && location.hash==='#games')return;
  try{
    if(!room.hidden && sessionStorage.getItem('arcade-return')==='space'){
      name='space';sessionStorage.removeItem('arcade-return');
    }
  }catch{}
  const sequence = ++loading;
  if (active) active.hide();
  active = undefined;
  if (room.hidden || location.hash !== '#games') { expand(false); return; }
  current = name;
  room.querySelectorAll('[data-game]').forEach(b => b.setAttribute('aria-pressed', b.dataset.game === name));
  room.querySelector('#storm').hidden = room.querySelector('#field-guide').hidden = name !== 'storm';
  room.querySelector('#space').hidden = name !== 'space';
  try {
    const module = await (name === 'storm' ? import('./storm.js') : import('./space.js'));
    if (sequence !== loading) return;
    active = games[name] ??= module.createGame();
    active.show();
  } catch (error) {
    console.error(error);
    const msg = name === 'storm' ? '#dispatch' : '#rank-mode';
    room.querySelector(msg).textContent = name === 'storm' ?
      'The 3D scene needs WebGL 2. Enable hardware graphics in your browser and reload, or play Asteroid Destroyer.' :
      'Unable to load this game. Please refresh.';
  }
}
room.querySelectorAll('[data-game]').forEach(b => b.onclick = () => { if (b.dataset.game !== current) show(b.dataset.game); });
new MutationObserver(() => show(current)).observe(room, {attributes: true, attributeFilter: ['hidden']});
show(current);
