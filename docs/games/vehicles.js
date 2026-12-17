import * as T from './lib/three.module.min.js';
import {buildTruck} from './county.js';
import {fleet} from './dynamics.js';

const unit=new T.BoxGeometry();
const mats=new Map();
function box(parent,x,y,z,w,h,d,color,lit=false){
  const key=color+':'+lit;
  if(!mats.has(key))mats.set(key,lit?new T.MeshBasicMaterial({color}):
    new T.MeshStandardMaterial({color,metalness:.31,roughness:.5}));
  const mesh=new T.Mesh(unit,mats.get(key));
  mesh.scale.set(w,h,d);mesh.position.set(x,y,z);parent.add(mesh);
  return mesh;
}
// Cross sections from the wedge nose to the tail. Each station describes
// longitudinal position, half-width at the sill, roof height and roof width.
function shell(parent,sections,color){
  const vertices=[],indices=[];
  for(const [z,w,h,top] of sections){
    const base=vertices.length/3;
    for(const [x,y] of [[-w,.52],[w,.52],[top,h],[-top,h]])vertices.push(x,y,z);
    if(base)for(let j=0;j<4;j++){
      const a=base+j,b=base+(j+1)%4;
      indices.push(a-4,b-4,a,a,b-4,b);
    }
  }
  const n=vertices.length/3-4;
  indices.push(0,2,1,0,3,2,n,n+1,n+2,n,n+2,n+3);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.setIndex(indices);geo.computeVertexNormals();
  parent.add(new T.Mesh(geo,new T.MeshStandardMaterial({color,flatShading:true,roughness:.43,metalness:.34,side:T.DoubleSide})));
}
function badge(parent,text,y,z){
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=86;
  const g=canvas.getContext('2d');g.fillStyle='#12171e';g.fillRect(0,0,512,86);
  g.fillStyle='#f1f7ec';g.font='italic 900 62px Arial';g.textAlign='center';g.fillText(text,256,65,466);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  const panel=new T.Mesh(new T.PlaneGeometry(1.57,.255),new T.MeshBasicMaterial({map}));
  panel.position.set(0,y,z);parent.add(panel);
}
const black=0x161b21,steel=0x9ca7b0;
function interceptor(id){
  const version=id-2,body=new T.Group(),skirts=[],pins=[];
  const color=fleet[id].color,accent=version===2?0xd33022:0x282c31;
  const w=1.23+version*.04,h=1.75+version*.13,l=2.44+version*.115;
  const rear=[0,1.36,1.71,1.57][version];
  shell(body,[[-l,1.13,.79,1.04],[-1.43,w,1.27,1.09],[-.56,w,h,.85],
    [version===1?.58:1.25,w,h,.86],[l,w,rear,1.02]],color);
  // Reinforced glass, steel rub rails and hatch.
  box(body,0,(h+1.27)/2+.025,-.995,1.72,.045,Math.hypot(.87,h-1.27),0x243d50).rotation.x=-Math.atan2(h-1.27,.87);
  box(body,0,.72,-l-.04,2.4,.21,.14,black);
  box(body,0,rear-.19,l+.02,1.83,.29,.09,0x192c39);
  box(body,0,.81,l+.02,2.4,.37,.12,accent);
  badge(body,'DOMINATOR  '+version,1.015,l+.1);
  // Sloped rear hatch with cross-bracing and an external hydraulic manifold.
  const tailStart=version===1?.58:1.25;
  const slope=Math.atan2(h-rear,l-tailStart),length=Math.hypot(h-rear,l-tailStart);
  for(const side of [-1,1]){
    box(body,side*.8,(h+rear)*.5+.032,(tailStart+l)*.5,.065,.068,length,accent).rotation.x=slope;
    const cylinder=box(body,side*1.09,.97,l+.128,.116,.58,.096,steel);
    cylinder.rotation.z=side*.15;
    const rod=box(body,side*1.13,.63,l+.126,.063,.49,.075,0xe3e3dc);
    const pad=box(body,side*1.13,.37,l+.134,.28,.083,.26,black);
    pins.push({pin:rod,foot:pad});
  }
  for(let i=1;i<=version+1;i++){
    const f=i/(version+2);
    box(body,0,h+(.06-(h-rear)*f),tailStart+(l-tailStart)*f,1.03,.059,.114,black).rotation.x=slope;
  }
  box(body,0,rear-.021,l+.037,.64,.057,.094,0xff4524,true);
  for(const s of [-1,1])box(body,s*.87,.838,l+.105,.26,.052,.076,0xffc14b,true);
  for(let i=-5;i<=5;i++){
    box(body,i*.197,.632,l+.095,.143,.105,.03,i%2?0xf9cd6a:0xb82a17,true).rotation.z=.42;
  }
  for(const side of [-1,1]){
    box(body,side*1.02,.92,l+.12,.21,.34,.09,0xf34224,true);
    box(body,side*.88,.88,-l+.18,.48,.1,.21,0xffefd0,true);
    box(body,side*w,.63,0,.15,.31,l*1.86,black);
    for(const z of [-1.62,1.61]){
      box(body,side*(w-.045),1.01,z,.27,.24,1.46,accent);
      for(const dz of [-1,1])box(body,side*w,.84,z+dz*.72,.14,.42,.11,accent).rotation.x=dz*.52;
    }
    for(let k=0;k<(version===1?2:3);k++){
      const glass=box(body,side*1.006,h-.31,-.42+k*.68,.054,.43,.6,0x162f3e);
      glass.rotation.z=side*Math.atan2(w-.85,h-.52);
    }
    const panel=box(body,side*(w+.074),.54,0,.115,.42,4.98,accent);
    skirts.push(panel);
    for(const z of [-1.04,1.02]){
      box(body,side*(w+.108),.98,z,.16,.63,.19,black);
      const pin=box(body,side*(w+.113),.58,z,.102,.67,.117,steel);
      const foot=box(body,side*(w+.113),.27,z,.28,.08,.33,0x41474c);
      pins.push({pin,foot});
    }
    for(let i=0;i<version+1;i++)box(body,side*(w+.143),.58,-.24+i*.21,.02,.21,.1,0xffcf6a,true).rotation.x=-.35;
  }
  for(const sign of [-1,1])skirts.push(box(body,0,.53,sign*(l+.06),2.44,.39,.13,black));
  box(body,0,h+.075,0,1.65,.12,1.13,accent);
  box(body,0,h+.19,-.37,1.76,.12,.23,black);
  for(let i=-4;i<=4;i++)box(body,i*.178,h+.2,-.38,.142,.11,.25,i%2?0xffbe36:0xfff5d6,true);
  box(body,.51,h+.48,.22,.049,.86,.045,steel);
  if(version>=2){
    box(body,0,h+.33,.49,.76,.37,.39,steel);
    for(const s of [-1,1])box(body,s*.8,h+.14,.42,.073,.08,1.31,black);
  }
  if(version===3){
    box(body,0,h+.43,.94,.18,.91,.16,steel);
    box(body,0,h+.92,.94,1.1,.1,.21,black);
    for(const s of [-1,1])box(body,s*.52,h+.98,.94,.07,.22,.085,0xffdf82,true);
  }
  return {body,adjust(ram){
    const lower=Math.min(1,ram/.66);
    body.position.y=-.24*lower;
    for(const skirt of skirts)skirt.position.y=.54-.091*lower;
    for(const {pin,foot} of pins){
      const stroke=Math.max(0,(ram-.66)/.34);
      pin.position.y=.71-.208*stroke;
      foot.position.y=.42-.128*stroke;
    }
  }};
}

export function vehicle(scene){
  const model=buildTruck(scene),{car,wheels}=model;
  const stock=car.children.filter(part=>!wheels.includes(part)&&part.position.y>.54);
  const paint=car.children.filter(m=>m.material?.color?.getHex()===fleet[0].color);
  const variants=new Map();
  const rack=new T.Group();car.add(rack);
  for(const s of [-1,1]){
    box(rack,.88*s,1.73,1.56,.083,.86,.083,black);
    box(rack,.88*s,2.12,.82,.083,.09,1.62,black);
    box(rack,.92*s,1.71,1.62,.14,.28,.15,0xff8238,true);
  }
  box(rack,0,2.16,1.54,1.84,.13,.14,black);
  box(rack,0,1.62,1.6,1.43,.35,.65,0x22446e);
  let current=-1;
  model.select=(id,ram=0)=>{
    const v=fleet[id]||fleet[0];
    if(id!==current){
      if(variants.has(current))variants.get(current).body.visible=false;
      for(const part of stock)part.visible=!v.hydraulics;
      rack.visible=!!v.trail;
      for(const wheel of wheels){
        wheel.scale.setScalar(v.trail?1.21:1);
        wheel.position.y=v.trail?.61:.51;
      }
      for(const panel of paint)panel.material.color.setHex(v.color);
      if(v.hydraulics&&!variants.has(id)){
        const kit=interceptor(id);car.add(kit.body);variants.set(id,kit);
      }
      if(v.hydraulics)variants.get(id).body.visible=true;
      current=id;
    }
    if(v.hydraulics)variants.get(id).adjust(ram);
  };
  return model;
}
