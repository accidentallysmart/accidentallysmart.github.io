import {coreRadius,debrisStrike} from './dynamics.js';
import {forecast,ef} from './fronts.js';

// Breakage is sampled at the same half-second boundaries on every client.
// Replaying that history also puts late joiners in the same damaged town.
export function damageField(change){
  const grid=new Map(),wrecks=new Map(),reports=new Map(),pieces=[];
  const faults=[];
  let serial=0,last=null;
  function expose(x,z,kind,height,color,limit){
    const index=Math.floor(x/160)*64+Math.floor(z/160);
    const o={id:++serial,x,z,kind,height,color,limit,parts:[],down:false};
    if(!grid.has(index))grid.set(index,[]);
    grid.get(index).push(o);
    return o;
  }
  function fracture(o,c,time){
    if(o.kind==='pole'||o.kind==='utility')faults.push({x:o.x,z:o.z,y:o.height,time,seed:o.id});
    o.down=true;
    change(o,true);
    const dx=o.x-c.x,dz=o.z-c.z;
    const radius=Math.max(7,Math.hypot(dx,dz)),bearing=Math.atan2(dx,dz);
    const timber=o.kind==='tree',sheet=o.kind==='roof';
    const count=sheet?9:timber?4:6;
    for(let j=0;j<count;j++){
      const seed=o.id*133+j*31;
      const scale=.5+.5*Math.sin(seed*32);
      const length=(sheet?2.8:timber?2.4:1.8)*(.45+scale);
      const speed=c.peak*.447*(.48+scale*.44);
      const angular=Math.min(2.8,speed/radius);
      pieces.push({time,seed,scale,length,speed,angular,bearing,
        x:c.x,z:c.z,radius,startY:o.height*(.45+.55*scale),
        lift:3.4+(j%3)*4.2+scale*c.peak*.049,hit:false,
        color:timber?(j%2?0x6a4e30:0x454c28):o.color,
        width:sheet?.65+scale:timber?.18:.34,thickness:sheet?.11:.19});
    }
  }
  function sample(c,time,live){
    const i=Math.floor(c.x/160),k=Math.floor(c.z/160),radius=coreRadius(c);
    const span=Math.ceil(radius*Math.max(1,c.peak/70)**(1/.82)/160);
    if(!reports.has(c.id))reports.set(c.id,{name:c.name,hits:new Set(),evidence:0,peak:0,path:[]});
    const report=reports.get(c.id);
    if(!report.path.length||time%3===0)report.path.push({x:c.x,z:c.z,width:c.radius*2});
    report.last=time;report.peak=Math.max(report.peak,c.peak);
    for(let x=i-span;x<=i+span;x++)for(let z=k-span;z<=k+span;z++){
      const block=grid.get(x*64+z);
      if(!block)continue;
      for(const o of block){
        const dist=Math.max(radius,Math.hypot(o.x-c.x,o.z-c.z));
        let local=c.peak*Math.pow(radius/dist,.82);
        for(const sub of c.vortices){
          const d=Math.hypot(o.x-sub.x,o.z-sub.z)/sub.radius;
          local+=sub.power/(1+d*d);
        }
        if(local<o.limit)continue;
        // A fallen fence alone can't support a violent survey rating.
        // Revisit the footprint as winds build against stronger structures.
        if(!o.down||report.hits.has(o.id)){
          const proxy=Math.min(o.limit*1.18,local);
          report.evidence=Math.max(report.evidence,proxy);
          report.rating=ef(report.evidence);
          report.hits.add(o.id);
        }
        if(!o.down){
          report.lastHit=time;
          if(live)fracture(o,c,time);
          else {o.down=true;change(o,true);}
        }
        wrecks.set(o,time);
      }
    }
  }
  function reset(){
    for(const [o] of wrecks){o.down=false;change(o,false);}
    reports.clear();wrecks.clear();pieces.length=faults.length=0;last=null;
  }
  function update(time){
    const end=Math.floor(time*2);
    if(last!==null&&(end-last>720||last-end>3))reset();
    if(last===null)last=end-721;
    while(last<end){
      const t=++last/2;
      for(const [o,when] of wrecks)if(t-when>360){
        o.down=false;change(o,false);wrecks.delete(o);
      }
      for(const c of forecast(t))if(c.rank>=3)sample(c,t,t>time-9);
    }
    for(const [id,report] of reports)if(time-report.last>360)reports.delete(id);
    while(pieces.length>400||pieces.length&&time-pieces[0].time>9)pieces.shift();
    while(faults.length&&(faults.length>48||time-faults[0].time>1.5))faults.shift();
  }
  return {expose,update,reset,wrecks,reports,pieces,faults};
}

// The wind carries fragments on an arc before gravity and drag take over.
// Use an absolute time so trajectory and rendering agree at any frame rate.
export function fragmentAt(b,now,out){
  const t=now-b.time;
  if(t<0||t>9)return false;
  const arc=Math.min(t,.32+b.scale*.84),flight=t-arc;
  const angle=b.bearing-b.angular*arc;
  const sin=Math.sin(angle),cos=Math.cos(angle);
  const travel=b.speed*(1-Math.exp(-flight*.42))/.42;
  out.x=b.x+sin*b.radius-cos*travel;
  out.z=b.z+cos*b.radius+sin*travel;
  out.y=b.startY+b.lift*t-4.905*flight*flight;
  return out.y>0;
}

// Sweep the motion between samples against the truck, including the truck's
// own displacement. A fast panel can cross the entire cab in one frame.
export function collideFragments(p,v,pieces,now,dt){
  const q={};
  for(const b of pieces){
    if(b.hit||!fragmentAt(b,now,q))continue;
    const x=q.x-p.x,y=q.y-(p.altitude+1.1-p.ram*.27),z=q.z-p.z;
    if(Math.abs(x)>38||Math.abs(z)>38||Math.abs(y)>24)continue;
    const prev={};
    if(!fragmentAt(b,now-dt,prev))Object.assign(prev,q);
    const dx=q.x-prev.x-p.vx*dt,dy=q.y-prev.y-p.rise*dt,dz=q.z-prev.z-p.vz*dt;
    const speed2=dx*dx+dy*dy+dz*dz;
    const f=Math.min(1,Math.max(0,(x*dx+y*dy+z*dz)/(speed2||1)));
    const a=x-f*dx,h=y-f*dy,d=z-f*dz;
    const s=Math.sin(p.yaw),c=Math.cos(p.yaw);
    if(Math.abs(a*c+d*s)>1.22+b.length*.24||Math.abs(h)>1.16+b.width*.4||
        Math.abs(a*s-d*c)>2.65+b.length*.3)continue;
    b.hit=true;
    debrisStrike(p,v,Math.sqrt(speed2)/Math.max(.001,dt),.5+b.length*.35+b.width*.35);
  }
}
