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
export function forecast(time) {
  const cells=[];
  for(let slot=0;slot<slotCount;slot++){
    const duration=465+slot*17;
    const age=time/duration+((slot*0.617+.43)%1);
    const cycle=Math.floor(age),u=age-cycle,seed=cycle*347+slot*31;
    const rand=i=>hash(seed+i);
    if(slot && rand(0)>.49)continue;
    const name='ABCDEFGH'[slot];
    const strength=slot===0?.8+.2*rand(4):rand(4);
    const born=.17+.15*rand(9),gone=.66+.17*rand(10);
    const life=smooth(u/.35)*smooth((1-u)/.32);
    const tornado=strength>.55;
    const rotating=strength>.31;
    const rotation=(.1+.89*strength)*life;
    const stage=(u-born)/(gone-born);
    // Condensation, debris and wind ramp independently across touchdown.
    const down=smooth(1+stage*4)*smooth(1+(1-stage)*4);
    const contact=tornado?down:0;
    const grounded=tornado&&stage>=0&&stage<=1;
    const growth=smooth(stage/.42)*smooth((1-stage)/.45);
    const radiusMax=7+254*rand(5)**2.65;
    const rope=smooth((stage-.62)/.42);
    const radius=4+(radiusMax-4)*(.18+.82*growth)*(1-.65*rope);
    const cone=clamp((radiusMax-16)/55);
    const broad=clamp((radiusMax-54)/114);
    const high=Math.round(80+rand(6)**1.48*180);
    const vortex=67+(high-67)*growth*(.965+.035*Math.cos(16*(stage-.5)));
    const peak=Math.round((12+life*(14+strength*34))*(1-contact)+contact*vortex);
    const rank=grounded?(peak>=170?5:peak>=115?4:3):
      contact>.06||(!tornado&&rotation>.51)?2:rotating&&rotation>.27?1:0;
    const form=grounded?(radius<18?'Rope':radius<55?'Cone':radius<108?'Stovepipe':'Wedge'):
      rank===2&&stage>1?'Lifting':scale[rank][1];
    const cape=Math.round(210+strength*life*3850);
    const shear=Math.round(11+strength*39+life*10);
    const dew=Math.round(49+life*(12+strength*12));
    const risk=grounded?100:stage>1?0:Math.round(94*clamp((strength-.22)*1.36)*smooth((stage+.95)/.85));
    const sign=rand(2)>.15?1:-1;
    const phi=rand(3)*6.28;
    const lane=[-540,540,-1030,1030,-1500,1500,-1770,1770][slot]+(rand(7)-.5)*135;
    const curve=slot<2?155:200;
    const offset=phase=>lane+curve*Math.sin(phi+phase*6.283);
    const x=sign*(u-.5)*4180,z=offset(u);
    const ahead=Math.min(90,duration*(1-u)),trackX=x+sign*4180*ahead/duration,trackZ=offset(u+ahead/duration);
    const rain=clamp(life*(.35+strength*.8));
    const hail=Math.round(65*smooth((life*strength-.48)/.52));
    const thunder=strength>.19&&life>.2;
    cells.push({name,slot,id:name+cycle,age:u*duration,lane,curve,angle:phi+u*6.283,omega:6.283/duration,x,z,trackX,trackZ,sign,ahead,
      vx:sign*4180/duration,vz:curve*6.283*Math.cos(phi+u*6.283)/duration,
      cape,dew,shear,risk,rank,contact,peak,radius,rope,cone,broad,form,rotation,life,rain,hail,thunder,
      base:tornado?360*(1-down):360-185*smooth((rotation-.4)/.17),
      dust:tornado?smooth(1+stage*15)*smooth(1+(1-stage)*15):0,
      funnel:tornado?smooth(contact*3):smooth((rotation-.36)/.16),
      pressure:Math.round(1015-rotation*13-contact*peak*.19),
      width:.48+.52*life,developing:u<.5,
      // A live game estimate. Survey evidence is tracked separately in damage.js.
      ef:grounded?ef(stage<.5?peak:high):null,
      type:hail>=25?'Hailstorm':thunder?'Thunderstorm':rain>.25?'Rain':'Showers'});
  }
  return cells;
}

// One synthetic precipitation field drives both radar and the driver's weather.
export function reflectivity(dx,dz,c){
  const x=dx*c.sign/5,y=dz/5;
  const tx=x+Math.sin(y*.14)*3,ty=y+Math.cos(x*.09)*4;
  const shield=Math.hypot((tx-31)*.73,ty+51+tx*.38);
  const core=Math.hypot((tx+9)*1.23,ty+44);
  const az=Math.atan2(ty,tx),r=Math.hypot(tx,ty);
  const curl=Math.abs(r-(23+5.65*az));
  const hook=az<2.7?(.97-curl/19)*smooth(c.rotation*2):0;
  const noise=.047*Math.sin(.26*x+.09*y)+.044*Math.cos(.14*y-.12*x)+.026*Math.sin(x*.65+y*.49)+.037*Math.cos(x*61+y*17);
  return clamp((Math.max(1-shield/89,1.09-core/47,hook,.76-Math.hypot(tx+55,ty+29)*.028)+noise)*c.rain);
}

// Positive radial velocity is motion away from the antenna. A finer
// mobile scan can resolve tighter circulation than the county display.
export function radialVelocity(c,dx,dz,site,resolution){
  const bx=c.x+dx-site.x,bz=c.z+dz-site.z;
  const r=Math.max(.1,Math.hypot(dx,dz)),radius=Math.max(resolution,c.radius);
  const speed=c.peak*c.rotation*Math.min(r/radius,radius/r);
  const vx=c.vx*2.237+dz/r*speed,vz=c.vz*2.237-dx/r*speed;
  return (vx*bx+vz*bz)/Math.max(.1,Math.hypot(bx,bz));
}

export function warned(town,cells){
  return cells.some(c=>c.rank>=3&&Math.hypot(c.x-town.x,c.z-town.z)<=720+c.radius);
}

// Radar extrapolation follows the bend in each storm's path. Sampling
// these points only for the display keeps the damage replay inexpensive.
export function track(c){
  const points=[];
  for(let t=0;t<c.ahead;t+=15)points.push({
    x:c.x+c.vx*t,z:c.lane+c.curve*Math.sin(c.angle+c.omega*t),t
  });
  points.push({x:c.trackX,z:c.trackZ,t:c.ahead});
  return points;
}

export function localWeather(player,cells,towns){
  let rain=0,hail=0,alarm=0,town='',pressure=1015;
  for(const c of cells){
    const dx=player.x-c.x,dz=player.z-c.z;
    const intensity=reflectivity(dx,dz,c);
    rain=Math.max(rain,intensity);
    hail=Math.max(hail,Math.round(c.hail*smooth((intensity-.54)/.4)));
    pressure=Math.min(pressure,1015-(1015-c.pressure)*Math.exp(-Math.hypot(dx,dz)/(105+c.radius)));
  }
  for(const place of towns){
    if(!warned(place,cells))continue;
    const volume=smooth(1-Math.hypot(player.x-place.x,player.z-place.z)/790);
    if(volume>alarm){alarm=volume;town=place.name;}
  }
  return {rain,hail,alarm,town,pressure:Math.round(pressure)};
}
