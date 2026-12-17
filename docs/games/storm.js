import * as T from './lib/three.module.min.js';
import {advanceTruck,resetTruck,fleet,toggleHydraulics} from './dynamics.js';
import {vehicle} from './vehicles.js';
import {collideFragments} from './damage.js';
import {county,placeTruck,paved} from './county.js';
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
  const land=county(scene),truck=vehicle(scene),weather=atmosphere(scene),audio=engine();
  const lamps=new T.SpotLight(0xffeabd,1750,96,.51,.65,1.57);
  lamps.position.set(0,1.5,-2.65);lamps.target.position.set(0,.03,-21);
  truck.car.add(lamps,lamps.target);
  const fogDay=new T.Color(0x9ba8ad),fogNight=new T.Color(0x1c263c),moonlight=new T.Color(0x8eb2ff);
  let night=false;
  const probeMesh=new T.Mesh(new T.CylinderGeometry(.25,.84,1.33,8),new T.MeshLambertMaterial({color:0xff6722}));
  scene.add(probeMesh);probeMesh.visible=false;
  const player={},storm={};
  const team=crew(scene,()=>({
    x:player.x,z:player.z,yaw:player.yaw%(Math.PI*2),speed:clamp(player.speed,-25,70),altitude:player.altitude,
    vx:player.vx,vz:player.vz,rise:player.rise,roll:player.roll,pitch:player.pitch,
    truck:profile.truck,ram:player.ram,probe
  }),notice=>{reset();intro(notice);render(0);});
  let tracked=0,cells=[],encounter='',cashMessage='',cashUntil=0,joining=false;
  const drawMap=radar($('radar'),player,land,team,index=>{
    tracked=index;radarTimer=0;
  });
  let profile={credits:0,wins:0,truck:0,unlocked:1,best:0};
  try { Object.assign(profile,JSON.parse(localStorage.getItem(statsKey))); } catch {}
  const save=()=>{try{localStorage.setItem(statsKey,JSON.stringify(profile));}catch{}};

  profile.unlocked|=preview?127:1|8|64;
  if(!fleet[profile.truck]||!(profile.unlocked&(1<<profile.truck)))profile.truck=0;
  let notice='',noticeUntil=0,worldTime=0,priorTime=0;
  const keys=new Set(),touches=new Map();
  let visible=false,mode='intro',phase=0,scan=0,probe=null,clock=0,elapsed=0,last=0,frame=0;
  let distance,peak,cam=0,offroad=false,radarTimer=0,chaseYaw=0,airView=0;
  const arrow=document.createElement('i'),label=document.createTextNode('');arrow.textContent='↑';$('bearing').append(arrow,label);
  let orbit=0,lookId=null,lookStart=0,reverseView=false,lookY=0,lift=0;
  let lastScene=0,renderScale=1,frameSamples=0,frameTime=0;
  function reset(){
    land.weathering(null);priorTime=noticeUntil=0;
    endLook();orbit=lift=0;reverseView=false;night=false;
    resetTruck(player,2.5,-18);
    Object.assign(storm,{x:-45,z:-630,width:1,form:'Cone',rank:4,rotation:.93});
    cells=[storm];distance=614;tracked=0;encounter='';
    elapsed=scan=phase=peak=radarTimer=cashUntil=clock=0;
    probe=null;probeMesh.visible=false;chaseYaw=airView=0;
    $('weather-map').hidden=$('photo-panel').hidden=true;
  }
  function conditions(){
    const t=team.now();
    worldTime=t;clock=t%3600;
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
  function clear(){reverseView=false;endLook();keys.clear();touches.clear();stage.querySelectorAll('.down').forEach(b=>b.classList.remove('down'));}
  function garage(){
    $('garage').replaceChildren();
    const locked=mode==='pause'&&(player.altitude>0||player.ram>0||player.deploying);
    fleet.forEach((v,i)=>{
      const owned=profile.unlocked & (1<<i),selected=profile.truck===i;
      const b=button('garage',v.name+(owned?'':' · $'+v.cost),()=>{
        if(!owned){
          if(profile.credits<v.cost)return;
          profile.credits-=v.cost;profile.unlocked|=1<<i;
        }
        profile.truck=i;save();garage();render(0);
      });
      b.setAttribute('aria-pressed',selected);
      b.style.setProperty('--paint','#'+v.color.toString(16).padStart(6,'0'));
      b.title=v.hydraulics?'Hydraulic armor · '+v.holding+' mph anchor rating':
        v.trail?'All-terrain tires':['Balanced handling','Fastest on roads','Heavy armor'][i];
      b.disabled=locked||(!owned&&profile.credits<v.cost);
    });
    const v=fleet[profile.truck];
    $('vehicle-info').textContent=locked?'Retract anchors and park before changing vehicles.':
      v.hydraulics?'Hydraulics · '+v.holding+' mph rating · Stop and press H or Deploy':
      v.trail?'All-terrain tires · No field speed penalty':['Scout · Balanced handling','Rally · Fastest on roads','Bastion · Heavy armor'][profile.truck];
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
          resetTruck(player,team.slot%2?-2.5:2.5,-18+9*Math.floor(team.slot/2));
          chaseYaw=airView=orbit=lift=phase=scan=peak=0;
          probe=null;probeMesh.visible=false;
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
      resetTruck(player,entry.x,entry.z,entry.yaw);
      chaseYaw=entry.yaw;
      if(entry.altitude>0)Object.assign(player,{altitude:entry.altitude,rise:entry.rise||0,
        vx:entry.vx||0,vz:entry.vz||0,pitch:entry.pitch||0,roll:entry.roll||0});
      const now=team.now();
      land.weathering(now);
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
    priorTime=worldTime;last=performance.now();cancelAnimationFrame(frame);frame=requestAnimationFrame(loop);
  }
  function pause(){
    if(mode==='playing'){
      if(!player.altitude)player.speed=player.groundSpeed=player.vx=player.vz=0;
      menu('pause','The county stays live while you’re parked. Resume, switch trucks or leave to free your seat.');
    }
  }
  function toggleMap(open){
    $('weather-map').hidden=!open;clear();radarTimer=0;
    if(open){drawMap(clock,cells,cells[tracked],probe);}
  }
  function deploy(){
    if(mode!=='playing'||phase!==1||distance>180||storm.rank<3||player.altitude>0||player.load<.2)return;
    probe={x:player.x,z:player.z};phase=2;
    probeMesh.position.set(probe.x,.72,probe.z);probeMesh.visible=true;
  }
  function physics(dt){
    elapsed+=dt;
    const p=player,s=storm,v=fleet[profile.truck];
    const held=k=>p.hp>0&&$('weather-map').hidden&&(keys.has(k)||Array.from(touches.values()).includes(k));
    offroad=!paved(p.x,p.z);
    const throttle=Number(held('go'))-Number(held('back'));
    const steer=Number(held('right'))-Number(held('left'));
    const lastHit=p.hit,wasDeploying=p.deploying;
    advanceTruck(p,v,cells,clock,dt,throttle,steer,offroad,land.blocked);
    if(wasDeploying&&!p.deploying&&p.hydraulicLock===0){
      notice='Deployment interrupted · Stop first';noticeUntil=elapsed+2;
    }
    if(p.hit>lastHit)audio.impact(p.shock);
    if(p.altitude>.3&&!$('weather-map').hidden)toggleMap(false);
    peak=Math.max(peak,p.wind);
    const dx=s.x-p.x,dz=s.z-p.z;
    distance=Math.hypot(dx,dz);
    if(p.hp>0&&s.rank>=3&&phase===0 && distance<=315){
      scan=Math.min(1,scan+dt/3);
      if(scan>=1)phase=1;
    }
    if(!p.hp&&p.wreckAge>.95&&!p.altitude){
      p.vx=p.vz=p.groundSpeed=p.speed=0;
      const outcome=p.crash+' · '+Math.round(peak)+' mph peak wind'+
        (p.maxHeight>1?' · '+Math.round(p.maxHeight)+' m high':'')+(p.debrisHits?' · '+p.debrisHits+' debris hits':'');
      menu('loss',outcome+'\nRecover at the depot to keep chasing in the same county.');return;
    }
    if(phase===2&&distance>=430&&!p.altitude&&p.hp>0){
      const reward=380+Math.round(peak)+Math.round(p.hp);
      profile.credits+=reward;profile.wins++;profile.best=Math.max(profile.best,reward);save();
      cashMessage='Data saved · +$'+reward;cashUntil=elapsed+6;phase=scan=peak=0;probe=null;probeMesh.visible=false;
    }
  }
  function updateInstruments(dt){
    const p=player,s=storm,wind=p.wind;
    const direction=Math.atan2(s.x-p.x,p.z-s.z)-chaseYaw-orbit+(reverseView?Math.PI:0)+(phase===2?Math.PI:0);
    const heading=Math.round((p.yaw*180/Math.PI%360+360)%360);
    arrow.style.transform='rotate('+direction+'rad)';
    label.data=(phase===2?'OUT ':'')+Math.round(distance)+' m';
    $('bearing').style.color=distance<110?'#ff9374':'white';
    $('mph').textContent=Math.round(p.groundSpeed*2.237);
    $('speed-unit').textContent=!p.altitude&&p.speed<-.3?'R · MPH':'MPH';
    $('readings').textContent=heading+'° '+(p.altitude>.15?'AIR':offroad?'FIELD':'ROAD')+'\nWind '+Math.round(wind)+' mph\nBody '+Math.ceil(p.hp)+'%';
    $('integrity').value=p.hp;
    $('telemetry').textContent=s.form+'  ·  '+Math.round(1015-(1015-s.pressure)*Math.exp(-distance/(130*s.width)))+' hPa  ·  Peak '+Math.round(peak)+' mph';
    $('mission').textContent='Cell '+s.name+' · '+team.players.length+'/4 · $'+profile.credits;
    $('directive').textContent=p.hit>.05?p.impact+' · '+Math.ceil(p.hp)+'% body':
      !p.hp?'Truck wrecked':p.load<.45?'Losing grip · Get clear!':Math.abs(p.slip)>9?'Skidding · Ease off':wind>98?'High winds · Pull away':
      elapsed<cashUntil?cashMessage:phase===2?'Escape to 430 m':s.rank<3?(s.developing?s.risk+'% potential · Open radar':'Weakening · Open radar'):
      phase===0?(distance>315?'Scan within 315 m':'Scanning • stay in range'):
      distance>180?'Approach within 180 m':'Drop a probe now';
    $('scan').value=phase===2?distance/430:s.rank<3?s.risk/100:phase===0?scan:Math.min(1,180/distance);
    $('probe').hidden=phase!==1||s.rank<3||p.altitude>0||p.load<.2;$('probe').disabled=distance>180;
    $('probe').classList.toggle('ready',!$('probe').disabled);
    const flying=p.altitude>.15,v=fleet[profile.truck];
    const control=$('hydraulics');
    control.hidden=!v.hydraulics||flying;
    if(v.hydraulics){
      control.classList.toggle('locked',p.ram>=.88);
      control.classList.toggle('strain',p.stress>.25);
      control.style.setProperty('--stroke',Math.round(p.ram*100)+'%');
      control.textContent=p.hydraulicLock>0?'Reset '+Math.ceil(p.hydraulicLock)+' s':
        p.ram===1?'Retract · H':p.deploying?'Lowering '+Math.round(p.ram*100)+'%':p.ram>0?'Raising':'Deploy · H';
      if(p.ram>.88&&p.hit<=.05)$('directive').textContent=p.stress>.01?
        'Anchor strain · '+Math.round(p.stress*100)+'%':'Anchored · '+Math.round(wind)+' mph';
      if(elapsed<noticeUntil&&p.hit<=.05)$('directive').textContent=notice;
    }
    stage.classList.toggle('airborne',flying);
    stage.classList.toggle('danger',p.load<.45||p.hp<26||p.hit>.25);
    stage.style.setProperty('--shock',String(Math.min(.72,p.shock*.68+Math.max(0,1-p.load)*.28)));
    if(flying){
      $('directive').textContent=(p.rise< -1?'Falling':p.rise>1?'Lifted':'Airborne')+' · '+p.altitude.toFixed(1)+' m';
      $('telemetry').textContent='Vertical '+(p.rise>0?'+':'')+p.rise.toFixed(1)+' m/s  ·  Air '+p.airtime.toFixed(1)+' s';
      $('scan').value=p.altitude/50;
    }
    radarTimer-=dt;
    if(radarTimer<=0){drawMap(clock,cells,cells[tracked],probe);radarTimer=.085;}
    audio.update(p.speed,p.wind,true,p.altitude);
  }
  function render(dt){
    const p=player;
    truck.select(profile.truck,p.ram);
    placeTruck(truck.car,truck.shadow,p);
    truck.rotor.rotation.y=clock*7;
    truck.wheels.forEach(w=>{
      w.rotation.order='YXZ';
      if(w.position.z<0)w.rotation.y=-p.steer*.35*p.load;
      if(!p.altitude)w.userData.speed=p.speed;
      else w.userData.speed=(w.userData.speed||0)*Math.exp(-dt*1.4);
      w.rotation.x-=w.userData.speed*dt*2;
    });
    truck.beacons.forEach((b,i)=>{
      const lit=Math.floor(clock*5)%2===i;
      b.material.color.setHex(lit?0xffdf70:0xc24d08);
      b.userData.halo.visible=lit;
    });
    for(const hub of land.turbines)hub.rotation.z+=dt*.68;
    const title=mode==='intro',portrait=camera.aspect<1;
    // Follow heading on the road. Hold the horizon during a tumble so that
    // the player can see the rotation, the funnel and the approaching ground.
    if(!title&&mode==='playing'){
      const diff=p.yaw-chaseYaw;
      const lock=p.altitude>0?0:Math.max(.05,p.load);
      chaseYaw+=Math.atan2(Math.sin(diff),Math.cos(diff))*(1-Math.exp(-dt*lock*(airView>.1?2:10)));
      airView+=((p.altitude>0?1:0)-airView)*(1-Math.exp(-dt*3));
    }
    const shake=(p.shock*.26+Math.max(0,p.wind-74)*.00049+
      (offroad&&!p.altitude?p.groundSpeed*.0016:0))*Math.sin(clock*37);
    if(lookId===null&&mode!=='photo'){orbit*=Math.exp(-dt*6);lift*=Math.exp(-dt*6);}
    const angle=title?(portrait?-.16:-.54):chaseYaw+orbit+(reverseView?Math.PI:0);
    const f=Math.sin(angle),g=Math.cos(angle);
    const hood=cam===1&&!title&&Math.abs(orbit)<.05&&!reverseView&&airView<.04&&!p.altitude;
    const range=title?(portrait?10:8.25):hood?-1.06:(cam===2?15:10.45)+airView*5;
    const high=title?2.56:hood?1.96:(cam===2?7:3.92)+airView*3;
    const side=title?(portrait?0:-1.65):0;
    camera.position.set(p.x-f*range+side*g,high+p.altitude+shake,p.z+g*range+side*f);
    const pitch=title?(portrait?-.14:.082):(hood?.105:cam===2?-.23:-.115)+lift-airView*.32;
    camera.lookAt(camera.position.x+f*50,camera.position.y+pitch*50,camera.position.z-g*50);
    storm.night=Number(night);
    weather(storm,camera,clock,dt,audio.thunder,cells,p);
    team.draw(dt,camera);
    lamps.visible=night>.3;
    land.visibleFrom(p.x,p.z);land.lighting(night);
    const flash=storm.flash||0;
    fill.intensity=(1.77-1.24*night)+flash*2;
    sun.intensity=(2.1-1.71*night)+flash*3;
    scene.fog.color.copy(fogDay).lerp(fogNight,night);
    scene.fog.density=.00086+Math.max(0,p.wind-55)*.000038;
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
    if(sample<=0){frame=requestAnimationFrame(loop);return;}
    const dt=Math.min(sample,.18);last=now;
    conditions();
    const steps=Math.max(1,Math.ceil(dt*90));
    for(let i=0;i<steps&&mode==='playing';i++)physics(dt/steps);
    land.weathering(worldTime);
    if(mode==='playing'){
      const hits=player.debrisHits;
      if(worldTime>priorTime)collideFragments(player,fleet[profile.truck],land.damage.pieces,worldTime,Math.min(.25,worldTime-priorTime));
      if(player.debrisHits!==hits)audio.impact(player.shock);
      priorTime=worldTime;
      updateInstruments(dt);
    }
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
  $('hydraulics').onclick=()=>{
    if(mode!=='playing'||!$('weather-map').hidden)return;
    const previous=player.deploying;
    notice=toggleHydraulics(player,fleet[profile.truck]);
    if(player.deploying!==previous)audio.hydraulics(player.deploying,fleet[profile.truck].hydraulics*(player.deploying?1:.72));
    noticeUntil=elapsed+1.35;
  };
  $('sound').onclick=()=>{$('sound').textContent=audio.toggle()?'Sound on':'Sound off';};
  const bindings={KeyW:'go',ArrowUp:'go',KeyS:'back',ArrowDown:'back',KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right'};
  let previousOrbit=0,previousLift=0;
  function canLook(){return (mode==='playing'||mode==='photo')&&$('weather-map').hidden;}
  stage.addEventListener('contextmenu',e=>{if(canLook())e.preventDefault();});
  function endLook(e){
    if(lookId===null||(e&&e.pointerId!==lookId))return;
    const id=lookId;lookId=null;
    screen.classList.remove('dragging');
    if(screen.hasPointerCapture(id))screen.releasePointerCapture(id);
    orbit=Math.atan2(Math.sin(orbit),Math.cos(orbit));
  }
  screen.onpointerdown=e=>{
    if(!canLook()||lookId!==null||![0,2].includes(e.button))return;
    e.preventDefault();
    screen.setPointerCapture(e.pointerId);lookId=e.pointerId;
    screen.classList.add('dragging');
    lookStart=e.clientX;lookY=e.clientY;previousOrbit=orbit;previousLift=lift;
  };
  screen.onpointermove=e=>{
    if(e.pointerId!==lookId)return;
    orbit=previousOrbit+(e.clientX-lookStart)/stage.clientWidth*5.5;
    lift=clamp(previousLift+(lookY-e.clientY)/stage.clientHeight*1.65,-.62,1.25);
    if(mode==='photo')render(0);
  };
  screen.onpointerup=screen.onpointercancel=screen.onlostpointercapture=endLook;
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
      if(e.code==='KeyH')$('hydraulics').click();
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
