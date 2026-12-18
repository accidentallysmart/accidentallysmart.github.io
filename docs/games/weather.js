import * as T from './lib/three.module.min.js';
import {heightAt} from './elevation.js';
import {lightning} from './lightning.js';
import {coreRadius,CLOUD_BASE,UPDRAFT_TOP} from './dynamics.js';
import {cloudCover} from './fronts.js';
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
export function atmosphere(scene,backdrop){
  let seed=5027;
  const pixels=Uint8Array.from({length:65536},()=>((seed=Math.imul(seed,1664525)+1013904223)>>>24));
  const grains=new T.DataTexture(pixels,256,256,T.RedFormat);
  grains.minFilter=grains.magFilter=T.LinearFilter;
  grains.wrapS=grains.wrapT=T.RepeatWrapping;grains.needsUpdate=true;
  const uniforms={strike:{value:new T.Vector3()},sunDir:{value:new T.Vector3()},dusk:{value:0},grains:{value:grains},clock:{value:0},flash:{value:0},night:{value:0},immersion:{value:0}};
  uniforms.sheet={value:new T.Vector3()};
  uniforms.pulse={value:0};
  // Project rays onto a fixed weather map, avoiding a full eight-cell
  // search for every screen pixel. The texture extends past the cliffs.
  const size=80,fieldData=new Uint8Array(size*size);
  const deck=new T.DataTexture(fieldData,size,size,T.RedFormat);
  deck.magFilter=deck.minFilter=T.LinearFilter;
  uniforms.deck={value:deck};
  uniforms.here={value:.55};
  let lastDeck;
  const sky=new T.Mesh(new T.SphereGeometry(4150,36,24),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms,
    vertexShader:`varying vec3 ray;
      void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:noise+`
    varying vec3 ray;
    uniform vec3 sunDir,strike,sheet;
    uniform float dusk,pulse,here;
    uniform sampler2D deck;
    void main(){
      vec3 r=normalize(ray);
      vec2 point=r.xz/(max(r.y,0.)+.093);
      vec2 projected=cameraPosition.xz+point*max(100.,635.-cameraPosition.y);
      vec2 p=projected*.0028;
      float a=field(p+vec2(.03,.07)*clock);
      float b=field(p*1.85+a*2.6-vec2(.09,.03)*clock);
      float cover=texture2D(deck,.5+projected/12400.).r;
      float highCover=texture2D(deck,.5+(projected+point*340.)/12400.).r;
      // A lower shelf and a taller, sheared cloud bank keep a distant
      // storm connected to its funnel from either side of the region.
      vec2 shelf=cameraPosition.xz+point*max(75.,440.-cameraPosition.y);
      float lower=texture2D(deck,.5+shelf/12400.).r;
      float tower=texture2D(deck,.5+(projected+point*655.)/12400.).r;
      float anvil=max(highCover*.95,tower*.87);
      cover=max(cover,smoothstep(.49,.97,lower)*.95);
      // Keep a blue window over clear towns, without erasing distant
      // towers. Under a thunderstorm the local deck extends to the horizon.
      float overhead=smoothstep(.08,.58,r.y);
      float gap=1.-smoothstep(.14,.31,here);
      cover*=1.-gap*overhead*.96;
      cover=max(cover,here*smoothstep(.63,.97,here)*smoothstep(.01,.28,r.y));
      anvil*=1.-gap*overhead;
      float body=.66*a+.34*b;
      float opacity=smoothstep(.68,.85,body+cover*.58)*(1.-gap*overhead);
      float shadow=smoothstep(.27,.91,body+.23*cover);
      float alignSun=dot(r,sunDir);
      float glow=pow(max(0.,alignSun),7.);
      float rim=pow(1.-min(1.,abs(r.y)),6.);
      vec3 horizon=mix(vec3(.75,.836,.893),vec3(1.,.765,.46),glow);
      vec3 azure=mix(horizon,vec3(.108,.37,.697),pow(max(r.y,0.),.51));
      float veil=smoothstep(.43,.82,b+.19*highCover)*highCover*(1.-gap*overhead);
      azure=mix(azure,vec3(.83,.888,.94),veil*.68);
      float rolls=field(r.xz*17.+r.y*14.+vec2(clock*.014,-clock*.031)+b*1.65);
      float edge=smoothstep(.49,.79,anvil+.39*(rolls-.46));
      vec3 towers=mix(vec3(.95,.956,.94),vec3(.23,.29,.36),smoothstep(.34,1.,rolls*.56+anvil*.61));
      azure=mix(azure,towers,edge*smoothstep(.01,.16,r.y));
      vec3 fair=mix(vec3(.99,.974,.92),vec3(.45,.552,.677),shadow);
      vec3 thunder=mix(vec3(.49,.59,.62),vec3(.064,.097,.131),shadow);
      vec3 clouds=mix(fair,thunder,smoothstep(.41,.98,cover));
      clouds+=glow*vec3(.77,.47,.23)*(1.-shadow);
      clouds+=vec3(.29,.245,.18)*(1.-opacity)*(.44+glow);
      vec3 color=mix(azure,clouds,opacity*smoothstep(.008,.14+.15*(a-.4),r.y));
      color=mix(color,vec3(.59,.21,.25)+vec3(.56,.36,.12)*glow,dusk*rim*.72);
      color+=vec3(1.,.77,.42)*(smoothstep(.99915,.99968,alignSun)+.26*pow(max(0.,alignSun),74.))*(1.-shadow*opacity)*(1.-edge*.78);
      vec3 dark=vec3(.012,.022,.048)*(.31+1.09*(1.-shadow));
      dark+=vec3(.017,.031,.034)*rim*(.58+.32*sin(r.x*19.+r.z*8.));
      // Distant stars remain fixed while the broken cloud deck moves.
      vec2 stars=r.xz/(r.y+1.03)*480.;
      float glint=n(floor(stars));
      dark+=vec3(.68,.78,1.)*smoothstep(.986,1.,glint)*
        (1.-smoothstep(.08,.52,length(fract(stars)-.5)))*
        (1.-opacity)*(1.-edge)*smoothstep(.04,.24,r.y);
      float moon=max(0.,dot(-sunDir,r));
      dark+=vec3(.54,.73,.95)*(.3*pow(moon,54.)+smoothstep(.9991,.99965,moon))*(1.-opacity*.96);
      color=mix(color,dark,night);
      color=mix(color,vec3(.125,.135,.145)*(.9-.6*night),immersion);
      float hit=max(0.,dot(r,normalize(strike-cameraPosition)));
      float burst=pow(hit,14.)*.61+pow(hit,63.)*.9;
      color+=vec3(.54,.67,1.)*flash*(.16+burst)*(1.39-shadow*.85);
      // Sheet lightning lights the far cloud bank behind the condensation.
      float facing=max(0.,dot(r,normalize(sheet-cameraPosition)));
      float backlight=pulse*pow(facing,5.)*(.45+.73*rim)*(.6+.8*(1.-shadow));
      color+=mix(vec3(.12,.65,.69),vec3(.47,.55,1.),smoothstep(.26,.72,b))*backlight;
      gl_FragColor=vec4(color,1.);
    }`
  }));
  sky.renderOrder=-20;backdrop.add(sky);
  const rainSheets=[];
  function cell(){
  const swirl=new T.Group();scene.add(swirl);
  const params={...uniforms,lowering:{value:0},clock:{value:0},core:{value:30},rope:{value:0},cone:{value:0},broad:{value:0},
    split:{value:0},base:{value:0},density:{value:1},funnel:{value:1},dust:{value:1}};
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
      wall*=1.-.95*night;
      float inCloud=smoothstep(195.,365.,cameraPosition.y);
      gl_FragColor=vec4(wall+.43*flash*(1.-night*.84),(1.-smoothstep(.33,1.,d+curl*.21))*density*(.91-.73*inCloud));
    }`
  }));
  base.position.y=CLOUD_BASE;base.rotation.x=-Math.PI/2;base.renderOrder=-3;swirl.add(base);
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
        gl_FragColor=vec4(col*(1.-.71*night)+flash*vec3(.14,.21,.34),a*.63);
      }`
  }));
  shaft.renderOrder=-2;swirl.add(shaft);
  // A rotating lowering beneath the updraft. The wall persists even
  // when there is no visible funnel or debris at the ground.
  const wall=new T.Mesh(new T.CylinderGeometry(1,1,1,54,16,true),new T.ShaderMaterial({
    uniforms:params,transparent:true,depthWrite:false,side:T.FrontSide,
    vertexShader:noise+`
      varying vec3 flow;
      uniform float lowering,core;
      void main(){
        float h=uv.y;
        vec2 d=position.xz;
        float angle=clock*.076-h*.52;
        vec2 q=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*d;
        float billow=field(q*3.+h*1.2);
        float radius=(148.+core*.73+250.*h*h)*(1.+.48*(billow-.5));
        float y=386.+h*67.-lowering*(1.-h)*(88.+billow*110.);
        flow=vec3(q,h);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(d.x*radius,y,d.y*radius,1.);
      }`,
    fragmentShader:noise+`
      varying vec3 flow;
      uniform float lowering;
      void main(){
        float h=flow.z;
        float a=field(flow.xy*9.+h*3.+field(flow.xy*3.)*1.9);
        float f=field(flow.xy*18.+vec2(h*9.,clock*.064)+a*2.);
        vec3 col=mix(vec3(.055,.077,.12),vec3(.405,.46,.495),a*f*1.85);
        float edge=smoothstep(.03,.37,h+.25*(a-.5))*(1.-smoothstep(.61,1.,h));
        gl_FragColor=vec4(col*(1.-night*.98)+flash*.07,edge*lowering*.98);
      }`
  }));
  wall.renderOrder=-1;wall.frustumCulled=false;swirl.add(wall);
  const satellites=[];
  function satellite(){
    const mesh=new T.Mesh(new T.CylinderGeometry(1,1,1,22,18,true),new T.ShaderMaterial({
      uniforms:{...params,foot:{value:new T.Vector2()},strength:{value:0},radius:{value:0}},
      side:T.FrontSide,transparent:true,depthWrite:false,
      vertexShader:noise+`
        uniform vec2 foot;
        uniform float radius,split;
        varying vec3 tex;
        void main(){
          float h=uv.y;
          vec2 swirl=vec2(sin(clock*.84+h*7.),cos(clock*.84+h*7.));
          vec2 p=foot*(1.-h*h*.82)+swirl*h*17.+position.xz*radius*(.7+1.7*h*h+split*.31);
          p.x+=split*h*26.;
          tex=vec3(position.xz,h);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p.x,h*mix(84.+radius*3.6,285.,split),p.y,1.);
        }`,
      fragmentShader:noise+`
        uniform float strength;
        varying vec3 tex;
        void main(){
          float f=field(tex.xy*2.7+vec2(clock*1.8,tex.z*7.-clock));
          vec3 col=mix(vec3(.19,.148,.104),vec3(.61,.69,.73),smoothstep(.0,.27,tex.z))*(.44+.64*f);
          gl_FragColor=vec4(col*(1.-night*.986)+flash*.03,strength*(1.-smoothstep(.48,1.,tex.z)));
        }`
    }));
    mesh.frustumCulled=false;mesh.renderOrder=6;swirl.add(mesh);return mesh;
  }
  const funnels=[];
  for(let layer=0;layer<3;layer++){
    const geo=new T.CylinderGeometry(1,1,1,52,42,true);
    const material=new T.ShaderMaterial({
      uniforms:{...params,layer:{value:layer}},transparent:true,depthWrite:false,side:T.FrontSide,
      vertexShader:noise+`
      uniform float layer,core,base,rope,cone,broad,split;
      uniform vec3 strike;
      varying vec2 toLight;
      varying vec2 coord;
      varying float proximity;
      varying vec3 surface;
      void main(){
        float h=uv.y;
        float y=mix(base,${UPDRAFT_TOP.toFixed(1)},h);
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
        radius*=1.-.45*split*(1.-smoothstep(.14,.42,h));
        vec2 bend=vec2(sin(y*.009+clock*.2)-sin(clock*.2),sin(y*.015))*21.+vec2(y*.16,0.);
        bend+=vec2(sin(h*10.+clock*.43)-sin(clock*.43),sin(h*8.))*(1.-cone+rope)*27.;
        bend*=1.-.56*broad;
        vec3 p=vec3(norm.x*radius+bend.x,y,norm.y*radius+bend.y);
        toLight=strike.xz-(modelMatrix*vec4(p,1.)).xz;
        coord=uv;surface=vec3(norm.x,h,norm.y);
        proximity=length((modelViewMatrix*vec4(p,1.)).xyz);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
      fragmentShader:noise+`
      varying vec2 coord;
      varying vec3 surface;
      varying float proximity;
      uniform float layer,funnel,dust,base,split;
      varying vec2 toLight;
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
        float gap=1.-smoothstep(.185,.37,h+.08*(f-.5));
        alpha*=1.-smoothstep(.03,.78,split)*(layer>1.5?.83:gap*.99);
        alpha*=smoothstep(.12,2.5,proximity);
        color*=.66+.34*smoothstep(0.,.22,h);
        color=mix(color,color*vec3(.006,.011,.021),night);
        float sideLight=dot(surface.xz,toLight/max(1.,length(toLight)));
        float lightWrap=smoothstep(-.55,.93,sideLight+.45*(f-.5));
        vec3 reflected=vec3(.56,.71,1.)*flash*(.09+lightWrap*(.26+.44*f));
        if(layer<.5)alpha=min(1.,alpha*(1.+night*.055));
        gl_FragColor=vec4(color+reflected*(1.-.93*night),alpha);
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
    swirl.position.set(s.x,heightAt(s.x,s.z),s.z);
    const radius=coreRadius(s);
    // Per-track time never wraps during a funnel's lifetime.
    t=s.age??t;
    params.clock.value=t;
    params.core.value=radius;params.split.value=s.split||0;
    params.density.value=s.life;params.lowering.value=s.wall??.8;
    wall.visible=params.lowering.value>.01;
    const subs=s.vortices||[];
    while(satellites.length<subs.length)satellites.push(satellite());
    satellites.forEach((m,i)=>{
      const sub=subs[i];m.visible=!!sub;
      if(sub){
        m.position.y=heightAt(sub.x,sub.z)-swirl.position.y;
        const u=m.material.uniforms;
        u.foot.value.set(sub.x-s.x,sub.z-s.z);u.radius.value=sub.radius;u.strength.value=sub.opacity;
      }
    });
    if(!rainSheets.length){
      for(let i=0;i<12;i++){
        const src=shaft.material;
        const sheet=new T.Mesh(shaft.geometry,new T.ShaderMaterial({
          uniforms:{...uniforms,rainfall:{value:0}},transparent:true,depthWrite:false,
          vertexShader:src.vertexShader,fragmentShader:src.fragmentShader
        }));
        sheet.renderOrder=-2;scene.add(sheet);rainSheets.push(sheet);
      }
    }
    shaft.scale.set(s.rainScale||1,1,s.rainScale||1);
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
        col*=1.-night*.95;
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
  // Snow and ice pellets reuse the local particle positions and drift.
  const grainsGeo=new T.BufferGeometry();
  grainsGeo.setAttribute('position',new T.InterleavedBufferAttribute(new T.InterleavedBuffer(drops,6),3,0));
  const flakes=new T.Points(grainsGeo,new T.PointsMaterial({color:0xe7f4ff,transparent:true,opacity:.82,depthWrite:false}));
  flakes.frustumCulled=false;scene.add(flakes);
  const hail=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),new T.MeshBasicMaterial({color:0xdeecfb}),165);
  hail.frustumCulled=false;scene.add(hail);
  const strike=lightning(scene,uniforms);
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

  function updateWeather(s,camera,t,dt,thunder,cells,p){
    uniforms.clock.value=t;
    const overhead=Math.max(s.local.cover??.55,Math.min(1,s.local.rain*2.4));
    uniforms.here.value+=(overhead-uniforms.here.value)*(dt?1-Math.exp(-dt*3):1);
    const stamp=Math.floor(s.time*2);
    if(lastDeck!==stamp){
      lastDeck=stamp;
      for(let j=0;j<size;j++)for(let i=0;i<size;i++){
        const x=((i+.5)/size-.5)*12400,z=((j+.5)/size-.5)*12400;
        fieldData[j*size+i]=Math.round(255*cloudCover(x,z,s.time,cells,s.local.bands||[]));
      }
      deck.needsUpdate=true;
    }
    const occupied=new Set();
    let immersion=0;
    for(const front of cells){
      if(!columns.has(front.slot))columns.set(front.slot,cell());
      occupied.add(front.slot);
      columns.get(front.slot)(front,t);
      const r=Math.hypot(front.x-p.x,front.z-p.z)/front.radius;
      const airborne=Math.min(1,(p.altitude||0)/125);
      immersion=Math.max(immersion,front.dust*(1-airborne*.86)*Math.min(1,Math.max(0,1.6-r)));
    }
    columns.forEach((fn,i)=>{if(!occupied.has(i))fn(null,t);});
    uniforms.immersion.value=s.immersion=immersion;
    veil.position.copy(camera.position);veil.visible=immersion>.015;
    uniforms.night.value=s.night||0;
    const angle=s.day?.angle??1.1;
    uniforms.sunDir.value.set(Math.cos(angle),Math.sin(angle),-.46).normalize();
    uniforms.dusk.value=s.day?.dusk||0;
    rainSheets.forEach((sheet,i)=>{
      const b=s.local.bands?.[i];
      sheet.visible=!!b&&Math.hypot(b.x-p.x,b.z-p.z)<3300;
      if(!sheet.visible)return;
      sheet.material.uniforms.rainfall.value=b.intensity;
      sheet.position.set(b.x,201,b.z);sheet.scale.set(b.rx/460,1,b.rz/460);
    });
    sky.position.copy(camera.position);rain.position.copy(camera.position);
    strike(s.time||0,cells,s.local,p,thunder);
    s.flash=uniforms.flash.value;
    s.strike=s.flash>.02?uniforms.strike.value:null;
    const snow=s.local.kind==='snow',sleet=s.local.kind==='sleet';
    const wx=p.windX-p.vx+4,wz=p.windZ-p.vz;
    const wy=Math.min(24,(1-p.load)*31)-(snow?2:sleet?11:25)-p.rise;
    const wrap=v=>v-44*Math.floor((v+22)/44);
    for(let k=0;k<drops.length;k+=6){
      drops[k]=wrap(drops[k]+dt*(wx+(snow?Math.cos(k+t*2):0)));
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
    rain.material.opacity=.45*s.local.rain*(1+s.flash);
    rain.visible=s.local.rain>.03&&!snow&&!sleet;
    flakes.visible=snow||sleet;
    if(flakes.visible){
      flakes.position.copy(camera.position);
      flakes.material.size=snow?.085:.04;
      grainsGeo.setDrawRange(0,Math.round(480*Math.sqrt(s.local.rain)));
      grainsGeo.attributes.position.data.needsUpdate=true;
    }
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
  }
  updateWeather.deck=deck;
  return updateWeather;
}
