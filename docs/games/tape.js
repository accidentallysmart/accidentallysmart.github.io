import {windKmh,kilometres} from './units.js';
import {atlasTerrain} from './atlas.js';
import {daylight,forecast} from './fronts.js';
import {goals} from './fieldwork.js';
import {fleet} from './dynamics.js';
import {send,preview} from './crew.js';
import {rbToken} from './chaser.js';
const $=id=>document.getElementById(id);
const cash=n=>(n<0?'−':'')+'$'+Math.abs(n).toLocaleString();
const key='twisters.tapes.'+(preview?'practice':'county');
const net=r=>r.research+r.photos+r.team+(r.contracts||0)-r.cost;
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
export function recorder({vault,save,damage,player,field,room,crew,profile,review,towns}){
  let run=null,prior,terrain,raf,now,shown,rate=1,cursor=0,last=0,angle=0,list=[],photoIndex=0;
  const modal=$('tape'),bar=$('timebar'),map=$('route'),g=map.getContext('2d');
  const free={x:0,z:0,h:120};
  let lastBolt=-1,current,fetchId=0,damageRevision=-1;
  const previouslyDown=new Set();
  function start(t){
    lastBolt=-1;damageRevision=-1;previouslyDown.clear();
    prior=0;run={start:t,at:Date.now(),truck:profile.truck,contracts:0,previousGrants:profile.grants||0,tracks:[],marks:[],peers:[],damage:[],research:0,photos:0,team:0,cost:0,wind:0,hail:0,
      peak:0,metres:0,intercepts:0,base:profile.intercepts,odometer:profile.metres,frames:[],events:[],images:[],count:0,step:.5};
  }
  function pay(n,bucket='research'){
    if(!run||!n)return;
    run[bucket]=(run[bucket]||0)+n;
    if(bucket==='research'||bucket==='photos'){crew.state.earned+=n;crew.state.source=bucket;}
  }
  function note(label,t,position=player){
    if(!run)return;
    const point=[t,label,Math.round(position.x),Math.round(position.z)];
    if(label==='Lightning strike'){
      if(lastBolt===Math.floor(t/8))return;
      lastBolt=Math.floor(t/8);
    }
    run.events.push(point);if(run.events.length>160)run.events.shift();
  }
  function photo(label,n,src,t,point){
    if(!run)return;
    run.count++;pay(n,'photos');note('Photo · '+label,t,point);
    run.images.push({label,n,src,t});run.images.sort((a,b)=>b.n-a.n);run.images.length=Math.min(5,run.images.length);
  }
  function record(t,cells,focus){
    if(!run||t-prior<run.step&&prior)return;
    const p=player,frames=run.frames;
    if(frames.length>=2800){run.frames=compact(frames,1400);run.step*=2;}
    const frame=[+t.toFixed(2),Math.round(p.x),Math.round(p.z),+p.yaw.toFixed(3),Math.round(p.altitude),
      +p.roll.toFixed(2),+p.pitch.toFixed(2),focus.slot,Math.round(p.wind),Math.round(p.hp),crew.driver()?.truck??crew.state.loan??profile.truck,
      field.probes.map(q=>[Math.round(q.x),Math.round(q.z),q.wind||0,q.id,Math.round(q.pressure||0)]),room.players.filter(q=>q.slot!==room.slot&&q.team&&!q.private).map(q=>[q.slot,Math.round(q.x),Math.round(q.z),+q.yaw.toFixed(2),q.truck,Math.round(q.altitude||0),+(q.pitch||0).toFixed(2),+(q.roll||0).toFixed(2),+(q.ram||0).toFixed(2),q.ride??null]),+p.ram.toFixed(2)];
    const old=frames.at(-1);
    if(damage.revision!==damageRevision){
      damageRevision=damage.revision;
      const active=new Set();
      for(const site of damage.jobs.values()){
        if(!site.building)continue;
        active.add(site.id);
        if(!previouslyDown.has(site.id)&&run.damage.length<1600)
          run.damage.push([frame[0],Math.round(site.x),Math.round(site.z),Math.round(Math.max(22,site.w||0,site.d||0))]);
      }
      previouslyDown.clear();
      for(const id of active)previouslyDown.add(id);
    }
    for(const peer of room.players)if(peer.team&&!peer.private&&peer.slot!==room.slot&&!run.peers.includes(peer.name))run.peers.push(peer.name);
    if(!old||frame[10]!==old[10])run.truck=frame[10];
    const wx=focus.local||{};
    run.marks.push([frame[0],Math.round((wx.rain||0)*100),Math.round(p.hail||0),net(run),
      cells.filter(c=>c.rank>=3).map(c=>[c.id,Math.round(c.x),Math.round(c.z),Math.round(c.radius),Math.round(c.peak)])]);
    if(run.marks.length>2800)run.marks=compact(run.marks,1400);
    if(profile.intercepts-run.base>run.intercepts)note('Direct probe hit',t,field.probes.reduce((a,b)=>a.wind>b.wind?a:b,{...p,wind:-1}));
    for(const id of run.live||[])if(!cells.some(c=>c.id===id&&c.rank>=3))note('Tornado lifted · '+id,t);
    run.live=cells.filter(c=>c.rank>=3&&run.tracks?.includes(c.id)).map(c=>c.id);
    if(frame[4]>3&&(!old||old[4]<=3))note('Lifted',t);
    if(old&&old[9]-frame[9]>5)note('Damage',t);
    for(const c of cells){
      if(c.rank<3||Math.hypot(c.x-p.x,c.z-p.z)>1400)continue;
      const dist=Math.round(Math.hypot(c.x-p.x,c.z-p.z));
      if(run.closest==null||dist<run.closest){
        run.closest=dist;
        run.location=nearest(c);
      }
      if(c.ef!=null)run.ef=Math.max(run.ef||0,c.ef);
      if(c.split>.63&&!run.pairs?.includes(c.id)){
        (run.pairs??=[]).push(c.id);note(c.name+' · Paired funnels',t);
      }
      if(run.tracks?.includes(c.id))continue;
      (run.tracks??=[]).push(c.id);note(c.name+' · '+(c.phase==='Touchdown'?'Touchdown':'Tornado'),t,c);
    }
    run.frames.push(frame);prior=t;
    run.wind=Math.max(run.wind,frame[8],...frame[11].map(q=>q[2]));
    run.peak=Math.max(run.peak,frame[4]);run.hail=Math.max(run.hail,p.hail||0);
    run.metres=Math.round(profile.metres-run.odometer);run.intercepts=profile.intercepts-run.base;
  }
  function nearest(p){
    const d=v=>Math.hypot(v.x-p.x,v.z-p.z);
    return towns.reduce((a,b)=>d(a)<d(b)?a:b).name;
  }
  function finish(show=true){
    if(!run?.frames.length){run=null;return;}
    const r=run;run=null;
    if(r.frames.length===1&&r.count===0&&!show&&!net(r))return;
    r.location??=nearest(player);
    r.frames=compact(r.frames,1700);r.marks=compact(r.marks,1700);
    r.unlocks=goals.filter((_,i)=>(profile.grants&~r.previousGrants)&(1<<i)).map(([label])=>label);
    r.records=[];
    const best=profile.chaseBests??={};
    for(const [key,label,value] of [['wind','wind',r.wind],['peak','altitude',r.peak],['hail','hail',r.hail],['net','profit',net(r)]]){
      if(value>(best[key]||0)){best[key]=value;r.records.push(label);}
    }
    save();
    if(r.marks.length)r.marks.at(-1)[3]=net(r);
    list=[r];
    const write=vault.save(r).catch(()=>{
      if(!store([r,...read()].slice(0,12))&&shown?.at===r.at)$('tape-note').textContent='Browser storage full. This chase is only available until you close it.';
    });
    if(show){open(r);write.then(()=>{if(shown?.at===r.at)library(r);});}
  }
  async function library(active){
    const id=++fetchId;
    let rows=read();
    try{rows=rows.concat(await vault.index());}catch{}
    if(id!==fetchId)return;
    if(active)rows.push(active);
    list=[...new Map(rows.map(r=>[r.at,r])).values()].sort((a,b)=>b.at-a.at);
    if(active){pickList();return;}
    if(!list.length)return open(null);
    selectReport(0);
  }
  async function selectReport(i){
    const item=list[i],id=++fetchId;
    if(!item)return;
    try{
      const r=item.frames?item:await vault.load(item.at);
      if(id===fetchId&&r)open(r,modal.open);
    }catch{$('tape-note').textContent='Cannot open this report. Check your browser storage.';}
  }
  function pickList(){
    const picker=$('tape-picker'),query=$('tape-filter').value.trim().toLowerCase(),sort=$('tape-order').value;
    const rows=list.map((item,i)=>({item,i})).filter(({item:r})=>{
      if(sort==='Favorites'&&!r.star||sort==='Records'&&!r.records?.length)return false;
      const search=[day(r.start),new Date(r.at).toISOString().slice(0,10),r.location,'EF'+(r.ef??'U'),windKmh(r.wind)+' km/h',net(r),fleet[r.truck].name,...r.peers||[],...r.records||[]].join(' ').toLowerCase();
      return query.split(/\s+/).every(term=>search.includes(term));
    });
    if(sort==='Peak wind')rows.sort((a,b)=>b.item.wind-a.item.wind);
    if(sort==='Profit')rows.sort((a,b)=>net(b.item)-net(a.item));
    picker.replaceChildren();
    for(const {item:r,i} of rows)picker.add(new Option((r.star?'★ ':'')+day(r.start)+' · '+(r.location||'County')+' · '+fleet[r.truck].name+' · '+windKmh(r.wind)+' km/h · '+cash(net(r)),i));
    picker.value=list.findIndex(r=>r.at===current?.at);
    if(picker.selectedIndex<0)picker.add(new Option(rows.length?'Choose a chase':'No matching chases','',true,true),0);
    picker.disabled=!rows.length;
    $('tape-results').textContent=rows.length+' / '+list.length;
    picker.onchange=()=>{if(picker.value!=='')selectReport(+picker.value);};
  }
  $('tape-filter').oninput=$('tape-order').onchange=pickList;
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
    const mode=$('perspective').value,source=$('tape-source');
    const options=mode==='Probe'?b[11].map((q,i)=>'P'+(q[3]||i+1)):mode==='Teammate'?b[12].map(q=>'Seat '+(q[0]+1)):[];
    const signature=options.join('/');
    if(source.dataset.signature!==signature){
      const value=source.value;
      source.dataset.signature=signature;
      source.replaceChildren(...options.map(label=>new Option(label,label)));
      source.selectedIndex=Math.max(0,options.indexOf(value));
    }
    source.hidden=options.length<2;
    free.unit=Math.max(0,source.selectedIndex);
    $('fly-lower').hidden=$('fly-higher').hidden=mode!=='Free camera';
    $('tape-clock').textContent=daylight(t).clock+' · '+duration(cursor)+' / '+duration(+bar.max)+' · '+windKmh(b[8])+' km/h · '+b[9]+'% body';
    const mark=shown.marks?.find(q=>q[0]>=t)||shown.marks?.at(-1);
    if(mark)$('tape-clock').textContent+=' · Rain '+mark[1]+'% · Hail '+mark[2]+' mm · '+cash(mark[3]);
    if(mode==='Probe'){
      const q=b[11][free.unit];$('tape-clock').textContent+=' · '+options[free.unit]+' · '+windKmh(q[2])+' km/h'+(q[4]?' · '+q[4]+' hPa':'');
    }
    if(mode==='Free camera')$('tape-clock').textContent+=' · Drag to pan · Scroll to climb';
    if(mode!=='Map'){
      const image=review(frame,mode,angle,free);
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
    for(const [at,x,z,size] of shown.damage||[]){
      if(at>t)break;
      dot(x,z,'#ff954c77',Math.max(2.5,size*.088));
    }
    for(const track of shown.paths.values())trace(track,'#ff6079');
    for(const [at,label,x,z] of shown.events){
      if(at>t||x==null)continue;
      if(label==='Damage')dot(x,z,'#ec674e75',11);
      if(label==='Lightning strike'||label==='Photo'||label.startsWith('Photo ·')){
        const bolt=label==='Lightning strike';
        g.fillStyle=bolt?'#ffec5d':'#fefeff';g.fillText(bolt?'ϟ':'▣',point(x),point(z));
      }
      if(label==='Probe')dot(x,z,'#bc89fc',4);
    }
    trace(rows,'#4aa6ff');dot(frame[1],frame[2],'white',6);
    if(mark){for(const [,x,z,r] of mark[4])dot(x,z,'#ff6079',Math.max(5,r*.088));}
    else for(const c of forecast(t))if(c.rank>=3)dot(c.x,c.z,'#ff6079',Math.max(5,c.radius*.088));
    for(const q of b[11])dot(q[0],q[1],'#d68bff',5);
    for(const q of b[12])dot(q[1],q[2],'#8df3cc',4);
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
  function open(r,keepFilters=false){
    current=r;if(!keepFilters){$('tape-filter').value='';$('tape-order').selectedIndex=0;}
    stop();shown=r;photoIndex=0;
    if(!modal.open)modal.showModal();
    $('tape-note').textContent='';
    $('tape-body').hidden=!r;
    if(!r){$('tape-title').textContent='Chase replay';$('tape-note').textContent='Finish a chase from Menu to save your first replay.';return;}
    $('tape-library').hidden=$('tape-picker').hidden=!!r.shared;
    if(!r.shared)pickList();
    $('tape-title').textContent=(r.location||'Chase replay')+' · '+day(r.start);
    const end=r.frames.at(-1);Object.assign(free,{x:end[1],z:end[2],h:120});
    $('tape-star').textContent=r.star?'★ Saved':'☆ Save';
    $('tape-star').hidden=!!r.shared;
    $('tape-share').hidden=preview||!!rbToken()||!!r.shared;
    $('tape-total').textContent=cash(net(r))+' net · '+windKmh(r.wind)+' km/h peak · '+kilometres(r.metres)+' km';
    $('tape-stats').textContent='Research '+cash(r.research)+' · Photos '+cash(r.photos)+' · Team '+cash(r.team)+' · Contracts '+cash(r.contracts||0)+' · Repairs '+cash(r.cost)+
      '\n'+r.intercepts+' intercepts · '+r.hail+' mm hail · '+r.peak+' m highest lift · '+r.count+' photos'+
      '\n'+duration(r.frames.at(-1)[0]-r.frames[0][0])+' · '+(r.tracks?.length??r.observed??'—')+((r.tracks?.length??r.observed)===1?' tornado':' tornadoes')+' · Est. EF'+(r.ef??'U')+(r.closest!=null?' · Closest '+r.closest+' m':'')+
      (r.records?.length?'\nPersonal best · '+r.records.join(', '):'')+(r.unlocks?.length?'\nUnlocked · '+r.unlocks.join(' / '):'');
    const rows=r.frames;
    bar.max=rows.at(-1)[0]-rows[0][0];
    shown={...r,paths:new Map()};
    if(r.marks?.length){
      for(const [at,,,,active] of r.marks)for(const [id,x,z] of active){
        if(!shown.paths.has(id))shown.paths.set(id,[]);
        shown.paths.get(id).push([at,x,z]);
      }
    }else for(const row of rows)for(const c of forecast(row[0]))if(c.rank>=3){
      if(!shown.paths.has(c.id))shown.paths.set(c.id,[]);
      shown.paths.get(c.id).push([row[0],c.x,c.z]);
    }
    const jumps=$('tape-events');jumps.replaceChildren(new Option('Jump to event',''));
    for(const [at,label] of r.events)jumps.add(new Option(daylight(at).clock+' · '+label,at-rows[0][0]));
    jumps.onchange=()=>{stop();move(+jumps.value);};
    $('perspective').value='Map';move(+bar.max);image();
  }
  $('tape-star').onclick=async()=>{
    const r=current;if(!r||r.shared)return;
    r.star=!r.star;
    try{await vault.save(r);}catch{
      if(!store([r,...read().filter(q=>q.at!==r.at)])){r.star=!r.star;$('tape-note').textContent='Could not save favorite.';return;}
    }
    if(current===r){list.find(q=>q.at===r.at).star=r.star;open(r,true);}
  };
  $('highlight').onclick=()=>{photoIndex=(photoIndex+1)%shown.images.length;image();};
  $('play-tape').onclick=()=>{if(raf)return stop();if(cursor>=+bar.max)move(0);last=performance.now();raf=requestAnimationFrame(tick);$('play-tape').textContent='Pause';};
  $('tape-rate').onchange=e=>rate=+e.target.value;
  $('fly-lower').onclick=()=>{free.h=Math.max(8,free.h/1.4);move(cursor);};
  $('fly-higher').onclick=()=>{free.h=Math.min(550,free.h*1.4);move(cursor);};
  $('tape-source').onchange=()=>move(cursor);
  $('perspective').onchange=()=>{
    if($('perspective').value==='Free camera'){
      const at=shown.frames[0][0]+cursor;
      const row=shown.frames.find(q=>q[0]>=at)||shown.frames.at(-1);
      free.x=row[1];free.z=row[2];free.h=Math.max(80,row[4]+35);
    }
    move(cursor);
  };
  map.onpointerdown=e=>map.setPointerCapture(e.pointerId);
  map.onpointermove=e=>{if(map.hasPointerCapture(e.pointerId)){if($('perspective').value==='Free camera'){
      const scale=free.h/250;free.x=Math.max(-3300,Math.min(3300,free.x-e.movementX*scale));
      free.z=Math.max(-3300,Math.min(3300,free.z-e.movementY*scale));
    }else angle+=e.movementX*.012;move(cursor);}};
  map.onwheel=e=>{if($('perspective').value==='Free camera'){e.preventDefault();free.h=Math.max(8,Math.min(550,free.h*Math.exp(e.deltaY*.001)));move(cursor);}};
  bar.oninput=()=>{stop();move(+bar.value);};
  $('step-back').onclick=()=>{stop();move(cursor-.25);};
  $('step-next').onclick=()=>{stop();move(cursor+.25);};
  $('tape-close').onclick=()=>modal.close();
  modal.onclose=()=>{++fetchId;stop();shown=null;review(null);};
  $('tape-open').onclick=()=>library();
  $('tape-share').onclick=async()=>{
    if(!shown||!confirm('Post this chase summary, route and best picture to the configured Discord channel? Anyone with the link can watch the replay.'))return;
    $('tape-share').disabled=true;
    try{
      const result=await send('share',{...Object.fromEntries(['start','truck','research','photos','team','contracts','cost','wind','hail','peak','metres','intercepts','count','ef','closest','location','records'].map(k=>[k,shown[k]])),
        observed:shown.tracks?.length||0,events:shown.events.map(a=>a.slice(0,2)),frames:compact(shown.frames,600).map(f=>[...f.slice(0,11),f[11].map(q=>q.slice(0,3)),[]]),images:shown.images.slice(0,1)});
      $('tape-note').textContent='Posted to Discord · '+result.code;
    }catch(e){$('tape-note').textContent=e.message;}finally{$('tape-share').disabled=false;}
  };
  const id=new URL(location.href).searchParams.get('twReplay');
  if(!preview&&/^[a-f0-9]{24}$/.test(id||''))send('watch/'+id).then(r=>{list=[{...r,shared:true}];open(list[0]);}).catch(()=>$('dispatch').textContent='Replay unavailable.');
  return {start,record,note,pay,finish,photo,get open(){return modal.open;},get active(){return !!run;}};
}
