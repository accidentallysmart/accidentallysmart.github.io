import * as T from './lib/three.module.min.js';
import {coreRadius} from './dynamics.js';
// Smooth noise at multiple frequencies gives the clouds and inflow the same texture.
const noise = `
uniform sampler2D grains;
uniform float clock;
uniform float flash;
uniform float night;
uniform float immersion;
float n(vec2 pos) {
  vec2 cell=floor(pos), f=fract(pos);
  return texture2D(grains,(cell+f*f*(3.-2.*f)+.5)/256.).r;
}
float field(vec2 p){
  return .47*n(p)+.28*n(p*2.3+29.)+.15*n(p*5.7)+.07*n(p*12.3)+.03*n(p*24.);
}
`;
export function atmosphere(scene){
  let seed=5027;
  const pixels=Uint8Array.from({length:65536},()=>((seed=Math.imul(seed,1664525)+1013904223)>>>24));
  const grains=new T.DataTexture(pixels,256,256,T.RedFormat);
  grains.minFilter=grains.magFilter=T.LinearFilter;
  grains.wrapS=grains.wrapT=T.RepeatWrapping;grains.needsUpdate=true;
  const uniforms={grains:{value:grains},clock:{value:0},flash:{value:0},center:{value:new T.Vector3()},night:{value:0},immersion:{value:0}};
  const sky=new T.Mesh(new T.SphereGeometry(4150,36,24),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms,
    vertexShader:`varying vec3 ray;
      void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:noise+`
    varying vec3 ray;
    uniform vec3 center;
    void main(){
      vec3 r=normalize(ray);
      vec2 point=r.xz/(max(r.y,0.)+.085);
      vec2 p=point*1.62+cameraPosition.xz*.003;
      float a=field(p+vec2(.03,.07)*clock);
      float b=field(p*1.85+a*2.6-vec2(.09,.03)*clock);
      float shadow=smoothstep(.23,.87,a*.75+b*.5);
      float glow=pow(max(0.,dot(r,normalize(vec3(-.55,.1,-1.)))),7.);
      vec3 horizon=mix(vec3(.66,.72,.7),vec3(1.,.765,.46),glow);
      vec3 clouds=mix(vec3(.43,.56,.58),vec3(.065,.102,.145),shadow);
      clouds+=glow*vec3(.77,.47,.23)*(1.-shadow);
      float shelf=length(cameraPosition.xz+point*450.-center.xz);
      clouds*=.55+.45*smoothstep(50.,1150.,shelf);
      vec3 color=mix(horizon,clouds,smoothstep(-.005,.14+.15*(a-.4),r.y));
      vec3 dark=vec3(.043,.084,.165)*(.45+1.55*(1.-shadow));
      dark+=vec3(.73,.31,.1)*pow(1.-min(1.,abs(r.y)*4.),8.)*(.26+.42*glow);
      color=mix(color,dark,night);
      color=mix(color,vec3(.125,.135,.145)*(.9-.6*night),immersion);
      color+=vec3(.54,.71,1.)*flash*(1.-shadow*.65);
      gl_FragColor=vec4(color,1.);
    }`
  }));
  sky.renderOrder=-20;scene.add(sky);
  function cell(){
  const swirl=new T.Group();scene.add(swirl);
  const params={...uniforms,clock:{value:0},core:{value:30},rope:{value:0},cone:{value:0},broad:{value:0},
    base:{value:0},density:{value:1},funnel:{value:1},dust:{value:1}};
  // A soft rotating cloud shelf joins each funnel to the overcast.
  const base=new T.Mesh(new T.PlaneGeometry(1750,1750),new T.ShaderMaterial({
    uniforms:params,transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:`varying vec2 v;
    void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:noise+`
    varying vec2 v;uniform float density;
    void main(){
      float d=length(v);
      float rot=clock*.055-d*3.;
      vec2 p=mat2(cos(rot),sin(rot),-sin(rot),cos(rot))*v;
      float curl=field(p*8.+field(p*3.)*2.);
      float band=field(p*11.+vec2(d*8.,clock*.027));
      vec3 wall=mix(vec3(.054,.08,.113),vec3(.42,.5,.52),curl*band*1.35);
      wall*=1.-.72*night;
      gl_FragColor=vec4(wall+.43*flash,(1.-smoothstep(.33,1.,d+curl*.21))*density*.91);
    }`
  }));
  base.position.y=382;base.rotation.x=-Math.PI/2;base.renderOrder=-3;swirl.add(base);
  // Under the rain core a translucent, wind-sheared shaft descends from
  // the shelf cloud. Its position follows the radar precipitation field.
  const shaft=new T.Mesh(new T.CylinderGeometry(375,264,405,26,1,true),new T.ShaderMaterial({
    uniforms:{...params,rainfall:{value:0}},depthWrite:false,transparent:true,side:T.FrontSide,
    vertexShader:`varying vec3 tex;
    void main(){tex=position;vec3 p=position;p.x+=.21*p.y;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader:noise+`
      uniform float rainfall;
      varying vec3 tex;
      void main(){
        float h=tex.y/405.+.5;
        float streaks=field(tex.xz*.015+vec2(clock*.1,-clock*.056)+h*.41);
        float stratus=field(tex.xz*.005+.0007*tex.yy+clock*.034);
        float edge=smoothstep(0.,.18,h)*(1.-smoothstep(.84,1.,h));
        float a=rainfall*edge*smoothstep(.24,.78,streaks*.5+stratus*.5);
        vec3 col=mix(vec3(.18,.24,.27),vec3(.53,.62,.63),streaks)*(1.-.73*night);
        gl_FragColor=vec4(col+flash*.33,a*.63);
      }`
  }));
  shaft.renderOrder=-2;swirl.add(shaft);
  const funnels=[];
  for(let layer=0;layer<3;layer++){
    const geo=new T.CylinderGeometry(1,1,1,52,42,true);
    const material=new T.ShaderMaterial({
      uniforms:{...params,layer:{value:layer}},transparent:true,depthWrite:false,side:T.FrontSide,
      vertexShader:noise+`
      uniform float layer,core,base,rope,cone,broad;
      varying vec2 coord;
      varying float proximity;
      varying vec3 surface;
      void main(){
        float h=uv.y;
        float y=mix(base,520.,h);
        // A single deforming wall. A warning or intensity change never
        // swaps geometry. Wind radius and visible ground radius agree.
        float lift=base/360.;
        float radius=core*(1.-.92*lift)+(12.+45.*cone)*(1.-.77*rope)*h
                     + (65.+48.*broad)*pow(h,3.5)+260.*pow(h,8.);
        if(layer>1.5){y=h*(43.+core*.39);radius=core*(1.52-h*.57)+11.*(1.-h);}
        else radius*=1.+layer*.19;
        vec2 norm=position.xz;
        float turbulence=n(6.*norm+vec2(h*8.+clock*.6,h*11.-clock*.4));
        radius*=.90+.2*turbulence;
        vec2 bend=vec2(sin(y*.009+clock*.2)-sin(clock*.2),sin(y*.015))*21.+vec2(y*.16,0.);
        bend+=vec2(sin(h*10.+clock*.43)-sin(clock*.43),sin(h*8.))*(1.-cone+rope)*27.;
        bend*=1.-.56*broad;
        vec3 p=vec3(norm.x*radius+bend.x,y,norm.y*radius+bend.y);
        coord=uv;surface=vec3(norm.x,h,norm.y);
        proximity=length((modelViewMatrix*vec4(p,1.)).xyz);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
      fragmentShader:noise+`
      varying vec2 coord;
      varying vec3 surface;
      varying float proximity;
      uniform float layer,funnel,dust,base;
      void main(){
        float h=coord.y;
        // Rotate the cylinder normal to sample continuous noise all the
        // way round the wall, including where the UVs wrap from 1 to 0.
        float spin=.49*clock-.96*h+layer*.77;
        vec2 flow=mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*surface.xz;
        float rise=(layer>1.5?6.:26.)*h-clock*.64;
        vec2 p=flow*4.6+vec2(2.*h,rise);
        float f=field(p+field(p*.28)*2.);
        float bands=field(vec2(flow.y*3.+rise*.33,flow.x*3.+rise*1.8));
        float light=.41-.32*surface.x+.17*surface.z;
        float streak=field(vec2(p.x*1.9,p.y*.55)+bands*2.);
        f=.67*f+.33*streak;
        vec3 color=mix(vec3(.046,.072,.106),vec3(.53,.6,.61),light*.54+f*.4+bands*.17);
        color*=.66+.48*f;
        float alpha=(layer<.5?.96:smoothstep(.32,.87,f)*.82)*(1.-smoothstep(.67,1.,h));
        if(layer>1.5){
          color=mix(vec3(.15,.13,.10),vec3(.52,.435,.31),f);
          alpha=smoothstep(.15,.73,f)*pow(1.-h,1.9);
        }
        // Feather the condensation tip in clear air, keeping the wall
        // solid to ground level once it merges with the debris cloud.
        float tip=mix(1.,smoothstep(0.,.085,h+.04*(f-.5)),smoothstep(0.,32.,base));
        alpha*=layer>1.5?dust*.92:funnel*tip;
        alpha*=smoothstep(.12,2.5,proximity);
        color*=.66+.34*smoothstep(0.,.22,h);
        color=mix(color,color*vec3(.18,.22,.32),night);
        gl_FragColor=vec4(color+flash*.32,alpha);
      }`
    });
    // Explicit back-to-front passes prevent the far wall drawing over
    // half the near wall where the first and last cylinder strips meet.
    const back=new T.ShaderMaterial({uniforms:material.uniforms,side:T.BackSide,
      vertexShader:material.vertexShader,fragmentShader:material.fragmentShader,transparent:true,depthWrite:false});
    const group=new T.Group();
    for(const pass of [back,material]){
      const mesh=new T.Mesh(geo,pass);mesh.frustumCulled=false;
      mesh.renderOrder=layer*2+(pass===material?1:0);group.add(mesh);
    }
    swirl.add(group);funnels.push(group);
  }
  const debris=new T.InstancedMesh(new T.BoxGeometry(1,1,1),new T.MeshBasicMaterial({color:0x362e26}),165);
  debris.frustumCulled=false;swirl.add(debris);
  const debrisColors=[0x3c352b,0x908067,0x45493a,0xc5bba2,0x7c5943];
  for(let i=0;i<debris.count;i++)debris.setColorAt(i,new T.Color(debrisColors[i%5]));
  debris.material.color.setHex(0xffffff);
  const dummy=new T.Object3D();
  return function updateStorm(s,t){
    swirl.visible=!!s;
    if(!s)return;
    swirl.position.set(s.x,0,s.z);
    const radius=coreRadius(s);
    // Per-track time never wraps during a funnel's lifetime.
    t=s.age??t;
    params.clock.value=t;
    params.core.value=radius;
    params.density.value=s.life;
    shaft.material.uniforms.rainfall.value=s.rain||0;
    shaft.position.set((s.sign||1)*127,202,-280);
    shaft.visible=s.rain>.04;
    for(const key of ['base','rope','broad','cone','funnel','dust'])params[key].value=s[key];
    funnels.forEach((mesh,i)=>mesh.visible=(i===2?s.dust:s.funnel)>.001);
    debris.visible=s.dust>.001;
    if(!debris.visible)return;
    for(let i=0;i<debris.count;i++){
      const h=(i*17+t*(7+i%18))%152;
      const a=i*733+t*(.63+i%7*.1);
      const r=radius*(.51+i%49*.019)+h*.22;
      dummy.position.set(Math.sin(a)*r+h*.1,h,Math.cos(a)*r);
      dummy.rotation.set(a*2.9,i,a);
      const scale=Math.min(1,h*.3,(152-h)*.05);
      dummy.scale.set(1.2+i%4,.16+i%2*.1,.46+i%3*.23).multiplyScalar(scale*s.dust);
      dummy.updateMatrix();debris.setMatrixAt(i,dummy.matrix);
    }
    debris.instanceMatrix.needsUpdate=true;
  };
  }
  // A local layer of swirling dust hides the far horizon inside a wide
  // vortex. Depth testing keeps the vehicle and nearby debris readable.
  const veil=new T.Mesh(new T.SphereGeometry(24,22,14),new T.ShaderMaterial({
    uniforms,transparent:true,side:T.BackSide,depthWrite:false,
    vertexShader:`varying vec3 dir;
      void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:noise+`
      varying vec3 dir;
      void main(){
        vec3 d=normalize(dir);
        vec2 q=vec2(d.x+d.z*.75,d.y-d.z*.45)*2.2+vec2(-clock*1.9,clock*.28);
        float f=field(q+field(q*1.6+clock*.26)*.8);
        vec3 col=mix(vec3(.085,.085,.088),vec3(.385,.316,.24),f);
        col*=1.-night*.69;
        float depth=smoothstep(-.16,.04,d.y+.074*(f-.5));
        gl_FragColor=vec4(col+flash*.29,immersion*depth*(.34+.7*f));
      }`
  }));
  veil.renderOrder=7;scene.add(veil);
  const columns=new Map();
  const drops=new Float32Array(6*480),rainGeo=new T.BufferGeometry();
  for(let k=0;k<drops.length;k+=6){
    drops[k]=drops[k+3]=Math.random()*44-22; drops[k+1]=Math.random()*25-4;
    drops[k+2]=drops[k+5]=Math.random()*44-22;
  }
  rainGeo.setAttribute('position',new T.BufferAttribute(drops,3));
  const rain=new T.LineSegments(rainGeo,new T.LineBasicMaterial({transparent:true,opacity:.24,color:0xb7ceec,depthWrite:false}));
  rain.frustumCulled=false;scene.add(rain);
  const hail=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),new T.MeshBasicMaterial({color:0xdeecfb}),165);
  hail.frustumCulled=false;scene.add(hail);
  const bolt=new T.Line(new T.BufferGeometry(),new T.LineBasicMaterial({color:0xeeefff,fog:false}));
  scene.add(bolt);bolt.visible=false;
  // Wind-driven chaff close to the truck makes lateral drift and lift
  // visible inside the funnel, where the horizon is obscured.
  const fragments=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),96);
  const chip=new T.Object3D();
  const bits=Array.from({length:fragments.count},(_,i)=>{
    fragments.setColorAt(i,new T.Color([0x766246,0x3c352c,0xaa9367,0x636239,0xc5b39d][i%5]));
    return new T.Vector3();
  });
  fragments.frustumCulled=false;
  scene.add(fragments);
  let lastFlash=-1;
  return function updateWeather(s,camera,t,dt,thunder,cells,p){
    uniforms.clock.value=t;
    const nearest=cells.reduce((a,b)=>Math.hypot(a.x-camera.position.x,a.z-camera.position.z) <
      Math.hypot(b.x-camera.position.x,b.z-camera.position.z)?a:b);
    uniforms.center.value.set(nearest.x,0,nearest.z);
    const occupied=new Set();
    let immersion=0;
    for(const front of cells){
      if(!columns.has(front.slot))columns.set(front.slot,cell());
      occupied.add(front.slot);
      columns.get(front.slot)(front,t);
      const r=Math.hypot(front.x-p.x,front.z-p.z)/front.radius;
      immersion=Math.max(immersion,front.dust*Math.min(1,Math.max(0,1.6-r)));
    }
    columns.forEach((fn,i)=>{if(!occupied.has(i))fn(null,t);});
    uniforms.immersion.value=s.immersion=immersion;
    veil.position.copy(camera.position);veil.visible=immersion>.015;
    uniforms.night.value=s.night||0;
    sky.position.copy(camera.position);rain.position.copy(camera.position);
    // Use the shared clock so a bolt strikes the same field for every driver.
    const interval=Math.floor((s.time||t)/12);
    let state=Math.imul(interval+1,1831565813);
    const rand=()=>((state=Math.imul(state,1664525)+1013904223)>>>0)/4294967296;
    const age=(s.time||t)%12-2-rand()*7;
    const fronts=cells.filter(c=>c.thunder);
    uniforms.flash.value=age<0||!fronts.length?0:Math.max(0,.55-age*2.8);
    if(fronts.length&&age>=0&&age<.25&&lastFlash!==interval){
      lastFlash=interval;
      const front=fronts[Math.floor(rand()*fronts.length)];
      const v=new T.Vector3(front.x+500-rand()*1000,0,front.z+250-rand()*600),points=[v.clone()];
      while(v.y<520){v.add(new T.Vector3((rand()-.58)*43,22,(rand()-.5)*18));points.push(v.clone());}
      bolt.geometry.dispose();bolt.geometry=new T.BufferGeometry().setFromPoints(points);
      thunder(Math.hypot(p.x-points[0].x,p.z-points[0].z));
    }
    bolt.visible=uniforms.flash.value>.08;
    s.flash=uniforms.flash.value;
    const wx=p.windX-p.vx+4,wz=p.windZ-p.vz;
    const wy=Math.min(24,(1-p.load)*31)-25-p.rise;
    const wrap=v=>v-44*Math.floor((v+22)/44);
    for(let k=0;k<drops.length;k+=6){
      drops[k]=wrap(drops[k]+dt*wx);
      drops[k+2]=wrap(drops[k+2]+dt*wz);
      drops[k+1]+=dt*wy;
      drops[k+1]-=25*Math.floor((drops[k+1]+4)/25);
      drops[k+3]=drops[k]-wx*.023;
      drops[k+4]=drops[k+1]-wy*.023;
      drops[k+5]=drops[k+2]-wz*.023;
    }
    const intensity=Math.max(0,Math.min(1,(p.wind-54)/75));
    fragments.count=Math.round(intensity*bits.length);
    fragments.visible=fragments.count>0;
    fragments.position.copy(camera.position);
    for(let i=0;i<fragments.count;i++){
      const bit=bits[i];
      if(bit.lengthSq()===0)bit.set(Math.sin(i*557)*19,i%19-6,Math.cos(i*51)*18);
      const speed=.36+(i%9)*.056;
      bit.x=wrap(bit.x+dt*(wx*speed+7*Math.sin(t+i)));
      bit.z=wrap(bit.z+dt*(wz*speed+7*Math.cos(t+i)));
      bit.y=wrap(bit.y+dt*((1-p.load)*17+4*Math.sin(i+t)-p.rise));
      chip.position.copy(bit);
      chip.rotation.set(i+t*6,i+t*3,i*3+t*8);
      const size=.09+(i%7)*.075;
      chip.scale.set(size,.032,size*.36).multiplyScalar(Math.min(1,bit.length()*.15));
      chip.updateMatrix();fragments.setMatrixAt(i,chip.matrix);
    }
    fragments.instanceMatrix.needsUpdate=true;
    rainGeo.attributes.position.needsUpdate=true;
    rain.material.opacity=.45*s.local.rain;
    rain.visible=s.local.rain>.03;
    hail.count=Math.round(s.local.hail*2.5);
    hail.visible=hail.count>0;
    hail.position.copy(camera.position);
    for(let i=0;i<hail.count;i++){
      const k=i*6;
      chip.position.set(drops[k]*.7,drops[k+1]*.75,drops[k+2]*.7);
      chip.scale.setScalar(s.local.hail*.0006);
      chip.updateMatrix();hail.setMatrixAt(i,chip.matrix);
    }
    if(hail.visible)hail.instanceMatrix.needsUpdate=true;
  };
}
