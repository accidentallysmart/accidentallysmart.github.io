// Mobile site equipment and short material runs. Local X is forward.
// All parts go through the county's two existing instance batches.
import {heightAt} from './elevation.js';
const clamp=n=>Math.min(1,Math.max(0,n));
const ease=n=>{n=clamp(n);return n*n*(3-2*n);};
const amber=0xe9a123,light=0xffd960,steel=0x536473,chrome=0xb9cdd3,rubber=0x232c36,
  wood=0xc4945e,dark=0x3c3a32,glass=0x305768;
export function siteLife(part,place,blocked){
  const lots=[],routes=[];
  function reset(){lots.length=routes.length=0;}
  function add(job,w,near,h){
    lots.push({x:job.x,z:near+(job.id%2?1:-1)*2.15,side:job.id%2?1:-1,w,h,job});
  }
  function reachable(x,z,xx,zz){
    const n=Math.ceil(Math.hypot(xx-x,zz-z));
    for(let i=0;i<=n;i++){
      const t=i/(n||1);
      if(blocked(x+(xx-x)*t,z+(zz-z)*t,.6))return false;
    }
    return true;
  }
  function plan(x,z){
    // Bounded local routes. Use the lumber stack at the same lot if
    // no other active site has an unobstructed path down the frontage.
    const visible=lots.filter(p=>Math.hypot(p.x-x,p.z-z)<115).sort((a,b)=>a.job.id-b.job.id);
    const linked=new Set();
    for(const p of visible){
      const start=p.x-p.w*.55;
      let end=p.x+p.w*.51,ez=p.z,shortest=44;
      for(const q of visible){
        if(q===p||q.side!==p.side||q.job.zone!==p.job.zone||Math.abs(p.z-q.z)>3)continue;
        const key=[p.job.id,q.job.id].sort().join('-');
        const dist=Math.abs(q.x-start);
        if(dist<8||dist>=shortest||linked.has(key)||!reachable(start,p.z,q.x,q.z))continue;
        shortest=dist;end=q.x;ez=q.z;
      }
      const q=visible.find(o=>o.x===end&&o.z===ez);
      if(q)linked.add([p.job.id,q.job.id].sort().join('-'));
      const length=Math.hypot(end-start,ez-p.z);
      routes.push({...p,start,end,ez,length,walk:length>2&&reachable(start,p.z,end,ez)});
      if(routes.length===8)break;
    }
  }
  function bar(x,y,u,v,z,thick,color,depth=thick){
    part((x+u)/2,(y+v)/2,z,Math.hypot(u-x,v-y),thick,depth,color,Math.atan2(v-y,u-x));
  }
  function carry(p,time){
    const walk=p.length/1.47,half=walk+2.25;
    const phase=(time+p.job.id*2.19)%(half*2),back=phase>=half,t=phase%half;
    const k=clamp((t-1.12)/walk),along=back?1-k:k;
    const dx=p.end-p.start,dz=p.ez-p.z;
    const x=p.start+dx*along,z=p.z+dz*along,theta=-Math.atan2(dz,dx);
    const turn=ease((t-walk-1.12)/1.12);
    const pace=Math.sin(k*Math.PI*Math.max(2,Math.round(p.length/.69)))*ease(k*12)*ease((1-k)*12);
    const squat=back?0:.22*(1-ease(t/.95)+ease((t-walk-1.1)/.85));
    place(x,heightAt(x,z),z,theta+Math.PI*((back?1:0)+turn));
    const hip=.86+.036*Math.abs(pace)-squat;
    for(const s of [-1,1]){
      const step=pace*s*.34,knee=step*.5+.06+squat*.8,lift=.11*Math.max(0,pace*s);
      bar(0,hip,knee,hip*.58,s*.113,.161,0x334f6b,.165);
      bar(knee,hip*.58,step,.15+lift,s*.113,.146,0x2c4357,.15);
      part(step+.048,.09+lift,s*.113,.3,.155,.18,rubber);
      const hand=back?-step:.28,elbow=back?hand*.35:.06;
      bar(0,hip+.45,elbow,hip+.18,s*.278,.145,0x345574);
      bar(elbow,hip+.18,hand,hip+(back?-.05:.22),s*.278,.126,0x426680);
      part(hand,hip+(back?-.05:.22),s*.278,.135,.135,.145,0xe2c295);
    }
    part(0,hip+.24,0,.325,.62,.46,0xe86825,0);
    part(0,hip+.18,0,.34,.069,.48,0xf3edb9);
    part(0,hip+.7,0,.3,.34,.31,0xb77f5e,0,1);
    part(.079,hip+.72,0,.22,.071,.322,0x162c3b);
    part(.037,hip+.875,0,.465,.052,.436,light,0,1);
    part(0,hip+.957,0,.36,.147,.367,amber,0,1);
    if(!back){
      const carried=ease(t/.48)*(1-ease((t-walk-1.13)/.46));
      // Place the load at the delivery point before turning.
      if(carried<1)place(x,heightAt(x,z),z,theta);
      const y=(hip+.33)*carried+.29*(1-carried);
      for(let i=0;i<2;i++)part(.32,y+i*.09,0,.26,.085,1.65,i?0xe1b474:wood);
    }
  }
  function cab(){
    part(-.59,1.29,0,1.13,.44,1.66,amber);
    part(-.59,1.92,0,1.08,.94,1.53,glass);
    part(-.6,2.44,0,1.27,.14,1.71,light);
    for(const s of [-1,1]){
      for(const e of [-1,1])part(-.59+e*.53,1.96,s*.78,.064,.96,.055,rubber);
      part(-.61,1.67,s*.78,1.09,.06,.05,steel);
      part(-1.36,1.11,s*.78,.44,.12,.09,0xfff3c7);
    }
    part(-.84,2.59,0,.16,.16,.16,0xff7413,0,1);
  }
  function excavator(t){
    for(const s of [-1,1]){
      part(0,.33,s*.8,3.24,.61,.49,rubber);
      part(0,.32,s*1.055,2.82,.32,.04,steel);
      for(let k=-5;k<=5;k++)part(k*.285,.31,s*1.08,.069,.51,.05,rubber);
    }
    part(0,.71,0,2.11,.45,1.49,steel,0,1);
    part(-.4,.96,0,2.91,.5,1.96,amber);
    cab();
    const a=.88+.3*Math.sin(t),x=.55+2.48*Math.cos(a),y=1.27+2.48*Math.sin(a);
    const b=-1.48+.43*Math.cos(t+.58),u=x+2.3*Math.cos(b),v=y+2.3*Math.sin(b);
    bar(.55,1.27,x,y,0,.34,amber,.43);bar(x,y,u,v,0,.26,light,.34);
    for(const s of [-1,1]){
      bar(.94,1.21,x*.61,y*.74,s*.23,.115,steel);
      bar(x*.61,y*.74,x,y-.1,s*.23,.071,chrome);
      bar(x-.13,y+.09,u*.55+x*.45,v*.55+y*.45,s*.18,.085,steel);
    }
    const curl=.35+.8*Math.cos(t+.3);
    part(u,v-.17,0,.85,.56,.88,dark,curl);
    part(u-.35*Math.cos(curl),v-.35-.35*Math.sin(curl),0,.81,.1,.94,steel,curl);
  }
  function crane(t,h){
    part(0,.55,0,3.75,.56,1.87,amber);
    for(const s of [-1,1])for(const e of [-1,1]){
      part(s*1.42,.42,e*1.23,.26,.24,1.02,steel);
      part(s*1.42,.34,e*1.69,.18,.68,.18,chrome,0,1);
      part(s*1.42,.071,e*1.69,.55,.14,.55,dark);
      part(s*1.15,.38,e*.93,.68,.7,.25,rubber);
    }
    cab();
    const top=Math.max(6.1,h+2.8),x=2.7+.56*Math.sin(t*.55);
    bar(0,.86,x*.58,top*.65,0,.5,amber,.42);
    bar(x*.58,top*.65,x,top,0,.26,steel,.3);
    bar(1.17,.84,x*.39,top*.47,.22,.136,chrome);
    const y=.65+(top-2.2)*(.5-.5*Math.cos(t));
    bar(x,top,x,y+.9,0,.034,rubber);part(x,y+.9,0,.16,.22,.18,amber);
    for(const s of [-1,1])bar(x,y+.8,x+s*.88,y,0,.032,rubber);
    for(let i=0;i<2;i++)part(x,y-.14*i,0,2.95,.14,.33,i?wood:0xe1b277);
  }
  function draw(time){
    for(const p of routes){
      if(p.walk)carry(p,time);
      if(p.w<3.1)continue;
      const z=p.z-p.side*5.5,x=p.x-p.w*.61,t=time*.79+p.job.id;
      place(x,heightAt(x,z),z,0);
      if(p.job.stage===1)excavator(t);
      else if(p.job.stage===2||p.job.stage===3){
        const cx=p.x-p.w-2,cz=p.z-p.side*1.95;
        if(!blocked(cx,cz,.6)){place(cx,heightAt(cx,cz),cz,0);crane(t,p.h);}
      }
    }
    place();
  }
  return {reset,add,plan,draw};
}
