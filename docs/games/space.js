import './flight.js';
import {artwork,perks} from './space-art.js';
const {HZ,LIMIT,begin,advance}=globalThis.AsteroidFlight;
const $=id=>document.getElementById(id);
const token=()=>{try{return localStorage.getItem('ass_api_token')||'';}catch{return '';}};
const read=(k,defaultValue)=>{try{return localStorage.getItem('ass.asteroid.'+k)||defaultValue;}catch{return defaultValue;}};
const save=(k,v)=>{try{localStorage.setItem('ass.asteroid.'+k,v);}catch{}};
const format=value=>Number(value).toLocaleString();
async function request(path,body,auth=''){
  const headers={};
  if(auth)headers.Authorization='Bearer '+auth;
  if(body)headers['Content-Type']='application/json';
  const response=await fetch(window.ASS_CONFIG.apiBase+'/api/arcade/'+path,{
    method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined,
    cache:'no-store',mode:'cors',signal:AbortSignal.timeout(body?.inputs?9000:4500)
  });
  const data=await response.json();
  if(response.status===401 && !window.ASS_CONFIG.preview && auth && auth===token()){
    localStorage.removeItem('ass_api_token');
    localStorage.removeItem('ass_me_cache_v1');
    $('flight-meta').querySelector('a').hidden=false;
  }
  if(!response.ok)throw Error(data.error||'Score server unavailable.');
  return data;
}
function boards(data){
  for(const [id,rows] of [['guest-list',data.guests],['discord-list',data.discord]]){
    const list=$(id);list.replaceChildren();
    if(!rows.length){const empty=document.createElement('li');empty.textContent=window.ASS_CONFIG.preview&&id==='discord-list'?'Discord entries appear on the hosted site.':'No scores yet. Take the first spot.';list.append(empty);}
    rows.forEach((row,i)=>{
      const li=document.createElement('li'),name=document.createElement('b'),score=document.createElement('strong');
      const rank=document.createElement('span'),level=document.createElement('small');
      rank.textContent=String(i+1).padStart(2,'0');li.append(rank);
      if(row.avatar){
        const img=document.createElement('img');img.draggable=false;img.alt='';img.src=row.avatar;img.loading='lazy';img.width=30;img.height=30;
        li.append(img);
      }
      name.textContent=row.name;score.textContent=format(row.score);level.textContent='L'+row.level;
      li.append(name,level,score);list.append(li);
    });
  }
  $('scores-status').textContent=window.ASS_CONFIG.preview?'Only this PC · Discord rankings are available on the hosted site.':'Top 50 per board · Best run per guest name or Discord account';
}

export function createGame(){
  const canvas=$('asteroid-field'),art=artwork(canvas),menu=$('orbit-menu'),play=$('arcade-play');
  let sim=begin(0),best=Number(read('best','0')),game='ready',visible=false;
  let last,carry,frame,run=null,events=[],previous=480,pointer=null,target=480,noticeUntil=0,latest=0,saving=false;
  const keys=new Set();
  const preview=!!window.ASS_CONFIG.preview;
  $('flight-meta').querySelector('a').hidden=!!token();
  if(preview){
    $('flight-meta').querySelector('a').remove();
    $('ranks-title').textContent='Local preview scores';

    $('send-score').textContent='Save locally';

  }
  const hud=document.createElement('div');hud.id='flight-hud';
  hud.innerHTML=`<div><span>Score <b id="points"></b></span><span>Best <b id="personal"></b></span>
    <span>Hull <b id="hp"></b></span><span>Leaks <b id="leaks"></b></span></div>
    <div><span id="wave"></span><progress id="level-meter"></progress><span id="barrels"></span><span id="bonus"></span></div>`;
  $('orbit').append(hud);
  const timers=document.createElement('div');timers.id='flight-timers';$('orbit').append(timers);
  $('pilot').value=read('guest','');
  for(const [glyph,label,color] of Object.values(perks)){
    const guide=document.createElement('span'),symbol=document.createElement('b');
    symbol.textContent=glyph;symbol.style.color=color;guide.append(symbol,' '+label);
    $('boost-guide').append(guide);
  }
  function render(){
    art.draw(sim,game==='playing'?1/60:0,game==='ready');
    $('points').textContent=format(sim.score);$('personal').textContent=format(best);
    $('hp').textContent=sim.hull+'/'+sim.maxHull;$('leaks').textContent=sim.leaks+'/4';
    $('wave').textContent='LV '+sim.level+' · '+sim.xp+'/'+sim.goal;
    $('barrels').textContent='×'+(sim.guns+(sim.effects.spread?2:0))+(sim.guns===1&&!sim.effects.spread?' gun':' guns');
    $('bonus').textContent='×'+Math.min(5,1+Math.floor(sim.combo/5))+' score';
    $('level-meter').max=sim.goal;$('level-meter').value=sim.xp;
    timers.textContent=Object.entries(sim.effects).map(([id,left])=>perks[id][1]+' '+Math.ceil(left/HZ)+'s').join('   ·   ');
    if(sim.tick>=noticeUntil)$('transmission').textContent='';
  }
  function announce(message,seconds=1.3){
    noticeUntil=sim.tick+seconds*HZ;$('transmission').textContent=message;
  }
  function signal(kind,item){
    if(kind==='level'){
      announce('LEVEL '+item.level+'  ·  '+(item.level<=7?item.guns+' BLASTERS':'RAPID FIRE')+'  ·  HULL +1',2.2);
    }else if(kind==='pickup'){
      const [,label,color]=perks[item.type];art.burst(item,color,27);
      if(noticeUntil<=sim.tick)announce(label);
    }else if(kind==='damage'){
      announce('Hull hit');art.burst(item,'#ff696b',40);
    }else art.burst(item,item.boss?'#ff9275':'#d3b6ff',item.boss?64:14);
  }
  function stopInput(){keys.clear();pointer=null;target=sim.x;}
  function panel(title,line,action){
    menu.hidden=false;menu.querySelector('small').textContent='SECTOR '+String(sim.level).padStart(2,'0');
    menu.querySelector('strong').textContent=title;menu.querySelector('span').textContent=line;
    $('start-flight').textContent=action;play.textContent=action;
  }
  function pause(){
    if(game!=='playing')return;
    game='paused';cancelAnimationFrame(frame);stopInput();
    panel('Paused',format(sim.score)+' points · Your power-ups are frozen.','Resume');
  }
  function finish(){
    if(!['playing','paused'].includes(game))return;
    game='over';cancelAnimationFrame(frame);stopInput();
    $('bank').hidden=true;$('transmission').textContent='';
    panel(sim.hull<=0?'Hull breached':sim.tick===LIMIT?'Sector cleared':'Run complete',
      format(sim.score)+' points · '+sim.kills+' destroyed · Level '+sim.level,'Play again');
    $('post-score').hidden=!run||!sim.score;
    if(!sim.score)$('rank-mode').textContent='Destroy a rock to qualify for the public board.';
    else if(run){
      $('post-score').querySelector('label').hidden=Boolean(run.player);
      $('pilot').required=!run.player;
      $('rank-mode').textContent=run.player?'Publish publicly as '+run.player.name+' with your Discord avatar?':preview?'Choose a name for this PC’s local scoreboard.':'Choose a guest name to publish this run publicly.';
      $('send-score').textContent=(preview?'Save locally · ':'Publish ')+format(sim.score);
    }
  }
  function tick(){
    if(pointer===null){
      const axis=Number(keys.has('ArrowRight')||keys.has('KeyD'))-Number(keys.has('ArrowLeft')||keys.has('KeyA'));
      target=sim.x+axis*18;
    }
    const command=Math.round(Math.max(29,Math.min(931,target)))+(pointer!==null||keys.has('Space')?1024:0);
    if(command!==previous){events.push(sim.tick*2048+command);previous=command;}
    advance(sim,command,signal);
    if(sim.score>best){best=sim.score;save('best',best);}
    if(sim.hull<=0||sim.tick>=LIMIT)finish();
  }
  function loop(now){
    if(game!=='playing')return;
    carry+=Math.max(0,Math.min(.18,(now-last)/1000));last=now;
    while(carry>=1/HZ&&game==='playing'){tick();carry-=1/HZ;}
    render();
    if(game==='playing')frame=requestAnimationFrame(loop);
  }
  async function launch(){
    if(saving||game==='loading')return;
    if(game==='playing')return pause();
    if(game!=='paused'){
      game='loading';stopInput();run=null;events=[];previous=480;noticeUntil=0;
      $('post-score').hidden=true;
      panel('Preparing flight','Connecting to the public boards…','Starting…');
      const auth=token();
      try{
        const result=await request('runs',{},auth);
        if(!result.id||!Number.isInteger(result.seed))throw Error('No score service.');
        run=result;
      }catch(e){
        $('rank-mode').textContent='Practice run · Public scores unavailable. Personal best still saves on this device.';
      }
      if(run)$('rank-mode').textContent=preview?'Local preview · Scores stay on this PC.':run.player?'Discord run · '+run.player.name:'Guest run · Pick a name after your flight.';
      sim=begin(run?.seed??crypto.getRandomValues(new Uint32Array(1))[0]);art.burst();
      carry=0;if(pointer===null)target=sim.x;
    }
    game='playing';menu.hidden=true;$('bank').hidden=false;play.textContent='Pause';
    if(!visible||document.hidden){pause();return;}
    canvas.focus({preventScroll:true});last=performance.now();frame=requestAnimationFrame(loop);
  }
  async function refresh(){
    const id=++latest;
    try{
      const data=await request('scores');
      if(id!==latest)return;
      if(!Array.isArray(data.guests)||!Array.isArray(data.discord))throw Error('Missing boards');
      boards(data);
    }catch{
      if(id===latest)$('scores-status').textContent='The score server is offline. Refresh to reconnect.';
    }
  }
  $('post-score').onsubmit=async e=>{
    e.preventDefault();if(!run||saving||game!=='over')return;
    const name=$('pilot').value.trim();if(!run.player&&!name){$('pilot').focus();return;}
    const auth=token();
    if(Boolean(auth)!==Boolean(run.player)){$('rank-mode').textContent='Sign-in changed. Start a fresh run.';return;}
    saving=true;$('send-score').disabled=true;
    try{
      const data=await request('scores',{id:run.id,ticks:sim.tick,score:sim.score,inputs:events,...(run.player?{}:{name})},auth);
      ++latest;boards(data);
      if(!run.player)save('guest',name);
      $('post-score').hidden=true;
      $('rank-mode').textContent=data.rank?(data.record?(preview?'Saved locally':'Published'):'Previous best kept')+' · Rank #'+data.rank:'Verified · Outside the top 50.';
    }catch(e){$('rank-mode').textContent='Score not published. '+e.message;}
    finally{saving=false;$('send-score').disabled=false;}
  };
  $('refresh-scores').onclick=refresh;
  $('start-flight').onclick=play.onclick=launch;
  $('bank').onclick=finish;
  function aim(e){const rect=canvas.getBoundingClientRect();target=(e.clientX-rect.left)*canvas.width/rect.width;}
  canvas.onpointerdown=e=>{
    if(!e.isPrimary||!['playing','loading'].includes(game))return;
    canvas.setPointerCapture(e.pointerId);pointer=e.pointerId;aim(e);
  };
  canvas.onpointermove=e=>{if(pointer===e.pointerId)aim(e);};
  canvas.onlostpointercapture=e=>{if(pointer===e.pointerId)pointer=null;};
  window.addEventListener('keydown',e=>{
    if(!visible||e.altKey||e.ctrlKey||e.metaKey||e.target.matches('input,textarea,[contenteditable]'))return;
    if(e.code==='KeyP'&&!e.repeat&&['playing','paused'].includes(game)){launch();return;}
    if(!['playing','loading'].includes(game)||!['ArrowLeft','ArrowRight','Space','KeyA','KeyD'].includes(e.code))return;
    e.preventDefault();keys.add(e.code);
  });
  window.addEventListener('keyup',e=>keys.delete(e.code));
  window.addEventListener('blur',pause);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
  return {
    show(){
      visible=true;
      if(game==='ready')$('rank-mode').textContent=preview?'Local preview · Guest scores stay on this PC.':token()?'Discord connected · Your name and avatar accompany published scores.':'Guest mode · Sign in before playing to rank on Discord.';
      render();refresh();
    },
    hide(){visible=false;pause();}
  };
}
