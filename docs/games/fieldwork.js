import {forecast} from './fronts.js';
import {sampleWind} from './dynamics.js';

export const equipment=[
  ['Second probe',3600,'Leave a second station on a different track.'],
  ['Third probe',9500,'Operate three stations at once. Requires the second probe.'],
  ['All-terrain tires',4200,'More grip on wet roads and in the fields.'],
  ['Impact lining',7200,'Reduces body damage by one third when damage is on.'],
  ['Precision logger',16000,'Earn 40% more from sustained wind readings.']
];
const goals=[
  ['Log 60 seconds above 25 mph',p=>p.seconds>=60],
  ['Record a 90 mph gust',p=>p.record>=90],
  ['Catch a direct crossing',p=>p.intercepts>0],
  ['Record a 165 mph gust',p=>p.record>=165],
  ['Intercept 5 different tornadoes',p=>p.intercepts>=5]
];
const samplesPerSecond=10;
export function probeRate(probe,wind,cells){
  // Scale distance by this funnel's radius. A narrow rope rewards precise
  // placement while a broad wedge keeps a station in high winds for longer.
  let proximity=0;
  for(const c of cells){
    if(!c.dust)continue;
    const d=Math.hypot(c.x-probe.x,c.z-probe.z)/c.radius;
    proximity=Math.max(proximity,c.dust/(1+4*d*d)**1.5);
  }
  return (Math.max(0,wind-10)/19)**2*(1+4.5*proximity);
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
  const research=()=>5*goals.filter((_,i)=>profile.grants&(1<<i)).length;
  let cursor=0,remainder=0,dirty=false;
  function flush(){
    if(dirty){save();dirty=false;}
  }
  function drop(player,now){
    if(player.altitude>0||player.load<.2||!player.hp)return 'Set probes on solid ground';
    if(probes.length===capacity())probes.shift();
    const id=[1,2,3].find(n=>!probes.some(p=>p.id===n));
    probes.push({x:player.x,z:player.z,altitude:0,id,time:now,wind:0,peak:0,cash:0,rate:0});
    return 'P'+id+' online · Logging winds';
  }
  function tick(now){
    const last=Math.floor(now*samplesPerSecond);
    if(!probes.length){cursor=last;return;}
    cursor=Math.max(cursor,last-10*samplesPerSecond);
    while(cursor<last){
      const t=++cursor/samplesPerSecond,cells=forecast(t);
      const multiplier=(owned(4)?1.4:1)*(1+research()/100);
      let logging=false,total=0;
      for(const p of probes){
        if(t<=p.time)continue;
        const wind=sampleWind(p,cells,t%3600).mph;
        p.wind=Math.round(wind);p.peak=Math.max(p.peak,p.wind);
        profile.record=Math.max(profile.record,p.peak);
        logging ||= wind>=25;
        p.rate=probeRate(p,wind,cells)*multiplier;
        const pay=p.rate*Math.min(1/samplesPerSecond,t-p.time);
        p.cash+=pay;total+=pay;
        // Unique crossings are only a statistic. Every probe continues
        // earning on every pass, even when another has logged this storm.
        for(const c of cells){
          if(c.rank<3||Math.hypot(c.x-p.x,c.z-p.z)>c.radius*.46||profile.crossings.includes(c.id))continue;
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
  return {probes,drop,tick,owned,capacity,flush,goal,rate,
    resume(time){cursor=Math.floor(time*samplesPerSecond);},
    clear(){flush();probes.length=0;cursor=0;},
    report(){
      if(!probes.length)return 'Drop a probe anywhere on the ground. Aim for the dashed track.';
      return '$'+profile.credits.toLocaleString()+' · '+formatRate(rate())+' total\n'+
        probes.map(p=>'P'+p.id+' · '+p.wind+' mph (peak '+p.peak+') · '+formatRate(p.rate)+' · $'+Math.floor(p.cash).toLocaleString()+' earned').join('\n');
    }
  };
}
