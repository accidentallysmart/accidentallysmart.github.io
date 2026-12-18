// A slot's track, lifetime and cross section are seeded once per passage.
// All players and the damage replay can sample the same county at any instant.
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
const hash=n=>{
  n=Math.imul(n^(n>>>16),0x7feb352d);
  n=Math.imul(n^(n>>>15),0x846ca68b);
  return ((n^(n>>>16))>>>0)/4294967296;
};
export const scale=[
  ['○','Rain','#85dbff'],['△','Rotation','#ffe477'],['▽','Funnel','#ffad58'],
  ['▼','Weak','#ff7463'],['▲','Strong','#ff5ba8'],['◆','Violent','#dc9bff']
];
export const ef=mph=>[86,111,136,166,201].filter(limit=>mph>=limit).length;
export const slotCount=8;
export const plainWeather=sky=>({'Gust front':'Sudden gusts',Inflow:'Wind toward storm',Downburst:'Strong wind from above'}[sky]||sky);
// Every third night, a shallow cold air mass pushes down from the north.
// Its depth and the warm layer aloft determine what reaches the ground.
function coldFront(time,z){
  const wave=Math.cos((time-2160)*Math.PI/2160);
  return smooth((wave-.17)/.71)*smooth((-z-880)/1640);
}
export function precipKind(air,aloft,amount,hail){
  if(hail>2)return 'hail';
  if(amount<.035)return 'dry';
  if(aloft<=0&&air<1)return 'snow';
  if(air<=0)return air<-2?'sleet':'freezing rain';
  return 'rain';
}
// A daughter may occupy a free radar letter only if it stays free for
// the entire split. This keeps a late join or replay on the same tracks.
function passage(slot,t){
  const duration=465+slot*17+(slot>=2?138:0);
  const offset=(slot*.617+.43)%1,cycle=Math.floor(t/duration+offset);
  const seed=cycle*347+slot*31;
  return {slot,duration,cycle,seed,start:(cycle-offset)*duration,active:!slot||hash(seed)<=.49};
}
// Each county day starts at 06:00. Blend the season across a 48-day game year.
export function season(t){
  const year=((t+360)/1440%48+48)%48;
  return {name:['Spring','Summer','Fall','Winter'][Math.floor(year/12)],warmth:Math.sin((year-4)*Math.PI/24)};
}
function clearSpell(t){
  const phase=(t+360)/1440,day=Math.floor(phase);
  return hash(day*137+912)>.94?smooth((phase-day)*7)*smooth((1+day-phase)*7):0;
}
function branchOffset(branch,t){
  const u=clamp((t-branch.start)/branch.duration);
  if(branch.satellite)return branch.distance*smooth(u/.22)*smooth((1-u)/.24)*Math.cos(6.28*u);
  return branch.distance*smooth(u/.6)*(branch.returning?smooth((1-u)/.42):1);
}
function destination(c,t){
  const orbit=b=>b.distance*Math.sin(6.28*(c.time+t-b.start)/b.duration)*smooth((c.time+t-b.start)/(.22*b.duration))*smooth((b.start+b.duration-c.time-t)/(.24*b.duration));
  return {x:c.x+c.vx*t+(c.branch?.satellite?orbit(c.branch)-c.orbitX:0),z:c.lane+c.curve*Math.sin(c.angle+c.omega*t)+(c.branch?branchOffset(c.branch,c.time+t):0),t};
}
export function forecast(time) {
  const cells=[];
  const {night}=daylight(time);
  for(let slot=0;slot<slotCount;slot++){
    let {duration,cycle,seed,start,active}=passage(slot,time);
    let branch=null;
    if(!active){
      if(slot<4)continue;
      const parent=cells.find(q=>q.slot===slot-4);
      if(!parent||parent.energy<.56||hash(parent.seed+30)<.31)continue;
      const born=parent.start+parent.duration*(.18+.11*hash(parent.seed+31));
      const span=parent.duration*(.52+.12*hash(parent.seed+32));
      if(time<born||time>=born+span||start>born||start+duration<born+span)continue;
      seed=parent.seed+870001;duration=span;start=born;cycle=parent.cycle;
      const returning=hash(seed+33)<.57;
      const spanZ=480+hash(seed+35)*540;
      // Keep both branches outside the protected starting corridor.
      const direction=Math.abs(parent.lane)-parent.curve-spanZ<320?Math.sign(parent.lane):hash(seed+34)<.5?-1:1;
      const distance=direction*spanZ;
      const satellite=parent.energy>.76&&hash(seed+39)<.36;
      branch={start,duration,distance:satellite?210:distance,returning:returning||satellite,satellite,parent:parent.slot};
    }
    const u=clamp((time-start)/duration),rand=i=>hash(seed+i);
    const name='ABCDEFGH'[slot];
    const parent=branch?cells.find(c=>c.slot===branch.parent):null;
    const lane=parent?.lane??([-540,540,-1260,1260,-1900,1900,-2640,2640][slot]+(rand(7)-.5)*135);
    // Seed convective potential at mid-passage so a cold front cannot
    // switch off an existing tornado in a single frame.
    const cold=coldFront(time+(.5-u)*duration,lane);
    // Some forecast days are capped. Keep the cap fixed for each cell's
    // lifetime so the 06:00 briefing never cuts an active funnel in half.
    const capped=t=>hash(Math.floor((t+360)/1440)*137+912)>.90;
    const cap=capped(start)||capped(start+duration);
    const quiet=clearSpell(start+duration*.5);
    const line=!parent&&slot>1&&rand(54)<.19;
    const strength=parent?parent.energy*(.54+.48*rand(38)):(slot===0?.8+.2*rand(4):rand(4)*(1-cold))*(cap?.53:1)*(1-.95*quiet);
    const cycling=!parent&&strength>.68&&rand(26)>.69;
    // An occlusion cuts off the old low-level circulation. The storm
    // persists as precipitation wraps in and a new updraft develops.
    const second=cycling&&u>=.5;
    const gap=cycling?smooth(1-Math.abs(u-.5)/.145):0;
    const born=cycling?(second?.60:.115)+.025*rand(9):(slot<2?.17:.08)+.15*rand(9);
    const gone=cycling?(second?.88:.38)+.02*rand(10):(slot<2?.66:.72)+.17*rand(10);
    const life=smooth(u/.35)*smooth((1-u)/.32)*(1-.92*quiet);
    const rainOnly=!parent&&strength<.31&&rand(55)<.54;
    const tornado=!cap&&strength>.55;
    const rotating=strength>.31;
    const rotation=(.1+.89*strength)*life*(1-gap*.86);
    const stage=(u-born)/(gone-born);
    const speed=Math.min(4,(gone-born)*duration/32);
    const down=smooth(1+stage*speed)*smooth(1+(1-stage)*speed);
    const contact=tornado?down:0;
    const grounded=tornado&&stage>=0&&stage<=1;
    const growth=smooth(stage/(slot<2?.42:.3))*smooth((1-stage)/(slot<2?.45:.34));
    const radiusMax=7+254*rand(second?42:5)**2.65;
    const rope=smooth((stage-.62)/.42);
    const radius=4+(radiusMax-4)*(.18+.82*growth)*(1-.65*rope);
    const cone=clamp((radiusMax-16)/55);
    const broad=clamp((radiusMax-54)/114);
    const high=Math.round(80+rand(second?43:6)**1.48*180);
    const vortex=67+(high-67)*growth*(.965+.035*Math.cos(16*(stage-.5)));
    const peak=Math.round((12+life*(14+strength*34))*(1-contact)+contact*vortex);
    const rank=grounded?(peak>=170?5:peak>=115?4:3):
      contact>.06||(!tornado&&rotation>.51)?2:rotating&&rotation>.27?1:0;
    const form=grounded?(radius<18?'Rope':radius<55?'Cone':radius<108?'Stovepipe':'Wedge'):
      rank===2&&stage>1?'Lifting':scale[rank][1];
    const cape=Math.round(210+strength*life*3850);
    const shear=Math.round(11+strength*39+life*10);
    const dew=Math.round(49+life*(12+strength*12)-cold*33);
    const risk=grounded?100:stage>1?0:Math.round(94*clamp((strength-.22)*1.36)*smooth((stage+.95)/.85));
    const sign=parent?.sign??(rand(2)>.15?1:-1);
    const phi=rand(3)*6.28;
    const curve=parent?.curve??(slot<2?155:350);
    const angle=parent?.angle??phi+u*6.283,omega=parent?.omega??6.283/duration;
    const pathLength=slot<2?4180:6620;
    const orbitX=branch?.satellite?branch.distance*Math.sin(6.28*u)*smooth(u/.22)*smooth((1-u)/.24):0;
    const x=(parent?.x??sign*(u-.5)*pathLength)+orbitX;
    const z=lane+curve*Math.sin(angle)+(branch?branchOffset(branch,time):0);
    const vx=parent?.vx??sign*pathLength/duration;
    const vz=curve*omega*Math.cos(angle)+(branch?(branchOffset(branch,time+.5)-branchOffset(branch,time-.5)):0);
    const ahead=Math.min(90,duration*(1-u));
    const {x:trackX,z:trackZ}=destination({x,orbitX,vx,angle,lane,curve,omega,branch,time},ahead);
    let evolution=cycling&&u>.38&&u<.6?'Old circulation fading':second?'New circulation':null;
    if(parent){
      const merging=branch.returning&&u>.58;
      evolution=(merging?'Merging with ':'Split from ')+parent.name;
      parent.evolution=(merging?'Merging with ':'Split toward ')+name;
      if(merging){
        const pulse=smooth((u-.58)/.31)*smooth((1-u)/.12);
        parent.rain=clamp(parent.rain+pulse*.23);
        parent.outflow+=pulse*23;
        parent.rainScale+=pulse*.18;
      }
    }
    if(branch?.satellite)evolution='Satellite circulation near '+parent.name;
    const rain=clamp(life*(rainOnly?1:.35+strength*.8));
    const hail=Math.round(65*smooth((life*strength-.48)/.52));
    const thunder=strength>.19&&life>.2;
    const wall=smooth((rotation-.27)/.38);
    const burst=thunder?smooth(1-Math.abs(u-.56)/.095)*smooth((rand(14)-.38)/.4):0;
    const inflow=rotation*33,outflow=rain*(15+26*strength)+48*burst;
    const rainScale=1+night*.82;
    const wrapped=rainOnly?1:smooth((rand(16)-.52)/.32);
    const phase=grounded?(stage<.09?'Touchdown':stage>.84?'Roping out':'Mature tornado'):
      gap>.56?'Cycling':stage>1||u>.78?'Dissipating':rank===2?'Funnel developing':wall>.08?'Rotating wall cloud':
      rotation>.22?'Organized supercell':thunder&&life>.65?'Mature thunderstorm':
      thunder?'Developing thunderstorm':rainOnly&&life>.5?'Rain dominant':life>.13?'Towering cumulus':'Fair-weather cumulus';
    // Short-lived orbiting suction vortices share their positions with
    // the wind, debris, radar and rendering systems.
    const vortices=[];
    let split=0;
    if(grounded&&rand(15)>.42&&radius>25){
      const count=2+Math.floor(rand(18)*3);
      // A rare pair shares a longer condensation cycle. Their orbital
      // separation, cloud moisture and viewing angle produce the silhouette.
      const paired=count===2&&rand(24)>.61;
      const moisture=smooth((life-.53)/.39)*smooth((peak-119)/48)*growth;
      const cycleWeight=paired?moisture*smooth((Math.sin(u*duration*.116+phi)+.18)/1.06):0;
      for(let i=0;i<count;i++){
        const a=i*6.283/count+u*duration*(.26+rand(19)*.17);
        const local=smooth(.55+.55*Math.sin(a*.64+2*i));
        const power=smooth((radius-25)/30)*growth*smooth((peak-100)/60)*(local+(1-local)*cycleWeight);
        if(power<.002)continue;
        const r=radius*(1.06+.16*Math.sin(a*.48)-.44*cycleWeight);
        vortices.push({x:x+r*Math.cos(a),z:z+r*Math.sin(a),radius:Math.max(3,radius*(.13+.18*cycleWeight)),power:power*51,opacity:power});
      }
      if(paired&&vortices.length===2)split=cycleWeight*Math.min(...vortices.map(v=>v.opacity));
    }
    cells.push({name,time,phase,capped:cap,line,rainOnly,orbitX,split,wall,burst,inflow,outflow,vortices,rainScale,wrapped,slot,
      id:name+((branch?8:second?9:0)*1e10+cycle),start,duration,cycle,seed,evolution,energy:strength,branch,
      age:u*duration,lane,curve,angle,omega,x,z,trackX,trackZ,sign,ahead,vx,vz,
      cape,dew,shear,risk,rank,contact,peak,radius,rope,cone,broad,form,rotation,life,rain,hail,thunder,
      base:tornado?360*(1-down):360-185*smooth((rotation-.4)/.17),
      dust:tornado?smooth(1+stage*15)*smooth(1+(1-stage)*15):0,
      funnel:tornado?smooth(contact*3):smooth((rotation-.36)/.16),
      pressure:Math.round(1015-rotation*13-contact*peak*.19),
      width:.48+.52*life,developing:stage<.5,
      // A live game estimate. Survey evidence is tracked separately in damage.js.
      ef:grounded?ef(stage<.5?peak:high):null,
      type:branch?.satellite&&grounded?'Satellite tornado':line?(grounded?'Embedded tornado':'Squall line'):rainOnly?'Rain dominant':split>.63?'Dead man walking':burst>.5?'Downburst':vortices.length>1?'Multi-vortex':wrapped>.65&&grounded?'Rain-wrapped':hail>=25?'Hailstorm':thunder?'Thunderstorm':rain>.25?'Rain':'Showers'});
  }
  return cells;
}

// One synthetic precipitation field drives both radar and the driver's weather.
export function reflectivity(dx,dz,c){
  const x=dx*c.sign/(5*c.rainScale),y=dz/(5*c.rainScale);
  const tx=x+Math.sin(y*.14)*3,ty=y+Math.cos(x*.09)*4;
  const shield=Math.hypot((tx-31)*.73,ty+51+tx*.38);
  const core=Math.hypot((tx+9)*1.23,ty+44);
  const az=Math.atan2(ty,tx),r=Math.hypot(tx,ty);
  const curl=Math.abs(r-(23+5.65*az));
  const hook=az<2.7?(.97-curl/19)*smooth(c.rotation*2):0;
  const band=c.line?.98-Math.abs(tx+9+ty*.24+7*Math.sin(ty*.054))/23-Math.abs(ty)/220:0;
  const noise=.047*Math.sin(.26*x+.09*y)+.044*Math.cos(.14*y-.12*x)+.026*Math.sin(x*.65+y*.49)+.037*Math.cos(x*61+y*17);
  return clamp((Math.max(band,c.wrapped*(1-r/115),1-shield/89,1.09-core/47,hook,.76-Math.hypot(tx+55,ty+29)*.028)+noise)*c.rain);
}

// Positive radial velocity is motion away from the antenna. A finer
// mobile scan can resolve tighter circulation than the county display.
export function radialVelocity(c,dx,dz,site,resolution){
  const bx=c.x+dx-site.x,bz=c.z+dz-site.z;
  const r=Math.max(.1,Math.hypot(dx,dz)),radius=Math.max(resolution,c.radius);
  const speed=c.peak*c.rotation*Math.min(r/radius,radius/r);
  const vx=c.vx*2.237+dz/r*speed,vz=c.vz*2.237-dx/r*speed;
  let radial=(vx*bx+vz*bz)/Math.max(.1,Math.hypot(bx,bz));
  for(const sub of c.vortices||[]){
    const x=c.x+dx-sub.x,z=c.z+dz-sub.z;
    radial+=sub.power*(z*bx-x*bz)/Math.max(1,Math.hypot(bx,bz))*sub.radius/
      Math.max(x*x+z*z,sub.radius**2,resolution**2);
  }
  return radial;
}

export function warned(town,cells){
  return cells.some(c=>c.rank>=3&&Math.hypot(c.x-town.x,c.z-town.z)<=720+c.radius);
}

// Radar extrapolation follows the bend in each storm's path. Sampling
// these points only for the display keeps the damage replay inexpensive.
export function track(c){
  const points=[];
  for(let t=0;t<c.ahead;t+=15)points.push(destination(c,t));
  points.push({x:c.trackX,z:c.trackZ,t:c.ahead});
  return points;
}

// One simulated minute per second. All clients use the county clock.
export function daylight(time){
  const minute=((time%1440)+2160)%1440;
  const angle=(minute-360)*Math.PI/720;
  const sun=Math.sin(angle);
  const night=1-smooth((sun+.18)/.4);
  const dusk=1-smooth(Math.abs(sun)/.43);
  const hh=Math.floor(minute/60),mm=Math.floor(minute%60);
  return {minute,angle,sun,night,dusk,clock:String(hh).padStart(2,'0')+':'+String(mm).padStart(2,'0')};
}

// Travelling precipitation outside the tracked cells, including light
// stratiform showers. Crossfade at the boundary of each passage.
export function rainBands(time,night=daylight(time).night){
  const bands=[];
  for(let i=0;i<12;i++){
    const phase=time/(525+27*i)+i*.38196;
    const u=phase-Math.floor(phase),seed=Math.floor(phase)*97+i*1481;
    const intensity=smooth(u*7)*smooth((1-u)*7)*(.32+.66*hash(seed+4))*
      (i<4?1:night)*(1-clearSpell(time));
    if(intensity<.01)continue;
    const x=(u-.5)*9700,z=(hash(seed+7)-.5)*6600+340*Math.sin(5*u+i);
    bands.push({x,z,intensity,rx:(600+hash(seed+2)*430)*(1+.42*night),
      rz:340+hash(seed+3)*495,thunder:intensity>.66&&hash(seed+8)>.38&&coldFront(time,z)<.5});
  }
  return bands;
}

export function precipitation(band,x,z){
  const dx=(x-band.x)/band.rx,dz=(z-band.z)/band.rz;
  return band.intensity*smooth(1-Math.hypot(dx,dz))*(.91+.09*Math.sin(dx*15+dz*7));
}

// Shared by the HUD and the projected sky. Small fair-weather windows
// travel through the region, while each storm carries its own cloud shield.
export function cloudCover(x,z,time,cells,bands){
  const a=x*.00112-time*.0043,b=z*.00136+time*.0024;
  const breaks=smooth((Math.cos(time*.0067+x*.00042-z*.0007)-.61)/.39);
  let cover=(.51+.17*Math.cos(a)+.13*Math.sin(b)+.11*Math.cos(a*.65-b*.88)-.37*breaks)*(1-.96*clearSpell(time));
  for(const c of cells){
    const dx=(x-c.x)*(c.sign||1),dz=z-c.z;
    const r=(dx-210)**2/2560000+(dz+145)**2/1440000;
    const canopy=smooth(1-r)*Math.min(1,c.life*1.65);
    cover=Math.max(cover,canopy);
  }
  for(const band of bands){
    const d=((x-band.x)/band.rx)**2+((z-band.z)/band.rz)**2;
    cover=Math.max(cover,smooth(1-d*.53)*Math.min(1,band.intensity*2.1));
  }
  return clamp(cover);
}

export function localWeather(player,cells,towns=[],time=cells[0]?.time??0,bands=rainBands(time)){
  const {night,sun}=daylight(time);
  let rain=0,hail=0,alarm=0,town='',pressure=1015;
  let inflow=0,outflow=0,flowX=0,flowZ=0,downburst=0,thunder=false;
  const cold=coldFront(time,player.z);
  for(const b of bands){
    const amount=precipitation(b,player.x,player.z);
    rain=Math.max(rain,amount);
    thunder ||= b.thunder&&amount>.15;
  }
  for(const c of cells){
    const dx=player.x-c.x,dz=player.z-c.z,range=Math.max(1,Math.hypot(dx,dz));
    const intensity=reflectivity(dx,dz,c);
    rain=Math.max(rain,intensity);
    thunder ||= c.thunder&&intensity>.2;
    hail=Math.max(hail,Math.round(c.hail*smooth((intensity-.54)/.4)));
    pressure=Math.min(pressure,1015-(1015-c.pressure)*Math.exp(-range/(105+c.radius)));
    // Convergent inflow into the low, divergent gusts beneath precipitation.
    const inward=c.inflow*smooth(1-range/1450)*smooth(range/(1.45*c.radius));
    const gx=dx+62*c.sign,gz=dz+218,gr=Math.max(1,Math.hypot(gx,gz));
    const outward=c.outflow*smooth(gr/150)*smooth(1-gr/990);
    inflow=Math.max(inflow,inward);outflow=Math.max(outflow,outward);
    flowX+=.44704*(outward*gx/gr-inward*dx/range);
    flowZ+=.44704*(outward*gz/gr-inward*dz/range);
    downburst=Math.max(downburst,c.burst*smooth(1-gr/490));
  }
  for(const place of towns){
    if(!warned(place,cells))continue;
    const volume=smooth(1-Math.hypot(player.x-place.x,player.z-place.z)/790);
    if(volume>alarm){alarm=volume;town=place.name;}
  }
  const air=21+season(time).warmth*5*(1-cold)+sun*6-5*rain+2*Math.sin(time/192+player.x/1500)-cold*21;
  const aloft=10-cold*12+4*Math.sin(time/128+player.x/1130);
  const kind=precipKind(air,aloft,rain,hail);
  const ice=kind==='freezing rain'?.58:kind==='sleet'?.4:kind==='snow'?.27:0;
  flowZ+=cold*5;
  const spread=(1-rain)*(4+4*(1-night)+3*Math.sin(player.z/730+time/150));
  const dew=air-spread;
  const saturation=t=>17.62*t/(243.12+t);
  const humidity=Math.round(100*Math.exp(saturation(dew)-saturation(air)));
  const fog=smooth((humidity-78)/18)*(.2+.8*night)*(1-rain);
  const cover=cloudCover(player.x,player.z,time,cells,bands);
  const sky=kind==='hail'?'Hail '+hail+' mm':downburst>.28?'Downburst':
    kind==='snow'?(rain>.44?'Heavy snow':'Snow'):kind==='sleet'?'Sleet':kind==='freezing rain'?'Freezing rain':
    rain>.73?'Downpour':thunder?'Thunderstorm':rain>.44?'Heavy rain':rain>.16?'Rain':rain>.035?'Drizzle':
    fog>.33?(air<=0?'Freezing fog':'Fog'):outflow>22?'Gust front':inflow>12?'Inflow':
    cover<.17?'Clear skies':cover<.38?'Scattered clouds':cover<.72?'Broken clouds':'Overcast';
  return {rain,hail,ice,kind,alarm,town,cover,pressure:Math.round(pressure),bands,humidity,fog,sky,dew:Math.round(dew*1.8+32),
    temp:Math.round(air*1.8+32),inflow:Math.round(inflow),outflow:Math.round(outflow),flow:{x:flowX,z:flowZ}};
}
