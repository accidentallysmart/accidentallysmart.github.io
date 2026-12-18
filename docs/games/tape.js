import {atlasTerrain} from './atlas.js';
import {daylight,forecast} from './fronts.js';
import {fleet} from './dynamics.js';
import {send,preview} from './crew.js';
import {rbToken} from './chaser.js';
const $=id=>document.getElementById(id);
const cash=n=>(n<0?'−':'')+'$'+Math.abs(n).toLocaleString();
const key='twisters.tapes.'+(preview?'practice':'county');
const net=r=>r.research+r.photos+r.team-r.cost;
const day=t=>new Date(t*1000).toLocaleString();
const duration=n=>Math.floor(n/60)+'m '+Math.floor(n%60)+'s';
function read(){
  try{return JSON.parse(localStorage.getItem(key))||[];}catch{return [];}
}
function store(list){
  while(list.length){
    try{localStorage.setItem(key,JSON.stringify(list));return true;}
    catch{const old=list.findLastIndex((r,i)=>i>0&&!r.star);if(old<0)return false;list.splice(old,1);}
  }
  return false;
}
function compact(rows,limit){
  if(rows.length<=limit)return rows;
  return Array.from({length:limit},(_,i)=>rows[Math.round(i*(rows.length-1)/(limit-1))]);
}
export function recorder({player,field,room,crew,profile,review,towns}){
  let run=null,prior,terrain,raf,now,shown,rate=1,cursor=0,last=0,angle=0,list=[],photoIndex=0;
  const modal=$('tape'),bar=$('timebar'),map=$('route'),g=map.getContext('2d');
  function start(t){
    prior=0;run={start:t,at:Date.now(),truck:profile.truck,research:0,photos:0,team:0,cost:0,wind:0,hail:0,
      peak:0,metres:0,intercepts:0,base:profile.intercepts,odometer:profile.metres,frames:[],events:[],images:[],count:0,step:.5};
  }
  function pay(n,bucket='research'){
    if(!run||!n)return;
    run[bucket]+=n;
    if(bucket==='research'||bucket==='photos')crew.state.earned+=n;
  }
  function note(label,t){
    if(!run)return;
    run.events.push([t,label]);if(run.events.length>160)run.events.shift();
  }
  function photo(label,n,src,t){
    if(!run)return;
    run.count++;pay(n,'photos');note(label,t);
    run.images.push({label,n,src,t});run.images.sort((a,b)=>b.n-a.n);run.images.length=Math.min(5,run.images.length);
  }
  function record(t,cells,focus){
    if(!run||t-prior<run.step&&prior)return;
    const p=player,frames=run.frames;
    if(frames.length>=2800){run.frames=compact(frames,1400);run.step*=2;}
    const frame=[+t.toFixed(2),Math.round(p.x),Math.round(p.z),+p.yaw.toFixed(3),Math.round(p.altitude),
      +p.roll.toFixed(2),+p.pitch.toFixed(2),focus.slot,Math.round(p.wind),Math.round(p.hp),crew.driver()?.truck??crew.state.loan??profile.truck,
      field.probes.map(q=>[Math.round(q.x),Math.round(q.z),q.wind||0]),room.players.filter(q=>q.slot!==room.slot).map(q=>[q.slot,Math.round(q.x),Math.round(q.z),+q.yaw.toFixed(2)])];
    const old=frames.at(-1);
    if(frame[4]>3&&(!old||old[4]<=3))note('Lifted',t);
    if(old&&old[9]-frame[9]>5)note('Damage',t);
    for(const c of cells){
      if(c.rank<3||Math.hypot(c.x-p.x,c.z-p.z)>1400)continue;
      if(c.split>.63&&!run.pairs?.includes(c.id)){
        (run.pairs??=[]).push(c.id);note(c.name+' · Paired funnels',t);
      }
      if(run.tracks?.includes(c.id))continue;
      (run.tracks??=[]).push(c.id);note(c.name+' · Tornado',t);
    }
    run.frames.push(frame);prior=t;
    run.wind=Math.max(run.wind,frame[8],...frame[11].map(q=>q[2]));
    run.peak=Math.max(run.peak,frame[4]);run.hail=Math.max(run.hail,p.hail||0);
    run.metres=Math.round(profile.metres-run.odometer);run.intercepts=profile.intercepts-run.base;
  }
  function finish(show=true){
    if(!run?.frames.length){run=null;return;}
    run.frames=compact(run.frames,1700);
    list=[run,...read()];run=null;
    if(list.length>12){const drop=list.findLastIndex((r,i)=>i>0&&!r.star);if(drop>0)list.splice(drop,1);}
    const saved=store(list);
    if(show){open(list[0]);if(!saved)$('tape-note').textContent='Browser storage full. This report is available until you close it.';}
  }
  const point=x=>320+Number(x)*.088;
  function move(sec){
    if(!shown)return;
    const rows=shown.frames;
    cursor=Math.max(0,Math.min(sec,+bar.max));bar.value=cursor;
    const t=rows[0][0]+cursor;
    let i=rows.findIndex(a=>a[0]>=t);
    if(i<0)i=rows.length-1;
    const a=rows[Math.max(0,i-1)],b=rows[i],mix=(t-a[0])/Math.max(.001,b[0]-a[0]);
    const frame=a.map((n,k)=>k<7?n+(k===3||k===5||k===6?Math.atan2(Math.sin(b[k]-n),Math.cos(b[k]-n)):b[k]-n)*mix:b[k]);
    const opts=$('perspective').options;opts[4].disabled=!b[11].length;opts[5].disabled=!b[12].length;
    if(opts[$('perspective').selectedIndex].disabled)$('perspective').value='Truck';
    const mode=$('perspective').value;
    $('tape-clock').textContent=daylight(t).clock+' · '+duration(cursor)+' / '+duration(+bar.max)+' · '+b[8]+' mph · '+b[9]+'% body';
    if(mode!=='Map'){
      const image=review(frame,mode,angle);
      map.width=840;map.height=Math.round(840*image.height/image.width);
      g.drawImage(image,0,0,map.width,map.height);return;
    }
    if(map.width!==640)map.width=map.height=640;
    terrain??=atlasTerrain();g.fillStyle='#081822';g.fillRect(0,0,640,640);
    g.drawImage(terrain,point(-3400),point(-3400),598.4,598.4);
    g.fillStyle='#d7e9f1';g.font='bold 12px system-ui';
    for(const town of towns)g.fillText(town.name,point(town.x)+4,point(town.z)-4);
    const dot=(x,z,color,r)=>{g.fillStyle=color;g.beginPath();g.arc(point(x),point(z),r,0,Math.PI*2);g.fill();};
    const trace=(points,color)=>{g.beginPath();g.strokeStyle=color;g.lineWidth=3;
      for(const q of points){if(q[0]>t)break;g.lineTo(point(q[1]),point(q[2]));}g.stroke();};
    for(const track of shown.paths.values())trace(track,'#ff6079');
    trace(rows,'#4cf0ff');dot(frame[1],frame[2],'white',6);
    for(const c of forecast(t))if(c.rank>=3)dot(c.x,c.z,'#ff6079',Math.max(5,c.radius*.088));
    for(const q of b[11])dot(q[0],q[1],'#ffdb64',5);
    for(const q of b[12])dot(q[1],q[2],'#bd90ff',4);
    g.fillStyle='white';g.fillText('N ↑',304,15);g.fillText('S ↓',304,636);g.fillText('W',4,320);g.fillText('E',624,320);
  }
  function stop(){cancelAnimationFrame(raf);raf=null;$('play-tape').textContent='Play';}
  function tick(t){
    const step=(t-last)/1000*rate;last=t;move(cursor+step);
    if(cursor>=+bar.max)stop();else raf=requestAnimationFrame(tick);
  }
  function image(){
    const shot=shown.images[photoIndex];$('highlight').hidden=!shot;
    if(shot){$('best-shot').src=shot.src;$('best-label').textContent=(photoIndex?'':'Best · ')+shot.label+' · '+cash(shot.n);}
  }
  function open(r){
    stop();shown=r;photoIndex=0;
    if(!modal.open)modal.showModal();
    $('tape-note').textContent='';
    $('tape-body').hidden=!r;
    if(!r){$('tape-note').textContent='Finish a chase from Menu to save your first replay.';return;}
    const picker=$('tape-picker');picker.replaceChildren();
    for(const [i,item] of list.entries())picker.add(new Option((item.star?'★ ':'')+day(item.start)+' · '+fleet[item.truck].name+' · '+cash(net(item)),i));
    picker.value=list.indexOf(r);picker.onchange=()=>open(list[+picker.value]);
    $('tape-star').textContent=r.star?'★ Saved':'☆ Save';
    $('tape-star').hidden=!!r.shared;
    $('tape-share').hidden=preview||!!rbToken()||!!r.shared;
    $('tape-total').textContent=cash(net(r))+' net · '+r.wind+' mph peak · '+(r.metres/1609.344).toFixed(1)+' miles';
    $('tape-stats').textContent='Research '+cash(r.research)+' · Photos '+cash(r.photos)+' · Team '+cash(r.team)+' · Repairs '+cash(r.cost)+
      '\n'+r.intercepts+' intercepts · '+r.hail+' mm hail · '+r.peak+' m highest lift · '+r.count+' photos';
    const rows=r.frames;
    bar.max=rows.at(-1)[0]-rows[0][0];
    shown={...r,paths:new Map()};
    for(const row of rows)for(const c of forecast(row[0]))if(c.rank>=3){
      if(!shown.paths.has(c.id))shown.paths.set(c.id,[]);
      shown.paths.get(c.id).push([row[0],c.x,c.z]);
    }
    const jumps=$('tape-events');jumps.replaceChildren(new Option('Jump to event',''));
    for(const [at,label] of r.events)jumps.add(new Option(daylight(at).clock+' · '+label,at-rows[0][0]));
    jumps.onchange=()=>{stop();move(+jumps.value);};
    $('perspective').value='Map';move(+bar.max);image();
  }
  $('tape-star').onclick=()=>{
    const r=list[+$('tape-picker').value];r.star=!r.star;
    if(!store(list)){r.star=!r.star;$('tape-note').textContent='Browser storage full. Free space to save favorites.';return;}
    open(r);
  };
  $('highlight').onclick=()=>{photoIndex=(photoIndex+1)%shown.images.length;image();};
  $('play-tape').onclick=()=>{if(raf)return stop();if(cursor>=+bar.max)move(0);last=performance.now();raf=requestAnimationFrame(tick);$('play-tape').textContent='Pause';};
  $('tape-rate').onchange=e=>rate=+e.target.value;
  $('perspective').onchange=()=>move(cursor);
  map.onpointerdown=e=>map.setPointerCapture(e.pointerId);
  map.onpointermove=e=>{if(map.hasPointerCapture(e.pointerId)){angle+=e.movementX*.012;move(cursor);}};
  bar.oninput=()=>{stop();move(+bar.value);};
  $('step-back').onclick=()=>{stop();move(cursor-.25);};
  $('step-next').onclick=()=>{stop();move(cursor+.25);};
  $('tape-close').onclick=()=>modal.close();
  modal.onclose=()=>{stop();shown=null;review(null);};
  $('tape-open').onclick=()=>{list=read();open(list[0]);};
  $('tape-share').onclick=async()=>{
    if(!shown||!confirm('Post this chase summary, route and best picture to the configured Discord channel? Anyone with the link can watch the replay.'))return;
    $('tape-share').disabled=true;
    try{
      const result=await send('share',{...shown,paths:undefined,frames:compact(shown.frames,600).map(f=>[...f.slice(0,12),[]]),images:shown.images.slice(0,1)});
      $('tape-note').textContent='Posted to Discord · '+result.code;
    }catch(e){$('tape-note').textContent=e.message;}finally{$('tape-share').disabled=false;}
  };
  const id=new URL(location.href).searchParams.get('twReplay');
  if(!preview&&/^[a-f0-9]{24}$/.test(id||''))send('watch/'+id).then(r=>{list=[{...r,shared:true}];open(list[0]);}).catch(()=>$('dispatch').textContent='Replay unavailable.');
  return {start,record,note,pay,finish,photo,get open(){return modal.open;},get active(){return !!run;}};
}
