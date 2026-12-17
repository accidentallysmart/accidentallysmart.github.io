import * as T from './lib/three.module.min.js';
import {county,buildTruck,paved} from './county.js';
import {atmosphere} from './weather.js';
import {radar,engine} from './instruments.js';

import {crew,preview,occupancy,token} from './crew.js';
import {forecast} from './fronts.js';
const $=id=>document.getElementById(id);
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const statsKey='ass.twisters.garage.1';
export function createGame() {
  const stage=$('storm'),screen=$('county'),renderer=new T.WebGLRenderer({canvas:screen,antialias:true,alpha:false});
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(64,1,.12,5200);
  scene.background=new T.Color(0x9ba8ad);
  scene.fog=new T.FogExp2(0x9ba8ad,.00095);
  const fill=new T.HemisphereLight(0xe0efff,0xa89073,1.77);scene.add(fill);
  const sun=new T.DirectionalLight(0xffdea4,2.1);sun.position.set(-350,290,-110);scene.add(sun);
  const land=county(scene),truck=buildTruck(scene),weather=atmosphere(scene),audio=engine();
  const lamps=new T.SpotLight(0xffeabd,1750,96,.51,.65,1.57);
  lamps.position.set(0,1.5,-2.65);lamps.target.position.set(0,.03,-21);
  truck.car.add(lamps,lamps.target);
  const fogDay=new T.Color(0x9ba8ad),fogNight=new T.Color(0x1c263c),moonlight=new T.Color(0x8eb2ff);
  let night=false;
  const probeMesh=new T.Mesh(new T.CylinderGeometry(.25,.84,1.33,8),new T.MeshLambertMaterial({color:0xff6722}));
  scene.add(probeMesh);probeMesh.visible=false;
  const player={},storm={};
  const team=crew(scene,truck.car,()=>({
    x:player.x,z:player.z,yaw:player.yaw%(Math.PI*2),speed:player.speed,altitude:player.altitude,
    truck:profile.truck,probe
  }),notice=>{reset();intro(notice);render(0);});
  let tracked=0,cells=[],encounter='',cashMessage='',cashUntil=0,joining=false;
  const drawMap=radar($('radar'),player,land.farms,team,index=>{
    tracked=index;radarTimer=0;
  });
  let profile={credits:0,wins:0,truck:0,unlocked:1,best:0};
  try { Object.assign(profile,JSON.parse(localStorage.getItem(statsKey))); } catch {}
  const save=()=>{try{localStorage.setItem(statsKey,JSON.stringify(profile));}catch{}};
  const fleet=[
    {name:'Scout',speed:44,armor:1,turn:1.65,cost:0,color:0xdc782c},
    {name:'Rally',speed:58,armor:1.18,turn:2,cost:550,color:0x119a94},
    {name:'Bastion',speed:51,armor:2.25,turn:1.32,cost:1200,color:0xe3d7a1}
  ];
  const paint=truck.car.children.filter(m=>m.material?.color.getHex()===fleet[0].color);
  for(const panel of paint)panel.userData.truckPaint=true;
  const keys=new Set(),touches=new Map();
  let visible=false,mode='intro',phase=0,scan=0,probe=null,clock=0,elapsed=0,last=0,frame=0;
  let distance,peak,cam=0,damageTimer=0,offroad=false,radarTimer=0,headingBias=0;
  const arrow=document.createElement('i'),label=document.createTextNode('');arrow.textContent='↑';$('bearing').append(arrow,label);
  let orbit=0,lookId=null,lookStart=0,reverseView=false,lookY=0,lift=0;
  let lastScene=0,renderScale=1,frameSamples=0,frameTime=0,weatherCheck=0;
  function reset(){
    land.stormDamage(storm,true);
    orbit=weatherCheck=lift=0;reverseView=false;lookId=null;night=false;
    Object.assign(player,{x:2.5,z:-18,yaw:0,speed:0,hp:100,altitude:0,rise:0,roll:0,slip:0});
    Object.assign(storm,{x:-45,z:-630,width:1,form:'Cone',rank:4,rotation:.93});
    cells=[storm];distance=614;tracked=0;encounter='';
    elapsed=scan=phase=peak=damageTimer=radarTimer=cashUntil=clock=0;
    probe=null;probeMesh.visible=false;headingBias=0;
    $('weather-map').hidden=$('photo-panel').hidden=true;
  }
  function conditions(){
    const t=team.now();
    clock=t%3600;
    night=clamp((-.51-Math.cos(t*Math.PI/720))*4,0,1);
    cells=forecast(t);
    const focus=cells[tracked];
    Object.assign(storm,focus);
    if(encounter!==focus.id){
      encounter=focus.id;
      phase=scan=peak=0;probe=null;probeMesh.visible=false;
    }
    return focus;
  }
  function resize(){
    if(!visible||!stage.clientWidth)return;
    const w=stage.clientWidth,h=stage.clientHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio,Math.sqrt(1280000/(w*h)),1.65)*renderScale);
    renderer.setSize(w,h,false);camera.aspect=w/h;camera.fov=w<h?77:62;camera.updateProjectionMatrix();
    if(mode!=='playing')render(0);
  }
  function button(root,name,act){
    const b=document.createElement('button');b.type='button';b.textContent=name;b.onclick=act;$(root).append(b);return b;
  }
  function clear(){reverseView=false;lookId=null;keys.clear();touches.clear();stage.querySelectorAll('.down').forEach(b=>b.classList.remove('down'));}
  function garage(){
    $('garage').replaceChildren();
    fleet.forEach((v,i)=>{
      const owned=profile.unlocked & (1<<i),selected=profile.truck===i;
      const b=button('garage',(selected?'✓ ':'')+v.name+(owned?'':' · $'+v.cost),()=>{
        if(!owned){
          if(profile.credits<v.cost)return;
          profile.credits-=v.cost;profile.unlocked|=1<<i;
        }
        profile.truck=i;save();garage();render(0);
      });
      b.title=['Balanced handling','Fastest on roads','Heavy armor'][i];
      b.disabled=!owned && profile.credits<v.cost;
    });
    for(const panel of paint)panel.material.color.setHex(fleet[profile.truck].color);
    $('brief').querySelector('small').textContent='Harlow County   /   $'+profile.credits+'   /   '+profile.wins+' clears';
  }
  function leave(){
    team.leave();reset();intro();render(0);
  }
  function menu(next,message){
    cancelAnimationFrame(frame);mode=next;clear();audio.update(0,1,false);
    $('brief').hidden=false;$('storm-info').hidden=$('weather-map').hidden=$('photo-panel').hidden=true;
    $('storm-actions').replaceChildren();$('garage').replaceChildren();
    $('brief').querySelector('h1').textContent=mode==='intro'?'Twisters':mode==='loss'?'Truck down':'Parked';
    $('dispatch').textContent=message;
    $('join-discord').hidden=mode!=='intro'||preview||!!token();
    if(mode==='intro'){
      if(preview||token())button('storm-actions',preview?'Drive locally →':'Join county →',join);
      garage();
    }else{
      button('storm-actions',mode==='loss'?'Recover truck':'Resume',()=>{
        if(mode==='loss'){
          Object.assign(player,{x:team.slot%2?-2.5:2.5,z:-18+9*Math.floor(team.slot/2),yaw:0,speed:0,hp:100,altitude:0,rise:0,roll:0,slip:0});
        }
        start();
      });
      button('storm-actions','Leave county',leave);garage();
    }
  }
  async function intro(notice=''){
    const message='One shared map. Follow the weather, chase tornadoes and collect probe data at your own pace.';
    menu('intro',notice||message);
    if(preview){$('dispatch').textContent='Local practice · '+message;return;}
    const title=$('brief').querySelector('small');
    try {
      const status=await occupancy();
      if(mode!=='intro'||joining)return;
      title.textContent='Harlow County   /   '+status.online+' of 4 online   /   $'+profile.credits;
      if(!notice)$('dispatch').textContent=message+(token()?' Your Discord name is visible to the other drivers.':' Sign in to join.');
    }catch{
      if(mode==='intro'&&!joining&&!notice)$('dispatch').textContent='The county server is unavailable. Try again shortly.';
    }
  }
  async function join(){
    if(joining)return;
    joining=true;$('dispatch').textContent='Connecting to Harlow County…';
    try{
      reset();
      const entry=await team.join();
      if(!entry||!visible)return;
      Object.assign(player,{x:entry.x,z:entry.z,yaw:entry.yaw});
      const now=team.now();
      for(let past=360;past>0;past-=4){
        for(const front of forecast(now-past))if(front.rank>=3)land.stormDamage(front);
      }
      tracked=forecast(now).sort((a,b)=>b.rank-a.rank)[0].name.charCodeAt(0)-65;
      conditions();start();toggleMap(true);
    }catch(error){
      team.leave();
      if(error.status===401){localStorage.removeItem('ass_api_token');$('join-discord').classList.remove('hidden');}
      intro(error.status?error.message:'Cannot reach the county. Check your connection and try again.');
    }finally{joining=false;}
  }
  function start(){
    mode='playing';$('brief').hidden=true;$('storm-info').hidden=false;$('photo-panel').hidden=true;
    if(!stage.closest('.wide'))stage.scrollIntoView({block:'center'});
    stage.focus({preventScroll:true});clear();conditions();
    last=performance.now();cancelAnimationFrame(frame);frame=requestAnimationFrame(loop);
  }
  function pause(){
    if(mode==='playing'){
      player.speed=0;
      menu('pause','The county stays live while you’re parked. Resume, switch trucks or leave to free your seat.');
    }
  }
  function toggleMap(open){
    $('weather-map').hidden=!open;clear();radarTimer=0;
    if(open){player.speed=0;drawMap(clock,cells,cells[tracked],probe);}
  }
  function deploy(){
    if(mode!=='playing'||phase!==1||distance>180||storm.rank<3)return;
    probe={x:player.x,z:player.z};phase=2;
    probeMesh.position.set(probe.x,.72,probe.z);probeMesh.visible=true;
  }
  function physics(dt){
    elapsed+=dt;conditions();damageTimer=Math.max(0,damageTimer-dt);
    const p=player,s=storm,v=fleet[profile.truck];
    const held=k=>$('weather-map').hidden&&(keys.has(k)||Array.from(touches.values()).includes(k));
    if((weatherCheck-=dt)<=0){
      for(const front of cells)if(front.rank>=3)land.stormDamage(front);
      weatherCheck=.22;
    }
    const dx=s.x-p.x,dz=s.z-p.z;
    distance=Math.hypot(dx,dz);
    let wind=10,wx=0,wz=0;
    for(const front of cells){
      const ax=front.x-p.x,az=front.z-p.z,r=Math.max(1,Math.hypot(ax,az));
      const speed=10+(front.peak-10)*Math.min(1,(front.rank>=3?85*front.width:185)/r)*(.975+.025*Math.sin(clock*4));
      if(speed>wind){wind=speed;wx=ax/r;wz=az/r;}
    }
    peak=Math.max(peak,wind);
    offroad=!paved(p.x,p.z);
    const throttle=Number(held('go'))-Number(held('back'));
    const steer=Number(held('right'))-Number(held('left'));
    // A narrow core can loft a light truck. Steering loses authority above the road.
    const grip=clamp(1-p.altitude*.6,.1,1);
    const updraft=clamp((wind-170)*.5/v.armor,0,24);
    p.rise+=dt*(updraft-9.81-p.rise*.66-p.altitude*1.1);
    p.altitude+=dt*p.rise;
    if(p.altitude<=0){
      if(p.rise< -4){p.hp-=Math.abs(p.rise)*1.2/v.armor;damageTimer=.8;}
      p.altitude=p.rise=0;
    }
    p.roll+=((Math.sin(clock*2.3)*Math.min(.45,p.altitude*.11)+Math.sin(clock*4.1)*.12*updraft/24)-p.roll)*dt*3;
    p.slip+=dt*(clamp((wind-62)*.067,0,12)/v.armor-p.slip)*2.9;
    p.speed+=throttle*grip*(throttle*p.speed<0?19:9.6)*dt;
    const top=v.speed*(offroad?.64:1);
    const drag=throttle===0?4:0;
    p.speed-=Math.sign(p.speed)*Math.min(Math.abs(p.speed),dt*(drag+Math.max(0,Math.abs(p.speed)-top)*3));
    p.speed=clamp(p.speed,-15,v.speed);
    p.yaw+=dt*p.altitude*.095;
    p.yaw+=steer*grip*v.turn*(p.speed<-.2?-1:1)*clamp(1.1-Math.abs(p.speed)*.012,.43,1)*dt;
    const gust=p.slip;
    const x=p.x+dt*(Math.sin(p.yaw)*p.speed+gust*(wx-wz));
    const z=p.z+dt*(-Math.cos(p.yaw)*p.speed+gust*(wz+wx));
    if((p.altitude<6&&land.blocked(x,z))||Math.abs(x)>2140||Math.abs(z)>2140){
      if(damageTimer<=0 && Math.abs(p.speed)>10){p.hp-=Math.abs(p.speed)*.52/v.armor;damageTimer=1;}
      p.speed*=-.36;
    } else {p.x=x;p.z=z;}
    p.hp-=Math.max(0,wind-132)*dt*.42/v.armor;
    if(s.rank>=3&&phase===0 && distance<=315){
      scan=Math.min(1,scan+dt/3);
      if(scan>=1)phase=1;
    }
    if(p.hp<=0){
      p.speed=0;menu('loss','Recover at the depot to keep chasing in the same county.');return;
    }
    if(phase===2&&distance>=430){
      const reward=380+Math.round(peak)+Math.round(p.hp);
      profile.credits+=reward;profile.wins++;profile.best=Math.max(profile.best,reward);save();
      cashMessage='Data saved · +$'+reward;cashUntil=elapsed+6;phase=scan=peak=0;probe=null;probeMesh.visible=false;
    }
    const direction=Math.atan2(dx,-dz)-p.yaw+(phase===2?Math.PI:0);
    const heading=Math.round((p.yaw*180/Math.PI%360+360)%360);
    arrow.style.transform='rotate('+direction+'rad)';
    label.data=(phase===2?'OUT ':'')+Math.round(distance)+' m';
    $('bearing').style.color=distance<110?'#ff9374':'white';
    $('mph').textContent=Math.round(Math.abs(p.speed)*2.237);
    $('speed-unit').textContent=p.speed<0?'R · MPH':'MPH';
    $('readings').textContent=heading+'° '+(offroad?'FIELD':'ROAD')+'\nWind '+Math.round(wind)+' mph\nBody '+Math.ceil(p.hp)+'%';
    $('integrity').value=p.hp;
    $('telemetry').textContent=s.form+'  ·  '+Math.round(1015-(1015-s.pressure)*Math.exp(-distance/(130*s.width)))+' hPa  ·  Peak '+Math.round(peak)+' mph';
    $('mission').textContent='Cell '+s.name+' · '+team.players.length+'/4 · $'+profile.credits;
    $('directive').textContent=wind>130?'Danger • exit the core!':damageTimer>.2?'Impact • steer away':
      elapsed<cashUntil?cashMessage:phase===2?'Escape to 430 m':s.rank<3?(s.developing?s.risk+'% potential · Open radar':'Weakening · Open radar'):
      phase===0?(distance>315?'Scan within 315 m':'Scanning • stay in range'):
      distance>180?'Approach within 180 m':'Drop a probe now';
    $('scan').value=phase===2?distance/430:s.rank<3?s.risk/100:phase===0?scan:Math.min(1,180/distance);
    $('probe').hidden=phase!==1||s.rank<3;$('probe').disabled=distance>180;
    $('probe').classList.toggle('ready',!$('probe').disabled);
    if(p.altitude>.4)$('directive').textContent='Airborne · '+p.altitude.toFixed(1)+' m';
    radarTimer-=dt;
    if(radarTimer<=0){drawMap(clock,cells,cells[tracked],probe);radarTimer=.085;}
    headingBias+=(steer*.032-headingBias)*Math.min(1,dt*6);
    audio.update(p.speed,distance,true);
  }
  function render(dt){
    const p=player;
    truck.car.position.set(p.x,p.altitude,p.z);truck.car.rotation.set(-p.rise*.025,-p.yaw,p.roll-headingBias);
    truck.rotor.rotation.y=clock*7;
    truck.wheels.forEach(w=>w.rotation.x-=p.speed*dt*2);
    truck.beacons.forEach((b,i)=>{
      const lit=Math.floor(clock*5)%2===i;
      b.material.color.setHex(lit?0xffdf70:0xc24d08);
      b.userData.halo.visible=lit;
    });
    for(const hub of land.turbines)hub.rotation.z+=dt*.68;
    const title=mode==='intro',portrait=camera.aspect<1;
    const jitter=offroad&&mode==='playing'?Math.sin(clock*29)*Math.abs(p.speed)*.002:0;
    if(lookId===null&&mode!=='photo'){orbit*=Math.exp(-dt*7);lift*=Math.exp(-dt*7);}
    const angle=p.yaw+(title?(portrait?-.16:-.54):orbit+(reverseView?Math.PI:0));
    const f=Math.sin(angle),g=Math.cos(angle);
    const hood=cam===1&&!title&&Math.abs(orbit)<.05&&!reverseView;
    const range=title?(portrait?10:8.25):hood?-1.06:cam===2?14:9.2;
    const high=(title?2.56:hood?1.96:cam===2?7:3.92)+p.altitude;
    const side=title?(portrait?0:-1.65):0;
    camera.position.set(p.x-f*range+side*g,high+jitter,p.z+g*range+side*f);
    const pitch=title?(portrait?-.14:.082):(hood?.105:cam===2?-.18:-.026)+lift;
    camera.lookAt(camera.position.x+f*50,camera.position.y+pitch*50,camera.position.z-g*50);
    storm.night=Number(night);
    weather(storm,camera,clock,dt,audio.thunder,cells);
    team.draw(dt,camera);
    lamps.visible=night>.3;
    const flash=storm.flash||0;
    fill.intensity=(1.77-1.24*night)+flash*2;
    sun.intensity=(2.1-1.71*night)+flash*3;
    scene.fog.color.copy(fogDay).lerp(fogNight,night);
    scene.fog.density=.00086+Math.max(0,300-distance)*.000004;
    sun.color.setHex(0xffdea4).lerp(moonlight,night);
    renderer.render(scene,camera);
  }
  function loop(now){
    if(!visible||mode!=='playing')return;
    const sample=(now-last)/1000;
    if(sample>0&&sample<.5){
      frameTime+=sample;
      if(++frameSamples>=55){
        const average=frameTime/frameSamples;
        const next=clamp(renderScale+(average>.039?-.12:average<.020?.06:0),.64,1);
        if(next!==renderScale){renderScale=next;resize();}
        frameSamples=frameTime=0;
      }
    }
    let dt=Math.max(0,Math.min(.09,sample));last=now;
    const steps=Math.max(1,Math.ceil(dt/.021));
    for(let i=0;i<steps&&mode==='playing';i++)physics(dt/steps);
    // The opaque radar only needs occasional background scene updates.
    if($('weather-map').hidden||now-lastScene>250){
      render(Math.min(.26,(now-lastScene)/1000));lastScene=now;
    }
    if(mode==='playing')frame=requestAnimationFrame(loop);
  }
  $('scope').onclick=()=>toggleMap($('weather-map').hidden);
  $('close-map').onclick=()=>toggleMap(false);
  $('hold').onclick=pause;
  $('camera').onclick=()=>cam=(cam+1)%3;
  $('probe').onclick=deploy;
  $('sound').onclick=()=>{$('sound').textContent=audio.toggle()?'Sound on':'Sound off';};
  const bindings={KeyW:'go',ArrowUp:'go',KeyS:'back',ArrowDown:'back',KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right'};
  let previousOrbit=0,previousLift=0;
  screen.onpointerdown=e=>{
    if(!['playing','photo'].includes(mode)||lookId!==null)return;
    screen.setPointerCapture(e.pointerId);lookId=e.pointerId;
    lookStart=e.clientX;lookY=e.clientY;previousOrbit=orbit;previousLift=lift;
  };
  screen.onpointermove=e=>{
    if(e.pointerId!==lookId)return;
    orbit=previousOrbit+(lookStart-e.clientX)/stage.clientWidth*5.5;
    lift=clamp(previousLift+(e.clientY-lookY)/stage.clientHeight*1.3,-.23,1.13);
    if(mode==='photo')render(0);
  };
  screen.onlostpointercapture=()=>{lookId=null;};
  function photo(){
    if(mode==='photo'){start(false);return;}
    if(mode!=='playing')return;
    cancelAnimationFrame(frame);clear();audio.update(0,1,false);mode='photo';
    $('storm-info').hidden=true;$('photo-panel').hidden=false;
    $('exposure').textContent=storm.form+'   /   '+Math.round(distance)+' m   /   Drag to frame';
    render(0);
  }
  $('photo').onclick=$('exit-photo').onclick=photo;
  $('snap').onclick=()=>{
    render(0);
    screen.toBlob(blob=>{
      if(!blob)return;
      const a=document.createElement('a');
      a.href=URL.createObjectURL(blob);a.download='Twisters-'+storm.form+'-'+Date.now()+'.png';
      a.click();setTimeout(()=>URL.revokeObjectURL(a.href),15000);
    });
  };
  window.addEventListener('keydown',e=>{
    if(!visible||e.altKey||e.ctrlKey||e.metaKey)return;
    if(!$('weather-map').hidden){
      if(!e.repeat&&['KeyM','Escape'].includes(e.code))toggleMap(false);
      return;
    }
    if(!e.repeat&&e.code==='KeyF'){photo();return;}
    if(e.code==='KeyP'&&!e.repeat&&mode==='pause'){start(false);return;}
    if(mode!=='playing')return;
    if(bindings[e.code]){e.preventDefault();keys.add(bindings[e.code]);}
    if(e.code==='KeyR')reverseView=true;
    if(e.code==='Space'){e.preventDefault();deploy();}
    if(!e.repeat){
      if(e.code==='KeyC')$('camera').click();
      if(e.code==='KeyM')$('scope').click();
      if(e.code==='KeyP')pause();
    }
  });
  window.addEventListener('keyup',e=>{if(e.code==='KeyR')reverseView=false;keys.delete(bindings[e.code]);});
  for(const b of stage.querySelectorAll('[data-drive]')){
    b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);touches.set(e.pointerId,b.dataset.drive);b.classList.add('down');};
    b.onlostpointercapture=e=>{touches.delete(e.pointerId);b.classList.remove('down');};
  }
  window.addEventListener('blur',pause);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
  new ResizeObserver(resize).observe(stage);
  reset();intro();
  return {show(){visible=true;resize();},hide(){visible=false;leave();}};
}
