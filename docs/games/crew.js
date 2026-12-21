import * as T from './lib/three.module.min.js';
import {rbToken,walkers} from './chaser.js';
import {vehicle} from './vehicles.js';
import {placeTruck} from './county.js';
import {roomCoordinates} from './room-coordinates.js';
import {probeModel} from './probe-model.js';
export const preview=!!window.ASS_CONFIG.preview;
export function token(){
  try{return rbToken()||localStorage.getItem('ass_api_token')||'';}catch{return '';}
}
export async function send(action,body,keepalive=false){
  const auth=token();
  const headers=body?{'Content-Type':'application/json',Authorization:'Bearer '+auth}:{};
  const response=await fetch(window.ASS_CONFIG.apiBase+'/api/twisters/'+action,{
    method:body?'POST':'GET',body:body&&JSON.stringify(body),headers,cache:'no-store',keepalive,
    signal:AbortSignal.timeout(action==='characters'?12000:7000)
  });
  const data=await response.json();
  if(!response.ok)throw Object.assign(Error(data.error),{status:response.status});
  return data;
}
export const occupancy=()=>send('status');

function makePeer(scene){
  const model=vehicle(scene),truck=model.car;
  const pose={x:0,z:0,altitude:0,yaw:0,pitch:0,roll:0,ram:0};
  truck.visible=model.shadow.visible=false;
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=96;
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
  const label=new T.Sprite(new T.SpriteMaterial({map:texture,depthTest:false,depthWrite:false}));
  label.renderOrder=10;
  const pods=Array.from({length:3},probeModel);
  scene.add(truck,label,...pods);
  let previous;
  return {draw(p,dt,camera,passengerView=false){
    const readings=p?.probes||(p?.probe?[p.probe]:[]);
    pods.forEach((pod,i)=>{
      // A passenger's probes remain on the ground while the driver owns the cab.
      const q=readings[i];pod.visible=!!q;
      if(q){
        if(pod.position.x!==q.x||pod.position.z!==q.z||!pod.position.y)pod.place(q);
        pod.userData.camera.visible=false;
        pod.animate(q.wind,performance.now()/1000,dt);
      }
    });
    if(!p||p.ride!=null||passengerView){truck.visible=model.shadow.visible=label.visible=false;return;}
    const changed=previous!==p.slot+p.name;
    if(changed){
      const ctx=canvas.getContext('2d');ctx.clearRect(0,0,512,96);
      ctx.fillStyle='#0b1b29de';ctx.fillRect(0,0,512,96);
      ctx.fillStyle='#aaffde';ctx.textAlign='center';ctx.font='bold 42px system-ui';
      ctx.fillText((p.slot+1)+'  '+p.name,256,62,480);
      texture.needsUpdate=true;previous=p.slot+p.name;
    }
    const snap=changed||!truck.visible||Math.hypot(pose.x-p.x,pose.z-p.z)>80;
    const mix=snap?1:1-Math.exp(-dt*12);
    const lead=Math.min(.23,(performance.now()-p.received)/1000);
    pose.x+=(p.x+lead*p.vx-pose.x)*mix;
    pose.z+=(p.z+lead*p.vz-pose.z)*mix;
    pose.altitude+=(Math.max(0,p.altitude+lead*p.rise)-pose.altitude)*mix;
    for(const axis of ['yaw','pitch','roll']){
      const delta=p[axis]-pose[axis];
      pose[axis]+=Math.atan2(Math.sin(delta),Math.cos(delta))*mix;
    }
    pose.ram+=((p.ram||0)-pose.ram)*mix;
    model.select(p.truck,pose.ram,performance.now()/1000);
    model.shadow.visible=true;
    placeTruck(truck,model.shadow,pose);
    truck.visible=true;
    const dist=truck.position.distanceTo(camera.position);
    label.visible=dist<600;
    label.position.copy(truck.position);label.position.y+=(model.dow?5.35:3.9)+dist*.027;
    const size=Math.max(3,dist*.18);label.scale.set(size,size*.1875,1);

  }};
}
export function crew(scene,sample,onLost,onSnapshot){
  let balance=0,lease,slot,coords,fleetSize=3,serverOffset=0,players=[],timer,revision=0;
  const peers=[];
  let practiceModel;
  const walk=walkers(scene,async(type,data)=>preview?practiceModel:send(type,{...data,lease}));
  function receive(msg,start){
    serverOffset=msg.time-(performance.now()+start)/2;
    coords=roomCoordinates(msg.mapEdge,msg.maxAltitude);slot=msg.slot;fleetSize=msg.fleetSize||3;
    balance=msg.balance||0;
    const received=performance.now();
    players=msg.players.map(raw=>{
      const p=coords.decode(raw);
      if(p.vx!==undefined)return {...p,received};
      // Estimate lateral motion on older hosts so an airborne truck
      // doesn't change course every time its nose rotates.
      const old=players.find(q=>q.slot===p.slot&&q.name===p.name);
      const dt=old?(received-old.received)/1000:0;
      const moving=dt>.03&&dt<.8&&Math.hypot(p.x-old.x,p.z-old.z)<90*dt;
      return {...p,received,
        vx:moving?(p.x-old.x)/dt:Math.sin(p.yaw)*p.speed,
        vz:moving?(p.z-old.z)/dt:-Math.cos(p.yaw)*p.speed,
        rise:moving?(p.altitude-old.altitude)/dt:0,
        roll:p.altitude>.2&&moving?old.roll+Math.atan2(Math.sin(old.yaw-p.yaw),Math.cos(old.yaw-p.yaw)):0,
        pitch:p.altitude>.2&&moving?Math.atan((p.altitude-old.altitude)/(16*dt)):0};
    });
    onSnapshot?.(msg);
  }
  function leave(){
    revision++;clearTimeout(timer);
    if(lease)send('leave',{lease},true).catch(()=>{});
    lease=null;players=[];balance=0;slot=undefined;
    peers.forEach(p=>p.draw(null));
  }
  async function sync(version,failures=0){
    if(version!==revision)return;
    const start=performance.now();
    try{
      const state=coords.encode(sample());
      if(state.truck>=fleetSize){state.truck=0;state.ram=0;}
      const result=await send('sync',{lease,...state});
      if(version!==revision)return;
      receive(result,start);failures=0;
    }catch(error){
      if(version!==revision)return;
      if(error.status===410||error.status===401||++failures>=3){
        leave();onLost(error.status===410?error.message:'Lost connection. Check your signal and join again.');return;
      }
    }
    const delay=document.hidden?4000:Math.max(35,210-performance.now()+start);
    timer=setTimeout(()=>sync(version,failures),failures?1100:delay);
  }
  window.addEventListener('pagehide',leave);
  window.addEventListener('pageshow',e=>{if(e.persisted&&!lease&&!preview)onLost('Welcome back. Join the county again.');});
  return {
    async join(publishWind=false){
      const v=++revision;
      if(preview){
        const saved=await send('characters',{action:'list'}).catch(()=>null);
        if(v!==revision)return;
        const worn=saved?.items.find(item=>item.id===saved.active);
        practiceModel=worn?{style:worn.style}:undefined;
        slot=0;serverOffset=Date.now()-performance.now();players=[{slot,name:'You',model:worn?.id}];
        return {x:2.5,z:-18,yaw:0};
      }
      const start=performance.now(),result=await send('join',{publishWind});
      if(v!==revision){send('leave',{lease:result.lease},true).catch(()=>{});return null;}
      receive(result,start);lease=result.lease;
      timer=setTimeout(()=>sync(v),170);
      return players.find(p=>p.slot===slot);
    },
    now:()=> (performance.now()+serverOffset)/1000,
    leave,get balance(){return balance;},get slot(){return slot;},get players(){return players;},
    replay(rows,camera){
      walk([],performance.now()/1000,0);
      while(peers.length<rows.length)peers.push(makePeer(scene));
      peers.forEach((peer,i)=>{
        if(!rows[i])return peer.draw(null,1,camera,false);
        const [slot,x,z,yaw,truck=0,altitude=0,pitch=0,roll=0,ram=0,ride=null]=rows[i];
        peer.draw({slot,x,z,yaw,truck,altitude,pitch,roll,ram,ride,vx:0,vz:0,rise:0,
          name:'Crew',received:performance.now()},1,camera,false);
      });
    },
    draw(dt,camera,firstPerson=false){
      const self=sample();
      walk(players.map(p=>p.slot===slot?{...p,foot:self.foot,local:true,firstPerson}:p),performance.now()/1000,dt);
      const others=players.filter(p=>p.slot!==slot).sort((a,b)=>a.slot-b.slot);
      while(peers.length<others.length)peers.push(makePeer(scene));
      peers.forEach((peer,i)=>peer.draw(others[i],dt,camera,!!others[i]&&others[i].slot===self.team.ride));
    }
  };
}
