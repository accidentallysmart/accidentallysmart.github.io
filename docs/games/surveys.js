import {windKmh} from './units.js';
import {forecast,daylight} from './fronts.js';
import {towns} from './region.js';

// Reconstruct the county clock in one-second samples, even if nobody was
// online. The shared seed is sufficient, no player identity is needed.
export function observations(active,at){
  for(const cell of forecast(at)){
    if(cell.rank<3)continue;
    let r=active.get(cell.id);
    if(!r){
      r={id:cell.id,start:at,end:at,name:cell.name,peak:0,width:0,ef:0,track:[],near:Infinity,multi:false};
      active.set(cell.id,r);
    }
    r.end=at;
    r.peak=Math.max(r.peak,Math.round(cell.peak));
    r.ef=Math.max(r.ef,cell.ef??0);
    r.width=Math.max(r.width,Math.round(cell.radius*2));
    r.multi||=!!cell.vortices.length;
    r.satellite||=!!cell.branch?.satellite;
    r.wrapped||=cell.wrapped>.5;
    r.track.push([Math.round(cell.x),Math.round(cell.z)]);
    for(const town of towns){
      const d=Math.hypot(town.x-cell.x,town.z-cell.z);
      if(d<r.near){r.near=d;r.town=town.name;}
    }
  }
}
export function surveyDesk(clock){
  const $=id=>document.getElementById(id),modal=$('county-survey'),list=$('survey-list');
  let offset=0,generation=0,rows=[];
  function show(){
    const threshold=Number($('survey-grade').value);
    list.replaceChildren();
    const filtered=rows.filter(q=>q.ef>=threshold);
    $('survey-count').textContent=filtered.length+' of '+rows.length+' tracks · Game estimates sampled each second. A track can span two days.';
    for(const r of filtered){
      const card=document.createElement('article'),canvas=document.createElement('canvas');
      canvas.width=canvas.height=176;canvas.setAttribute('aria-label','Tornado path near '+r.town+', north up');
      const ctx=canvas.getContext('2d'),s=x=>88+x/40;
      ctx.fillStyle='#081922';ctx.fillRect(0,0,176,176);
      ctx.strokeStyle='#163442';ctx.lineWidth=1;ctx.beginPath();
      for(let i=0;i<176;i+=11){
        ctx.moveTo(i,0);ctx.lineTo(i,176);ctx.moveTo(0,i);ctx.lineTo(176,i);
      }
      ctx.stroke();
      for(const t of towns){
        ctx.fillStyle=t.name===r.town?'#fff':'#65859a';ctx.fillRect(s(t.x)-3,s(t.z)-3,6,6);
      }
      ctx.beginPath();ctx.strokeStyle='#ff997a';ctx.lineWidth=4;ctx.lineCap='round';
      for(const [x,z] of r.track)ctx.lineTo(s(x),s(z));
      ctx.stroke();const [x,z]=r.track.at(-1);ctx.fillStyle='#ffcd66';ctx.fillRect(s(x)-3,s(z)-3,6,6);
      const desc=document.createElement('div'),title=document.createElement('b'),text=document.createElement('div');
      title.textContent=r.town+' · EF'+r.ef+' · Cell '+r.name;
      text.textContent=daylight(r.start).clock+' – '+daylight(r.end).clock+' · '+windKmh(r.peak)+' km/h · '+r.width+' m wide'+
        (r.multi?' · Multi-vortex':'')+(r.wrapped?' · Rain-wrapped':'')+(r.satellite?' · Satellite':'');
      desc.append(title,text);card.append(canvas,desc);list.append(card);
    }
  }
  function read(){
    const id=++generation,now=Math.floor(clock()||Date.now()/1000);
    const dawn=Math.floor((now+360)/1440)*1440-360-offset*1440;
    const end=Math.min(now,dawn+1439),active=new Map();
    $('survey-day').textContent=offset?offset+' game day'+(offset===1?'':'s')+' ago':'Today';
    $('survey-next').disabled=offset===0;
    $('survey-count').textContent='Surveying tracks…';
    list.replaceChildren();
    let at=dawn;
    function batch(){
      if(id!==generation||!modal.open)return;
      const until=Math.min(end,at+119);
      for(;at<=until;at++)observations(active,at);
      if(at<=end){requestAnimationFrame(batch);return;}
      rows=[...active.values()].sort((a,b)=>b.start-a.start);show();
    }
    batch();
  }
  $('survey-back').onclick=()=>{offset++;read();};
  $('survey-next').onclick=()=>{offset=Math.max(0,offset-1);read();};
  $('survey-grade').onchange=show;
  $('survey-close').onclick=()=>modal.close();
  $('survey-open').onclick=()=>{offset=0;modal.showModal();read();};
  return modal;
}
