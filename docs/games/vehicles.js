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
    if(version===1)continue;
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
    if(version>1)for(const z of [-1.04,1.02]){
      box(body,side*(w+.108),.98,z,.16,.63,.19,black);
      const pin=box(body,side*(w+.113),.58,z,.102,.67,.117,steel);
      const foot=box(body,side*(w+.113),.27,z,.28,.08,.33,0x41474c);
      const spike=new T.Mesh(new T.ConeGeometry(.061,.22,7),pin.material);
      spike.rotation.x=Math.PI;spike.position.y=-.15;foot.add(spike);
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

// TIV 1's pivoting side arms and TIV 2's independent flaps operate
// without moving the camera turret or sinking the wheels.
function tiv(id){
  const body=new T.Group(),color=fleet[id].color,long=id===8;
  const l=long?3.42:2.91,roof=long?2.04:2.22;
  const arms=[],flaps=[],stakes=[];
  shell(body,[[-l,1.12,.83,.92],[-1.58,1.27,1.41,1.09],[-.74,1.29,roof,.96],
    [long?1.37:1.99,1.29,roof,.96],[l,1.2,long?1.46:1.81,1.03]],color);
  box(body,0,(roof+1.41)/2+.025,-1.16,1.77,.05,Math.hypot(.84,roof-1.41),0x152934).rotation.x=-Math.atan2(roof-1.41,.84);
  box(body,0,.75,-l,2.56,.26,.32,black);
  box(body,0,.64,l,2.44,.2,.16,black);
  // Tailgate ribs, high brake light, roof access hatch and rear bumper.
  for(const side of [-1,1]){
    const start=long?1.37:1.99,end=long?1.46:1.81;
    const tilt=Math.atan2(roof-end,l-start);
    box(body,side*.87,(roof+end)/2+.041,(start+l)/2,.071,.085,Math.hypot(roof-end,l-start),0x171e21).rotation.x=tilt;
    box(body,side*.92,end+.03,l-.04,.25,.066,.1,0xfbae3a,true);
    box(body,side*1.085,.94,l+.06,.087,.36,.071,steel);
  }
  box(body,0,roof+.047,long?1.41:1.98,.76,.062,.11,0xf24125,true);
  if(long){
    box(body,0,1.81,2.22,1.18,.072,1.22,0x272d33).rotation.x=.276;
    for(let i=-2;i<=2;i++)box(body,0,1.87-.054*i,2.22+i*.19,1.03,.055,.059,0x666c71).rotation.x=.276;
  }
  badge(body,long?'TIV   2':'TIV   1',.98,l+.08);
  box(body,0,long?1.29:1.56,l+.04,1.6,.2,.08,0x142836);
  for(const side of [-1,1]){
    for(const z of [-.37,.45,1.23]){
      box(body,side*1.067,roof-.33,z,.06,.36,.68,0x192e38).rotation.z=side*.21;
      box(body,side*1.255,1.11,z,.066,.47,.75,0x54585b).rotation.z=side*.21;
    }
    box(body,side*.89,.96,l+.082,.13,.34,.1,0xe94435,true);
    box(body,side*.84,1,-l+.21,.42,.14,.12,0xfff3ce,true);
    box(body,side*1.305,1.34,0,.09,.079,2*l-.78,steel);
    box(body,side*.87,roof+.09,.36,.12,.11,2.26,black);
    for(const z of long?[-2,1.08,2.32]:[-1.62,1.61]){
      box(body,side*1.21,1.13,z,.33,.18,1.23,black);
    }
    if(id===7)for(const end of [-1,1]){
      const pivot=new T.Group();pivot.position.set(side*1.38,1.12,end*.73);body.add(pivot);
      box(pivot,0,-.53,0,.19,1.03,.18,steel);
      box(pivot,0,-.26,0,.25,.57,.226,black);
      box(pivot,side*.08,-1.08,0,.36,.18,.39,0x756c59);
      for(const z of [-.13,.13])box(pivot,side*.19,-1.2,z,.074,.3,.084,steel);
      arms.push({pivot,end});
    }
    if(long){
      // Flaps hinge down from the sill, exposing the running gear in transit.
      const sill=new T.Group(),end=new T.Group();
      sill.position.set(side*1.35,.69,0);end.position.set(0,.69,side*(l+.14));
      body.add(sill,end);flaps.push({sill,end,side});
      box(sill,0,-.34,0,.075,.68,6.17,color);
      box(end,0,-.34,0,2.59,.68,.075,color);
      box(end,0,-.622,.042*side,2.6,.105,.05,black);
      for(let i=-5;i<=5;i++){
        box(end,i*.207,-.375,side*.041,.13,.155,.025,i%2?0xeeb656:0xbc341f,true).rotation.z=.46;
        box(sill,side*.042,-.34,i*.55,.045,.62,.04,black);
      }
      for(const x of [-1.02,-.52,.52,1.02])box(end,x,-.028,0,.26,.103,.11,steel);
      for(const z of [-1.44,1.44]){
        box(body,side*1.465,1.2,z,.21,.73,.23,black);
        stakes.push(box(body,side*1.465,.86,z,.12,1.08,.13,steel));
      }
    }
    // Telescoping sensor mast and warning strobes.
    box(body,.69*side,roof+.46,1.07,.047,.96,.047,steel);
    box(body,side*.7,roof+.14,-.46,.28,.14,.18,0xffa532,true);
  }
  box(body,0,roof+.93,1.07,1.47,.07,.09,black);
  const drum=new T.Mesh(new T.CylinderGeometry(.64,.72,.51,12),new T.MeshStandardMaterial({color,metalness:.5}));
  drum.position.set(0,roof+.26,.15);body.add(drum);
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6;
    box(body,.694*Math.sin(a),roof+.3,.15+.694*Math.cos(a),.29,.19,.05,0x102631).rotation.y=a;
  }
  box(body,0,roof+.56,.16,1.11,.09,.97,black);
  box(body,0,roof+.36,-.62,.32,.26,.46,black);
  return {body,adjust(ram){
    for(const {pivot,end} of arms)pivot.rotation.x=-end*(1-ram)*1.24;
    for(const {sill,end,side} of flaps){
      const angle=side*1.36*(1-Math.min(1,ram/.63));
      sill.rotation.z=-angle;end.rotation.x=angle;
    }
    for(const stake of stakes)stake.position.y=.93-.62*Math.max(0,(ram-.6)/.4);
  }};
}

// A mobile radar laboratory. The pedestal rises after the truck levels,
// then the dish tilts from its travel cradle to a shallow elevation scan.
function dopplerTruck(){
  const body=new T.Group(),paint=0xe5ecef,blue=0x236592,windowTint=0x153145;
  const legs=[];
  box(body,0,.81,0,2.24,.55,6.96,black);
  box(body,0,1.24,-2.56,2.39,.81,1.94,paint);
  box(body,0,1.94,-1.78,2.43,1.62,1.32,paint);
  box(body,0,2.24,-2.48,2.04,.73,.064,windowTint);
  box(body,0,2.26,-2.52,.065,.76,.05,black);
  box(body,0,2.81,-1.79,2.54,.11,1.67,blue);
  box(body,0,.76,-3.53,2.57,.32,.18,steel);
  box(body,0,1.26,-3.55,1.31,.63,.08,black);
  for(let i=-2;i<=2;i++)box(body,0,1.27+i*.124,-3.61,1.32,.038,.05,steel);
  // Processor bay and service deck
  box(body,0,1.95,-.61,2.42,1.89,.96,paint);
  box(body,0,1.23,1.68,2.49,.31,3.7,steel);
  box(body,0,1.04,3.51,2.5,.64,.13,blue);
  badge(body,'DOW    /    RADAR',1.045,3.591);
  for(const side of [-1,1]){
    box(body,.93*side,1.26,-3.56,.4,.24,.085,0xfff7dd,true);
    box(body,side*1.225,2.26,-1.8,.047,.7,1,windowTint);
    box(body,side*1.23,1.64,-1.24,.052,.27,2.112,blue);
    box(body,side*1.25,2.3,-.61,.04,.82,.68,black);
    for(let i=0;i<6;i++)box(body,side*1.276,2.01+i*.12,-.61,.043,.027,.65,steel);
    box(body,side*1.34,2.28,-2.29,.35,.045,.044,black);
    box(body,side*1.52,2.24,-2.29,.1,.33,.17,steel);
    box(body,side*1.04,2.96,-1.54,.19,.176,.24,0xffb630,true);
    box(body,side*1.025,1.04,3.59,.216,.217,.07,0xff492d,true);
    for(const z of [-2,1.08,2.32])box(body,side*1.06,1.13,z,.49,.17,1.28,black);
    for(const z of [-.72,3.05]){
      const leg=new T.Group();body.add(leg);leg.position.z=z;
      box(leg,-side*.37,1,0,.92,.18,.21,steel);
      box(leg,0,1.09,0,.22,.77,.24,blue);
      const piston=box(leg,0,.65,0,.13,.75,.14,steel);
      const pad=box(leg,0,.35,0,.55,.106,.53,black);
      legs.push({leg,side,piston,pad});
    }
  }
  for(let i=-5;i<=5;i++)box(body,i*.207,.696,3.55,.177,.108,.066,i%2?0xffc238:0xd03c26,true);
  const yaw=new T.Group(),dish=new T.Group();
  body.add(yaw);yaw.add(dish);
  yaw.position.z=1.73;
  box(body,0,1.65,1.73,1.44,.53,1.23,blue);
  box(yaw,0,-.5,0,.37,1.17,.4,steel);
  // Lathe the parabolic reflector about its focal axis.
  const profile=Array.from({length:15},(_,i)=>{
    const r=1.41*i/14;return new T.Vector2(r,.21*r*r);
  });
  const bowl=new T.Mesh(new T.LatheGeometry(profile,40),new T.MeshStandardMaterial({
    color:0xfafaff,roughness:.52,side:T.DoubleSide
  }));
  dish.add(bowl);
  const rim=new T.Mesh(new T.TorusGeometry(1.41,.044,6,48),new T.MeshStandardMaterial({color:blue}));
  rim.rotation.x=Math.PI/2;rim.position.y=.42;dish.add(rim);
  for(let i=0;i<8;i++){
    const rib=new T.Group();rib.rotation.y=i*Math.PI/4;dish.add(rib);
    box(rib,.66,.134,0,1.37,.051,.05,steel).rotation.z=.285;
    if(i%2===0)box(rib,.63,.78,0,1.49,.035,.038,black).rotation.z=-.55;
  }
  box(dish,0,1.18,0,.25,.25,.25,blue);
  box(dish,0,-.1,0,.52,.26,.52,blue);
  return {body,adjust(ram,time){
    const out=Math.min(1,ram*4),level=Math.max(0,Math.min(1,ram*4-1));
    const tilt=Math.max(0,ram*2-1);
    for(const {leg,side,piston,pad} of legs){
      leg.position.x=side*(1.21+.66*out);
      piston.position.y=.79-.34*level;pad.position.y=.41-.35*level;
    }
    yaw.position.y=2.08+.84*level;
    dish.rotation.x=1.506*tilt;
    if(ram>.99)yaw.rotation.y=-time*Math.PI/3;
    else if(ram===0)yaw.rotation.y=0;
  }};
}

export function vehicle(scene){
  const model=buildTruck(scene),{car,wheels}=model;
  const stock=car.children.filter(part=>!wheels.includes(part)&&part.position.y>.54);
  for(const wheel of wheels.filter(w=>w.position.z>0)){
    const extra=wheel.clone();extra.position.z=2.32;extra.visible=false;
    extra.userData.extra=true;wheels.push(extra);car.add(extra);
  }
  car.userData.wheels=wheels;
  const paint=car.children.filter(m=>m.material?.color?.getHex()===fleet[0].color);
  model.repaint=color=>{
    const value=color??fleet[current]?.color;
    if(value!=null)for(const panel of paint)panel.material.color.setHex(value);
  };
  const variants=new Map();
  const rack=new T.Group();car.add(rack);
  for(const s of [-1,1]){
    box(rack,.88*s,1.73,1.56,.083,.86,.083,black);
    box(rack,.88*s,2.12,.82,.083,.09,1.62,black);
    box(rack,.92*s,1.71,1.62,.14,.28,.15,0xff8238,true);
  }
  box(rack,0,2.16,1.54,1.84,.13,.14,black);
  box(rack,0,1.62,1.6,1.43,.35,.65,0x22446e);
  // Custom gear is local to this truck. Never mutate the shared chassis
  // materials used by the dealership and remote vehicles.
  const whip=new T.Group(),stripe=new T.Group();car.add(whip,stripe);
  box(whip,.93,2.47,1.98,.027,2.13,.027,0x303740);
  box(whip,.93,1.62,1.98,.092,.41,.092,0x7d8e95);
  box(whip,.93,3.56,1.98,.056,.084,.056,0xff8243,true);
  for(const side of [-1,1]){
    for(let j=0;j<3;j++)box(stripe,side*1.078,1.395,1.38+.21*j,.02,.22,.114,0xf4e9ce).rotation.x=.36;
    box(stripe,side*.73,1.39,2.47,.41,.11,.034,0xffdf85);
  }
  whip.visible=stripe.visible=false;
  const lamps=stock.filter(m=>m.position.z===-2.51);
  const sidePanel=stock.find(m=>m.position.x===.985&&m.position.z===1.49);
  const bumper=stock.find(m=>m.position.y===.62&&m.position.z===2.54);
  const smoke=new T.Group(),cloud=new T.IcosahedronGeometry(1,1);
  for(let i=0;i<6;i++){
    const fume=new T.Mesh(cloud,new T.MeshLambertMaterial({transparent:true,depthWrite:false,color:0x565f68}));
    smoke.add(fume);
  }
  smoke.visible=false;car.add(smoke);
  model.details=(options,p,t,lights)=>{
    const standard=!variants.has(current),wear=p.wear;
    rack.visible=standard&&(options.rack??!!fleet[current]?.trail);
    whip.visible=standard&&!!options.antenna;
    stripe.visible=standard&&!!options.stripes&&wear.armor<.73;
    if(sidePanel){
      sidePanel.visible=standard&&wear.armor<.73;
      sidePanel.rotation.z=.3*wear.armor;
      sidePanel.position.x=.985-.09*wear.armor;
    }
    if(bumper)bumper.rotation.z=.18*wear.armor;
    lamps.forEach((m,i)=>m.material.color.setHex(lights&&wear.lights<(i?.85:.42)?0xffefbd:0x343f49));
    const amount=Math.max(wear.engine,p.damageEnabled?(65-p.hp)/59:0);
    smoke.visible=amount>.2;
    if(smoke.visible)smoke.children.forEach((m,i)=>{
      const life=(t*.63+i/6)%1;
      m.position.set(.34+.14*Math.sin(7*life+i),1.44+life*2.65,-1.92+life*(.35+p.groundSpeed*.096));
      m.material.opacity=.55*(1-life)*amount;m.scale.setScalar(.13+life*.48);
    });
  };
  let current=-1;
  model.select=(id,ram=0,time=0)=>{
    const v=fleet[id]||fleet[0];
    if(id!==current){
      if(variants.has(current))variants.get(current).body.visible=false;
      for(const part of stock)part.visible=!v.hydraulics&&!v.tiv;
      rack.visible=!!v.trail;
      model.dow=!!v.dow;
      const tandem=v.dow||id===8;
      for(const wheel of wheels){
        if(wheel.userData.extra)wheel.visible=tandem;
        else wheel.position.z=wheel.position.z<0?(tandem?-2:-1.62):(tandem?1.08:1.61);
        wheel.scale.setScalar(v.trail?1.21:1);
        wheel.userData.rest=v.trail?.61:.51;
        wheel.position.y=wheel.userData.rest;
      }
      for(const panel of paint)panel.material.color.setHex(v.color);
      if((v.hydraulics||v.tiv)&&!variants.has(id)){
        const kit=v.dow?dopplerTruck():v.tiv?tiv(id):interceptor(id);car.add(kit.body);variants.set(id,kit);
      }
      if(variants.has(id))variants.get(id).body.visible=true;
      current=id;
    }
    if(variants.has(id))variants.get(id).adjust(ram,time);
  };
  return model;
}
