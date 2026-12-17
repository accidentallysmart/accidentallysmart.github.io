import {coreRadius,debrisStrike} from './dynamics.js';
import {forecast,ef,warned} from './fronts.js';

// Breakage is sampled at the same half-second boundaries on every client.
// A late join replays recent damage and the unattended repair schedule.
// Only the local view can pause a particular crew between snapshots.
export function damageField(change,towns=[],weather=forecast){
  const grid=new Map(),wrecks=new Map(),reports=new Map(),pieces=[];
  const jobs=new Map(),zones=new Map();
  const lots=new Map();
  const faults=[];
  let serial=0,last=null,revision=0;
  function expose(x,z,kind,height,color,limit){
    const index=Math.floor(x/160)*64+Math.floor(z/160);
    const o={id:++serial,x,z,kind,height,color,limit,parts:[],down:false};
    if(kind==='wall')lots.set(x+','+z,o);
    if(!grid.has(index))grid.set(index,[]);
    grid.get(index).push(o);
    return o;
  }
  function schedule(o,t){
    // Walls and roofs at the same address must reopen together.
    const building=o.kind==='wall'||o.kind==='roof';
    const key=building?o.x+','+o.z:o.id;
    let job=jobs.get(key);
    if(!job){
      const town=towns.find(p=>Math.max(Math.abs(o.x-p.x),Math.abs(o.z-p.z))<(p.city?347:225));
      const zoneKey=town?.name??(Math.floor(o.x/240)+':'+Math.floor(o.z/240));
      if(!zones.has(zoneKey))zones.set(zoneKey,{place:town||{x:Math.floor(o.x/240)*240+120,z:Math.floor(o.z/240)*240+120}});
      const seed=Math.imul(o.id,2654435761)>>>0;
      job={x:o.x,z:o.z,id:o.id,objects:[],town:town?.name,zone:zones.get(zoneKey),building,
        wait:120+seed%61,duration:180+(seed>>>9)%121,stage:0,elapsed:0,height:0,w:0,d:0};
      jobs.set(key,job);
    }
    if(!job.objects.includes(o))job.objects.push(o);
    job.height=Math.max(job.height,o.height);
    const wall=building&&lots.get(key);
    job.wallHeight=wall?.height;
    job.w=Math.max(job.w,o.w||wall?.w||0);job.d=Math.max(job.d,o.d||wall?.d||0);
    job.clearSince=t;job.elapsed=job.stage=0;
    o.repair=job;
    revision++;
  }
  function repair(t,cells,watching){
    if(!jobs.size)return;
    for(const zone of zones.values())zone.alert=warned(zone.place,cells);
    for(const [key,job] of jobs){
      if(job.zone.alert)job.clearSince=t;
      const waiting=Math.max(0,job.clearSince+job.wait-t);
      job.remaining=waiting;
      const active=waiting===0;
      if(job.active!==active){job.active=active;revision++;}
      if(waiting||watching?.(job))continue;
      job.elapsed+=.5;
      if(job.elapsed>=job.duration){
        for(const o of job.objects){
          o.down=false;o.repair=null;change(o,false);wrecks.delete(o);
        }
        jobs.delete(key);revision++;
      }else{
        const phase=1+Math.floor(4*job.elapsed/job.duration);
        if(job.stage!==phase){
          job.stage=phase;revision++;
          for(const o of job.objects)change(o,true,phase);
        }
      }
    }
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
        if(o.down&&o.repair?.stage){
          // A warning sends workers away. Only an actual hit on this
          // address can tear the partly built structure back down.
          for(const part of o.repair.objects)change(part,true);
          schedule(o,time);
        }
        if(!o.down){
          report.lastHit=time;
          if(live)fracture(o,c,time);
          else {o.down=true;change(o,true);}
          schedule(o,time);
        }
        wrecks.set(o,time);
      }
    }
  }
  function reset(){
    for(const [o] of wrecks){o.down=false;o.repair=null;change(o,false);}
    reports.clear();jobs.clear();zones.clear();revision++;
    wrecks.clear();pieces.length=faults.length=0;last=null;
  }
  function update(time,watching){
    const end=Math.floor(time*2);
    // Cover long tracks plus the full all-clear and rebuilding intervals.
    const history=3600;
    if(last!==null&&(end-last>history||last-end>3))reset();
    const replay=last===null;
    if(replay)last=end-history-1;
    while(last<end){
      const t=++last/2;
      const cells=weather(t);
      for(const c of cells)if(c.rank>=3)sample(c,t,t>time-9);
      repair(t,cells,replay?null:watching);
    }
    for(const [id,report] of reports)if(time-report.last>360)reports.delete(id);
    while(pieces.length>400||pieces.length&&time-pieces[0].time>9)pieces.shift();
    while(faults.length&&(faults.length>48||time-faults[0].time>1.5))faults.shift();
  }
  return {expose,update,reset,wrecks,reports,pieces,faults,jobs,get revision(){return revision;}};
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
