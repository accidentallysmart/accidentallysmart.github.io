import * as T from './lib/three.module.min.js';
import {heightAt} from './elevation.js';

// Electrical arcs are tied to fresh pole fractures. No thunder, and
// only one nearby source needs a real light on the terrain.
export function powerFlashes(scene){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d'),halo=ctx.createRadialGradient(64,64,0,64,64,64);
  for(const [stop,c] of [[0,'#ffffff'],[.035,'#ffffff'],[.095,'#acfffec4'],[.26,'#58fedd65'],[.6,'#23cbf820'],[1,'#104e8800']])halo.addColorStop(stop,c);
  ctx.fillStyle=halo;ctx.fillRect(0,0,128,128);
  const map=new T.CanvasTexture(canvas);
  const flares=Array.from({length:8},()=>{
    const flare=new T.Sprite(new T.SpriteMaterial({map,transparent:true,blending:T.AdditiveBlending,depthWrite:false,fog:false}));
    flare.visible=false;flare.renderOrder=8;scene.add(flare);return flare;
  });
  const light=new T.PointLight(0x67ffdc,0,140,1.65);scene.add(light);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  return (faults,x,z,t)=>{
    const range=f=>Math.hypot(f.x-x,f.z-z);
    const near=faults.filter(f=>t>=f.time&&t-f.time<1.45&&range(f)<3000).sort((a,b)=>range(a)-range(b));
    light.intensity=0;
    flares.forEach((flare,i)=>{
      const f=near[i];flare.visible=!!f;
      if(!f)return;
      const age=t-f.time,dist=range(f);
      const energy=Math.exp(-age*3.6)+.42*Math.exp(-Math.abs(age-.4)*7);
      flare.material.opacity=energy*(reduced?.16:1)/(1+dist/2800);
      flare.material.color.setHex(f.seed%2?0x8dffd3:0x86bcff);
      flare.position.set(f.x,heightAt(f.x,f.z)+Math.max(1,f.y*(1-age)),f.z);
      flare.scale.setScalar(44+dist*.26);
      if(!i&&dist<280){
        light.position.copy(flare.position);light.color.copy(flare.material.color);
        light.intensity=flare.material.opacity*7100;
      }
    });
  };
}

// Each return stroke is a branching set of world-space segments. Expand
// into camera-facing ribbons to give the plasma a white core and blue halo.
export function lightning(scene,uniforms){
  const geometry=new T.BufferGeometry();
  const opacity={value:0};
  const material=new T.ShaderMaterial({
    uniforms:{opacity},transparent:true,depthWrite:false,side:T.DoubleSide,
    blending:T.AdditiveBlending,
    vertexShader:`
      attribute vec3 other;
      attribute vec2 side;
      attribute float weight;
      varying float across;
      varying float power;
      void main(){
        vec4 a=modelViewMatrix*vec4(position,1.);
        vec4 b=modelViewMatrix*vec4(other,1.);
        vec2 d=normalize(b.xy*a.z-a.xy*b.z+vec2(.00001));
        across=side.y;power=weight;
        a.xy+=vec2(-d.y,d.x)*side.x*(.6+abs(a.z)*.017)*(.42+.58*weight);
        gl_Position=projectionMatrix*a;
      }`,
    fragmentShader:`
      uniform float opacity;
      varying float across;
      varying float power;
      void main(){
        float r=abs(across);
        float core=1.-smoothstep(.015,.08+fwidth(across)*.55,r);
        float bloom=.65*exp(-6.*r)+.085*(1.-r);
        vec3 col=vec3(.55,.63,1.)*bloom+vec3(1.45,1.49,1.63)*core;
        gl_FragColor=vec4(col,opacity*power);
      }`
  });
  const bolt=new T.Mesh(geometry,material);bolt.frustumCulled=false;bolt.renderOrder=-4;
  const spill=new T.PointLight(0xb4ceff,0,460,1.6);
  scene.add(bolt,spill);
  const max=5000;
  const buffer=(name,n)=>{
    const a=new T.BufferAttribute(new Float32Array(max*n),n);
    geometry.setAttribute(name,a);return a;
  };
  const pos=buffer('position',3),other=buffer('other',3),sides=buffer('side',2),power=buffer('weight',1);
  let count=0,previous=null,dist=0;
  const vertex=(a,b,side,w,direction=1)=>{
    pos.setXYZ(count,a.x,a.y,a.z);other.setXYZ(count,b.x,b.y,b.z);
    sides.setXY(count,side,side*direction);power.setX(count++,w);
  };
  function path(a,b,w,depth,rand){
    if(count+6>max)return;
    if(!depth){
      vertex(a,b,-1,w);vertex(b,a,1,w,-1);vertex(b,a,-1,w,-1);
      vertex(a,b,-1,w);vertex(b,a,-1,w,-1);vertex(a,b,1,w);
      return;
    }
    const reach=a.distanceTo(b)*.43;
    const mid=a.clone().lerp(b,.5);
    mid.x+=(rand()-.5)*reach;mid.z+=(rand()-.5)*reach;mid.y+=(rand()-.5)*reach*.38;
    path(a,mid,w,depth-1,rand);path(mid,b,w,depth-1,rand);
    if(depth>=3&&w>.24&&rand()<.48){
      const tip=mid.clone();
      tip.x+=(rand()-.5)*reach*3;tip.z+=(rand()-.5)*reach*3;
      tip.y=Math.max(3,mid.y-reach*(.37+rand()));
      path(mid,tip,w*.52,depth-1,rand);
    }
  }
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let lastSheet=null;
  return (time,cells,local,player,thunder)=>{
    // Shared storm time gives every driver the same distant cloud pulses.
    // Only the sky shader receives this light, leaving a dark foreground.
    let glow=0;
    for(const c of cells){
      if(!c.thunder||c.rank<2)continue;
      const period=9+c.slot*.69,phase=time+c.slot*3.173;
      const pass=Math.floor(phase/period);
      const dt=phase-pass*period-1.2-2.7*(1+Math.sin(pass*21.71+c.slot));
      if(dt<0||dt>1.18)continue;
      const range=Math.hypot(player.x-c.x,player.z-c.z);
      const amount=(Math.exp(-dt*4.1)+.52*Math.exp(-Math.abs(dt-.29)*12))/
        (1+range/3800);
      if(amount<=glow)continue;
      glow=amount;
      uniforms.sheet.value.set(c.x+Math.cos(pass*2.8)*160,85,c.z-75);
      const key=c.id+'-'+pass;
      if(dt<.16&&lastSheet!==key&&range<4000){thunder(range);lastSheet=key;}
    }
    uniforms.pulse.value=glow*uniforms.night.value*(reduced?.17:1);
    const cycle=Math.floor(time/8);
    let seed=Math.imul(cycle+31,1831565813);
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
    const age=time-cycle*8-.55-rand()*5.9;
    if(age>=0&&age<.82&&previous!==cycle){
      const targets=[...cells,...(local.bands||[])].filter(c=>c.thunder);
      previous=cycle;count=0;
      if(targets.length){
        const storm=targets[Math.floor(rand()*targets.length)];
        const end=new T.Vector3(storm.x+rand()*560-280,0,storm.z-430+rand()*460);
        const cloud=rand()<.33;
        end.y=cloud?228+rand()*100:heightAt(end.x,end.z);
        const start=end.clone();start.y=445;
        start.x+=(rand()-.5)*(cloud?1580:375);start.z+=(rand()-.5)*320;
        path(start,end,1,7,rand);
        for(let i=0;i<4;i++){
          const tip=start.clone();
          tip.x+=(rand()-.5)*670;tip.z+=(rand()-.5)*610;tip.y=215+rand()*158;
          path(start,tip,.37,5,rand);
        }
        for(const a of [pos,other,sides,power])a.needsUpdate=true;
        geometry.setDrawRange(0,count);
        uniforms.strike.value.copy(start).lerp(end,.27);
        spill.position.copy(end);spill.position.y+=27;
        dist=Math.hypot(player.x-end.x,player.z-end.z);
        if(dist<4500)thunder(dist);
      }
    }
    let intensity=0;
    if(previous===cycle&&count&&age>=0&&age<.82){
      intensity=.98*Math.exp(-age*6)+.44*Math.exp(-Math.abs(age-.205)*16);
    }
    opacity.value=intensity*(reduced?.38:1);
    bolt.visible=opacity.value>.008;
    spill.intensity=opacity.value*24600;
    uniforms.flash.value=opacity.value/(1+dist/1950);
  };
}
