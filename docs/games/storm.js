import {speedKmh,windKmh} from './units.js';
import {archive,gallery} from './archive.js';
import {fieldDesk} from './field-desk.js';
import {roadKit} from './road-kit.js';
import {cameraKit} from './camera-kit.js';
import {responders} from './responders.js';
import {surveyDesk} from './surveys.js';
import {recorder} from './tape.js';
import {account,rbToken,forgetRoblox,identityBar} from './chaser.js';
import {crewDesk} from './crew-desk.js';
import {characterLocker} from './locker.js';
import {walkStep,walkCamera,walkRadius,besideTruck} from './on-foot.js';
import {bearing,metres} from './guidance.js';
import {probeModel} from './probe-model.js';
import * as T from './lib/three.module.min.js';
import {sampleWind,repairCost,stability,advanceTruck,resetTruck,fleet,toggleHydraulics,MAP_EDGE,CLOUD_BASE,UPDRAFT_TOP} from './dynamics.js';
import {heightAt,grade} from './elevation.js';
import {water} from './region.js';
import {vehicle} from './vehicles.js';
import {showroom} from './showroom.js';
import {weatherDesk,briefing,morning} from './outlook.js';
import {collideFragments} from './damage.js';
import {county,placeTruck,paved} from './county.js';
import {atmosphere} from './weather.js';
import {radar,engine} from './instruments.js';

import {crew,preview,occupancy,token,send} from './crew.js';
import {equipment,fieldwork,formatRate,cameraCost} from './fieldwork.js';
import {fieldPanel} from './field-ui.js';
import {forecast,localWeather,daylight} from './fronts.js';
const $=id=>document.getElementById(id);
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const statsKey='ass.twisters.garage.1'+(preview?'.practice':'');
export function createGame() {
  const stage=$('storm'),screen=$('county'),renderer=new T.WebGLRenderer({canvas:screen,antialias:true,alpha:false});
  const locker=characterLocker(send,preview,token);
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(64,1,.12,13200);
  // Distant peaks need a different depth range from the cab and wheels.
  const backdrop=new T.Scene(),horizon=new T.PerspectiveCamera(64,1,30,16500);
  renderer.autoClear=false;
  scene.fog=new T.FogExp2(0x9ba8ad,.00095);
  const fill=new T.HemisphereLight(0xe0efff,0xa89073,1.77);scene.add(fill);
  const sun=new T.DirectionalLight(0xffdea4,2.1);sun.position.set(-350,290,-110);scene.add(sun);
  const weather=atmosphere(scene,backdrop),land=county(scene,backdrop,weather.deck),truck=vehicle(scene),audio=engine();
  const lamps=new T.SpotLight(0xffeabd,1750,96,.51,.65,1.57);
  lamps.position.set(0,1.5,-2.65);lamps.target.position.set(0,.03,-21);
  truck.car.add(lamps,lamps.target);
  const fogDay=new T.Color(0x9ba8ad),fogNight=new T.Color(0x03060c),moonlight=new T.Color(0x8eb2ff);
  let night=false;
  const pods=Array.from({length:3},probeModel);
  scene.add(...pods);
  const player={},storm={};
  let handUntil=0,foot=null,creakAt=0,walkView=0,shiftLock=false,footControls=false;
  const vehicleId=()=>crewPanel.driver()?.truck??crewPanel.state.loan??profile.truck;
  const team=crew(scene,()=>({
    foot:foot&&{x:foot.x,z:foot.z,yaw:foot.yaw,speed:foot.speed,step:foot.step,busy:foot.busy},
    team:crewPanel.state.on?{...crewPanel.state,private:!!opts.private}:{on:false,earned:crewPanel.state.earned,rev:crewPanel.state.rev,private:!!opts.private},x:player.x,z:player.z,yaw:player.yaw%(Math.PI*2),speed:clamp(player.speed,-25,70),altitude:player.altitude,
    vx:player.vx,vz:player.vz,rise:player.rise,roll:player.roll,pitch:player.pitch,
    ...(player.altitude>0?{vortex:player.vortex,ejected:player.ejected}:{}),
    wind:Math.round(player.wind),truck:vehicleId(),ram:crewPanel.state.ride!=null&&!crewPanel.driver()?0:player.ram,probe:positions()[0]||null,probes:positions()
  }),notice=>{tape.finish(false);reset();intro(notice);render(0);},msg=>crewPanel.seats(msg));
  let tracked=0,cells=[],encounter='',cashMessage='',cashUntil=0,joining=false;
  function flashNote(text){notice=text;noticeUntil=elapsed+4;}
  const crewPanel=crewDesk(team,player,flashNote,amount=>{
    profile.credits=Math.max(0,profile.credits+amount);tape.pay(amount,'team');save();
  },()=>{
    clear();foot=null;chaseYaw=player.yaw;orbit=lift=0;
    if(mode==='pause')garage();
    tape.note(crewPanel.driver()?'Passenger':'Took the wheel',worldTime);
  });
  const road=roadKit(scene,land.towns);
  land.pools=road.pools;
  const dispatchUnits=responders(scene,land);
  const drawMap=radar($('radar'),player,land,team,index=>{
    tracked=index;radarTimer=0;
  },crewPanel);
  let profile={credits:0,wins:0,truck:0,unlocked:1,best:0};
  try { Object.assign(profile,JSON.parse(localStorage.getItem(statsKey))); } catch {}
  const save=()=>{try{localStorage.setItem(statsKey,JSON.stringify(profile));}catch{}};

  // V1 used to be in the starter pack. Practice used to grant the full fleet.
  if(!profile.dealership){
    if(preview){
      profile.unlocked=1;
      profile.credits=Math.max(profile.credits,10000);
    }else profile.unlocked&=~(1<<3);
    profile.dealership=1;
  }
  profile.unlocked|=1|64;
  const field=fieldwork(profile,save,message=>{cashMessage=message;cashUntil=elapsed+6;});
  const panel=fieldPanel(field,land.towns);
  const vault=archive(preview),album=gallery(vault);
  const tape=recorder({vault,save,damage:land.damage,player,field,room:team,crew:crewPanel,profile,review,towns:land.towns});
  const stationDesk=fieldDesk({profile,p:player,rig:()=>fleet[vehicleId()],save,clock:()=>worldTime,tape,notice:flashNote,team:crewPanel,
    driving:()=>['playing','pause'].includes(mode)&&!crewPanel.driver()&&crewPanel.state.loan==null,
    rescue(type,fee){
      if(foot)backToCab();
      if(type==='tow'){
        const town=nearestStation();
        $('station').value=String(land.towns.indexOf(town));relocate(false);
      }else if(type==='flip')Object.assign(player,{pitch:0,roll:0,nod:0,tumble:0});
      else if(type==='repair'){
        player.hp=100;for(const k of Object.keys(player.wear))player.wear[k]=0;
       }else{
        player.wear[type]=0;
        if(type==='armor')player.hp=Math.max(player.hp,85);
        if(type==='hydraulics')player.wear.anchors=0;
      }
      tape.pay(fee,'cost');profile.credits-=fee;save();
      if(mode==='pause')menu('pause','Service complete · $'+fee);
      else{toggleMap(false);flashNote('Service complete · $'+fee);}
    }});
  function nearestStation(){
    const d=q=>Math.hypot(q.x+52-player.x,q.z-133-player.z);
    return land.towns.reduce((a,b)=>d(a)<d(b)?a:b);
  }
  const opts=stationDesk.opts,survey=surveyDesk(()=>worldTime);
  const lens=cameraKit(screen,camera,field,(label,n,src,t)=>{
    vault.photo({id:Date.now(),label,n,src}).catch(()=>flashNote('Gallery full · Download your photo to keep it'));
    if(n)profile.paidPhotos=(profile.paidPhotos||0)+1;
    if(label.includes('Lightning')&&n&&profile.boltId!==Math.floor(t/8)){
      profile.boltId=Math.floor(t/8);profile.bolts=(profile.bolts||0)+1;
    }
    profile.credits+=n;profile.photos=(profile.photos||0)+1;tape.photo(label,n,src,t,feed||foot||player);save();
  },(x,y,z)=>{
    const clearance=y-heightAt(x,z);
    return clearance<0||land.blocked(x,z,clearance);
  });
  const positions=()=>field.probes.map(({x,z,wind})=>({x,z,wind}));
  function loadKit(){
    player.damageEnabled=profile.damage===true;
    player.tires=field.owned(2);player.reinforced=field.owned(3);
    if(!player.damageEnabled){for(const probe of field.probes)probe.health=100;player.hp=100;player.crash='';if(player.wear)for(const k in player.wear)player.wear[k]=0;}
  }
  let shop=false;
  if(!fleet[profile.truck]||!(profile.unlocked&(1<<profile.truck)))profile.truck=0;
  save();
  const dealer=showroom(profile,()=>{save();garage();render(0);});
  let notice='',noticeUntil=0,worldTime=0,priorTime=0;
  const desk=weatherDesk(()=>worldTime,()=>cells.find(c=>c.slot===tracked)||storm,land.towns);
  const keys=new Set(),touches=new Map();
  let visible=false,mode='intro',clock=0,elapsed=0,last=0,frame=0;
  let distance,peak,cam=0,offroad=false,radarTimer=0,chaseYaw=0,airView=0;
  const arrow=document.createElement('i'),label=document.createTextNode('');arrow.textContent='↑';$('bearing').append(arrow,label);
  let orbit=0,lookId=null,lookStart=0,reverseView=false,lookY=0,lift=0;
  let recenterAt=0,feed=null,feedYaw=0,footOrbit=0,priorLift=0;
  let lastScene=0,renderScale=1,frameSamples=0,frameTime=0;
  function reset(){
    if(mode==='photo')lens.end();
    desk.close();survey.close();stationDesk.modal.close();album.close();
    foot=null;crewPanel.reset();drawMap.reset();forecastDay=lastBulletin=null;
    feed=null;$('feed-panel').hidden=true;
    panel.close();land.weathering(null);priorTime=noticeUntil=0;
    endLook();orbit=lift=0;reverseView=false;night=false;
    resetTruck(player,2.5,-18);
    loadKit();
    Object.assign(storm,{x:-45,z:-630,width:1,form:'Cone',rank:4,rotation:.93,
      slot:0,age:0,time:0,day:daylight(1340),wall:.87,vortices:[],rainScale:1,rain:0,base:0,life:1,rope:0,cone:1,broad:.42,dust:1,funnel:1,radius:61,
      thunder:false,local:{rain:0,hail:0,alarm:0}});
    cells=[storm];distance=614;tracked=0;encounter='';
    elapsed=peak=radarTimer=cashUntil=clock=0;
    field.clear();pods.forEach(p=>p.visible=false);chaseYaw=airView=0;
    $('weather-map').hidden=$('photo-panel').hidden=true;
  }
  let forecastDay,lastBulletin,forecastUntil=0;
  $('forecast-toast').onclick=()=>{forecastUntil=0;$('forecast-toast').hidden=true;};
  $('dismiss-brief').onclick=()=>$('briefing').hidden=true;
  function conditions(){
    const t=team.now();
    worldTime=t;storm.time=t;clock=t%3600;
    storm.day=daylight(t);night=storm.day.night;
    cells=forecast(t);
    const day=Math.floor((t+360)/1440);
    if(day!==forecastDay||Math.floor(t/90)!==lastBulletin){
      lastBulletin=Math.floor(t/90);
      const fresh=day!==forecastDay;
      const f=fresh?morning(t,land.towns):briefing(t,land.towns);
      if(fresh){
        forecastUntil=elapsed+12;
        $('forecast-toast').textContent=f.risk+' risk · '+f.place+' · '+f.confidence+'% confidence · ×';
      }
      $('outlook-title').textContent=f.issued+' · '+f.risk+' risk · '+f.confidence+'% confidence';
      $('outlook-body').textContent=f.detail;
      if(fresh)$('briefing').hidden=false;
      if(forecastDay!=null&&forecastDay!==day){notice='New outlook · '+f.place;noticeUntil=elapsed+8;}
      forecastDay=day;
    }
    $('forecast-toast').hidden=elapsed>=forecastUntil||!$('weather-map').hidden;
    if(opts.best&&$('weather-map').hidden&&mode==='playing'&&!feed){
      const score=c=>c.peak/(1+Math.hypot(player.x-c.x,player.z-c.z)/1300);
      const target=cells.reduce((a,b)=>score(a)>score(b)?a:b);
      if(!cells.some(c=>c.slot===tracked&&score(c)>score(target)*.88))tracked=target.slot;
    }
    const focus=cells.find(c=>c.slot===tracked)||cells.reduce((a,b)=>a.peak>b.peak?a:b);
    tracked=focus.slot;
    storm.local=localWeather(player,cells,land.towns);
    player.wx=storm.local;player.flow=storm.local.flow;
    player.rain=storm.local.rain;player.hail=storm.local.hail;
    Object.assign(storm,focus);
    if(encounter!==focus.id){
      encounter=focus.id;
      peak=0;
    }
    return focus;
  }
  function resize(){
    if(!visible||!stage.clientWidth)return;
    const w=stage.clientWidth,h=stage.clientHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio,Math.sqrt(1280000/(w*h)),1.65)*renderScale);
    renderer.setSize(w,h,false);camera.aspect=w/h;camera.fov=w<h?77:62;camera.updateProjectionMatrix();
    horizon.aspect=camera.aspect;horizon.fov=camera.fov;horizon.updateProjectionMatrix();
    if(mode!=='playing')render(0);
  }
  function button(root,name,act){
    const b=document.createElement('button');b.type='button';b.textContent=name;b.onclick=act;$(root).append(b);return b;
  }
  function clear(){reverseView=false;endLook();keys.clear();touches.clear();stage.querySelectorAll('.down').forEach(b=>b.classList.remove('down'));}
  function garage(){
    $('garage').replaceChildren();
    $('damage-mode').textContent='Vehicle damage · '+(profile.damage?'On':'Off');
    $('damage-mode').setAttribute('aria-pressed',!!profile.damage);
    $('shop-mode').textContent=shop?'View trucks':'Field gear';
    $('garage').classList.toggle('gear',shop);
    $('brief').querySelector('small').textContent='Joplin region   /   $'+profile.credits.toLocaleString()+'   /   '+profile.intercepts+' direct hits';
    if(shop){
      equipment.forEach(([name,cost,description],i)=>{
        const b=button('garage',name+(field.owned(i)?' · Owned':' · $'+cost.toLocaleString()),()=>{
          if(field.owned(i)||profile.credits<cost)return;
          profile.credits-=cost;profile.kit|=1<<i;save();loadKit();garage();
        });
        const detail=document.createElement('span');
        detail.textContent=description;b.append(detail);
        b.disabled=field.owned(i)||profile.credits<cost||(i===1&&!field.owned(0));
      });
      for(let n=1;n<=field.capacity();n++){
        const fitted=field.hasCamera(n);
        const b=button('garage','P'+n+' camera · '+(fitted?'Installed':'Buy $'+cameraCost.toLocaleString()),()=>{
          if(field.upgradeCamera(n))garage();
        });
        b.disabled=fitted||profile.credits<cameraCost;
        const detail=document.createElement('span');
        detail.textContent='Watch live from radar after deploying P'+n+'.';b.append(detail);
      }
      $('vehicle-info').textContent=field.goal();
      return;
    }
    const locked=mode==='pause'&&(crewPanel.state.loan!=null||!!crewPanel.driver()||player.altitude>0||player.ram>0||player.deploying);
    panel.menu(mode,locked);
    dealer.list(locked);
    const v=fleet[vehicleId()];
    $('vehicle-info').textContent=crewPanel.state.loan!=null?'Return the team truck on radar to switch vehicles.':crewPanel.driver()?'Leave the passenger seat on radar to switch vehicles.':locked?'Stow equipment and park before switching trucks.':
      v.gear?v.gear+(v.hydraulics?' · Stop + H':''):
      v.trail?'All-terrain tires · No field speed penalty':['Scout · Balanced handling','Rally · Fastest on roads','Bastion · Heavy armor'][profile.truck];
  }
  $('damage-mode').onclick=()=>{profile.damage=!profile.damage;save();loadKit();garage();};
  $('shop-mode').onclick=()=>{shop=!shop;garage();};
  function relocate(repair){
    foot=null;
    const spawn=panel.spawn(team.slot),hp=player.hp,wear=player.wear;
    resetTruck(player,spawn.x,spawn.z,spawn.yaw);
    if(!repair){player.hp=hp;player.wear=wear;}
    chaseYaw=spawn.yaw;airView=orbit=lift=peak=0;loadKit();
  }
  $('transfer').onclick=()=>{
    if(mode!=='pause'||crewPanel.state.loan!=null||crewPanel.driver()||player.altitude||player.ram||player.deploying)return;
    relocate(false);start();toggleMap(true);
  };
  function leave(){
    crewPanel.settle();tape.finish(false);team.leave();reset();intro();render(0);
  }
  function menu(next,message){
    if(feed)closeFeed();
    drawMap.close();
    if(mode==='photo')lens.end();
    field.flush();shop=false;cancelAnimationFrame(frame);mode=next;clear();audio.update(0,1,false);
    $('brief').hidden=false;$('storm-info').hidden=$('weather-map').hidden=$('photo-panel').hidden=true;
    $('storm-actions').replaceChildren();$('garage').replaceChildren();
    $('brief').querySelector('h1').textContent=mode==='intro'?'Twisters':mode==='loss'?'Truck down':'Parked';
    $('dispatch').textContent=message;
    $('chase-account').hidden=mode!=='intro';
    $('open-characters').hidden=mode!=='intro'||(!preview&&!token());
    $('rank-opt-in').hidden=mode!=='intro'||preview||!token();
    $('join-discord').hidden=mode!=='intro'||preview||!!token();
    if(mode==='intro'){
      if(preview||token())button('storm-actions',preview?'Drive locally →':'Join county →',join);
      garage();
    }else{
      const fee=profile.intercepts?repairCost(player,profile.credits):0;
      const costs=Object.entries(player.wear).filter(([,v])=>v>.05).map(([k,v])=>k+' '+Math.round(v*100)+'%');
      if(costs.length)$('dispatch').textContent+=' · Wear '+costs.join(', ');
      if(mode==='loss'){
        const town=nearestStation();
        button('storm-actions','Recover at '+town.name+' · $'+fee,()=>{
          $('station').value=String(land.towns.indexOf(town));service(fee);relocate(true);start();
        });
      }
      function service(cost){
        tape.pay(cost,'cost');profile.credits-=cost;save();
        player.hp=100;player.crash='';for(const key in player.wear)player.wear[key]=0;
        flashNote(cost?'Repairs −$'+cost:'Back in service');
      }
      button('storm-actions',mode==='loss'?'Tow & repair · $'+fee:'Resume',()=>{
        if(mode==='loss'){
          service(fee);relocate(true);
        }
        start();
      });
      if(mode==='pause'&&player.hp<100&&!player.altitude&&!crewPanel.driver()){
        button('storm-actions','Roadside repair · $'+fee,()=>{service(fee);start();});
        if(player.wear.tires>.02){
          const cost=profile.intercepts?repairCost(player,profile.credits,100):0;
          button('storm-actions','New tires · $'+cost,()=>{tape.pay(cost,'cost');profile.credits-=cost;player.wear.tires=0;save();start();});
        }
      }
      button('storm-actions','End chase',()=>{crewPanel.settle();tape.finish();leave();});garage();
    }
  }
  async function intro(notice=''){
    const message='Drop probes on the forecast track. The closer a tornado passes, the faster you earn.';
    menu('intro',notice||message);
    if(preview){$('dispatch').textContent='Local practice · '+(notice||message);return;}
    const title=$('brief').querySelector('small');
    try {
      const status=await occupancy();
      if(mode!=='intro'||joining)return;
      identityBar(send,status.roblox,token(),intro);
      title.textContent='Joplin region   /   '+status.online+' of 4 online   /   $'+profile.credits;
      if(!notice)$('dispatch').textContent=message+(token()?' Your display name is visible to the other drivers.':' Sign in to join.');
    }catch{
      if(mode==='intro'&&!joining&&!notice)$('dispatch').textContent='The county server is unavailable. Try again shortly.';
    }
  }
  async function join(){
    if(joining)return;
    if(profile.audio!==false&&!audio.enabled)audio.toggle();
    $('sound').textContent=audio.enabled?'Sound on':'Sound off';
    joining=true;$('dispatch').textContent='Connecting to the Joplin region…';
    try{
      reset();
      const entry=await team.join($('publish-wind').checked);
      if(!entry||!visible)return;
      resetTruck(player,entry.x,entry.z,entry.yaw);
      chaseYaw=entry.yaw;
      if(panel.selected()&&!entry.altitude)relocate(true);
      if(entry.altitude>0){
        // Preserve the captured column during a handoff. Older dashboards
        // only supply motion, so infer a release if already descending.
        const released=entry.ejected||entry.rise<0||entry.altitude>=UPDRAFT_TOP;
        Object.assign(player,{altitude:entry.altitude,maxHeight:entry.altitude,rise:entry.rise||0,
          vortex:released?null:entry.vortex??null,ejected:released,
          vx:entry.vx||0,vz:entry.vz||0,pitch:entry.pitch||0,roll:entry.roll||0});
        airView=1;
      }
      const now=team.now();
      land.weathering(now);forecastDay=undefined;
      tracked=forecast(now).sort((a,b)=>b.rank-a.rank||b.peak-a.peak)[0].slot;
      conditions();tape.start(worldTime);tape.record(worldTime,cells,storm);start();toggleMap(true);
    }catch(error){
      team.leave();
      if(error.status===401){if(rbToken())forgetRoblox();else localStorage.removeItem('ass_api_token');$('join-discord').classList.remove('hidden');}
      intro(error.status?error.message:'Cannot reach the county. Check your connection and try again.');
    }finally{joining=false;}
  }
  function start(){
    mode='playing';$('brief').hidden=true;$('storm-info').hidden=false;$('photo-panel').hidden=true;
    if(!stage.closest('.wide'))stage.scrollIntoView({block:'center'});
    stage.focus({preventScroll:true});clear();conditions();
    positionPods();field.resume(worldTime);priorTime=worldTime;last=performance.now();cancelAnimationFrame(frame);frame=requestAnimationFrame(loop);
  }
  function pause(){
    if(live()){
      if(!player.altitude)player.speed=player.groundSpeed=player.vx=player.vz=0;
      menu('pause','The county stays live while you’re parked. Resume, switch trucks or leave to free your seat.');
    }
  }
  function toggleMap(open){
    if(!open){desk.close();panel.close();drawMap.close();}
    if(open){refreshFeeds();$('weather-map').scrollTop=0;}
    $('weather-map').hidden=!open;clear();radarTimer=0;
    if(open){drawMap(clock,cells,cells.find(c=>c.slot===tracked),field,!!fleet[vehicleId()].dow,foot);}
  }
  function closeFeed(){
    clear();
    const pod=pods[field.probes.indexOf(feed)];
    if(pod)pod.userData.camera.rotation.y=-feedYaw-orbit;
    feed=null;orbit=footOrbit;lift=priorLift;recenterAt=performance.now()+5000;
    $('feed-panel').hidden=true;$('storm-info').hidden=false;
    pods.forEach((mesh,i)=>mesh.visible=!!field.probes[i]);
  }
  $('feed-close').onclick=closeFeed;
  function updateFeed(){
    $('feed-data').textContent=windKmh(feed.wind)+' km/h · Peak '+windKmh(feed.peak)+' km/h · '+formatRate(feed.rate)+' · $'+Math.floor(feed.cash);
  }
  function refreshFeeds(){
    $('probe-feeds').replaceChildren();
    for(const unit of field.probes){
      if(!field.hasCamera(unit.id))continue;
      button('probe-feeds','View P'+unit.id+' live',()=>{
        toggleMap(false);feed=unit;
        feedYaw=Math.atan2(storm.x-feed.x,feed.z-storm.z);
        footOrbit=orbit;priorLift=lift;
        orbit=0;lift=.14;
        $('storm-info').hidden=true;$('feed-panel').hidden=false;
        $('feed-name').textContent='● LIVE · P'+feed.id+' · Drag to pan';
        updateFeed();
        pods.forEach((pod,i)=>{
          const q=field.probes[i];
          pod.visible=!!q&&Math.hypot(q.x-feed.x,q.z-feed.z)>.6;
        });
        render(0);
      });
    }
    if(field.probes.length&&!$('probe-feeds').childElementCount)$('probe-feeds').textContent='Add a probe camera in Menu → Field gear.';
  }
  function deploy(){
    if(mode!=='playing'||!$('weather-map').hidden)return;
    if(feed)return;
    const drop=foot?{...foot,x:foot.x+1.55*Math.sin(foot.yaw),z:foot.z-1.55*Math.cos(foot.yaw),hp:player.hp,load:1,altitude:0}:player;
    if(foot&&(Math.max(Math.abs(drop.x),Math.abs(drop.z))>=MAP_EDGE||land.blocked(drop.x,drop.z,0)||!besideTruck(drop.x,drop.z,player,fleet[vehicleId()].dow))){
      notice='Face an open space';noticeUntil=elapsed+2;return;
    }
    notice=field.drop(drop,worldTime);noticeUntil=elapsed+2;
    if(!notice.includes('online'))return;
    if(foot){foot.busy=true;handUntil=elapsed+.68;}
    tape.note('Probe',worldTime,drop);
    positionPods();
  }
  function positionPods(){
    pods.forEach((pod,i)=>{
      const probe=field.probes[i];pod.visible=!!probe;
      if(probe){
        pod.place(probe);
        pod.userData.camera.rotation.y=-Math.atan2(storm.x-probe.x,probe.z-storm.z);
        pod.userData.camera.visible=field.hasCamera(probe.id);
      }
    });
    radarTimer=0;
  }
  field.recover=id=>{
    if(!field.retrieve(id,foot||player))return;
    positionPods();refreshFeeds();tape.note('Recovered P'+id,worldTime);
  };
  function updateControls(){
    footControls=!!foot;
    const camButton=$('camera');
    camButton.textContent=foot?(shiftLock?'Lock on':'Lock off'):'Cam';
    camButton.title=foot?'Toggle Shift Lock (Shift)':'Switch camera (C)';
    if(foot)camButton.setAttribute('aria-pressed',String(shiftLock));
    else camButton.removeAttribute('aria-pressed');
    $('exit-cab').textContent=foot?'Return':'Exit cab';
    $('feed-close').textContent=foot?'Back on foot':'Return to truck';
    $('close-map').textContent=foot?'Back on foot':'Back to truck';
    for(const b of stage.querySelectorAll('[data-drive]')){
      const dir=b.dataset.drive;
      if(dir==='left'||dir==='right')b.setAttribute('aria-label',(foot?'Walk ':'Steer ')+dir);
      if(dir==='go')b.textContent=foot?'Forward':'Gas';
      if(dir==='back')b.textContent=foot?'Back':'Brake';
    }
  }
  function toggleShiftLock(){
    if(!foot||mode!=='playing'||feed||!$('weather-map').hidden)return;
    shiftLock=!shiftLock;
    updateControls();
    flashNote(shiftLock?'Shift Lock on · Move sideways or back':'Shift Lock off · Face where you walk');
  }
  function backToCab(){
    foot=null;shiftLock=false;
    if(!feed){orbit=lift=0;clear();}
    updateControls();
  }
  $('exit-cab').onclick=()=>{
    if(mode!=='playing'||feed)return;
    const p=player;
    if(crewPanel.driver()){flashNote('Return to your truck on radar first');return;}
    if(foot){backToCab();return;}
    if(p.groundSpeed>1||p.altitude||p.deploying){notice='Park and stow equipment first';noticeUntil=elapsed+3;return;}
    for(const s of [-1,1]){
      const x=p.x+s*2.4*Math.cos(p.yaw),z=p.z+s*2.4*Math.sin(p.yaw);
      if(Math.max(Math.abs(x),Math.abs(z))>=MAP_EDGE||land.blocked(x,z,0))continue;
      walkView=chaseYaw;shiftLock=false;
      foot={x,z,yaw:Math.atan2(Math.sin(p.yaw),Math.cos(p.yaw)),speed:0,step:0};
      clear();updateControls();flashNote(matchMedia('(pointer: coarse)').matches?'Drag to look · Tap Lock to strafe':'Walk with WASD or arrows · Shift toggles lock');return;
    }
    notice='No space beside the truck';noticeUntil=elapsed+3;
  };
  function physics(dt){
    elapsed+=dt;
    const p=player,s=storm,v=fleet[vehicleId()];
    if(crewPanel.follow(dt)){distance=Math.hypot(s.x-p.x,s.z-p.z);return;}
    const held=k=>mode==='playing'&&!feed&&p.hp>0&&$('weather-map').hidden&&(keys.has(k)||Array.from(touches.values()).includes(k));
    offroad=!paved(p.x,p.z);
    p.grade=grade(p.x,p.z,p.yaw);
    p.fording=offroad&&water(p.x,p.z);
    const throttle=Number(held('go'))-Number(held('back'));
    const steer=Number(held('right'))-Number(held('left'));
    const lastHit=p.hit,wasDeploying=p.deploying;
    const x=p.x,z=p.z;
    if(foot){
      if(elapsed>=handUntil)foot.busy=false;
      walkStep(foot,walkView+(feed?footOrbit:orbit),throttle,steer,shiftLock,dt,(fx,fz)=>{
        const r=Math.hypot(fx-x,fz-z);
        return r<walkRadius&&besideTruck(fx,fz,p,v.dow)&&Math.max(Math.abs(fx),Math.abs(fz))<MAP_EDGE&&!land.blocked(fx,fz,0);
      });
    }
    advanceTruck(p,v,cells,clock,dt,foot?0:throttle,foot?0:steer,offroad,land.blocked);
    if(foot&&(p.altitude||p.groundSpeed>3||!p.hp||Math.hypot(p.x-foot.x,p.z-foot.z)>68))backToCab();
    if(!p.altitude)field.mileage(Math.hypot(p.x-x,p.z-z));
    if(wasDeploying&&!p.deploying&&p.hydraulicLock===0){
      notice='Deployment interrupted · Stop first';noticeUntil=elapsed+2;
    }
    if(p.hit>lastHit)audio.impact(p.shock);
    if(p.altitude>.3&&!$('weather-map').hidden)toggleMap(false);
    if(feed&&p.altitude>.3){if(mode==='photo')photo();closeFeed();}
    peak=Math.max(peak,p.wind);
    const dx=s.x-p.x,dz=s.z-p.z;
    distance=Math.hypot(dx,dz);
    if(!p.hp&&p.wreckAge>.95&&!p.altitude){
      p.vx=p.vz=p.groundSpeed=p.speed=0;
      const outcome=p.crash+' · '+windKmh(peak)+' km/h peak wind'+
        (p.maxHeight>1?' · '+Math.round(p.maxHeight)+' m high':'')+(p.debrisHits?' · '+p.debrisHits+' debris hits':'');
      menu('loss',outcome+'\nRecover at the depot to keep chasing in the same county.');return;
    }
  }
  function updateInstruments(dt){
    if(feed)updateFeed();
    const p=player,s=storm,wind=p.wind;
    const observer=foot||p;
    const direction=Math.atan2(s.x-observer.x,observer.z-s.z)-(foot?walkView:chaseYaw)-orbit+(reverseView?Math.PI:0);
    const heading=Math.round(((foot?.yaw??p.yaw)*180/Math.PI%360+360)%360)%360;
    arrow.style.transform='rotate('+direction+'rad)';
    const range=foot?Math.hypot(s.x-foot.x,s.z-foot.z):distance;
    label.data=metres(range);
    $('bearing').style.color=range<110?'#ff9374':'white';
    if(footControls!==!!foot)updateControls();
    $('ground-speed').textContent=speedKmh(foot?foot.speed:p.groundSpeed);
    $('speed-unit').textContent=!foot&&!p.altitude&&p.speed<-.3?'R · km/h':'km/h';
    const towardCab=foot&&bearing(foot,p);
    const headingText=['N','NE','E','SE','S','SW','W','NW'][Math.round(heading/45)%8]+' '+heading+'°';
    $('readings').textContent=foot?headingText+' · WALK\nWind '+windKmh(foot.wind)+' km/h\nCab '+Math.round(towardCab.distance)+' m '+towardCab.direction:
      headingText+' '+(p.altitude>.15?'AIR':p.fording?'CREEK':offroad?'FIELD':'ROAD')+'\nWind '+windKmh(wind)+' km/h\n'+(p.damageEnabled?'Body '+Math.ceil(p.hp)+'%':'Damage off');
    $('integrity').hidden=!p.damageEnabled;
    $('integrity').value=p.hp;
    const wx=s.local,tag=s.split>.63?'Dead man walking':s.ef==null?s.form:'Est. EF'+s.ef+' '+s.form;
    panel.weather(foot?{day:s.day,local:foot.wx}:s,p);
    stage.classList.toggle('driver-view',!!opts.clean);
    crewPanel.gps=opts.gps;
    $('mission').textContent=s.name+' · '+tag+' · $'+profile.credits.toLocaleString();
    const best=field.probes.reduce((a,b)=>!a||a.rate<b.rate?b:a,null);
    $('income').hidden=!best;
    if(best)$('income').textContent=opts.manual?'Probe logging paused':'Probes · '+formatRate(field.rate());
    $('directive').textContent=p.hit>.05?p.impact:
      !p.hp?'Truck wrecked':p.load<.45?'Losing grip · Get clear!':Math.abs(p.slip)>9?'Skidding · Ease off':
      wind>98?'High winds · Pull away':best?'P'+best.id+' · '+windKmh(best.wind)+' km/h · $'+Math.floor(best.cash):
      s.rank<3?s.risk+'% tornado potential':'Drop a probe on the track';
    const hq=nearestStation(),near=Math.hypot(p.x-hq.x-52,p.z-hq.z+133)<25;
    $('visit-hq').hidden=!$('weather-map').hidden||!near||p.groundSpeed>1.4||!!p.altitude||!!feed||!!foot;
    if(near&&$('visit-hq').textContent!==hq.name+' · Research HQ')$('visit-hq').textContent=hq.name+' · Research HQ';
    if(p.hit<=.05&&wind<85&&p.flood>.35)$('directive').textContent='Standing water · Lower grip';
    if(p.hit<=.05&&wind<85&&p.parking)$('directive').textContent='Parking brake · Gas to release';
    const responder=land.closures.find(q=>Math.hypot(q.x-p.x,q.z-p.z)<52);
    if(responder&&p.hit<=.05&&wind<85)$('directive').textContent=responder.kind+' · Lane closed ahead';
    $('town-alert').hidden=!opts.alerts||wx.alarm<.015;
    if(wx.alarm>.02&&!p.alarmActive)stationDesk.alert('Tornado warning for '+wx.town,worldTime);
    p.alarmActive=wx.alarm>.02;
    $('town-alert').textContent='⚠ '+wx.town+' · Tornado warning';
    $('scan').value=best?Math.min(1,best.wind/200):s.risk/100;
    $('probe').hidden=p.altitude>0||p.load<.2||!p.hp;
    $('probe').textContent=field.nextMove()?'Move P'+field.nextMove():'Drop probe';
    $('probe').classList.toggle('ready',true);
    const flying=p.altitude>.15,v=fleet[vehicleId()];
    const control=$('hydraulics');
    control.hidden=!v.hydraulics||flying||!!foot||!!crewPanel.driver();
    if(!control.hidden){
      control.classList.toggle('locked',p.ram>=.88);
      control.classList.toggle('strain',p.stress>.25&&!v.dow);
      control.style.setProperty('--stroke',Math.round(p.ram*100)+'%');
      control.textContent=p.hydraulicLock>0?'Reset '+Math.ceil(p.hydraulicLock)+' s':
        p.ram===1?(v.lowerOnly?'Raise · H':'Retract · H'):p.deploying?Math.round(p.ram*100)+'% deployed':p.ram>0?'Stowing':v.lowerOnly?'Lower · H':'Deploy · H';
      if(v.dow){
        control.textContent=p.deploying?(p.ram===1?'Stow · H':'Leveling '+Math.round(p.ram*100)+'%'):p.ram?'Stowing':'Level · H';
        if(p.ram===1&&p.deploying&&p.hit<=.05)$('directive').textContent=(p.wear.radar>=.95||p.wear.battery>=.95)?'Radar offline · Repair in Menu':'DOW scanning · Open radar';
      }else if(p.ram>.88&&p.hit<=.05)$('directive').textContent=v.lowerOnly?'Lowered · '+windKmh(wind)+' km/h':p.stress>.01?
        'Anchor strain · '+Math.round(p.stress*100)+'%':'Anchored · '+windKmh(wind)+' km/h';
    }
    if(elapsed<noticeUntil)$('directive').textContent=notice;
    if(elapsed<cashUntil)$('directive').textContent=cashMessage;
    if(foot&&towardCab.distance>walkRadius-2)$('directive').textContent='65 m walk limit · Tap Return for cab';
    const rim=MAP_EDGE-Math.max(Math.abs(observer.x),Math.abs(observer.z));
    if(rim<110&&p.hp&&p.hit<=.05)$('directive').textContent='Cliffs · '+Math.ceil(rim)+' m to map edge';
    const grip=stability(p,v);
    const risk=grip<20?'Lift risk':grip<40?'Critical':grip<60?'Sliding risk':grip<80?'Loaded':'Stable';
    $('stability').textContent=foot?'Cab · '+risk:flying?'Airborne':risk+' · '+grip+'%';
    $('stability').style.color=grip<20?'#df96ff':grip<40?'#ff8b74':grip<60?'#ffac5f':grip<80?'#ffe181':'#89edc1';
    if(grip<40&&!flying&&elapsed>creakAt){
      audio.strain();audio.alarm();creakAt=elapsed+1.6;
    }
    if(!flying&&grip<38&&p.hp>0&&!crewPanel.driver()&&p.hit<.05)
      $('directive').textContent=foot?'Truck at risk · Tap Return':p.stress>.12?'Anchor strain · '+Math.round(p.stress*100)+'%':v.hydraulics&&!v.dow&&!p.deploying&&p.groundSpeed<1.4?'Deploy now · H':'Lift risk · Move away';
    stage.classList.toggle('airborne',flying);
    stage.classList.toggle('danger',p.load<.45||p.hp<26||p.hit>.25);
    stage.style.setProperty('--shock',String(Math.min(.72,p.shock*.68+Math.max(0,1-p.load)*.28)));
    if(p.flood>.2&&!flying&&grip>=40)$('directive').textContent='Standing water · Reduce speed';
    if(p.parking&&grip>=40)$('directive').textContent='Parking brake · Throttle releases';
    if(flying){
      const phase=p.rise< -1?'Descending':p.ejected?'Released':p.vortex==null?'Airborne':p.altitude>CLOUD_BASE?'In cloud':'Updraft';
      $('directive').textContent=phase+' · '+Math.round(p.altitude)+' m';
      $('scan').value=Math.min(1,p.altitude/UPDRAFT_TOP);
    }
    radarTimer-=dt;
    if(radarTimer<=0){drawMap(clock,cells,cells.find(c=>c.slot===tracked),field,!!fleet[vehicleId()].dow,foot);radarTimer=.085+.75*player.wear.radar;}
    audio.update(p.speed,p.wind,true,p.altitude,wx);
  }
  // Render recorded poses in the same WebGL context, without advancing the live truck or county.
  function review(row,view,angle,free){
    if(!row){positionPods();if(visible)render(0);return;}
    const [time,x,z,yaw,altitude,roll,pitch,slot,wind,hp,index,probes,peers,ram=0]=row;
    const batch=forecast(time),day=daylight(time),focus=batch.find(c=>c.slot===slot)||batch[0];
    const pose={...player,x,z,yaw,altitude,roll,pitch,wind,hp,ram,speed:0,shock:0};
    const local=localWeather(pose,batch,land.towns);
    const sky={...focus,time,day,local,immersion:0};
    pods.forEach((pod,i)=>{
      const point=probes[i];pod.visible=!!point&&!(view==='Probe'&&free.unit===i);
      if(point){pod.place({x:point[0],z:point[1]});pod.userData.camera.visible=false;}
    });
    renderWorld(0,{view,angle,index,probes,peers,free},pose,sky,batch,time%3600,day.night);
    return screen;
  }
  function playbackLens({view,angle,probes,peers,free},p,s){
    let x=p.x,z=p.z,h=p.altitude+1,r=10,a=p.yaw+angle;
    if(view==='Funnel'){x=s.x;z=s.z;h=165;r=Math.max(500,s.radius*4);a=angle;}
    if(view==='Free camera'){
      camera.position.set(free.x,heightAt(free.x,free.z)+free.h,free.z+free.h*.65);
      camera.lookAt(free.x,heightAt(free.x,free.z),free.z);return;
    }
    if(view==='Cinematic'){
      a=Math.atan2(s.x-x,z-s.z)+angle+Math.sin(s.time*.13)*.53;
      r=36+20*Math.sin(s.time*.17);h+=7+4*Math.cos(s.time*.09);
    }
    if(view==='Orbit'){r=26;a+=s.time*.26;}
    if(view==='Teammate'&&peers.length){const peer=peers[free.unit]||peers[0];[,x,z,a]=peer;a+=angle;h=1+(peer[5]||0);}
    camera.position.set(x-r*Math.sin(a),heightAt(x,z)+h+r*.32,z+r*Math.cos(a));
    camera.lookAt(x,heightAt(x,z)+h,z);
    if(view==='Probe'&&probes.length){
      [x,z]=probes[free.unit]||probes[0];a=angle+Math.atan2(s.x-x,z-s.z);
      camera.position.set(x,heightAt(x,z)+(paved(x,z)?1.51:1.43),z);
      camera.lookAt(x+Math.sin(a),camera.position.y+.12,z-Math.cos(a));
    }
  }
  function render(dt){renderWorld(dt,null,player,storm,cells,clock,night,feed,foot);}
  function renderWorld(dt,replay,p,storm,cells,clock,night,feed,foot){
    // A probe is dropped at the truck coordinates. Hide the local truck
    // until it clears the lens, including the tall DOW and rear rack.
    truck.car.visible=truck.shadow.visible=!feed||Math.hypot(p.x-feed.x,p.z-feed.z)>3.9;
    truck.select(replay?.index??vehicleId(),p.ram,clock);
    truck.repaint(profile.paint?.[fleet[replay?.index??vehicleId()].name]);
    placeTruck(truck.car,truck.shadow,p);
    truck.rotor.rotation.y=clock*7;
    truck.wheels.forEach(w=>{
      w.rotation.order='YXZ';
      if(w.position.z<0)w.rotation.y=-p.rack*p.load;
      if(!p.altitude)w.userData.speed=p.speed;
      else w.userData.speed=(w.userData.speed||0)*Math.exp(-dt*1.4);
      w.rotation.x-=w.userData.speed*dt*2;
    });
    truck.beacons.forEach((b,i)=>{
      const lit=opts.beacons&&p.wear.battery<.95&&Math.floor(clock*5)%2===i;
      b.material.color.setHex(lit?0xffdf70:0xc24d08);
      b.userData.halo.visible=lit;
    });
    for(const hub of land.turbines)hub.rotation.z+=dt*.68;
    pods.forEach((pod,i)=>pod.animate(field.probes[i]?.wind,clock,dt));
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
    if(!foot&&!feed&&lookId===null&&mode!=='photo'&&performance.now()>=recenterAt){orbit*=Math.exp(-dt*3.8);lift*=Math.exp(-dt*3.8);}
    const angle=title?(portrait?-.16:-.54):chaseYaw+orbit+(reverseView?Math.PI:0);
    const f=Math.sin(angle),g=Math.cos(angle);
    const hood=cam===1&&!foot&&!title&&Math.abs(orbit)<.05&&!reverseView&&airView<.04&&!p.altitude;
    const falling=airView*clamp(-p.rise/35,0,1);
    const range=title?(portrait?10:8.25):hood?(truck.dow?-2.82:-1.06):(cam===2?15:10.45)+airView*4;
    const high=(title?2.56:hood?1.96:(cam===2?7:3.92)+airView*3+falling*5)+(truck.dow?(hood?.47:1.05):0);
    const side=title?(portrait?0:-1.65):0;
    const cx=clamp(p.x-f*range+side*g,-MAP_EDGE,MAP_EDGE);
    const cz=clamp(p.z+g*range+side*f,-MAP_EDGE,MAP_EDGE);
    // When a cliff is behind the truck, crane over its roof instead of
    // pushing the chase camera into the rear window or through the rock.
    const close=range>0?Math.max(0,1-Math.hypot(p.x-cx,p.z-cz)/range):0;
    camera.position.set(cx,heightAt(cx,cz)+high+p.altitude+shake+close*5,cz);
    const pitch=title?(portrait?-.14:truck.dow?.009:.082):(hood?.105:cam===2?-.23:truck.dow?-.17:-.115)+lift-airView*.32-falling*.32;
    const incline=grade(p.x,p.z,angle,hood?8:16)*(1-airView);
    camera.lookAt(cx+f*50,camera.position.y+(pitch+incline-close*1.04-close**6*.7)*50,cz-g*50);
    storm.night=Number(night);
    const viewer=feed||foot?{vx:0,vz:0,rise:0,windX:0,windZ:0,wind:0,load:1,onFoot:!!foot,...(feed||foot)}:p;
    const view=feed?{...storm,local:localWeather(feed,cells,land.towns)}:foot?.wx?{...storm,local:foot.wx}:storm;
    const shooting=!replay&&mode==='photo'&&foot&&!feed;
    if(mode==='photo'&&!foot&&lens.roof&&!replay){
      camera.position.set(p.x,heightAt(p.x,p.z)+p.altitude+(truck.dow?5.25:3.98),p.z);
      camera.lookAt(p.x+f,camera.position.y+lift,p.z-g);
    }else if(shooting){
      const a=walkView+orbit;
      camera.position.set(foot.x,heightAt(foot.x,foot.z)+(paved(foot.x,foot.z)?1.76:1.65),foot.z);
      camera.lookAt(foot.x+Math.sin(a),camera.position.y+lift,foot.z-Math.cos(a));
    }else if(foot&&!feed){
      const eye=walkCamera(foot,walkView+orbit,(x,z)=>Math.max(Math.abs(x),Math.abs(z))<MAP_EDGE&&
        besideTruck(x,z,p,truck.dow)&&!land.blocked(x,z,1.65));
      camera.position.set(eye.x,heightAt(eye.x,eye.z)+2.46+eye.extra,eye.z);
      camera.lookAt(foot.x,heightAt(foot.x,foot.z)+1.43+lift*5,foot.z);
    }
    if(feed){
      const eye=heightAt(feed.x,feed.z)+(paved(feed.x,feed.z)?1.51:1.43);
      camera.position.set(feed.x,eye,feed.z);
      camera.lookAt(feed.x+Math.sin(feedYaw+orbit),eye+lift,feed.z-Math.cos(feedYaw+orbit));
    }
    if(replay)playbackLens(replay,p,storm);
    weather(view,camera,clock,dt,replay?()=>{}:audio.thunder,cells,viewer);
    if(!replay)team.draw(dt,camera,!!shooting);
    else team.replay(replay.peers,camera);
    lamps.visible=(opts.lights==='On'||opts.lights!=='Off'&&night>.3)&&p.wear.battery<.95;
    road.wipe(hood&&!feed&&!replay&&mode==='playing',dt,view.local,opts.wipers);
    truck.details(profile.fittings?.[fleet[replay?.index??vehicleId()].name]||{},p,clock,lamps.visible);
    lamps.intensity=1750*(1-.97*p.wear.lights)*(1-.75*p.wear.battery);
    $('glass-wear').hidden=!hood||p.wear.glass<.05||!!feed;
    $('glass-wear').style.opacity=String(p.wear.glass*.8);
    land.visibleFrom(viewer.x,viewer.z,storm.time);
    dispatchUnits(viewer,storm.time);
    if(!replay&&view.strike){drawMap.strike(worldTime,view.strike);tape.note('Lightning strike',worldTime,view.strike);}
    const flash=view.flash||0;
    const skyCover=view.local.cover??.82;
    const shade=(1-.42*view.immersion-.2*view.local.rain)*(1.1-.19*skyCover);
    fill.intensity=(1.77-1.746*night)*shade+flash*(1.65-1.55*night);
    sun.intensity=(2.1-2.066*night)*shade*shade+flash*(2.65-2.53*night);
    const phase=storm.day.angle;
    sun.position.set(Math.cos(phase)*450,64+Math.abs(Math.sin(phase))*390,-205);
    scene.fog.color.copy(fogDay).lerp(fogNight,night);
    scene.fog.color.multiplyScalar(1-.77*view.immersion).lerp(moonlight,(.29-.26*night)*flash);
    const groundMist=1-.81*clamp((viewer.altitude||0)/160,0,1);
    const fog=.00049+.00015*skyCover+groundMist*(.0021*view.local.rain+.0032*(view.local.fog||0)+.019*view.immersion+Math.max(0,viewer.wind-55)*.000038);
    scene.fog.density+=(fog-scene.fog.density)*(dt?1-Math.exp(-dt*4):1);
    sun.color.setHex(storm.day.dusk>.45?0xffa16a:0xffebca).lerp(moonlight,night);
    land.lighting(night,cells,clock,view.local,storm.day,flash,viewer);
    horizon.position.copy(camera.position);horizon.quaternion.copy(camera.quaternion);
    renderer.clear();renderer.render(backdrop,horizon);
    renderer.clearDepth();renderer.render(scene,camera);
    if(!replay&&mode==='photo')lens.frame(view,cells,viewer,scene.fog.density);
  }
  const live=()=>mode==='playing'||mode==='photo';
  function loop(now){
    if(!visible||!live())return;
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
    conditions();player.onFoot=!!foot;crewPanel.tick(foot||player);
    road.sample(worldTime,player);
    stationDesk.tick(worldTime,cells);
    const steps=Math.max(1,Math.ceil(dt*90));
    for(let i=0;i<steps&&live();i++)physics(dt/steps);
    land.weathering(worldTime,camera,player,team.players,!$('weather-map').hidden||document.hidden);
    if(live()){
      const hits=player.debrisHits;
      if(!crewPanel.driver()&&worldTime>priorTime)collideFragments(player,fleet[vehicleId()],land.damage.pieces,worldTime,Math.min(.25,worldTime-priorTime));
      if(player.debrisHits!==hits)audio.impact(player.shock);
      priorTime=worldTime;
      if(foot){
        foot.wx=localWeather(foot,cells,land.towns);
        const sample=sampleWind({...foot,flow:foot.wx.flow},cells,clock);
        foot.wind=sample.mph;foot.windX=sample.wx;foot.windZ=sample.wz;
      }
      const previousCash=profile.credits;
      if(opts.manual)field.suspend(worldTime);
      else field.tick(worldTime);
      field.observe(worldTime,player,cells,storm,fleet[vehicleId()].dow&&player.deploying&&player.wear.radar<.95&&player.wear.battery<.95&&player.ram===1,storm.local);
      tape.pay(profile.credits-previousCash);tape.record(worldTime,cells,storm);
      updateInstruments(dt);
    }
    // The opaque radar only needs occasional background scene updates.
    if($('weather-map').hidden||now-lastScene>250){
      render(Math.min(.26,(now-lastScene)/1000));lastScene=now;
    }
    if(live())frame=requestAnimationFrame(loop);
  }
  $('scope').onclick=()=>toggleMap($('weather-map').hidden);
  $('close-map').onclick=()=>toggleMap(false);
  $('hold').onclick=pause;
  $('visit-hq').onclick=()=>{
    if(player.groundSpeed>1.4||player.altitude)return;
    pause();shop=true;garage();
    $('dispatch').textContent=nearestStation().name+' research office · Shop below, or open Field desk for the county archive.';
  };
  $('camera').onclick=()=>{if(foot)toggleShiftLock();else cam=(cam+1)%3;};
  $('probe').onclick=deploy;
  $('hydraulics').onclick=()=>{
    if(mode!=='playing'||!$('weather-map').hidden||foot||crewPanel.driver())return;
    const previous=player.deploying;
    notice=toggleHydraulics(player,fleet[vehicleId()]);
    if(player.deploying!==previous)audio.hydraulics(player.deploying,fleet[vehicleId()].hydraulics*(player.deploying?1:.72));
    noticeUntil=elapsed+1.35;
  };
  $('sound').onclick=()=>{profile.audio=audio.toggle();save();$('sound').textContent=profile.audio?'Sound on':'Sound off';};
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
    recenterAt=performance.now()+5000;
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
    const sensitivity=mode==='photo'?1/camera.zoom:1;
    orbit=previousOrbit+(e.clientX-lookStart)/stage.clientWidth*5.5*sensitivity;
    lift=clamp(previousLift+(lookY-e.clientY)/stage.clientHeight*1.65*sensitivity,-.62,1.25);
    if(mode==='photo')render(0);
  };
  screen.onpointerup=screen.onpointercancel=screen.onlostpointercapture=endLook;
  function photo(){
    if(mode==='photo'){
      lens.end();mode='playing';$('photo-panel').hidden=true;$('storm-info').hidden=!!feed;
      $('feed-panel').hidden=!feed;recenterAt=performance.now()+5000;return;
    }
    if(mode!=='playing')return;
    clear();mode='photo';lens.start(!!foot||!!feed);$('feed-panel').hidden=true;
    $('storm-info').hidden=true;$('photo-panel').hidden=false;render(0);
  }
  $('feed-photo').onclick=$('photo').onclick=$('exit-photo').onclick=photo;
  $('snap').onclick=()=>{render(0);lens.snap();};
  $('photo-save').onclick=()=>{render(0);lens.download();};
  window.addEventListener('keydown',e=>{
    if(stationDesk.modal.open||album.open||locker.open||tape.open||dealer.open()||desk.open||panel.open()||!visible||e.altKey||e.ctrlKey||e.metaKey)return;
    if(feed&&mode!=='photo'){
      if(!e.repeat&&(e.code==='Escape'||e.code==='KeyM'))closeFeed();
      else if(!e.repeat&&e.code==='KeyF')photo();
      return;
    }
    if(!$('weather-map').hidden){
      if(!e.repeat&&['KeyM','Escape'].includes(e.code))toggleMap(false);
      return;
    }
    if(!e.repeat&&(e.code==='KeyF'||mode==='photo'&&e.code==='Escape')){photo();return;}
    if(mode==='photo'&&e.code==='Space'){e.preventDefault();if(!e.repeat)$('snap').click();return;}
    if(e.code==='KeyP'&&!e.repeat&&mode==='pause'){start(false);return;}
    if(mode!=='playing')return;
    if(bindings[e.code]){e.preventDefault();keys.add(bindings[e.code]);}
    if(e.code==='KeyR'&&!foot)reverseView=true;
    if(e.code==='KeyE'&&!e.repeat)$('exit-cab').click();
    if(e.code==='Space'){e.preventDefault();if(!e.repeat)deploy();}
    if(!e.repeat){
      if(!foot&&!crewPanel.driver()){
        stationDesk.shortcut(e.code);
        if(e.code==='KeyJ'&&player.groundSpeed<1.4&&!player.altitude)player.parking=!player.parking;
      }
      if(e.code==='KeyC'&&!foot)$('camera').click();
      if(foot&&(e.code==='ShiftLeft'||e.code==='ShiftRight'))toggleShiftLock();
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
  window.addEventListener('pagehide',e=>{field.flush();if(!e.persisted)tape.finish(false);});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
  new ResizeObserver(resize).observe(stage);
  reset();if(preview)intro();else account(send).then(()=>intro(),e=>intro(e.message));
  return {show(){visible=true;resize();},hide(){locker.close();dealer.close();visible=false;leave();}};
}
