import * as T from './lib/three.module.min.js';
import {heightAt,grade} from './elevation.js';
import {paved} from './county.js';
import {kitPart} from './field-kit.js';
import {proportions} from './tailor.js';
import {poseWalker} from './on-foot.js';

const key='twisters.roblox',secret='twisters.login';
const $=id=>document.getElementById(id);
const base64=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('/','_').replaceAll('+','-').replaceAll('=','');
export function rbToken(){try{return localStorage.getItem(key)||'';}catch{return '';}}
export function forgetRoblox(){localStorage.removeItem(key);}
export async function account(send){
  const ticket=new URL(location.href).searchParams.get('twTicket');
  if(!ticket)return;
  const proof=sessionStorage.getItem(secret);
  sessionStorage.removeItem(secret);
  const u=new URL(location.href);u.searchParams.delete('twTicket');history.replaceState(history.state,'',u);
  if(!proof||ticket==='failed')throw Error('Roblox connection cancelled or unavailable.');
  const reply=await send('roblox/exchange',{ticket,proof});
  localStorage.setItem(key,reply.key);
}
export function identityBar(send,enabled,token,refreshMenu){
  const el=$('chase-account');el.replaceChildren();
  const label=document.createElement('span');el.append(label);
  function button(text,act){
    const b=document.createElement('button');b.textContent=text;b.onclick=act;el.append(b);
  }
  if(!rbToken()&&enabled)button('Use Roblox',async()=>{
    const proof=base64(crypto.getRandomValues(new Uint8Array(32)));
    sessionStorage.setItem(secret,proof);
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(proof));
    location.assign(window.ASS_CONFIG.apiBase+'/auth/roblox/login?challenge='+base64(digest));
  });
  if(!token)return;
  let sync3d,refreshLocal,revision=0;
  const detail=document.createElement('span');
  detail.setAttribute('role','status');el.append(detail);
  async function check(id,n=0){
    if(!detail.isConnected||id!==revision||n>19)return;
    try{
      const info=await send('roblox/outfit',{});
      if(id!==revision)return;
      detail.textContent=info.status||'';
      if(info.loading)setTimeout(()=>check(id,n+1),1500);
    }catch{/* Refresh outfit retries. */}
  }
  async function refresh(sync){
    const id=++revision;
    try{
      const look=await send('avatar',typeof sync==='boolean'?{sync}:{});
      if(id!==revision||!detail.isConnected)return;
      detail.textContent=look.status||'';
      if(look.file&&!rbToken()&&!refreshLocal){
        refreshLocal=true;button('Refresh model',refresh);
      }
      if(look.auto){
        if(!sync3d){
          sync3d=document.createElement('button');el.append(sync3d);
        }
        sync3d.textContent=look.sync?'Stop 3D sync':'Sync 3D outfit';
        sync3d.onclick=()=>{
          if(look.sync||confirm('Only sync outfits you have permission to use here. Let Twisters fetch your current 3D preview and share the fitted character with players in this county until you disconnect or turn sync off?'))refresh(!look.sync);
        };
        if(look.sync)setTimeout(()=>check(id),900);
      }
      label.textContent=(look.name||'Chaser')+(look.model?' · Custom rig':'');
      if(look.file){
        const details=document.createElement('details'),summary=document.createElement('summary'),code=document.createElement('code');
        summary.textContent='Model filename';code.textContent=look.file;
        details.append(summary,code);label.append(details);
      }
      if(look.look||look.portrait){
        const img=new Image();img.draggable=false;img.src=look.look||look.portrait;img.alt='Current avatar';img.height=50;
        label.prepend(img);
      }
    }catch(e){
      if(e.status===401&&rbToken()){forgetRoblox();refreshMenu('Roblox sign-in expired.');}
      else label.textContent='Avatar unavailable';
    }
  }
  if(rbToken()){
    button('Refresh outfit',refresh);
  }
  if(rbToken()){
    button('Disconnect',async()=>{await send('roblox/logout',{}).catch(()=>{});forgetRoblox();refreshMenu();});
  }
  refresh();
}

// Six rigid limbs share the same pose controller, including the fallback suit.
export function character(model,suit){
  const actor=new T.Group(),limbs=[],elbows=[];
  const fitted=model?.style?.outer&&model.style.outer!=='gear';
  const maps=(model?.textures||[]).map(png=>{
    const map=new T.TextureLoader().load('data:image/png;base64,'+png);
    map.colorSpace=T.SRGBColorSpace;
    return map;
  });
  const joints=fitted?proportions(model.style):model?.joints||[[0,.52],[0,.78],[-.16,.73],[.16,.73],[-.088,.52],[.088,.52]];
  const colors=[suit??0x2385ad,0xb87b52,suit??0x2385ad,suit??0x2385ad,0x263448,0x263448];
  for(const [i,[x,y]] of joints.entries()){
    const limb=new T.Group();actor.add(limb);limbs.push(limb);limb.position.set(x,y,0);
    if(model?.style){
      kitPart(limb,i,model.style);
      if(fitted&&(i===2||i===3)){
        const elbow=new T.Group();elbow.position.y=-.14;
        limb.add(elbow);elbows.push(elbow);kitPart(elbow,i,model.style,true);
      }
    }
    else if(model){
      const parts=new Map(),tint=new T.Color(),indices=model.groups[i];
      for(let j=0;j<indices.length;j++){
        const u=model.uv?.[i],base=Math.floor(j/3)*4;
        const material=u?.[base]??-1;
        if(!parts.has(material))parts.set(material,{pos:[],rgb:[],uv:[]});
        const {pos,rgb,uv}=parts.get(material);
        const [a,b,c,r,g,k]=model.v[indices[j]];
        pos.push(a/10000-x,b/10000-y,c/10000);
        if(material>=0){
          const [s,t]=model.coords[u[base+1+j%3]];uv.push(s/10000,t/10000);
        }else{
          tint.setHex(Math.min(r,g,k)<0?colors[i]:(r<<16)+(g<<8)+k);rgb.push(tint.r,tint.g,tint.b);
        }
      }
      for(const [index,{pos,rgb,uv}] of parts){
        const geo=new T.BufferGeometry();
        geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
        if(index>=0)geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
        else geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
        geo.computeVertexNormals();
        limb.add(new T.Mesh(geo,new T.MeshLambertMaterial({
          map:maps[index]||null,vertexColors:index<0,alphaTest:.42,side:T.DoubleSide
        })));
      }
    }else{
      function box(w,h,d,color,dy,dz=0){
        const m=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshLambertMaterial({color}));
        m.position.set(0,dy,dz);limb.add(m);
      }
      if(i===0){box(.25,.29,.16,colors[i],.114);box(.255,.035,.17,0xebdfc1,.09);}
      if(i===1){box(.162,.185,.17,colors[i],.1);box(.19,.065,.195,0x213047,.187);box(.17,.02,.24,0x14263f,.15,.025);box(.17,.04,.18,0x283446,.103);}
      if(i===2||i===3){box(.082,.33,.1,colors[i],-.126);box(.083,.07,.089,colors[1],-.32);}
      if(i>=4){box(.11,.46,.12,colors[i],-.23);box(.114,.07,.177,0x151b24,-.485,.024);}
    }
  }
  actor.scale.setScalar(1.85);
  if(model?.style)actor.scale.x*=model.style.width;
  return {actor,maps,pose(p,t){
    const swing=Math.sin(t*9)*Math.min(.63,p.speed*.19);
    actor.position.set(p.x,heightAt(p.x,p.z)+(paved(p.x,p.z)?.11:0)+Math.abs(swing)*.08,p.z);
    actor.rotation.y=Math.PI-p.yaw;
    if(fitted)return poseWalker(limbs,joints,elbows,p,t);
    limbs[1].rotation.y=Math.sin(t*1.7)*.12;
    for(const side of [-1,1]){
      const arm=limbs[side<0?2:3];
      arm.rotation.z=-side*(model?.spread||0)*1.42;
      const leg=limbs[side<0?4:5],along=swing*Math.cos(p.step||0);
      arm.rotation.x=side*along-.09+.018*Math.sin(t*1.78)-(p.busy?.93:0);
      leg.rotation.x=-side*along;leg.rotation.z=side*swing*.65*Math.sin(p.step||0);
    }
  }};
}
function footShadow(){
  const shape=new T.CircleGeometry(.65,20);
  shape.rotateX(-Math.PI/2);
  const rgba=new Float32Array(shape.attributes.position.count*4);
  rgba[3]=.64;
  shape.setAttribute('color',new T.BufferAttribute(rgba,4));
  return new T.Mesh(shape,new T.MeshBasicMaterial({transparent:true,depthWrite:false,vertexColors:true}));
}
export function walkers(scene,request){
  const list=new Map(),models=new Map();
  function remove(k,item){
    scene.remove(item.shadow);item.shadow.geometry.dispose();item.shadow.material.dispose();
    item.maps.forEach(map=>map.dispose());item.actor.traverse(m=>{m.geometry?.dispose();m.material?.dispose();});scene.remove(item.actor);list.delete(k);
  }
  return (people,t,dt)=>{
    for(const [k,item] of list)if(!people.some(p=>p.slot===k&&p.foot))remove(k,item);
    for(const p of people){
      if(!p.foot)continue;
      if(p.model&&!models.has(p.model)){
        if(models.size>=8)models.delete(models.keys().next().value);
        models.set(p.model,null);
        request('model',{slot:p.slot,tag:p.model}).then(m=>models.set(p.model,m)).catch(()=>{
          setTimeout(()=>models.delete(p.model),12000);
        });
      }
      const model=models.get(p.model),k=p.slot,key=(model?p.model:'basic')+':'+p.suit;
      let item=list.get(k);
      if(item?.key!==key){
        if(item)remove(k,item);
        item={...character(model,p.suit),key,shadow:footShadow(),position:{...p.foot}};
        list.set(k,item);scene.add(item.actor,item.shadow);
      }
      const f=p.foot,pos=item.position;
      // Only remote walkers need smoothing between room snapshots.
      if(p.local||Math.hypot(f.x-pos.x,f.z-pos.z)>3)Object.assign(pos,f);
      else{
        const mix=1-Math.exp(-dt*13);
        for(const n of ['x','z','speed'])pos[n]+=(f[n]-pos[n])*mix;
        pos.yaw+=Math.atan2(Math.sin(f.yaw-pos.yaw),Math.cos(f.yaw-pos.yaw))*mix;
        pos.busy=f.busy;pos.step=f.step;
      }
      item.actor.visible=!p.firstPerson;
      item.pose(pos,t);
      item.shadow.position.set(pos.x,heightAt(pos.x,pos.z)+(paved(pos.x,pos.z)?.14:.043),pos.z);
      item.shadow.rotation.set(Math.atan(grade(pos.x,pos.z,0,1)),0,Math.atan(grade(pos.x,pos.z,Math.PI/2,1)));
    }
  };
}
