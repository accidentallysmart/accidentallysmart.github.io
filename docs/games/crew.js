import * as T from './lib/three.module.min.js';
export const preview=!!window.ASS_CONFIG.preview;
export function token(){
  try{return localStorage.getItem('ass_api_token')||'';}catch{return '';}
}
async function send(action,body,keepalive=false){
  const auth=token();
  const headers=body?{'Content-Type':'application/json',Authorization:'Bearer '+auth}:{};
  const response=await fetch(window.ASS_CONFIG.apiBase+'/api/twisters/'+action,{
    method:body?'POST':'GET',body:body&&JSON.stringify(body),headers,cache:'no-store',keepalive,
    signal:AbortSignal.timeout(7000)
  });
  const data=await response.json();
  if(!response.ok)throw Object.assign(Error(data.error),{status:response.status});
  return data;
}
export const occupancy=()=>send('status');

function makePeer(scene,source){
  const truck=source.clone();
  // Only clone materials that vary from one truck to the next.
  const paint=[];
  truck.traverse(part=>{
    if(part.userData.truckPaint){
      part.material=part.material.clone();paint.push(part);
    }
    if(part.isSpotLight)part.visible=false;
  });
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=96;
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
  const label=new T.Sprite(new T.SpriteMaterial({map:texture,depthTest:false,depthWrite:false}));
  label.renderOrder=10;
  const probe=new T.Mesh(new T.CylinderGeometry(.25,.84,1.33,8),new T.MeshLambertMaterial({color:0xfc9343}));
  scene.add(truck,label,probe);
  let previous;
  return {draw(p,dt,camera){
    if(!p){truck.visible=label.visible=probe.visible=false;return;}
    if(previous!==p.slot+p.name){
      const ctx=canvas.getContext('2d');ctx.clearRect(0,0,512,96);
      ctx.fillStyle='#0b1b29de';ctx.fillRect(0,0,512,96);
      ctx.fillStyle='#aaffde';ctx.textAlign='center';ctx.font='bold 42px system-ui';
      ctx.fillText((p.slot+1)+'  '+p.name,256,62,480);
      texture.needsUpdate=true;previous=p.slot+p.name;
    }
    for(const piece of paint)piece.material.color.setHex([0xdc782c,0x119a94,0xe3d7a1][p.truck]);
    const mix=truck.visible?1-Math.exp(-dt*11):1;
    const lead=Math.min(.32,(performance.now()-p.received)/1000)*p.speed;
    truck.position.lerp(new T.Vector3(p.x+Math.sin(p.yaw)*lead,p.altitude,p.z-Math.cos(p.yaw)*lead),mix);
    const a=-p.yaw-truck.rotation.y;
    truck.rotation.y+=Math.atan2(Math.sin(a),Math.cos(a))*mix;
    truck.visible=true;
    const dist=truck.position.distanceTo(camera.position);
    label.visible=dist<600;
    label.position.copy(truck.position);label.position.y+=3.9+dist*.027;
    const size=Math.max(3,dist*.18);label.scale.set(size,size*.1875,1);
    probe.visible=!!p.probe;
    if(p.probe)probe.position.set(p.probe.x,.72,p.probe.z);
  }};
}
export function crew(scene,truck,sample,onLost){
  let lease,slot,serverOffset=0,players=[],timer,revision=0;
  const peers=[];
  function receive(msg,start){
    serverOffset=msg.time-(performance.now()+start)/2;
    slot=msg.slot;
    players=msg.players.map(p=>({...p,received:performance.now()}));
  }
  function leave(){
    revision++;clearTimeout(timer);
    if(lease)send('leave',{lease},true).catch(()=>{});
    lease=null;players=[];slot=undefined;
    peers.forEach(p=>p.draw(null));
  }
  async function sync(version,failures=0){
    if(version!==revision)return;
    const start=performance.now();
    try{
      const result=await send('sync',{lease,...sample()});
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
    async join(){
      const v=++revision;
      if(preview){slot=0;serverOffset=Date.now()-performance.now();players=[{slot,name:'You'}];return {x:2.5,z:-18,yaw:0};}
      const start=performance.now(),result=await send('join',{});
      if(v!==revision){send('leave',{lease:result.lease},true).catch(()=>{});return null;}
      receive(result,start);lease=result.lease;
      timer=setTimeout(()=>sync(v),170);
      return players.find(p=>p.slot===slot);
    },
    now:()=> (performance.now()+serverOffset)/1000,
    leave,get slot(){return slot;},get players(){return players;},
    draw(dt,camera){
      const others=players.filter(p=>p.slot!==slot).sort((a,b)=>a.slot-b.slot);
      while(peers.length<others.length)peers.push(makePeer(scene,truck));
      peers.forEach((peer,i)=>peer.draw(others[i],dt,camera));
    }
  };
}
