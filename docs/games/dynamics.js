// Vehicle motion in metres, seconds and radians. Forecast winds are in mph.
// A tire can only transmit force while it carries weight. Wind and inertia
// keep moving the truck even when the wheels have lost contact.
const G=9.81, MPH=0.44704;
export const MAP_EDGE=3390;
export const CLOUD_BASE=382, UPDRAFT_TOP=520, MAX_ALTITUDE=600;
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x);};
export const fleet=[
  {name:'Scout',speed:44,armor:1,mass:1950,turn:1.65,cost:0,color:0xdc782c},
  {name:'Rally',speed:58,armor:1.18,mass:2190,turn:2,cost:2600,color:0x119a94},
  {name:'Bastion',speed:51,armor:2.25,mass:3540,turn:1.32,cost:7800,color:0xe3d7a1},
  {name:'Dominator V1',speed:48,armor:1.55,mass:2750,turn:1.55,cost:8500,color:0xd82a23,hydraulics:1.8,lowerOnly:true,gear:'Lowering suspension · No anchors'},
  {name:'Dominator V2',speed:44,armor:2.05,mass:3320,turn:1.44,cost:14500,color:0x363b44,gear:"Lowering suspension + spikes",hydraulics:2.1,holding:181},
  {name:'Dominator V3',speed:42,armor:2.5,mass:5100,turn:1.28,cost:32500,color:0xab171c,gear:"Air suspension + skirts + spikes",hydraulics:2.4,holding:208},
  {name:'Ranger',speed:47,armor:1.25,mass:2450,turn:1.67,cost:0,color:0x3061a2,trail:true},
  {name:'TIV 1',speed:37,armor:2.85,mass:6350,turn:1.09,cost:19000,color:0x454b48,tiv:true,gear:'Four hydraulic claws',hydraulics:2.85,holding:188},
  {name:'TIV 2',speed:41,armor:3.4,mass:6400,turn:1.04,cost:48000,color:0x464c52,tiv:true,gear:'Six wheels · Wind flaps + spikes',hydraulics:3.15,holding:222},
  {name:'TIV 1 Classic',speed:36,armor:2.7,mass:5900,turn:1.14,cost:9800,color:0x292b2e,tiv:true,gear:'Original camera truck · No claws'},
  {name:'Doppler on Wheels',speed:35,armor:1.28,mass:10900,turn:.98,cost:24000,color:0xe9eff2,dow:true,gear:'DOW · Mobile velocity radar · Level to scan',hydraulics:3.2}
];
// Gameplay tuning in fleet order, independent of the purchase price.
const chassis=[
  [.77,.26,1.00,1,.21],[.64,.18,.88,1.08,.16],[.82,.24,1.13,1,.24],
  [.60,.16,.84,1.06,.18],[.68,.19,.91,1.06,.20],[.70,.21,.93,1.04,.22],
  [.84,.32,1.08,1.03,.30],[.78,.24,1.12,.98,.19],[.81,.27,1.16,.98,.23],
  [.90,.28,1.21,.97,.23],[1.19,.38,1.45,.94,.31]
];
fleet.forEach((v,i)=>{
  const [cg,clearance,drag,grip,travel]=chassis[i];
  Object.assign(v,{cg,clearance,drag,grip,travel});
});
export function surfaceAt(p,offroad){
  if(p.fording)return 'Creek';
  if(p.flood>.35)return 'Flood';
  if(p.wx?.ice>.22)return 'Ice';
  if(!offroad)return 'Pavement';
  const shoulder=Math.min(Math.abs(p.x-440*Math.round(p.x/440)),Math.abs(p.z-440*Math.round(p.z/440)));
  return shoulder<10?'Gravel':p.rain>.62?'Mud':p.rain>.22?'Wet grass':'Grass';
}
export function resetTruck(p,x,z,yaw=0){
  Object.assign(p,{x,z,yaw,vx:0,vz:0,speed:0,groundSpeed:0,hp:100,altitude:0,rise:0,grade:0,fording:false,
    rack:0,pitch:0,roll:0,spin:0,tumble:0,nod:0,steer:0,slip:0,wind:0,windX:0,windZ:0,
    parking:false,emergency:false,flood:0,anchorGrip:1,surface:"Pavement",wear:{anchors:0,glass:0,engine:0,tires:0,hydraulics:0,armor:0,lights:0,radar:0,suspension:0,battery:0},load:1,airtime:0,vortex:null,ejected:false,maxHeight:0,hit:0,shock:0,impact:'',crash:'',landing:0,wreckAge:0,ram:0,deploying:false,stress:0,hydraulicLock:0,debrisHits:0});
}
// The shader and the wind field use the same radius. Air spirals inward at
// ground level, accelerates at the wall and fans out as it rises.
export const coreRadius=c=>c.radius??(c.rank===5?80:c.rank===4?32:19)*c.width;
export function sampleWind(p,cells,t){
  let mph=7,wx=0,wz=0,lift=0,swirl=0,core=null;
  for(const c of cells){
    const dx=p.x-c.x,dz=p.z-c.z,range=Math.hypot(dx,dz);
    const contact=c.contact??Number(c.rank>=3);
    const radius=contact?120*(1-contact)+contact*coreRadius(c):120;
    const r=range/radius;
    const gust=Math.sin(t*2.8+dx*.043+dz*.039)*.055+Math.cos(t*5.1-dz*.07)*.035;
    const pressure=(c.peak-7)*Math.pow(1/Math.max(1,r),.82);
    let surge=0;
    for(const sub of c.vortices||[]){
      const d=Math.hypot(p.x-sub.x,p.z-sub.z)/sub.radius;
      surge=Math.max(surge,sub.power/(1+d*d));
    }
    const speed=7+pressure*(.97+gust)+surge;
    if(speed<=mph)continue;
    mph=speed;core=contact?c:null;
    // The centre has low tangential speed but a powerful vertical draft.
    const nx=dx/Math.max(.1,range),nz=dz/Math.max(.1,range);
    const tangent=Math.min(1,r*1.45);
    const radial=-.26+contact*(-.30+.23*tangent+1.13*smooth(((p.altitude||0)/UPDRAFT_TOP-.86)/.14));
    const eddy=Math.sin(t*1.7+dz*.053);
    wx=mph*MPH*(nz*tangent*.91+nx*radial+.12*eddy);
    wz=mph*MPH*(-nx*tangent*.91+nz*radial+.10*Math.cos(t*1.9+dx*.08));
    swirl=contact*mph/145*smooth((2.25-r)/1.6);
    lift=contact*smooth((c.peak+surge-91)/15)*((c.peak+surge)/99)**2*(1+gust)*smooth((1.95-r)/.95);
  }
  if(p.flow){
    wx+=p.flow.x;wz+=p.flow.z;
    mph=Math.max(mph,Math.hypot(wx,wz)/MPH);
  }
  return {mph,wx,wz,lift,swirl,core};
}

export function stability(p,v){
  if(p.altitude>.15)return 0;
  const side=Math.abs((p.windX||0)*Math.cos(p.yaw)+(p.windZ||0)*Math.sin(p.yaw));
  const threshold=95*Math.sqrt(v.mass/1950);
  const braced=v.holding&&p.ram>.88;
  const limit=braced?v.holding*(p.anchorGrip??1):threshold*(1+(v.dow?0:.45*p.ram));
  const strain=(p.wind+side*.32)/limit;
  return Math.round(100*clamp(Math.min(p.load,1-p.stress,1-.92*strain**2)-Math.min(.28,Math.abs(p.slip)*.018),0,1));
}
export function repairCost(p,credits,service=2500,flat=false){
  return !p.damageEnabled?0:Math.max(0,Math.min(2500,service,Math.floor(credits*.10),flat?service:Math.ceil((100-p.hp)*25)));
}
function hit(p,damage,reason,armor){
  p.shock=Math.min(1,damage*.08);
  p.hit=1;p.impact=reason;
  if(p.damageEnabled===false)return;
  const loss=damage*(p.reinforced?.67:1)/(armor*(1-.35*p.wear.armor));
  const area=reason.includes('Anchor')?'hydraulics':reason==='Collision'?'engine':reason==='Hard landing'?'tires':'glass';
  p.wear[area]=Math.min(1,p.wear[area]+loss/40);
  const secondary=area==='tires'?'suspension':area==='engine'?'lights':area==='glass'?'radar':'battery';
  p.wear[secondary]=Math.min(1,p.wear[secondary]+loss/60);
  if(area==='hydraulics')p.wear.anchors=Math.min(1,p.wear.anchors+loss/18);
  p.wear.armor=Math.min(1,p.wear.armor+loss/130);
  p.hp=Math.max(0,p.hp-loss);
  if(!p.hp&&!p.crash)p.crash=reason;
}

export function toggleHydraulics(p,v){
  if(!v.hydraulics||!p.hp)return '';
  if(p.deploying){p.deploying=false;return v.dow?'Stowing radar':v.lowerOnly?'Raising chassis':'Retracting anchors';}
  if(p.wear.hydraulics>=.95)return 'Hydraulic failure · Service in Field desk';
  if(p.hydraulicLock>0)return 'Pressure recovering';
  if(p.groundSpeed>1.4||p.altitude>0||p.load<.4)return 'Stop on level ground first';
  p.deploying=true;
  if(v.dow)return 'Leveling radar truck';
  return v.tiv?'Deploying '+(v.name==='TIV 1'?'claws':'wind flaps'):'Lowering chassis';
}

export function debrisStrike(p,v,speed,size){
  if(speed<4||!p.hp)return;
  const protection=v.dow?0:p.ram;
  const damage=clamp(.006*speed**2*size,1,34)/(1+protection*.55);
  hit(p,damage,'Debris strike',v.armor);
  p.debrisHits++;
  p.stress=Math.min(1,p.stress+protection*damage*.007);
  p.spin+=Math.min(.46,damage*.018)*(1-protection);
}

function land(p,v){
  const fall=-p.rise;
  const tilt=1-Math.cos(p.roll)*Math.cos(p.pitch);
  // Kinetic energy lost to the suspension and body on impact. A roof or
  // side strike also costs momentum and throws the truck into a skid.
  if(fall>3||(tilt>.2&&p.hit===0)){
    const ground=({Grass:.78,Mud:.66,'Wet grass':.72,Gravel:.9,Creek:.88,Flood:.94})[p.surface]||1;
    const damage=(Math.max(0,fall*fall-9)*.204+tilt*(8+p.groundSpeed*.34)+.007*p.groundSpeed**2)*
      ground*(1.18-(v.travel||.2)+.26*p.wear.suspension);
    hit(p,damage,tilt>1?'Roof impact':'Hard landing',v.armor);
    p.landing=Math.max(fall,p.landing);
    const keep=.86-.22*tilt;
    p.vx*=keep;p.vz*=keep;
    p.spin*=.45;
  }
  p.altitude=0;
  p.rise=fall>6&&p.hp>0?fall*.15:0;
  p.tumble*=.18;p.nod*=.16;
  p.airtime=0;p.vortex=null;p.ejected=false;
}

const trackId=c=>c.id??c.slot??'core';
// Follow the widening, leaning column in its own moving reference frame.
function carryTruck(p,c,dt){
  const h=clamp(p.altitude/UPDRAFT_TOP,0,1);
  const radius=coreRadius(c)+(15+42*(c.cone??.5))*h+48*h*h*h;
  const dx=p.x-c.x-p.altitude*.16*(1-.56*(c.broad||0)),dz=p.z-c.z;
  const d=Math.hypot(dx,dz),nx=d>.2?dx/d:Math.cos(p.yaw),nz=d>.2?dz/d:Math.sin(p.yaw);
  const suction=clamp((d-radius*.53)*1.14,-16,36);
  const tangent=clamp(Math.sqrt(radius)*3.85,12,42)*(1-.55*h**5);
  const outflow=smooth((h-.93)/.07);
  const radial=-suction*(1-outflow)+outflow*53;
  const rate=1-Math.exp(-dt*(3.2+15/Math.max(5,radius)));
  p.vx+=((c.vx||0)+nz*tangent+nx*radial-p.vx)*rate;
  p.vz+=((c.vz||0)-nx*tangent+nz*radial-p.vz)*rate;
}

// Keep the horizontal velocity in world space. Turning the body cannot
// instantly redirect the truck or let a driver steer during a flight.
export function advanceTruck(p,v,cells,t,dt,throttle,steer,offroad,blocked){
  if(!(dt>0))return;
  p.surface=surfaceAt(p,offroad);
  p.anchorGrip=(({Mud:.74,'Wet grass':.9,Grass:1,Gravel:.93,Pavement:.94,Ice:.72,Creek:.68,Flood:.72})[p.surface]||1)*
    (1-.34*p.wear.anchors)*(1-.14*p.wear.hydraulics);
  if(throttle||p.altitude)p.parking=false;
  const w=sampleWind(p,cells,t),massRatio=1950/v.mass;
  p.wind=w.mph;p.windX=w.wx;p.windZ=w.wz;
  p.hit=Math.max(0,p.hit-dt);p.shock*=Math.exp(-dt*5);
  const wasFlying=p.altitude>0||p.rise>0;
  if(v.hydraulics){
    p.hydraulicLock=Math.max(0,p.hydraulicLock-dt);
    if(wasFlying||!p.hp||p.groundSpeed>3||p.wear.hydraulics>=.95)p.deploying=false;
    if(!p.ram)p.emergency=false;
    p.ram=clamp(p.ram+(p.deploying?1:p.emergency?-5:-1.4)*dt/(v.hydraulics*(1+p.wear.hydraulics)),0,1);
    const overload=!v.holding?0:w.mph/(v.holding*p.anchorGrip);
    p.stress=clamp(p.stress+dt*(p.ram>.84&&overload>1?.12+(overload-1)*5:-.19),0,1);
    if(v.holding&&p.stress===1){
      p.deploying=false;p.hydraulicLock=5;p.ram=0;p.stress=0;
      hit(p,19,'Anchors torn free',v.armor);
    }
    if(p.ram>0||p.deploying)throttle=steer=0;
  }
  // Radar jacks level the antenna without anchoring or armoring the truck.
  const protection=v.dow?0:p.ram;
  const fixed=protection>.88&&!!v.holding;
  const launch=(fixed?0:1-.52*protection)*Math.min(4.4,w.lift*massRatio);
  if(!p.ejected&&p.vortex==null&&launch>1&&w.core)p.vortex=trackId(w.core);
  let column=p.vortex==null?null:cells.find(c=>trackId(c)===p.vortex);
  if(p.vortex!=null&&(!column||column.rank<3||column.peak<93||p.altitude>=UPDRAFT_TOP)){
    column=null;p.vortex=null;p.ejected=true;
  }
  // A storm that ropes out can drop its load early. Once expelled the
  // truck cannot latch straight back onto the updraft before landing.
  let lift=p.ejected?0:launch;
  if(column&&wasFlying){
    const supply=(column.peak/99)**2*massRatio*(1-.46*(column.burst||0));
    lift=Math.min(4.7,supply*1.22);
    w.swirl=Math.max(w.swirl,column.peak/168);
    if(lift<=1.04&&p.airtime>.45){p.ejected=true;p.vortex=null;column=null;lift=0;}
  }
  const load=p.load=wasFlying?0:clamp(1-lift,0,1);
  const s=Math.sin(p.yaw),c=Math.cos(p.yaw);
  const forward=p.vx*s-p.vz*c,side=p.vx*c+p.vz*s;
  const relX=w.wx-p.vx,relZ=w.wz-p.vz;
  const cross=relX*c+relZ*s,along=relX*s-relZ*c;
  // Drag grows with the square of relative airspeed. The truck presents
  // a larger area broadside and exposes its floor when it starts to roll.
  const area=(1+Math.abs(Math.sin(p.roll))*.55)*massRatio*(v.drag||1);
  const sideForce=cross*Math.abs(cross)*.0039*area;
  const noseForce=along*Math.abs(along)*.00135*area;
  const wetGrip=(1-(p.rain||0)*(p.tires?.07:.19))*(1-.54*p.wear.tires);
  const grip=load*(v.grip||1)*(1-.49*(p.flood||0))*(p.surface==='Mud'?.73:p.surface==='Gravel'?.89:1)*(offroad&&!v.trail?(p.tires?.85:.6):1)*wetGrip*(1-(p.wx?.ice||0)*(p.tires?.8:1));
  // A speed-sensitive steering rack. Limit curvature by available tire
  // grip so the heading and path turn together instead of sliding apart.
  const speedAbs=Math.abs(forward);
  const response=steer?8.6:12;
  p.steer+=(steer-p.steer)*(1-Math.exp(-dt*response));
  const input=p.steer*(.72+.28*p.steer*p.steer);
  const wheelbase=v.dow?4.2:v.tiv?3.7:3.2;
  const tireLimit=grip*13.8*(1-.25*p.wear.suspension);
  const curvature=Math.min(.116*v.turn,12.4/(speedAbs*speedAbs+18));
  const turn=input*forward*curvature;
  p.rack=Math.atan(input*wheelbase*curvature);
  const top=throttle<0?15:v.speed*(offroad&&!v.trail?.68:1);
  const braking=forward*throttle<0;
  const corner=Math.abs(input);
  const approach=clamp((speedAbs-11)/10,0,1);
  const motor=braking?14:9.2*(1-.52*p.wear.engine)*(1-.49*(speedAbs/top)**2)*clamp((top-speedAbs)/4,0,1);
  const resistance=throttle===0?(p.parking?10:3.5)+8*(p.flood||0):Math.max(0,speedAbs-top)*1.8;
  const gravity=(p.grade||0)*G*load;
  const drag=clamp(forward/dt+(!throttle?noseForce-gravity:0),-resistance,resistance);
  const power=throttle*(braking?motor:motor*(1-corner*approach));
  const slow=Math.sign(forward)*approach*corner*(braking?0:5.6);
  const drive=throttle?(power-drag-slow)*grip:clamp(-drag-slow,-grip*(resistance+Math.abs(slow)),grip*(resistance+Math.abs(slow)));
  const lateral=clamp(p.spin*forward-side*12-sideForce,-tireLimit,tireLimit);
  const thrust=drive+noseForce-gravity-(p.fording&&!wasFlying?.047*forward*speedAbs:0);
  const ax=thrust*s+(lateral+sideForce)*c;
  const az=-thrust*c+(lateral+sideForce)*s;
  p.vx+=ax*dt;p.vz+=az*dt;
  if(wasFlying&&column)carryTruck(p,column,dt);
  if(p.parking&&!wasFlying){
    const hold=Math.exp(-dt*grip*16);p.vx*=hold;p.vz*=hold;
  }
  if(protection>0){
    const brake=fixed?0:Math.exp(-dt*load*(5+p.ram*15));
    p.vx*=brake;p.vz*=brake;
  }
  p.slip=side;
  // Angular momentum survives takeoff. Pitch and roll follow suspension
  // springs on the ground and aerodynamic torques in the vortex.
  if(wasFlying||lift>1){
    p.spin+=dt*(-3.1*w.swirl+cross*.014-p.spin*.66);
    p.tumble+=dt*((2.35+Math.sin(t*2)*.94)*w.swirl+cross*.024-p.tumble*.68);
    p.nod+=dt*(along*.029+Math.cos(t*2.6)*w.swirl*1.45-p.nod*.6);
  }else{
    const yawKick=-w.swirl*(1-load)*2.3+clamp(sideForce*.022,-.7,.7)*(1-load);
    p.spin+=(turn*grip+yawKick-p.spin)*(1-Math.exp(-dt*(3+7*load)));
    // Unload the upwind wheels before the roll, without leaning in normal corners.
    const edge=smooth((Math.abs(sideForce)*(v.cg||.77)*(1+(v.clearance||.2))-4*load)/7);
    const bank=clamp(lateral*.0021-sideForce*.003,-.045,.045)-Math.sign(sideForce)*edge*(1-protection)*.69;
    const pitch=clamp((drive+noseForce)*.00155,-.023,.023);
    const restRoll=!p.hp&&Math.cos(p.roll)*Math.cos(p.pitch)<0?Math.PI:bank;
    p.tumble+=dt*(wrap(restRoll-p.roll)*93-13*p.tumble);
    p.nod+=dt*((pitch-p.pitch)*91-14*p.nod);
  }
  if(fixed){p.spin=0;p.roll*=.92;p.pitch*=.92;}
  p.spin=clamp(p.spin,-4.6,4.6);
  p.tumble=clamp(p.tumble,-4.2,4.2);
  p.yaw=wrap(p.yaw+dt*p.spin);
  p.roll=wrap(p.roll+dt*p.tumble);
  p.pitch=wrap(p.pitch+dt*p.nod);
  const dragY=p.rise<0?.05-.005*p.rise:.16+.016*p.rise;
  p.rise+=dt*(G*(lift-1)-p.rise*dragY);
  p.altitude+=p.rise*dt;
  if(p.altitude<=0){
    if(wasFlying)land(p,v);
    else p.altitude=p.rise=0;
  }else{
    p.airtime+=dt;
    p.maxHeight=Math.max(p.maxHeight,p.altitude);
  }
  if(!p.hp&&!p.altitude){
    p.wreckAge+=dt;
    const loss=Math.exp(-dt*3.5);
    p.vx*=loss;p.vz*=loss;
  }
  const speed=Math.hypot(p.vx,p.vz);
  if(speed>84){p.vx*=84/speed;p.vz*=84/speed;}
  const x=p.x+p.vx*dt,z=p.z+p.vz*dt;
  // Resolve one axis at a time so glancing blows slide along walls.
  let impact=0;
  // A truck can descend onto a roof after clearing its exterior wall.
  // Keep it on the roof while it slides, never trap it inside the building.
  const below=blocked(p.x,p.z,p.altitude);
  if(below&&p.altitude<below.h){
    if(p.rise< -3)land(p,v);
    p.altitude=below.h;
    if(p.rise<0)p.rise=0;
    const downhill=p.x<below.x?-1:1;
    p.vx+=downhill*dt*7;
  }
  const edge=MAP_EDGE;
  if(Math.abs(x)>edge||blocked(x,p.z,p.altitude)){
    impact=Math.abs(p.vx);p.vx*=-.28;
  }else p.x=x;
  if(Math.abs(z)>edge||blocked(p.x,z,p.altitude)){
    impact=Math.max(impact,Math.abs(p.vz));p.vz*=-.28;
  }else p.z=z;
  if(impact>6&&p.hit<.58){
    hit(p,impact**2*.038,'Collision',v.armor);
    p.spin+=clamp(side*.08,-1.5,1.5);
  }
  p.groundSpeed=Math.hypot(p.vx,p.vz);
  p.speed=p.vx*Math.sin(p.yaw)-p.vz*Math.cos(p.yaw);
  const damage=dt*Math.max(0,w.mph-82)*.063*(1-.76*protection)/v.armor;
  if(p.damageEnabled!==false){
    const hail=dt*Math.max(0,(p.hail||0)-29)*.017/v.armor;
    p.wear.glass=Math.min(1,p.wear.glass+hail/34);
    p.wear.battery=Math.min(1,p.wear.battery+damage/130);
    p.hp=Math.max(0,p.hp-(damage+hail)*(p.reinforced?.67:1));
    if(!p.hp&&hail>damage&&!p.crash)p.crash='Hail damage';
  }
  if(!p.hp&&!p.crash)p.crash='Wind damage';
}
