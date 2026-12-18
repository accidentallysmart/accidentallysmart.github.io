import * as T from './lib/three.module.min.js';
import {damageField,fragmentAt} from './damage.js';
import {powerFlashes} from './lightning.js';
import {warned} from './fronts.js';
import {towns,buildTowns,planting,inTown,localRoad} from './towns.js';
import {water,creek,creekWidth} from './region.js';
import {heightAt,grade} from './elevation.js';
import {pasture,highways,meadow} from './landscape.js';
import {ranges} from './ranges.js';
import {workSites} from './recovery.js';
const tau = Math.PI * 2;
const road = n => Math.abs(n - Math.round(n / 440) * 440);
export const paved = (x,z) => Math.min(road(x),road(z)) < 6 || localRoad(x,z);
export function county(scene,backdrop,deck) {
  let seed=3764;
  const random=()=> (seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296;
  const cube=new T.BoxGeometry(), cone=new T.ConeGeometry(1,1,9), sphere=new T.IcosahedronGeometry(1,1), tube=new T.CylinderGeometry(1,1,1,12);
  // Vary the canopy silhouette even when sharing one instanced geometry.
  const vertices=sphere.attributes.position;
  for(let i=0;i<vertices.count;i++){
    const x=vertices.getX(i),y=vertices.getY(i),z=vertices.getZ(i);
    const r=1+.125*Math.cos(x*17+y*9+z*4);
    vertices.setXYZ(i,r*x,r*y,r*z);
  }
  sphere.computeVertexNormals();
  const lit=new T.MeshLambertMaterial(), lamps=new T.MeshBasicMaterial(), batches=new Map();
  const dummy=new T.Object3D();
  const solids=new Map(),farms=[],turbines=[];
  // Index only nearby obstacles for the higher-frequency vehicle simulation.
  const tileId=(i,j)=>i*256+j;
  function solid(o){
    if(o.structure){
      o.structure.w=Math.max(o.structure.w||0,Math.abs(o.x-o.structure.x)+o.w);
      o.structure.d=Math.max(o.structure.d||0,Math.abs(o.z-o.structure.z)+o.d);
    }
    for(let i=Math.floor((o.x-o.w)/48);i<=Math.floor((o.x+o.w)/48);i++)
      for(let j=Math.floor((o.z-o.d)/48);j<=Math.floor((o.z+o.d)/48);j++){
        const key=tileId(i,j);
        if(!solids.has(key))solids.set(key,[]);
        solids.get(key).push(o);
      }
  }
  function blocked(x,z,height){
    const nearby=solids.get(tileId(Math.floor(x/48),Math.floor(z/48)));
    return nearby?.find(o=>height<o.h&&Math.abs(x-o.x)<o.w&&Math.abs(z-o.z)<o.d&&
      (!o.structure?.down||(o.structure.kind==='wall'&&o.structure.repair?.stage>=3)));
  }
  let structure;
  const dirty=new Set();
  const damage=damageField((object,down,stage=0)=>{
    let i=0;
    for(const [batch,index,rest] of object.parts){
      const mesh=batch.mesh;
      if(down){
        // Leave rubble where the building stood, removing trim and glazing.
        rest.decompose(dummy.position,dummy.quaternion,dummy.scale);
        const a=object.id*137+(++i)*41;
        if(i>[19,9,3,1,0][stage]||batch.material!==lit)dummy.scale.setScalar(0);
        else {
          const wall=object.kind==='wall',roof=object.kind==='roof';
          const spread=wall?8:roof?6:2;
          const beam=wall&&i%3===1;
          dummy.position.set(object.x+Math.sin(a)*spread,beam?1.1:.22+(i%6)*.13,object.z+Math.cos(a*3)*spread);
          dummy.position.y+=heightAt(dummy.position.x,dummy.position.z);
          if(beam)dummy.scale.set(.35,2.9,.52);
          else if(wall||roof)dummy.scale.set(2+i%6,.27,1.15+i%4);
          else if(object.kind==='tree')dummy.scale.set(1,.38,object.height*.63);
          else dummy.scale.set(Math.min(6,dummy.scale.x),.34,Math.min(3,dummy.scale.z));
          dummy.rotation.set(Math.cos(a)*.32,a,Math.sin(a)*.48);
        }
        dummy.updateMatrix();mesh.setMatrixAt(index,dummy.matrix);
      }else mesh.setMatrixAt(index,rest);
      dirty.add(mesh);
    }
  },towns);
  const sites=workSites(scene,damage,blocked);
  const begin=(...args)=>structure=damage.expose(...args);
  const end=()=>{structure=null;};
  const fragments=new T.InstancedMesh(cube,lit,400);
  fragments.count=0;fragments.frustumCulled=false;scene.add(fragments);
  const tint=new T.Color(),pos=new T.Vector3();
  const showFaults=powerFlashes(scene);
  function weathering(time,camera,player,others,covered){
    if(camera)sites.watch(camera,player,others,covered);
    if(time===null)damage.reset();else damage.update(time,camera?sites.watching:null);
    for(const mesh of dirty)mesh.instanceMatrix.needsUpdate=true;
    dirty.clear();
    let n=0;
    for(const b of damage.pieces){
      if(!fragmentAt(b,time,pos))continue;
      const spin=b.seed+(time-b.time)*3.9;
      dummy.position.copy(pos);dummy.rotation.set(spin,spin*.76,spin*1.43);
      dummy.position.y+=heightAt(pos.x,pos.z);
      dummy.scale.set(b.length,b.thickness,b.width);dummy.updateMatrix();
      fragments.setMatrixAt(n,dummy.matrix);fragments.setColorAt(n++,tint.setHex(b.color));
    }
    fragments.count=n;fragments.instanceMatrix.needsUpdate=true;
    if(n)fragments.instanceColor.needsUpdate=true;
  }
  let foundation;
  function level(x,z,build){
    foundation=heightAt(x,z);
    build();
    foundation=undefined;
  }
  function shape(geo,x,y,z,w,h,d,c,rz=0,ry=0,material=lit,rx=0) {
    const center=Math.max(w,d)>300?null:towns.find(t=>Math.abs(t.x-x)<207&&Math.abs(t.z-z)<207);
    const detail=center&&Math.max(w,h,d)<5;
    const tile=w>300||d>300?'long':center?center.name+(detail?'-detail':''):Math.floor(x/1100)+':'+Math.floor(z/1100);
    const key=geo.id+'-'+material.id+'-'+tile;
    if(!batches.has(key))batches.set(key,{geo,material,items:[],detail,center});
    dummy.position.set(x,y+(foundation??heightAt(x,z)),z);
    dummy.rotation.set(rx,ry,rz);
    dummy.scale.set(w,h,d);
    dummy.updateMatrix();
    const batch=batches.get(key), rest=dummy.matrix.clone();
    if(structure)structure.parts.push([batch,batch.items.length,rest]);
    batch.items.push([rest,new T.Color(c)]);
  }
  const box=(...a)=>shape(cube,...a);
  // A tiling, hand-seeded field texture keeps long rows visible at oblique angles.
  const tile=document.createElement('canvas');
  tile.width=tile.height=1024;
  const ctx=tile.getContext('2d');
  const colors=['#727249','#687047','#9a834d','#827c50','#617044','#857748','#56623e'];
  for(let i=0;i<4;i++) for(let j=0;j<4;j++){
    ctx.save();ctx.translate(128+256*i,128+256*j);if(random()<.5)ctx.rotate(Math.PI/2);
    ctx.fillStyle=colors[Math.floor(random()*colors.length)];ctx.fillRect(-128,-128,256,256);
    for(let k=-128;k<128;k+=3){ctx.fillStyle='rgba(28,35,16,'+random()*.35+')';ctx.fillRect(k,-128,1.5,256)}
    ctx.strokeStyle='#3b492e';ctx.lineWidth=3;ctx.strokeRect(-128,-128,256,256);ctx.restore();
  }
  for(let n=0;n<170000;n++){
    ctx.fillStyle=random()<.5?'#281b1012':'#ede69612';ctx.fillRect(random()*1024,random()*1024,2,2);
  }
  const map=new T.CanvasTexture(tile);map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(9,9);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  // Fine soil detail and patchy wet grass remain visible close to the camera.
  const grain=document.createElement('canvas');grain.width=grain.height=256;
  const gc=grain.getContext('2d');gc.fillStyle='#c9cead';gc.fillRect(0,0,256,256);
  for(let k=0;k<23000;k++){
    gc.fillStyle=k%3?'#4e5d3f55':'#faffcd99';
    gc.fillRect(random()*256,random()*256,1,random()*7);
  }
  const detail=new T.CanvasTexture(grain);detail.wrapS=detail.wrapT=T.RepeatWrapping;detail.repeat.set(420,420);detail.anisotropy=4;
  const frost={value:0};
  const terrain=new T.MeshPhongMaterial({map,bumpMap:detail,bumpScale:.045,specular:0x161710,shininess:5});
  terrain.onBeforeCompile=shader=>{
    shader.uniforms.frost=frost;
    shader.uniforms.deck={value:deck};
    shader.fragmentShader='uniform float frost; uniform sampler2D deck;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec3 straw=texture2D(bumpMap,vBumpMapUv).rgb;
      vec2 rows=vBumpMapUv*18.;
      float lane=mix(rows.x,rows.y,step(.5,fract(dot(floor(vMapUv*4.),vec2(.67,.4)))));
      float tracks=sin(lane*6.28+straw.r*.3)*.075*(1.-smoothstep(.08,.45,fwidth(lane)));
      float bands=sin(lane*1.57)*.065*(1.-smoothstep(.3,1.6,fwidth(lane)));
      diffuseColor.rgb*=.39+straw*.91+tracks+bands;
      vec2 ground=(vMapUv/9.-.5)*vec2(7920.,-7920.);
      float cover=texture2D(deck,.5+ground/12400.).r;
      diffuseColor.rgb*=mix(1.19,.74,smoothstep(.23,.94,cover));
      float powder=smoothstep(.25,.94,straw.r+.5*frost+tracks);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.69,.79,.87),powder*frost);
    `);
  };
  pasture(scene,terrain);
  const asphalt=document.createElement('canvas');asphalt.width=512;asphalt.height=512;
  const paint=asphalt.getContext('2d');
  paint.fillStyle='#43474a';paint.fillRect(0,0,512,512);
  for(let k=0;k<34000;k++){
    paint.fillStyle=random()>.5?'#e0e0ea0c':'#10142222';paint.fillRect(random()*512,random()*512,2,3);
  }
  // Wheel paths, seam repairs and tar cracks in the highway surface.
  for(const x of [82,189,323,430]){
    const groove=paint.createLinearGradient(x-37,0,x+37,0);
    groove.addColorStop(0,'#11192300');groove.addColorStop(.5,'#1119234c');groove.addColorStop(1,'#11192300');
    paint.fillStyle=groove;paint.fillRect(x-37,0,74,512);
  }
  paint.lineWidth=1.35;paint.strokeStyle='#181d27a6';
  for(let i=0;i<10;i++){
    let x=random()*512,y=random()*380;
    paint.beginPath();paint.moveTo(x,y);
    for(let j=0;j<11;j++){x+=random()*13-6;y+=random()*11;paint.lineTo(x,y);}
    paint.stroke();
  }
  for(const x of [23,482]){paint.fillStyle='#e3dec8';paint.fillRect(x,0,7,512);}
  for(const x of [247,260]){paint.fillStyle='#edbb60';paint.fillRect(x,0,5,512);}
  const roadMap=new T.CanvasTexture(asphalt);roadMap.wrapT=T.RepeatWrapping;
  roadMap.repeat.y=40;roadMap.colorSpace=T.SRGBColorSpace;roadMap.anisotropy=8;
  const wet=asphalt.cloneNode();
  const wc=wet.getContext('2d');wc.fillStyle='#222';wc.fillRect(0,0,512,512);
  for(let i=0;i<270;i++){
    const x=random()*512,y=random()*512;
    wc.fillStyle='rgba(230,230,230,'+random()*.42+')';wc.beginPath();
    wc.ellipse(x,y,random()*50,random()*24,.13,0,tau);wc.fill();
  }
  const slick=new T.CanvasTexture(wet);slick.wrapT=T.RepeatWrapping;slick.repeat.y=40;
  const street=highways(scene,new T.MeshPhongMaterial({map:roadMap,specularMap:slick,specular:0xa4b8d0,shininess:9}));
  for(let i=-7;i<=7;i++){
    const x=i*440-9;
    for(let z=-3366;z<=3366;z+=44){
      if(inTown(x+9,z,195))continue;
      const pole=begin(x,z,'utility',9.4,0x463f35,112);
      box(x,4.7,z,.24,9.4,.24,0x463f35);
      solid({x,z,w:1.25,d:1.25,h:9.4,structure:pole});
      box(x,8.65,z,3,.14,.16,0x463f35);
      if(z<3366&&!inTown(x+9,z+44,195)){
        const a=heightAt(x,z),b=heightAt(x,z+44);
        const y=8.85+(a+b)*.5-heightAt(x,z+22);
        for(const dx of [-1.25,1.25])box(x+dx,y,z+22,.041,.041,Math.hypot(44,b-a),0x292b2a,0,0,lit,Math.atan2(a-b,44));
      }
      end();
    }
  }
  // Keep verge posts clear of intersections and the shoulder.
  for(let n=-7;n<=7;n++)for(let i=-307;i<308;i++){
    const z=i*11+7;
    if(road(z)<12||inTown(n*440,z,195))continue;
    for(const side of [-1,1]){
      const x=n*440+side*7.4;
      if(i%4===0){
        box(x,.58,z,.12,1.16,.12,0xcec7ad);
        box(x,1.01,z,.138,.17,.15,0xffca68,0,0,lamps);
      }
    }
  }
  // Soft contact shadows and pools of reflected light share one plane per
  // batch. They disappear along with their supporting tree, wall or lamp.
  const falloff=document.createElement('canvas');falloff.width=falloff.height=128;
  const fade=falloff.getContext('2d'),gradient=fade.createRadialGradient(64,64,0,64,64,64);
  gradient.addColorStop(0,'#ffffffff');gradient.addColorStop(.54,'#ffffff8a');gradient.addColorStop(1,'#ffffff00');
  fade.fillStyle=gradient;fade.fillRect(0,0,128,128);
  const tex=new T.CanvasTexture(falloff);
  const shade=new T.MeshBasicMaterial({map:tex,transparent:true,opacity:.61,depthWrite:false});
  const light=new T.MeshBasicMaterial({map:tex,transparent:true,opacity:.18,depthWrite:false,blending:T.AdditiveBlending});
  const pool=new T.PlaneGeometry().rotateX(-Math.PI*.5);
  const shadow=(x,y,z,w,d)=>shape(pool,x,y,z,w,1,d,0x0b1217,grade(x,z,Math.PI/2,w*.4),0,shade,grade(x,z,0,d*.4));
  const glow=(x,y,z,w,d)=>shape(pool,x,y,z,w,1,d,0xffc377,grade(x,z,Math.PI/2,w*.4),0,light,grade(x,z,0,d*.4));
  const beacons=[];
  const lighting=(night,cells,time,wx,day,flash,viewer)=>{
    lightRidges(day,flash);
    sway(viewer,time);
    current.value=time;
    // Ease the patchy frost in and out at the edges of a snow shower.
    frost.value=wx.kind==='snow'?Math.min(1,(35-wx.temp)/6)*Math.min(1,wx.rain*2.1):0;
    street.material.shininess=9+32*wx.rain;
    cityLights(night);
    light.opacity=.04+night*.86;shade.opacity=.56-night*.26;
    for(const {town,beacon} of beacons){
      beacon.visible=warned(town,cells)&&time%1<.56;
    }
  };
  const tools={box,shape,begin,end,lamps,lit,solid,random,tube,cone,shadow,glow,level};
  const plant=planting(tools);
  const cityLights=buildTowns(tools,plant,farms);
  // Shoal Creek crosses the north-south roads beneath low guardrails.
  const river=new T.BufferGeometry(),banks=[],faces=[],uv=[];
  for(let i=0;i<=880;i++){
    const x=i*8-3520,z=creek(x),w=creekWidth(x);
    banks.push(x,.054,z-w,x,.054,z+w);
    uv.push(x,0,x,1);
    const n=i*2;
    if(i)faces.push(n-2,n-1,n,n,n-1,n+1);
  }
  river.setAttribute('position',new T.Float32BufferAttribute(banks,3));
  river.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  river.setIndex(faces);river.computeVertexNormals();
  const current={value:0};
  const shallows=new T.MeshPhongMaterial({color:0x285676,specular:0x9ac4ff,shininess:28,bumpMap:detail,bumpScale:.035});
  shallows.onBeforeCompile=shader=>{
    shader.uniforms.current=current;
    shader.fragmentShader='uniform float current;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      vec2 flow=vec2(vUv.x-current*.92,vUv.y*34.);
      float chop=texture2D(bumpMap,flow*vec2(.034,.28)).r;
      float bank=smoothstep(.33,.51,abs(vUv.y-.5)+chop*.05);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.12,.218,.181),bank)*(.65+chop*.64);
    `).replace('#include <normal_fragment_maps>',`
      vec2 ripple=texture2D(bumpMap,flow*.028).rg-.55;
      normal=normalize(normal+.12*ripple.x*vec3(.34,1.,.3));
    `);
  };
  shallows.defines={USE_UV:''};
  scene.add(new T.Mesh(river,shallows));
  for(let i=-7;i<=7;i++){
    const x=i*440,z=creek(x),w=creekWidth(x)+10;
    for(const side of [-1,1]){
      const sx=x+6.15*side;
      box(sx,.81,z,.27,.34,2*w,0xafb9be);
      for(let d=-w;d<w;d+=6)box(sx,.39,z+d,.24,.78,.28,0x626869);
      solid({x:sx,z,w:.74,d:w,h:1});
    }
  }
  for(let n=0;n<630;n++){
    const x=random()*6860-3430,z=creek(x)+(n%2?1:-1)*(creekWidth(x)+3+random()*34);
    if(road(x)>14&&road(z)>14&&!inTown(x,z,180)&&!water(x,z,2))plant(x,z,4+random()*8);
  }
  function streetlamp(x,z,dir,horizontal=false){
    const support=begin(x,z,'pole',7,0x374354,104);
    box(x,3.67,z,.17,7.34,.17,0x414754);
    solid({x,z,w:1.2,d:1.2,h:7.35,structure:support});
    const dx=horizontal?0:dir,dz=horizontal?dir:0;
    box(x+dx*1.16,7.33,z+dz*1.16,horizontal?.21:2.5,.18,horizontal?2.5:.21,0x5a6772);
    box(x+dx*2.41,7.2,z+dz*2.41,horizontal?.48:1.25,.16,horizontal?1.25:.48,0xffda86,0,0,lamps);
    glow(x+dx*4.3,.146,z+dz*4.3,horizontal?22:15,horizontal?15:22);
    end();
  }
  for(const town of towns)for(const side of [-1,1]){
    for(let i=0;i<10;i++){
      const dir=i%2?1:-1,z=town.z+side*(128+i*32);
      const x=town.x+side*(128+i*32);
      const crossing=town.city&&[205,300].some(lane=>Math.abs(Math.abs(z-town.z)-lane)<14);
      if(road(z)>11&&!crossing){
        streetlamp(town.x-dir*7.8,z,dir);
        streetlamp(x,town.z-dir*7.8,dir,true);
      }
    }
    for(const lane of town.city?[108,205,300]:[108]){
      for(let dz=-lane+20;dz<lane;dz+=37){
        if(Math.abs(dz)<12||Math.abs(Math.abs(dz)-205)<10)continue;
        streetlamp(town.x+side*(lane+7.7),town.z+dz,-side);
      }
    }
  }
  // Stacked omnidirectional warning horns along Main Street.
  const warningLight=new T.MeshBasicMaterial({color:0xff4728});
  for(const town of towns){
    const x=town.x+9.3,z=town.z-48;
    shape(tube,x,5.53,z,.17,11.06,.17,0x7a7361);
    box(x,2.4,z,.55,1,.55,0x848886);
    for(let i=0;i<5;i++){
      shape(tube,x,10.4+i*.34,z,.79,.14,.79,0xefab26);
      shape(tube,x,10.56+i*.34,z,.45,.18,.45,0x4e463a);
    }
    shape(tube,x,12.03,z,.86,.17,.86,0xe6a52c);
    const beacon=new T.Mesh(sphere,warningLight);
    beacon.scale.setScalar(.23);beacon.position.set(x,12.28+heightAt(x,z),z);scene.add(beacon);
    beacons.push({town,beacon});
    solid({x,z,w:1.23,d:1.23,h:11.9});
  }
  for(let i=-8;i<8;i++)for(let j=-8;j<8;j++){
    for(let n=0;n<36;n++){
      const x=i*440+15+random()*410,z=j*440+18+random()*395;
      if(inTown(x,z,193)||water(x,z,3)||farms.some(([a,b])=>Math.abs(x-a-12)<42&&Math.abs(z-b)<24))continue;
      plant(x,z,6+random()*10);
    }
  }
  for(let n=0;n<25;n++){
    const x=(n%5-2)*880+270,z=(Math.floor(n/5)-2)*880-200;
    if(inTown(x,z,210))continue;
    shape(tube,x,34,z,1.65,68,1.65,0xdce3db);box(x,68,z,4,4,9,0xdce3db);
    solid({x,z,w:3,d:3,h:70});
    const hub=new T.Group();hub.position.set(x,68+heightAt(x,z),z+5);hub.rotation.z=n;
    for(let k=0;k<3;k++){
      const blade=new T.Mesh(cube,new T.MeshLambertMaterial({color:0xe4ded2}));
      blade.scale.set(1.85,31,.6);blade.rotation.z=k*tau/3;blade.translateY(16);hub.add(blade);
    }
    turbines.push(hub);scene.add(hub);
  }
  const lightRidges=ranges(scene,backdrop);
  const sway=meadow(scene,farms);
  const outages=new Set();
  let checked=-1;
  function visibleFrom(x,z,time){
    if(checked!==damage.revision){
      checked=damage.revision;outages.clear();
      for(const job of damage.jobs.values()){
        if(!job.objects.some(o=>o.kind==='utility'))continue;
        for(const t of towns)if(Math.hypot(t.x-job.x,t.z-job.z)<375)outages.add(t.name);
      }
    }
    sites.draw(x,z,time);
    showFaults(damage.faults,x,z,time);
    for(const batch of batches.values()){
      const center=batch.center||batch.mesh.boundingSphere.center;
      const radius=batch.center?(batch.detail?490:1850):1220+batch.mesh.boundingSphere.radius;
      batch.mesh.visible=!(batch.center&&outages.has(center.name)&&(batch.material===light||batch.material===lamps))&&Math.abs(center.x-x)<radius&&Math.abs(center.z-z)<radius;
    }
  }
  for(const batch of batches.values()){
    const {geo,material,items}=batch;
    const mesh=new T.InstancedMesh(geo,material,items.length);
    items.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color)});
    mesh.computeBoundingSphere();mesh.boundingSphere.radius+=34;
    batch.mesh=mesh;scene.add(mesh);
  }
  return {turbines,farms,towns,outages,weathering,damage,blocked,lighting,visibleFrom};
}

export function buildTruck(scene) {
  const car=new T.Group();scene.add(car);
  const hullBox=(w,h,d)=>{
    const r=Math.min(w*.24,h*.24,d*.24,.115);
    if(r<.025||Math.max(w,h,d)<.5)return new T.BoxGeometry(w,h,d);
    const geo=new T.BoxGeometry(w,h,d,4,4,4);
    const {position,normal}=geo.attributes;
    const point=new T.Vector3(),edge=new T.Vector3(),axis=new T.Vector3();
    const limit=new T.Vector3(w/2-r,h/2-r,d/2-r),low=limit.clone().negate();
    for(let i=0;i<position.count;i++){
      point.fromBufferAttribute(position,i);edge.copy(point).clamp(low,limit);
      axis.copy(point).sub(edge).normalize();edge.addScaledVector(axis,r);
      position.setXYZ(i,edge.x,edge.y,edge.z);normal.setXYZ(i,axis.x,axis.y,axis.z);
    }
    return geo;
  };
  function badge(text,w,h,x,y,z,ink,ground){
    const canvas=document.createElement('canvas');canvas.width=512;canvas.height=100;
    const c=canvas.getContext('2d');c.fillStyle=ground;c.fillRect(0,0,512,100);c.fillStyle=ink;
    c.textAlign='center';c.font='900 77px monospace';c.fillText(text,256,77,462);
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
    const face=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}));
    face.position.set(x,y,z);car.add(face);
  }
  function glow(parent,x,y,z,color,size){
    const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
    const c=canvas.getContext('2d'),fade=c.createRadialGradient(32,32,1,32,32,32);
    fade.addColorStop(0,'#ffffffff');fade.addColorStop(.2,'#ffffff91');fade.addColorStop(.66,'#ffffff19');fade.addColorStop(1,'#ffffff00');
    c.fillStyle=fade;c.fillRect(0,0,64,64);
    const sprite=new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(canvas),color,depthWrite:false,blending:T.AdditiveBlending}));
    sprite.position.set(x,y,z);sprite.scale.setScalar(size);parent.add(sprite);return sprite;
  }
  const wheels=[],beacons=[];
  const body=0xdc782c, dark=0x182128, metal=0x75838b;
  function part(x,y,z,w,h,d,c,lit=false,rz=0){
    const mat=lit?new T.MeshBasicMaterial({color:c}):new T.MeshStandardMaterial({color:c,roughness:.52,metalness:.21});
    const mesh=new T.Mesh(hullBox(w,h,d),mat);
    mesh.position.set(x,y,z);mesh.rotation.x=rz;car.add(mesh);return mesh;
  }
  part(0,.62,0,2.04,.33,4.85,dark);
  part(0,.96,0,2.12,.52,4.97,body);
  // Axles, rails, drivetrain and exhaust are exposed during a rollover.
  for(const side of [-1,1]){
    part(side*.68,.415,0,.105,.16,4.75,0x303942);
    part(0,.48,side*1.615,2.05,.16,.17,0x56606b);
    part(0,.455,side*1.615,.43,.32,.34,0x3c434a);
    part(side*.83,.49,side*1.62,.19,.25,.34,0x292d32);
  }
  part(0,.415,0,.12,.115,3.12,0x82909b);
  part(0,.39,-1.04,.88,.12,.75,0x48515b);
  part(.44,.368,.25,.092,.086,4.64,0x9c8b74);
  part(.44,.36,.92,.31,.15,.74,0x7d817f);
  for(let i=-3;i<=3;i++)part(0,.31,-1.04+i*.09,.54,.03,.033,0x323940);
  part(0,1.31,-1.76,2,.19,1.49,body);
  const glass=part(0,1.57,-.45,1.91,.92,1.91,0x233e4a);
  const skyGlass=document.createElement('canvas');skyGlass.width=256;skyGlass.height=128;
  const gc=skyGlass.getContext('2d'),g=gc.createLinearGradient(0,0,0,128);
  g.addColorStop(0,'#202e38');g.addColorStop(.56,'#77909b');g.addColorStop(.59,'#3c5861');g.addColorStop(1,'#081a29');
  gc.fillStyle=g;gc.fillRect(0,0,256,128);gc.fillStyle='#d7f4fa17';
  for(let k=0;k<7;k++)gc.fillRect(0,k*19,256,2);
  const reflection=new T.CanvasTexture(skyGlass);reflection.colorSpace=T.SRGBColorSpace;
  glass.material=new T.MeshBasicMaterial({map:reflection});
  part(0,1.7,.518,.038,.62,.04,dark);
  part(0,1.96,.53,.55,.062,.044,0xff442b,true);
  part(0,1.62,-1.5,1.91,.85,.1,0x446471,false,.44);
  part(0,2.04,-.53,2,.12,2.04,body);
  part(0,1.18,1.42,1.87,.12,1.82,0x2a3135);
  part(0,1.33,2.36,2.06,.38,.21,body);
  part(0,.62,2.54,2.28,.21,.21,metal);
  part(0,.8,2.51,.52,.2,.03,0xf3dda4);
  part(0,1.16,2.53,1.53,.24,.03,dark);
  part(0,1.38,2.54,1.5,.06,.025,0xffba49,true);
  part(0,2.22,-.5,2.1,.1,1.59,dark);
  part(0,2.42,-.42,.83,.32,.55,0xeeeeeb);
  part(0,2.83,-.42,.07,.62,.07,metal);
  const rotor=new T.Group();rotor.position.set(0,3.12,-.42);car.add(rotor);
  for(let k=0;k<3;k++){
    const arm=part(0,0,0,.039,.039,.41,metal);rotor.add(arm);arm.rotation.y=k*tau/3;arm.translateZ(.2);
    const cup=part(0,0,0,.13,.092,.13,dark);rotor.add(cup);cup.rotation.y=k*tau/3;cup.translateZ(.4);
  }
  badge('TWISTERS',1.35,.193,0,1.16,2.55,'#c6d2d8','#121b21');
  badge('WX 032',.49,.167,0,.8,2.54,'#142433','#ffecc9');
  part(-.44,1.4,1.03,.72,.42,.75,0x343d42);
  part(-.44,1.61,1.03,.74,.07,.78,0x99a4a7);
  part(.49,1.37,1.12,.6,.41,.85,0xc15523);
  part(.49,1.58,1.12,.64,.05,.88,0x262a31);
  for(let k=-4;k<=4;k++)part(k*.19,1.26,1.88,.06,.035,.87,dark);
  for(const side of [-1,1]){
    glow(car,side*.92,1.17,2.65,0xff2e12,.68);
    part(side*1.04,1.07,.01,.064,.13,4.45,dark);
    part(side*.96,1.31,1.61,.205,.23,1.47,dark);
    part(side*1.03,.83,-.04,.14,.085,4.73,metal);
    part(side*1.08,1.2,-.17,.047,.054,.32,metal);
    part(side*1.04,.45,2,.36,.43,.074,dark);
    part(side*.89,2.51,-1.09,.032,.68,.032,dark);
    part(.985*side,1.36,1.49,.17,.34,1.82,body);
    part(.95*side,1.69,.47,.12,.77,.14,body);
    part(.973*side,1.64,-.52,.08,.81,.09,dark);
    part(.91*side,2.19,.1,.08,.32,.1,dark);
    part(.92*side,1.12,2.55,.23,.58,.08,0xfa3028,true);
    part(.92*side,1.08,2.60,.19,.08,.02,0xffd795,true);
    part(1.09*side,.56,-.1,.22,.09,2.42,metal);
    part(1.14*side,1.59,-1.09,.33,.23,.2,dark);
    part(.83*side,1.21,-2.51,.38,.18,.1,0xffefbd,true);
    const beacon=part(.79*side,2.37,.2,.38,.18,.27,0xff9a16,true);
    beacon.userData.halo=glow(beacon,0,0,.19,0xffab22,1.08);
    beacons.push(beacon);
    for(const z of [-1.62,1.61]){
      part(side*1.06,1.04,z,.32,.13,1.24,dark);
      const wheel=new T.Group();wheel.position.set(1*side,.5,z);car.add(wheel);wheels.push(wheel);
      for(const [radius,width,color] of [[.505,.41,0x15181a],[.31,.43,0x77848c],[.195,.445,0x363c40]]){
        const disk=new T.Mesh(new T.CylinderGeometry(radius,radius,width,20),new T.MeshStandardMaterial({color}));
        disk.rotation.z=Math.PI/2;wheel.add(disk);
      }
      for(let k=0;k<12;k++){
        const tread=part(0,0,0,.38,.05,.115,0x1c1e1f);
        wheel.add(tread);tread.rotation.x=k*tau/12;tread.translateY(.504);
      }
    }
  }
  const under=document.createElement('canvas');under.width=under.height=64;
  const u=under.getContext('2d');u.filter='blur(4px)';u.fillRect(8,8,48,48);
  const shadow=new T.Mesh(new T.PlaneGeometry(3.7,6.95),new T.MeshBasicMaterial({color:0x101622,map:new T.CanvasTexture(under),opacity:.83,transparent:true,depthWrite:false}));
  shadow.rotation.x=-Math.PI/2;scene.add(shadow);
  return {car,rotor,wheels,beacons,shadow};
}

// The model's origin is on the road. Rotate it about its centre of mass,
// leaving its contact shadow projected onto the terrain.
export function placeTruck(car,shadow,p){
  const pitch=p.pitch||0,roll=p.roll||0;
  const clearance=Math.abs(Math.sin(pitch))*2.5+Math.abs(Math.cos(pitch))*
    (Math.abs(Math.sin(roll))*1.08+Math.abs(Math.cos(roll))*1.12);
  const slope=Math.atan(grade(p.x,p.z,p.yaw,2.1));
  const bank=Math.atan(grade(p.x,p.z,p.yaw+Math.PI/2,1.5));
  const contact=Math.max(0,1-p.altitude*.5);
  car.rotation.set(pitch+slope*contact,-p.yaw,roll+bank*contact,'YXZ');
  const deck=paved(p.x,p.z)?.107:0;
  const ground=heightAt(p.x,p.z)+deck;
  car.position.set(p.x,ground+Math.max(1.12+p.altitude,clearance-.1),p.z);
  car.translateY(-1.12);
  // Move the suspension relative to the body so grounded wheels stay
  // on the road during acceleration and cornering.
  const m=car.matrix.elements;
  if(car.userData.wheels){
    car.updateMatrix();
    for(const wheel of car.userData.wheels){
      const rest=wheel.userData.rest,{x,z}=wheel.position;
      const tireY=heightAt(m[12]+x*m[0]+z*m[8],m[14]+x*m[2]+z*m[10])+deck;
      wheel.position.y=p.altitude||Math.abs(roll)>.15||Math.abs(pitch)>.12?rest:
        (tireY+rest-m[13]-x*m[1]-z*m[9])/m[5];
    }
  }
  if(shadow){
    shadow.position.set(p.x,ground+(!deck&&water(p.x,p.z)?.07:.031),p.z);
    shadow.rotation.set(slope,-p.yaw,bank,'YXZ');
    shadow.rotateX(-Math.PI/2);
    shadow.scale.setScalar(1+p.altitude*.032);
    shadow.material.opacity=.78/(1+p.altitude*.31);
  }
}
