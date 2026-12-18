import * as T from './lib/three.module.min.js';
import {heightAt,grade} from './elevation.js';
import {paved} from './county.js';

// One shared mesh per moving assembly, including the bolts and braces.
// Reusing geometry across players keeps the draw count low on phones.
function assemble(build){
  const positions=[],colors=[],color=new T.Color();
  function part(shape,tint,x,y,z,angle=0,tilt=0){
    shape.rotateZ(tilt).translate(x,y,z).rotateY(angle);
    color.setHex(tint);
    const p=shape.attributes.position;
    for(let n=0;n<(shape.index?.count??p.count);n++){
      const i=shape.index?shape.index.getX(n):n;
      positions.push(p.getX(i),p.getY(i),p.getZ(i));colors.push(color.r,color.g,color.b);
    }
    shape.dispose();
  }
  const tube=(col,y,top,bottom,h)=>part(new T.CylinderGeometry(top,bottom,h,16),col,0,y,0);
  const bar=(col,x,y,z,w,h,d,angle=0,tilt=0)=>part(new T.BoxGeometry(w,h,d),col,x,y,z,angle,tilt);
  build(part,tube,bar);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  return new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true}));
}
const steel=0xa8b5bd,graphite=0x1d2c39,orange=0xff5915,white=0xfff2c8;
let base,cups,head;
function build(){
  base=assemble((part,tube,bar)=>{
    tube(graphite,.13,.64,.69,.13);
    tube(orange,.37,.34,.61,.4);
    tube(white,.39,.44,.50,.08);
    tube(graphite,.59,.36,.36,.07);
    tube(orange,.65,.31,.34,.06);
    tube(graphite,.71,.135,.16,.11);
    tube(steel,1.22,.025,.035,1.03);
    for(const y of [.81,1.28,1.52,1.69])tube(graphite,y,.05,.05,.052);
    for(let i=0;i<3;i++){
      const a=i*Math.PI*2/3;
      bar(graphite,.68,.17,0,.55,.085,.12,a,-.42);
      bar(orange,.89,.077,0,.28,.078,.23,a);
      bar(graphite,.89,.03,0,.27,.05,.22,a);
      bar(steel,.89,.127,0,.063,.026,.07,a);
      bar(graphite,.16,.81,0,.39,.028,.042,a,-.75);
    }
    for(let i=0;i<6;i++)bar(steel,.295,.69,0,.028,.024,.028,i*Math.PI/3);
  });
  cups=assemble((part,tube,bar)=>{
    tube(graphite,0,.066,.066,.116);
    for(let i=0;i<3;i++){
      const a=i*Math.PI*2/3;
      bar(steel,.16,0,0,.32,.018,.018,a);
      part(new T.SphereGeometry(.076,10,6,0,Math.PI),graphite,.315,0,0,a);
      bar(orange,.314,0,.003,.137,.093,.009,a);
    }
  });
  head=assemble((part,tube,bar)=>{
    bar(graphite,0,0,-.08,.38,.21,.3);
    bar(steel,0,.112,-.09,.406,.021,.36);
    for(const [color,z,r] of [[0x080f19,-.25,.09],[0x519caa,-.278,.068],[0x13485f,-.286,.053]])
      part(new T.CylinderGeometry(r,r,.026,14).rotateX(Math.PI/2),color,0,0,z);
    bar(orange,.147,.03,-.238,.03,.018,.018);
  });
}

export function probeModel(){
  if(!base)build();
  const pod=base.clone(),rotor=cups.clone(),camera=head.clone();
  const led=new T.Mesh(new T.SphereGeometry(.045,8,6),new T.MeshBasicMaterial({color:0xfcff99}));
  rotor.position.y=1.75;camera.position.y=1.405;led.position.y=1.854;
  pod.add(rotor,camera,led);pod.visible=false;
  pod.userData.camera=camera;
  pod.place=unit=>{
    const {x,z}=unit;
    pod.position.set(x,heightAt(x,z)+(paved(x,z)?.108:.025),z);
    pod.rotation.set(Math.atan(grade(x,z,0,1)),0,Math.atan(grade(x,z,Math.PI/2,1)));
  };
  pod.animate=(wind,time,dt,yaw)=>{
    if(!pod.visible)return;
    rotor.rotation.y-=dt*Math.min(21,(wind||0)*.32);
    led.material.color.setHex(time%1<.18?0xf7ffb5:0x617061);
    if(yaw!=null)camera.rotation.y=-yaw;
  };
  return pod;
}
