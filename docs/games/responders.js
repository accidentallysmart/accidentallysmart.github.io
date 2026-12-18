import * as T from './lib/three.module.min.js';
import {heightAt} from './elevation.js';

// Park on a shoulder or the outer lane of an existing road. A cordon
// closes one lane visually, leaving a way through around the cones.
export function responders(scene,land){
  const one=new T.BoxGeometry(),local=new T.Object3D(),color=new T.Color();
  const solid=new T.InstancedMesh(one,new T.MeshLambertMaterial(),600);
  const lit=new T.InstancedMesh(one,new T.MeshBasicMaterial(),92);
  for(const batch of [solid,lit]){
    batch.count=0;batch.frustumCulled=false;batch.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(batch);
  }
  let originX=0,originZ=0,base=0,side=1,changed='',last=-1;
  function part(x,y,z,w,h,d,c,light=false){
    const batch=light?lit:solid;
    const i=batch.count++;
    local.position.set(originX+side*x,base+y,originZ+side*z);
    local.scale.set(w,h,d);local.updateMatrix();
    batch.setMatrixAt(i,local.matrix);batch.setColorAt(i,color.setHex(c));
  }
  function park(q,flash){
    const medical=q.kind==='Ambulance',patrol=q.kind==='Patrol';
    const stripe=patrol?0x182d4c:medical?0xe03632:0xe89818;
    originX=q.x;originZ=q.z;side=q.side;base=heightAt(q.x,q.z)+.08;
    part(0,.83,0,2,.78,4.6,0xe8edee);
    part(0,.55,0,2.05,.2,4.82,0x243542);
    part(0,1.52,-.45,1.89,.68,1.93,0x203343);
    part(0,1.88,-.45,1.97,.13,2.04,0xf5f7fa);
    part(0,1.59,1.3,2.03,medical?2.42:patrol?.4:1.15,1.85,medical?0xfdfdf8:stripe);
    part(0,1.03,0,2.035,.22,4.62,stripe);
    if(medical){
      part(0,2.18,2.24,.19,.79,.035,stripe);part(0,2.18,2.24,.79,.19,.035,stripe);
    }else if(!patrol){
      for(const x of [-.78,.78])part(x,2.13,1.35,.1,.52,1.73,0x38434b);
      part(0,2.43,.47,1.74,.12,.13,0x566876);
    }
    for(const d of [-1,1]){
      for(const z of [-1.46,1.46]){
        part(d*.93,.46,z,.34,.86,.86,0x121922);part(d*1.11,.46,z,.04,.39,.39,0x758490);
      }
      part(d*.71,.87,-2.32,.43,.19,.09,0xffe0ad,true);
      part(d*.8,.92,2.32,.23,.26,.1,0xff3e22,true);
      part(.44*d,medical?2.9:2.05,medical?1:-.55,.72,.17,.28,flash===(d>0)?(patrol&&d>0?0x2a82ff:patrol||medical?0xff3534:0xffae13):0x222d37,true);
    }
    for(let j=0;j<4;j++){
      const x=-j*.8,z=4+1.9*j;
      part(x,.06,z,.5,.11,.5,0x27252a);part(x,.29,z,.29,.47,.29,0xff630b);
      part(x,.43,z,.3,.1,.3,0xfef3ce,true);part(x,.61,z,.16,.24,.16,0xff6009);
    }
    part(-2.15,.91,11,3,.48,.16,0xfceede);
    for(let i=0;i<5;i++)part(-3.44+i*.63,.91,11,.31,.49,.18,0xf75919);
    for(const x of [-3,-1.25])part(x,.43,11,.14,.86,.15,0x333b41);
  }
  land.closures=[];
  return function draw(p,time){
    const tick=Math.floor(time*4);
    if(tick===last)return;
    last=tick;
    const key=land.damage.revision+'/'+Math.floor(time/6);
    if(changed!==key){
      const entries=[];
      for(const t of land.towns){
        const jobs=[...land.damage.jobs.values()].filter(j=>j.town===t.name);
        const outage=land.outages.has(t.name);
        if(!jobs.length&&!outage)continue;
        const side=t.x>0?1:-1;
        entries.push({x:t.x+side*4.35,z:t.z-side*98,side,kind:outage?'Utility':jobs.some(j=>j.building)?'Ambulance':'Patrol'});
      }
      for(const q of land.pools)if(q.depth>.63)entries.push({x:q.x+4.1,z:q.z+24,side:1,kind:'Patrol'});
      land.closures=entries;changed=key;
    }
    solid.count=lit.count=0;
    const near=land.closures.filter(q=>Math.hypot(q.x-p.x,q.z-p.z)<480).slice(0,7);
    for(const q of near)park(q,tick%2===0);
    for(const mesh of [lit,solid])if(mesh.count){mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true;}
  };
}
