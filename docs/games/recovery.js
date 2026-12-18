import * as T from './lib/three.module.min.js';
import {siteLife} from './site-life.js';
import {heightAt} from './elevation.js';

// Each lot advances only outside the viewing frustum. Leave room for the
// scaffolding and the truck so a restored wall never appears around it.
export function workSites(scene,damage,blocked=()=>false){
  const frustum=new T.Frustum(),matrix=new T.Matrix4(),bounds=new T.Box3();
  const item=new T.Object3D(),color=new T.Color();
  let viewer,driver,peers=[],visible=false;
  function watch(camera,player,others,covered){
    driver=player;peers=others;viewer=camera.position;
    visible=!covered;
    if(visible){
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    }
  }
  function watching(job){
    const {x,z,height}=job,w=job.w|| (job.building?9:2),d=job.d|| (job.building?10:2);
    const inside=p=>p&&Math.abs(x-p.x)<w+3&&Math.abs(z-p.z)<d+3&&p.altitude<height+3;
    if(inside(driver)||peers.some(inside))return true;
    if(!visible||Math.hypot(x-viewer.x,z-viewer.z)>380)return false;
    const y=heightAt(x,z);
    bounds.min.set(x-w-4,y-1,z-d-4);
    bounds.max.set(x+w+4,y+height+4,z+d+4);
    return frustum.intersectsBox(bounds);
  }

  // Two shared draw calls for all nearby work crews, tools and framing.
  // Allocate in chunks only when there are active sites.
  const lit=new T.MeshLambertMaterial();
  const geometries=[new T.BoxGeometry(),new T.CylinderGeometry(.5,.5,1,9)];
  const batches=[[],[]];
  const counts=[0,0],capacity=2048;
  // Cache local rest poses. Animate only arms, hammers and heads near the
  // camera. Building progress stays frozen while a player watches a lot.
  const motion=[],rotation=new T.Matrix4(),rest=new T.Matrix4();
  let pivot,lastTick=-1,placed=false;
  const transform=new T.Matrix4(),base=[0,0];
  const mobile=siteLife(part,(x,y,z,a)=>{
    placed=x!=null;
    if(placed){transform.makeRotationY(a);transform.setPosition(x,y,z);}
  },blocked);
  function animate(time,x,z){
    const tick=Math.floor(time*24);
    if(lastTick===tick)return;
    lastTick=tick;
    const dirty=new Set();
    for(const p of motion){
      if((p.x-x)**2+(p.z-z)**2>110**2)continue;
      const phase=time*(3.6+(p.seed%6)*.34)+p.seed*2.72;
      const stroke=Math.sin(phase+.38*Math.sin(phase));
      const angle=p.sign*(p.head?.078*stroke:.96*stroke-.18);
      rotation.makeRotationZ(angle);
      rotation.setPosition(p.x,p.y,p.z);
      rest.multiplyMatrices(rotation,p.local);
      p.mesh.setMatrixAt(p.i,rest);dirty.add(p.mesh);
    }
    for(const mesh of dirty)mesh.instanceMatrix.needsUpdate=true;
    counts[0]=base[0];counts[1]=base[1];
    mobile.draw(time);
    batches.forEach((chunks,type)=>chunks.forEach((mesh,i)=>{
      const end=Math.max(0,Math.min(capacity,counts[type]-i*capacity));
      if(mesh.count===end&&version===drawn&&base[type]>=(i+1)*capacity)return;
      mesh.count=end;mesh.visible=end>0;
      if(end){mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true;}
    }));
    drawn=version;
  }
  function part(x,y,z,w,h,d,c,rz=0,round=0){
    const n=counts[round]++,chunk=Math.floor(n/capacity),i=n%capacity;
    let mesh=batches[round][chunk];
    if(!mesh){
      mesh=new T.InstancedMesh(geometries[round],lit,capacity);
      mesh.frustumCulled=false;scene.add(mesh);batches[round].push(mesh);
    }
    item.position.set(x,y,z);item.scale.set(w,h,d);item.rotation.set(0,0,rz);
    item.updateMatrix();if(placed)item.matrix.premultiply(transform);mesh.setMatrixAt(i,item.matrix);mesh.setColorAt(i,color.setHex(c));
    if(pivot){
      const local=item.matrix.clone();local.setPosition(x-pivot.x,y-pivot.y,z-pivot.z);
      motion.push({...pivot,mesh,i,local});
    }
  }
  function worker(x,y,z,pose){
    const coat=pose%2?0xff8126:0xc2da39,boots=0x222731,skin=pose%3?0xc28c66:0x895b44;
    const s=pose%2?1:-1;
    const wrist={x:x+s*.245,y:y+1.23,z,sign:s,seed:pose};
    for(const side of [-1,1]){
      part(x+side*.12,y+.11,z,.21,.2,.33,boots);
      part(x+side*.12,y+.49,z,.18,.65,.22,0x304358);
      const raised=side===s;pivot=raised?wrist:null;
      part(x+side*(raised?.375:.31),y+(raised?1.36:1.04),z,.139,.55,.18,0x324356,raised?-s*.94:side*.18);
      part(x+side*(raised?.589:.36),y+(raised?1.52:.77),z,.14,.16,.17,0xe3bc73);
      pivot=null;
    }
    part(x,y+1.07,z,.48,.62,.32,coat);
    part(x,y+.98,z,.49,.077,.34,0xdde6d8);
    for(const a of [-.122,.122])part(x+a,y+1.22,z,.056,.29,.334,0xf3ebc4);
    pivot={x,y:y+1.4,z,sign:s,seed:pose,head:true};
    part(x,y+1.55,z,.325,.34,.317,skin,0,1);
    part(x,y+1.61,z,.346,.069,.346,boots,0,1);
    part(x,y+1.733,z,.46,.054,.46,0xffa427,0,1);
    part(x,y+1.81,z,.367,.15,.367,0xffce46,0,1);
    pivot=wrist;
    part(x+s*.59,y+1.62,z,.047,.52,.055,0x855237);
    part(x+s*.59,y+1.91,z,.24,.12,.117,0x627683);
    pivot=null;
  }
  function build(job){
    const {x,z,stage,id}=job;
    const y=heightAt(x,z),w=Math.max(2,(job.w||7)-1.15),d=Math.max(2,(job.d||8)-1.1);
    const timber=0xcb955b,steel=0x9aa6b2;
    const walls=job.objects.some(o=>o.kind==='wall');
    const h=job.wallHeight||Math.max(2.6,job.height-1.6);
    const side=id%2?1:-1,near=z+side*(job.building?d+1.4:1.9);
    if(job.active){
      const front=near+side*1.12;
      worker(x+(stage-2)*.78,heightAt(x,front),front,stage+id);
    }
    if(!job.building)return;
    if(job.active)mobile.add(job,w,near,job.wallHeight||job.height);
    // Cones, a sawhorse and stacked planks stay inside the lot.
    for(const a of [-1,1]){
      const cx=x+a*(w-.42);
      part(cx,y+.055,near,.54,.11,.54,0x28333a);
      for(let j=0;j<4;j++)part(cx,y+.18+.15*j,near,.36-.07*j,.159,.36-.07*j,j===2?0xfff5da:0xff6626,0,1);
    }
    for(let j=0;j<4;j++)part(x-w*.54,y+.09+j*.16,near+.67,w*.66,.145,.55,timber);
    if(stage===1){
      part(x+w*.5,y+.46,near,2.32,.84,1.28,0x307c9a);
      part(x+w*.5,y+.93,near,2.4,.1,1.31,0x66b3c4);
      return;
    }
    const floor=walls?y:y+h;
    const top=walls?y+h*Math.min(1,(stage-1)/2):floor+1;
    const height=top-floor;
    for(const s of [-1,1]){
      for(let k=-3;k<=3;k++){
        part(x+k*w/3,floor+height/2,z+s*d,.18,height,.2,timber);
        if(Math.abs(k)!==3)part(x+s*w,floor+height/2,z+k*d/3,.19,height,.19,timber);
      }
      part(x,top,z+s*d,2*w+.3,.21,.24,timber);
      part(x+s*w,top,z,.24,.21,2*d,timber);
      // Scaffold on the street side.
      part(x+s*(w-.25),y+(top-y)/2,near,.11,top-y+2.4,.11,steel);
      part(x,top+.6+s*.49,near,2*w,.082,.082,steel);
    }
    part(x,top-.13,near,2*w,.22,1.12,0x986345);
    if(job.active)worker(x+(stage===3?-.33:.29)*w,top,near,stage+id+1);
    if(stage>=3){
      if(walls)part(x,y+h*.46,z,2*w-.18,h*.92,2*d-.18,0xba946e);
      for(let j=-3;j<=3;j++)for(const s of [-1,1])
        part(x+s*w*.5,top+w*.14,z+d*j/3,w*1.06,.2,.19,timber,-s*.27);
    }
    if(stage===4){
      for(const s of [-1,1]){
        part(x+s*w*.5,top+w*.14+.14,z,w*1.07,.21,d*2+.45,s>0?0x47647e:0x3c4a53,-s*.27);
        if(walls)for(let j=-2;j<=2;j++)part(x+j*w*.35,y+2,z+s*d,1.45,1.5,.24,0x354658);
      }
    }
  }
  let version=-1,drawn=-2,lastX=Infinity,lastZ=Infinity;
  function draw(x,z,time=0){
    if(version===damage.revision&&Math.abs(x-lastX)<15&&Math.abs(z-lastZ)<15)return animate(time,x,z);
    motion.length=0;lastTick=-1;drawn=-2;mobile.reset();
    version=damage.revision;lastX=x;lastZ=z;counts.fill(0);
    for(const j of damage.jobs.values()){
      if(!j.stage||Math.hypot(j.x-x,j.z-z)>380)continue;
      if(j.building||j.id%6===0)build(j);
    }
    base[0]=counts[0];base[1]=counts[1];mobile.plan(x,z);
    animate(time,x,z);
  }
  return {watch,watching,draw};
}
