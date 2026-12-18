import * as T from './lib/three.module.min.js';
import {heightAt} from './elevation.js';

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
  async function refresh(){
    try{
      const look=await send('avatar',{});
      label.textContent=(look.name||'Chaser')+(look.model?' · Custom rig':'');
      if(look.file){
        const details=document.createElement('details'),summary=document.createElement('summary'),code=document.createElement('code');
        summary.textContent='Model filename';code.textContent=look.file;
        details.append(summary,code);label.append(details);
      }
      if(look.look||look.portrait){
        const img=new Image();img.src=look.look||look.portrait;img.alt='Current avatar';img.height=50;
        label.prepend(img);
      }
    }catch(e){
      if(e.status===401&&rbToken()){forgetRoblox();refreshMenu('Roblox sign-in expired.');}
      else label.textContent='Avatar unavailable';
    }
  }
  if(rbToken()){
    button('Refresh outfit',refresh);
  }else if(token){button('Refresh model',refresh);}
  if(rbToken()){
    button('Disconnect',async()=>{await send('roblox/logout',{}).catch(()=>{});forgetRoblox();refreshMenu();});
  }
  refresh();
}

// Six rigid limbs share the same pose controller, including the fallback suit.
function character(model,suit){
  const actor=new T.Group(),limbs=[];
  const joints=model?.joints||[[0,.52],[0,.78],[-.16,.73],[.16,.73],[-.088,.52],[.088,.52]];
  const colors=[suit??0x2385ad,0xb87b52,suit??0x2385ad,suit??0x2385ad,0x263448,0x263448];
  for(const [i,[x,y]] of joints.entries()){
    const limb=new T.Group();actor.add(limb);limbs.push(limb);limb.position.set(x,y,0);
    if(model){
      const pos=[],rgb=[],tint=new T.Color();
      for(const index of model.groups[i]){
        const [a,b,c,r,g,k]=model.v[index];
        pos.push(a/10000-x,b/10000-y,c/10000);
        tint.setHex(Math.min(r,g,k)<0?colors[i]:(r<<16)+(g<<8)+k);rgb.push(tint.r,tint.g,tint.b);
      }
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));geo.computeVertexNormals();
      limb.add(new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})));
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
  return {actor,pose(p,t){
    const swing=Math.sin(t*9)*Math.min(.63,p.speed*.19);
    actor.position.set(p.x,heightAt(p.x,p.z)+Math.abs(swing)*.08,p.z);
    actor.rotation.y=Math.PI-p.yaw;
    limbs[1].rotation.y=Math.sin(t*1.7)*.12;
    for(const side of [-1,1]){
      const arm=limbs[side<0?2:3];
      arm.rotation.z=-side*(model?.spread||0)*1.42;
      arm.rotation.x=side*swing-.12+(p.busy?.93:0);
      limbs[side<0?4:5].rotation.x=-side*swing;
    }
  }};
}
export function walkers(scene,request){
  const list=new Map(),models=new Map();
  function remove(k,item){
    item.actor.traverse(m=>{m.geometry?.dispose();m.material?.dispose();});scene.remove(item.actor);list.delete(k);
  }
  return (people,t)=>{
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
        item={...character(model,p.suit),key};list.set(k,item);scene.add(item.actor);
      }
      item.pose(p.foot,t);
    }
  };
}
