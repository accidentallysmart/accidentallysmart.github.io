import {windKmh} from './units.js';
import {forecast,localWeather,rainBands,radialVelocity,daylight} from './fronts.js';
import {sampleWind} from './dynamics.js';

export const equipment=[
  ['Second probe',3600,'Leave a second station on a different track.'],
  ['Third probe',9500,'Operate three stations at once. Requires the second probe.'],
  ['All-terrain tires',4200,'More grip on wet roads and in the fields.'],
  ['Impact lining',7200,'Reduces body damage by one third when damage is on.'],
  ['Precision logger',16000,'Earn 40% more from sustained wind readings.'],
  ['Telephoto lens',4200,'Zoom up to 6× in the field camera.'],
  ['Low-light sensor',6200,'Brighter nights and clearer night photographs.'],
  ['Lightning trigger',9000,'Arm the shutter in Photo mode to capture a visible strike.'],
  ['Tripod',1800,'Steadier pictures while parked or on foot.'],
  ['Burst shutter',2600,'Capture three consecutive frames with one tap.'],
  ['Roof mount',3800,'Pan independently from the roof of your chase vehicle.']
];
export const goals=[
  ['Log 60 seconds at 40 km/h or more',p=>p.seconds>=60],
  ['Record a 145 km/h gust',p=>p.record>=90],
  ['Catch a direct crossing',p=>p.intercepts>0],
  ['Record a 266 km/h gust',p=>p.record>=165],
  ['Intercept 5 different tornadoes',p=>p.intercepts>=5]
];
const samplesPerSecond=10;
export const cameraCost=3200;
const curve=[[10,0],[18,.25],[30,1],[60,4],[90,12],[120,28],[150,65],[200,140],[250,250]];
export function windRate(wind){
  if(wind<=10)return 0;
  for(let i=1;i<curve.length;i++){
    const [lo,a]=curve[i-1],[hi,b]=curve[i];
    if(wind<=hi)return a+(b-a)*(wind-lo)/(hi-lo);
  }
  return 250+2.2*(wind-250);
}
export function probeRate(probe,wind,cells){
  // Scale distance by this funnel's radius. A narrow rope rewards precise
  // placement while a broad wedge keeps a station in high winds for longer.
  let proximity=0;
  for(const c of cells){
    if(!c.dust)continue;
    const d=Math.hypot(c.x-probe.x,c.z-probe.z)/c.radius;
    proximity=Math.max(proximity,c.dust/(1+4*d*d)**1.5);
  }
  return windRate(wind)*(1+4.5*proximity);
}
export function formatRate(rate){
  return '+$'+(rate>0&&rate<10?rate.toFixed(1):Math.round(rate).toLocaleString())+'/s';
}
export function fieldwork(profile,save,announce){
  const probes=[];
  profile.seconds??=0;profile.record??=0;profile.crossings??=[];profile.intercepts??=0;
  profile.grants??=0;profile.kit??=0;
  const owned=i=>!!(profile.kit&(1<<i));
  const capacity=()=>1+Number(owned(0))+Number(owned(1));
  const hasCamera=id=>!!(profile.cameras&(1<<(id-1)));
  function upgradeCamera(id){
    if(!Number.isInteger(id)||id<1||id>capacity()||hasCamera(id)||profile.credits<cameraCost)return false;
    profile.credits-=cameraCost;
    profile.cameras|=1<<(id-1);
    save();return true;
  }
  const research=()=>5*goals.filter((_,i)=>profile.grants&(1<<i)).length+Math.min(15,(profile.cycles||0)*3);
  let cursor=0,remainder=0,dirty=false;
  function flush(){
    if(dirty){save();dirty=false;}
  }
  // One summary per storm passage, shared by all of this driver's
  // instruments. Keep the saved browser profile small even on long chases.
  const journal=profile.journal??=[];
  let observed=-1;
  profile.metres??=0;profile.gust??=0;profile.hail??=0;
  profile.wealth=Math.max(profile.wealth||0,profile.credits);
  function mileage(metres){
    if(metres>0){profile.metres+=metres;dirty=true;}
  }
  function record(c,source,wind,wx,t,range){
    let entry=journal.find(e=>e.id===c.id);
    if(!entry){
      entry={id:c.id,cell:c.name,start:t,last:t,form:c.form,ef:0,width:0,pressure:1015,
        sources:[],peak:0,radial:0,rh:0,inflow:0,outflow:0,closest:null};
      journal.unshift(entry);
      if(journal.length>60)journal.pop();
    }
    if(c.phase==='Touchdown')entry.sawBirth=true;
    if(c.phase==='Roping out'&&entry.sawBirth&&!entry.lifecycle&&entry.samples>=10){
      entry.lifecycle=true;profile.cycles=(profile.cycles||0)+1;
      announce('Lifecycle logged · '+c.name);
    }
    if(entry.lastSecond!==Math.floor(t)){entry.samples=(entry.samples||0)+1;entry.lastSecond=Math.floor(t);}
    entry.last=Math.max(t,entry.last);
    entry.start=Math.min(t,entry.start);
    if(!entry.sources.includes(source))entry.sources.push(source);
    if(c.radius*2>entry.width){entry.width=Math.ceil(c.radius*2);entry.form=c.form;}
    if(c.vortices.length>=2)entry.multi=true;
    entry.ef=Math.max(entry.ef,c.ef);
    if(source==='DOW')entry.radial=Math.max(entry.radial,Math.round(wind));
    else{
      if(Math.round(wind)>entry.peak){
        entry.peak=Math.round(wind);
        entry.peakTime=daylight(t).clock;
        entry.weather=wx.sky;
      }
      entry.closest=Math.min(entry.closest??Infinity,Math.round(range));
      entry.pressure=Math.min(entry.pressure,wx.pressure);
      entry.rh=Math.max(entry.rh,wx.humidity);
    }
    entry.inflow=Math.max(entry.inflow,Math.round(c.inflow));
    entry.outflow=Math.max(entry.outflow,Math.round(c.outflow));
    dirty=true;
  }
  function observe(t,truck,cells,focus,dow,wx){
    const second=Math.floor(t);
    if(observed===second)return;
    observed=second;
    const gust=Math.round(truck.wind||0);
    if(gust>profile.gust||wx.hail>profile.hail||profile.credits>profile.wealth){
      profile.gust=Math.max(gust,profile.gust);
      profile.hail=Math.max(wx.hail||0,profile.hail);
      profile.wealth=Math.max(profile.wealth,profile.credits);
      dirty=true;
    }
    for(const c of cells){
      if(c.rank<3)continue;
      const d=Math.hypot(truck.x-c.x,truck.z-c.z);
      if(d<Math.max(100,c.radius*2.5)&&truck.wind>=35)record(c,'Truck',truck.wind,wx,t,d);
      if(dow&&c.id===focus.id){
        let speed=0;
        for(let i=0;i<32;i++){
          const a=i*Math.PI/16;
          speed=Math.max(speed,Math.abs(radialVelocity(c,c.radius*Math.cos(a),c.radius*Math.sin(a),truck,1)));
        }
        speed*=1-.28*(truck.wear?.radar||0);
        record(c,'DOW',speed,wx,t,d);
        if(truck.ram===1&&d<1800&&speed>25){profile.credits+=Math.round((1-d/1800)*speed/14);dirty=true;}
      }
    }
    if(second%3===0)flush();
  }
  function exportLog(){
    const data=['UTC,Cell,Estimated EF,Shape,Width m,Instruments,Peak km/h,Radial km/h,Min hPa,Max RH %,Inflow km/h,Outflow km/h,Closest m,Last UTC,Peak county time,Weather at peak'];
    for(const e of journal){
      data.push([new Date(e.start*1000).toISOString(),e.cell,e.ef,e.multi?'Multi-vortex':e.form,e.width,
        e.sources.join(' + '),e.peak?windKmh(e.peak):'',e.radial?windKmh(e.radial):'',e.peak?e.pressure:'',e.rh||'',
        windKmh(e.inflow),windKmh(e.outflow),e.closest??'',
        new Date(e.last*1000).toISOString(),e.peakTime||'',e.weather||''].join(','));
    }
    return data.join('\r\n');
  }
  // Choosing a particular station never interrupts logging. Relocate on
  // the next successful drop only, keeping its hardware and other stations.
  let selected=null;
  function choose(id){
    if(probes.some(p=>p.id===id))selected=selected===id?null:id;
  }
  function nextMove(){
    return selected??(probes.length===capacity()?probes[0].id:null);
  }
  function drop(player,now){
    if(player.altitude>0||player.load<.2||!player.hp)return 'Set probes on solid ground';
    const move=nextMove(),id=move??[1,2,3].find(n=>!probes.some(p=>p.id===n));
    if(move)probes.splice(probes.findIndex(p=>p.id===move),1);
    selected=null;
    probes.push({x:player.x,z:player.z,altitude:0,id,time:now,wind:0,peak:0,cash:0,rate:0,history:[],pressures:[],health:100});
    return 'P'+id+' online · Logging winds';
  }
  function retrieve(id,observer){
    const i=probes.findIndex(p=>p.id===id);
    if(i<0||observer.altitude>0||Math.hypot(observer.x-probes[i].x,observer.z-probes[i].z)>12)return false;
    if(selected===id)selected=null;
    probes.splice(i,1);return true;
  }
  function suspend(now){
    cursor=Math.floor(now*samplesPerSecond);
    for(const p of probes)p.rate=p.wind=0;
  }
  function tick(now){
    const last=Math.floor(now*samplesPerSecond);
    if(!probes.length){cursor=last;return;}
    cursor=Math.max(cursor,last-10*samplesPerSecond);
    while(cursor<last){
      const t=++cursor/samplesPerSecond,cells=forecast(t),bands=rainBands(t);
      const multiplier=(owned(4)?1.4:1)*(1+research()/100);
      let logging=false,total=0;
      for(const p of probes){
        if(t<=p.time)continue;
        const wx=localWeather(p,cells,[],t,bands);p.flow=wx.flow;
        const reading=sampleWind(p,cells,t%3600),wind=reading.mph;
        p.windX=reading.wx;p.windZ=reading.wz;
        p.wind=Math.round(wind);p.peak=Math.max(p.peak,p.wind);
        p.pressure=wx.pressure;
        if(cursor%5===0){
          const a=Math.atan2(reading.wx,-reading.wz);
          const change=Math.abs(Math.atan2(Math.sin(a-(p.a??a)),Math.cos(a-(p.a??a))));
          const drop=Math.max(0,(p.pressures.at(-1)??wx.pressure)-wx.pressure);
          p.anomaly=Math.min(.7,drop*.08+Math.abs(wx.temp-(p.temp??wx.temp))*.1+(wind>30?change*.16:0));
          p.temp=wx.temp;p.a=a;
          p.pressures.push(wx.pressure);
          if(p.pressures.length>60)p.pressures.shift();
          if(profile.damage)p.health=Math.max(40,p.health-Math.max(0,wind-125)*.005);

          p.history.push(p.wind);
          if(p.history.length>60)p.history.shift();
        }
        profile.record=Math.max(profile.record,p.peak);
        logging ||= wind>=25;
        // Reward distinct measurement sites. Co-located probes divide
        // the data premium and still earn independently at every tick.
        const overlap=probes.reduce((n,q)=>n+(q===p?0:Math.max(0,1-Math.hypot(q.x-p.x,q.z-p.z)/140)),0);
        const spread=probes.some(q=>q!==p&&Math.hypot(q.x-p.x,q.z-p.z)>140&&q.wind>=25);
        const unusual=cells.find(c=>Math.hypot(c.x-p.x,c.z-p.z)<c.radius+200&&c.rank>=2);
        const phase=unusual&&['Touchdown','Roping out','Lifting'].includes(unusual.phase);
        const quality=1+Math.min(.32,Math.max(0,1009-wx.pressure)/125)+Math.min(.14,(t-p.time)/300)+
          (p.anomaly||0)+(spread&&wind>=25?.16:0)+(phase?.34:0)+(unusual?.vortices.length>1?.14:0);
        p.quality=quality*multiplier*(p.health/100)/(1+.78*overlap);
        p.rate=probeRate(p,wind,cells)*p.quality;
        const pay=p.rate*Math.min(1/samplesPerSecond,t-p.time);
        p.cash+=pay;total+=pay;
        // Unique crossings are only a statistic. Every probe continues
        // earning on every pass, even when another has logged this storm.
        for(const c of cells){
          if(c.rank<3)continue;
          const range=Math.hypot(c.x-p.x,c.z-p.z);
          if(range<=Math.max(100,c.radius*2.5)&&wind>=25)record(c,'P'+p.id,wind,wx,t,range);
          if(range>c.radius*.46||profile.crossings.includes(c.id))continue;
          profile.intercepts++;
          profile.crossings.push(c.id);
          if(profile.crossings.length>64)profile.crossings.shift();
          dirty=true;
        }
      }
      if(logging)profile.seconds+=1/samplesPerSecond;
      const previous=profile.grants;
      goals.forEach(([,reached],i)=>{if(reached(profile))profile.grants|=1<<i;});
      remainder+=total;
      const credits=Math.floor(remainder);
      profile.credits+=credits;remainder-=credits;
      dirty ||= credits>0||logging;
      if(previous!==profile.grants){
        dirty=true;
        announce('Research · +'+research()+'% probe income');
        flush();
      }else if(cursor%(samplesPerSecond*2)===0)flush();
    }
  }
  function goal(){
    const next=goals.find((_,i)=>!(profile.grants&(1<<i)));
    return 'Research +'+research()+'% · '+(next?next[0]+' for +5%':'All goals complete');
  }
  function rate(){return probes.reduce((sum,p)=>sum+p.rate,0);}
  return {profile,mileage,probes,journal,observe,exportLog,drop,retrieve,suspend,tick,choose,nextMove,get selected(){return selected;},owned,capacity,hasCamera,upgradeCamera,flush,goal,rate,
    resume(time){cursor=Math.floor(time*samplesPerSecond);},
    clear(){flush();probes.length=0;cursor=0;selected=null;},
    report(){
      if(!probes.length)return 'Drop a probe anywhere on the ground. Aim for the dashed track.';
      return '$'+profile.credits.toLocaleString()+' · '+formatRate(rate())+' total\n'+
        probes.map(p=>'P'+p.id+' · '+windKmh(p.wind)+' km/h (peak '+windKmh(p.peak)+') · '+formatRate(p.rate)+' · $'+Math.floor(p.cash).toLocaleString()+' earned').join('\n');
    }
  };
}
