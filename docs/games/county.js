import * as T from './lib/three.module.min.js';
const tau = Math.PI * 2;
const road = n => Math.abs(n - Math.round(n / 440) * 440);
export const paved = (x,z) => Math.min(road(x),road(z)) < 6;
export function county(scene) {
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
      (!o.tree||!damaged.has(o.tree)));
  }
  // Store original transforms so a new chase also restores the county.
  const exposed=new Map(), damaged=new Set();
  let structure;
  function vulnerable(x,z,mass) {
    const cell=Math.floor(x/160)+','+Math.floor(z/160);
    if(!exposed.has(cell))exposed.set(cell,[]);
    structure={x,z,mass,parts:[]};
    exposed.get(cell).push(structure);
  }
  function stormDamage(storm,reset=false){
    const dirty=new Set();
    if(reset){
      for(const object of damaged)for(const [batch,index,rest] of object.parts){
        batch.mesh.setMatrixAt(index,rest);dirty.add(batch.mesh);
      }
      damaged.clear();
    }else{
      const cx=Math.floor(storm.x/160),cz=Math.floor(storm.z/160);
      for(let i=cx-1;i<=cx+1;i++)for(let j=cz-1;j<=cz+1;j++){
        for(const object of exposed.get(i+','+j)||[]){
          if(damaged.has(object)||Math.hypot(object.x-storm.x,object.z-storm.z)>storm.width*object.mass)continue;
          damaged.add(object);
          const direction=object.x<storm.x?-1:1;
          for(const [batch,index,rest] of object.parts){
            rest.decompose(dummy.position,dummy.quaternion,dummy.scale);
            if(object.mass>60){
              dummy.position.x+=direction*dummy.position.y*.77;
              dummy.position.y*=.24;dummy.rotation.z=direction*-1.39;
            }else{
              dummy.position.x+=direction*14;dummy.position.y=.64;dummy.rotation.z=direction*.24;
            }
            dummy.updateMatrix();batch.mesh.setMatrixAt(index,dummy.matrix);dirty.add(batch.mesh);
          }
        }
      }
    }
    for(const mesh of dirty)mesh.instanceMatrix.needsUpdate=true;
  }
  function shape(geo,x,y,z,w,h,d,c,rz=0,ry=0,material=lit) {
    const tile= w>300||d>300?'long':Math.floor(x/1100)+':'+Math.floor(z/1100);
    const key=geo.id+'-'+material.id+'-'+tile;
    if(!batches.has(key))batches.set(key,{geo,material,items:[]});
    dummy.position.set(x,y,z);
    dummy.rotation.set(0,ry,rz);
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
  const map=new T.CanvasTexture(tile);map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(6,6);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  // Fine soil detail and patchy wet grass remain visible close to the camera.
  const grain=document.createElement('canvas');grain.width=grain.height=256;
  const gc=grain.getContext('2d');gc.fillStyle='#c9cead';gc.fillRect(0,0,256,256);
  for(let k=0;k<23000;k++){
    gc.fillStyle=k%3?'#4e5d3f55':'#faffcd99';
    gc.fillRect(random()*256,random()*256,1,random()*7);
  }
  const detail=new T.CanvasTexture(grain);detail.wrapS=detail.wrapT=T.RepeatWrapping;detail.repeat.set(420,420);detail.anisotropy=4;
  const terrain=new T.MeshPhongMaterial({map,bumpMap:detail,bumpScale:.045,specular:0x161710,shininess:5});
  terrain.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec3 straw=texture2D(bumpMap,vBumpMapUv).rgb;
      vec2 rows=vBumpMapUv*18.;
      float lane=mix(rows.x,rows.y,step(.5,fract(dot(floor(vMapUv*4.),vec2(.67,.4)))));
      float tracks=sin(lane*6.28+straw.r*.3)*.075*(1.-smoothstep(.08,.45,fwidth(lane)));
      float bands=sin(lane*1.57)*.065*(1.-smoothstep(.3,1.6,fwidth(lane)));
      diffuseColor.rgb*=.39+straw*.91+tracks+bands;
    `);
  };
  const ground=new T.Mesh(new T.PlaneGeometry(5280,5280),terrain);
  ground.rotation.x=-Math.PI/2;scene.add(ground);
  const asphalt=document.createElement('canvas');asphalt.width=512;asphalt.height=512;
  const paint=asphalt.getContext('2d');
  paint.fillStyle='#43474a';paint.fillRect(0,0,512,512);
  for(let k=0;k<34000;k++){
    paint.fillStyle=random()>.5?'#e0e0ea0c':'#10142222';paint.fillRect(random()*512,random()*512,2,3);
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
  const street=new T.InstancedMesh(new T.PlaneGeometry(11.7,428),new T.MeshPhongMaterial({map:roadMap,specularMap:slick,specular:0xa4b8d0,shininess:9}),220);
  let lane=0;
  for(let dir=0;dir<2;dir++){
    for(let i=-5;i<=5;i++){
      const pos=i*440;
      function strip(offset,y,start,width,length,color) {
        const x=pos+offset;
        if(dir) box(start,y,x,length,.012,width,color);
        else box(x,y,start,width,.012,length,color);
      }
      strip(0,.01+dir*.006,0,15,4740,0x8e846b);
      strip(0,.03+dir*.005,0,11.7,4740,0x43474a);
      for(let j=-5;j<5;j++){
        const mid=j*440+220;
        dummy.position.set(dir?mid:pos,.11,dir?pos:mid);
        dummy.scale.setScalar(1);dummy.rotation.set(-Math.PI/2,0,dir*Math.PI/2);
        dummy.updateMatrix();street.setMatrixAt(lane++,dummy.matrix);
        if(!dir) for(let k=-198;k<=198;k+=44){
          const z=mid+k;
          box(pos-9,4.7,z,.24,9.4,.24,0x463f35);
          solid({x:pos-9,z,w:1.25,d:1.25,h:9.4});
          box(pos-9,8.65,z,3,.14,.16,0x463f35);
          for(const dx of [-1.25,1.25])box(pos-9+dx,8.85,z+22,.041,.041,44,0x292b2a);
          if(k===-198)box(pos+8,2,z,2.6,1.2,.18,0x306751);
        }
      }
    }
  }
  scene.add(street);
  // Ditches and reflector posts give a better sense of speed along the highway.
  for(let n=-4;n<=4;n++)for(let i=-185;i<186;i++){
    const z=i*11+7;
    if(road(z)<12)continue;
    for(const side of [-1,1]){
      const x=n*440+side*7.4;
      if(i%4===0){
        box(x,.58,z,.12,1.16,.12,0xcec7ad);
        box(x,1.01,z,.138,.17,.15,0xffca68,0,0,lamps);
      }
      shape(cone,x+side*(.65+random()),.22,z,.57,.39+random()*.54,2.8,0x747446);
    }
  }
  function house(x,z,w,d,h,barn){
    const red=barn?0x933b32:random()>.5?0xcec7ad:0xadad95;
    box(x,h/2,z,w,h,d,red);
    for(const s of [-1,1]){
      vulnerable(x,z,48);
      box(x+s*w*.25,h+w*.108,z,w*.6,.38,d+1.7,0x3a4447,-s*.41);
      structure=null;
      for(let k=-1;k<=1;k++)box(x+s*(w*.5+.03),h*.53,z+k*d*.3,.1,1.15,1.4,random()>.55?0xffd38a:0x27373a,0,0,lamps);
      box(x,h*.37,z+s*(d*.5+.02),w*.38,h*.74,.1,0x362f2a);
      box(x+s*w*.485,h*.5,z,.24,h,d+.25,0xe8dfc7);
    }
    solid({x,z,w:w/2+1.3,d:d/2+1.6,h:h+1});
  }
  for(let i=-5;i<5;i++)for(let j=-5;j<5;j++){
    const x=i*440+37+random()*60,z=j*440+70+random()*290;
    const town=(i*7+j*3)%5===0;
    if(town) {
      for(let k=0;k<8;k++)house(i*440+25+(k%2)*47,j*440+54+Math.floor(k/2)*72,16,24,5+random()*4,false);
    }else{
      house(x,z,18,30,8,true);
      farms.push([x,z]);
      for(const dx of [20,32]){
        shape(tube,x+dx,8,z,5,16,5,0xaaa99c);shape(cone,x+dx,18,z,5.2,4,5.2,0x6e777a);
        solid({x:x+dx,z,w:6,d:6,h:19});
      }
    }
    for(let n=0;n<36;n++){
      const tx=i*440+15+random()*410,tz=j*440+18+random()*395;
      const h=4+random()*8;
      vulnerable(tx,tz,88);
      solid({x:tx,z:tz,w:1.38,d:1.38,h:h*.7,tree:structure});
      box(tx,h*.31,tz,.52,h*.6,.52,0x524332);
      const crown=random()>.6?0x495631:0x324631;
      if(n%5===0){
        shape(cone,tx,h*.68,tz,h*.32,h*1.14,h*.32,0x263f34);
        shape(cone,tx,h*.94,tz,h*.23,h*.94,h*.23,0x344c38);
      }else{
        shape(sphere,tx,h*.78,tz,h*.4,h*.53,h*.42,crown,0,n);
        if(n%3===0)shape(sphere,tx+h*.23,h*.65,tz+.8,h*.29,h*.34,h*.27,0x50623b,0,n);
      }
      structure=null;
      box(tx+1,.025,tz,h*.9,.01,h*.55,0x434b31);
    }
  }
  for(let n=0;n<25;n++){
    const x=(n%5-2)*880+270,z=(Math.floor(n/5)-2)*880-200;
    shape(tube,x,34,z,1.65,68,1.65,0xdce3db);box(x,68,z,4,4,9,0xdce3db);
    solid({x,z,w:3,d:3,h:70});
    const hub=new T.Group();hub.position.set(x,68,z+5);hub.rotation.z=n;
    for(let k=0;k<3;k++){
      const blade=new T.Mesh(cube,new T.MeshLambertMaterial({color:0xe4ded2}));
      blade.scale.set(1.85,31,.6);blade.rotation.z=k*tau/3;blade.translateY(16);hub.add(blade);
    }
    turbines.push(hub);scene.add(hub);
  }
  for(let n=0;n<100;n++){
    const a=n*tau/100;
    shape(sphere,Math.cos(a)*2680,-40,Math.sin(a)*2680,440,46+random()*60,450,0x516073);
  }
  for(const batch of batches.values()){
    const {geo,material,items}=batch;
    const mesh=new T.InstancedMesh(geo,material,items.length);
    items.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color)});
    mesh.computeBoundingSphere();mesh.boundingSphere.radius+=34;
    batch.mesh=mesh;scene.add(mesh);
  }
  return {turbines,farms,stormDamage,blocked};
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
  car.rotation.set(pitch,-p.yaw,roll,'YXZ');
  car.position.set(p.x,Math.max(1.12+p.altitude,clearance-.1),p.z);
  car.translateY(-1.12);
  if(shadow){
    shadow.position.set(p.x,.126,p.z);
    shadow.rotation.set(-Math.PI/2,-p.yaw,0,'YXZ');
    shadow.scale.setScalar(1+p.altitude*.032);
    shadow.material.opacity=.78/(1+p.altitude*.31);
  }
}
