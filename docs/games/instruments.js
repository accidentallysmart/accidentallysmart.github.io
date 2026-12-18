import {compass} from './outlook.js';
import {radars} from './region.js';
import {atlasTerrain,routeLabels} from './atlas.js';

import {plainWeather,scale as legend,reflectivity,slotCount,track,warned,radialVelocity,rainBands,daylight} from './fronts.js';
const $=id=>document.getElementById(id);
const tau=Math.PI*2;
const palette=['#264777','#4b9dd7','#84e2fc','#22da59','#189040','#ffed4b','#fc9324','#f83228','#a10c21','#fff5fd','#e13df2','#4cdded'];
const vel=['#7bfaef','#38e59d','#18ac66','#247559','#345a55','#4e565f','#734054','#ba3845','#f34451','#ff9199','#ffd5a9'];
export const windTint=radial=>vel[Math.max(0,Math.min(10,Math.round(5+radial/20)))];
export const rainTint=value=>palette[Math.min(11,Math.floor(value*12))];
export function radar(canvas,player,land,crew,select,desk){
  const {towns,farms}=land;
  const atlas=$('atlas'),keys=$('cell-picks');
  let layer=0,scanning=false;
  let countySite=radars[0];
  const terrain=atlasTerrain();
  let scale=1,cx=0,cz=0,drag=null,measure=false,marks=[];
  const tabs=[...document.querySelectorAll('#radar-modes button')];
  function pickMode(i){
    layer=i;
    tabs.forEach((b,n)=>b.setAttribute('aria-pressed',n===i));
    $('radar-scale').className=['reflect','velocity','damage','velocity','damage'][i];
    $('radar-scale').textContent=['−5 dBZ                            85 dBZ','−100 mph                         +100 mph','','−100 mph                         +100 mph'][i];
    $('map-tools').hidden=i===3;
    $('radar-site').disabled=i>1;
    $('ruler-info').hidden=i===3||!measure;
    if(i===4)$('radar-scale').textContent='✚ Station   ·   ● Radar   ·   Dashed line: state border';
    $('repairs').hidden=i!==2;
    if(i===2)$('radar-scale').innerHTML='<b>■ ROOF</b><b>■ TREE</b><b>■ OTHER</b><b>■ CREW</b>';
  }
  tabs.forEach((b,i)=>b.onclick=()=>pickMode(i));pickMode(0);
  // Cache quantized returns. The mobile close-up uses the truck's beam
  // direction and tighter sampling instead of enlarging the county image.
  const cache=new Map();
  function sweep(c,velocity,mobile=false,span=800){
    const site=mobile?player:countySite;
    const bearing=Math.atan2(c.z-site.z,c.x-site.x);
    const key=[site.name,c.sign,Math.round(c.rain*14),Math.round(c.rotation*9),
      velocity?[Math.round(bearing*12),Math.round(c.peak/10),Math.round(c.radius/15)].join('/'):'r',
      Math.round(c.wrapped*8),Math.round(c.rainScale*8),mobile?[c.id,span,Math.floor(c.age*3),Math.round(site.x),Math.round(site.z)].join('/'):''].join(',');
    if(cache.has(key))return cache.get(key);
    let inbound=0,outbound=0;
    const image=document.createElement('canvas');image.width=image.height=320;
    const g=image.getContext('2d');
    const step=mobile||site.gate<30?2:4;
    for(let y=-160;y<160;y+=step)for(let x=-160;x<160;x+=step){
      const dx=x*span/160,dz=y*span/160,value=reflectivity(dx,dz,c);
      const r=Math.max(1,Math.hypot(dx,dz));
      if(value<.065&&!(velocity&&r<150*c.rotation))continue;
      g.globalAlpha=Math.min(.98,(velocity?.57:.19)+value*1.37);
      if(velocity){
        const radial=radialVelocity(c,dx,dz,site,mobile?span/80:site.gate);
        if(mobile){
          inbound=Math.max(inbound,-radial);
          outbound=Math.max(outbound,radial);
        }
        g.fillStyle=windTint(radial);
      }else g.fillStyle=rainTint(value);
      g.fillRect(x+160,y+160,step,step);
    }
    if(cache.size>=28)cache.delete(cache.keys().next().value);
    const result={image,inbound:Math.round(inbound),outbound:Math.round(outbound)};
    cache.set(key,result);return result;
  }
  const picks=Array.from({length:slotCount},(_,i)=>{
    const b=document.createElement('button');keys.append(b);
    b.onclick=()=>select(i);return b;
  });
  $('legend').innerHTML='<small>Cell key · simulated wind</small>';
  legend.forEach(([glyph,name,color],i)=>{
    const el=document.createElement('span');
    el.innerHTML='<b>'+glyph+'</b> '+name+['','','',' <115',' 115–169',' 170+'][i];
    el.firstChild.style.color=color;$('legend').append(el);
  });
  const footer=document.createElement('div');
  footer.textContent='Wind in mph · Track dots every 15 s up to 90 s · White arrow is you · Yellow circles are probes';
  $('legend').append(footer);
  let cells=[],bands=[];
  const clamp=n=>Math.max(-3400,Math.min(3400,n));
  function magnify(n,x=cx,z=cz){
    scale=Math.max(1,Math.min(6,n));
    cx=scale===1?0:clamp(x);cz=scale===1?0:clamp(z);
  }
  const crews=towns.map(town=>{
    const b=document.createElement('button'),count=document.createElement('span'),note=document.createElement('em');
    b.hidden=true;b.append(town.name,count,note);
    b.onclick=()=>{
      magnify(6,town.x,town.z);
      if(atlas.getBoundingClientRect().bottom<0)atlas.scrollIntoView({block:'center'});
    };
    $('crew-list').append(b);
    return {town,b,count,note};
  });
  let lastRepairRead=-1;
  function repairList(time){
    const now=Math.floor(time*2);
    if(lastRepairRead===now)return;
    lastRepairRead=now;
    const work=new Map();
    for(const job of land.damage.jobs.values()){
      if(!job.building||!job.town)continue;
      if(!work.has(job.town))work.set(job.town,[]);
      work.get(job.town).push(job);
    }
    $('crew-help').textContent=work.size?'Select a town to zoom in. Crews work while you look away.':'No town buildings need repairs.';
    for(const {town,b,count,note} of crews){
      const sites=work.get(town.name);
      b.hidden=!sites;
      if(!sites)continue;
      const ready=sites.filter(j=>j.active);
      const seconds=Math.min(...sites.map(j=>Math.ceil(j.remaining)));
      const alert=sites[0].zone.alert;
      b.dataset.alert=String(alert);
      count.textContent=sites.length+(sites.length===1?' site':' sites')+' ↗';
      note.textContent=alert?'On hold · Tornado nearby':seconds>0?
        'First crew in '+Math.floor(seconds/60)+'m '+seconds%60+'s':
        ready.filter(j=>j.stage).length+' rebuilding · '+Math.round(sites.reduce((n,j)=>n+j.elapsed/j.duration,0)*100/sites.length)+'% of current work done';
    }
  }
  $('radar-site').onchange=e=>{countySite=radars[Number(e.target.value)];};
  $('zoom-in').onclick=()=>magnify(scale*1.6,scale===1?player.x:cx,scale===1?player.z:cz);
  $('zoom-out').onclick=()=>magnify(scale/1.6);
  $('map-reset').onclick=()=>magnify(1);
  $('map-measure').onclick=()=>{
    marks=[];measure=!measure;
    $('map-measure').setAttribute('aria-pressed',measure);
    $('ruler-info').hidden=!measure;$('ruler-info').textContent='Tap two points for distance and bearing.';
  };
  function locate(e){
    const rect=atlas.getBoundingClientRect(),m=7400/scale/Math.min(rect.width,rect.height);
    return {x:(e.clientX-rect.left-rect.width/2)*m,z:(e.clientY-rect.top-rect.height/2)*m};
  }
  atlas.onwheel=e=>{
    if(layer===3)return;
    e.preventDefault();
    const a=locate(e);magnify(scale*(e.deltaY<0?1.3:1/1.3));
    const b=locate(e);if(scale!==1)magnify(scale,cx+a.x-b.x,cz+a.z-b.z);
  };
  atlas.onpointerdown=e=>{
    if(layer===3)return;
    atlas.setPointerCapture(e.pointerId);
    drag={...locate(e),cx,cz,id:e.pointerId};
  };
  atlas.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const pt=locate(e);
    if(Math.hypot(drag.x-pt.x,drag.z-pt.z)*scale>75)drag.moved=true;
    if(drag.moved)magnify(scale,drag.cx+drag.x-pt.x,drag.cz+drag.z-pt.z);
  };
  atlas.onpointercancel=()=>drag=null;
  atlas.onpointerup=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const moved=drag.moved;drag=null;
    if(moved)return;
    const pt=locate(e),x=pt.x+cx,z=pt.z+cz;
    if(desk?.mark(x,z))return;
    if(measure){
      if(marks.length===2)marks=[];
      marks.push({x,z});
      let result='Tap the destination.';
      if(marks.length===2){
        const dx=x-marks[0].x,dz=z-marks[0].z;
        result=Math.round(Math.hypot(dx,dz))+' m · '+(Math.round(Math.atan2(dx,-dz)*180/Math.PI)+360)%360+'° · Tap to restart';
      }
      $('ruler-info').textContent=result;return;
    }
    const nearest=cells.map(c=>Math.hypot(c.x-x,c.z-z));
    if(Math.min(...nearest)<550/scale)select(cells[nearest.indexOf(Math.min(...nearest))].slot);
  };
  function paint(target,large,t,focus,field){
    const ctx=target.getContext('2d'),size=target.width;
    const mode=large?layer:0,zoom=mode===3;
    const interval=focus.rank<3?150:focus.radius<28?25:focus.radius<75?75:focus.radius<150?150:250;
    const span=interval*3.5;
    const k=zoom?210/span:large?420*scale/7400:.23;
    const X=x=>210+k*(x-(zoom?focus.x:large?cx:player.x));
    const Z=z=>210+k*(z-(zoom?focus.z:large?cz:player.z));
    ctx.setTransform(size/420,0,0,size/420,0,0);
    ctx.fillStyle='#0b1926';ctx.fillRect(0,0,420,420);
    function line(x,y,x2,y2,col,w=1){
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.strokeStyle=col;ctx.lineWidth=w;ctx.stroke();
    }
    function ring(x,y,r,color,w=1){
      ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.strokeStyle=color;ctx.lineWidth=w;ctx.stroke();
    }
    function caption(str,x,y,color,font){
      ctx.textAlign='center';ctx.font=font;
      ctx.lineJoin='round';ctx.strokeStyle='#07121a';ctx.lineWidth=3.5;
      ctx.strokeText(str,x,y);ctx.fillStyle=color;ctx.fillText(str,x,y);
    }
    ctx.drawImage(terrain,X(-3400),Z(-3400),6800*k,6800*k);
    if(large&&!zoom)routeLabels(ctx,X,Z,k);
    if(mode!==4){ctx.fillStyle='#04182344';ctx.fillRect(0,0,420,420);}
    if(!large)for(const [x,z] of farms)ctx.fillRect(X(x)-1,Z(z)-1,3,3);
    if(!zoom)for(let i=1;i<=3;i++)ring(X(player.x),Z(player.z),k*i*(large?500:300),'#99cddd42',1);
    if(!large)line(210,210,210+Math.cos(t)*225,210+Math.sin(t)*225,'#94fdc358',4);
    ctx.save();
    if(large&&mode<2){
      ctx.beginPath();ctx.arc(X(countySite.x),Z(countySite.z),countySite.range*k,0,tau);
      ctx.strokeStyle='#b9fdfe';ctx.lineWidth=1.2;ctx.stroke();ctx.clip();
    }
    if(mode===0)for(const b of bands){
      const x=X(b.x),z=Z(b.z);
      if(x< -k*b.rx||x>420+k*b.rx||z< -k*b.rz||z>420+k*b.rz)continue;
      ctx.save();ctx.translate(x,z);ctx.scale(b.rx*k,b.rz*k);
      const fade=ctx.createRadialGradient(0,0,0,0,0,1);
      fade.addColorStop(0,b.intensity>.65?'#dde85d':'#28c990');
      fade.addColorStop(.48,'#138e98bc');fade.addColorStop(1,'#226ba800');
      ctx.globalAlpha=b.intensity*.9;ctx.fillStyle=fade;ctx.fillRect(-1,-1,2,2);ctx.restore();
    }
    if(mode!==4)for(const c of zoom?[focus]:cells){
      const extent=800*c.rainScale;
      const x=X(c.x),z=Z(c.z),r=k*(zoom?span:extent);
      ctx.globalAlpha=mode===2?.2:.9;
      ctx.save();ctx.translate(x,z);
      const scan=sweep(c,mode===1||zoom,zoom,zoom?span:extent);
      ctx.imageSmoothingEnabled=false;
      ctx.drawImage(scan.image,-r,-r,r*2,r*2);
      if(mode===0&&c.rank>=3&&Math.abs(c.time-(land.damage.reports.get(c.id)?.lastHit??-20))<6){
        ctx.fillStyle='#fff4ff';ctx.fillRect(-3,-3,6,6);
      }
      if(zoom){
        $('dow-report').textContent='DOW · '+Math.round(Math.hypot(c.x-player.x,c.z-player.z))+' m to cell '+c.name+
          '\nInbound '+scan.inbound+' mph  ·  Outbound '+scan.outbound+' mph\nGreen moves toward your truck. Red moves away.';
      }
      ctx.restore();ctx.globalAlpha=1;
      const tx=X(c.trackX),tz=Z(c.trackZ),a=Math.atan2(tz-z,tx-x);
      if(large&&mode!==2&&!zoom&&(c.rank>=3||c.hail>=25||c.outflow>=58)){
        const w=(150+c.radius)*k,h=Math.hypot(tx-x,tz-z)+w;
        ctx.save();ctx.translate(x,z);ctx.rotate(a);ctx.beginPath();
        ctx.moveTo(-w,-w);ctx.lineTo(h,-w-h*.24);ctx.lineTo(h,w+h*.24);ctx.lineTo(-w,w);ctx.closePath();
        ctx.strokeStyle=c.rank>=3?'#ff6281':'#ffda46';ctx.lineWidth=1.6;ctx.stroke();ctx.restore();
      }
      if(c===focus&&!zoom){
        ctx.save();ctx.translate(x,z);ctx.rotate(a);
        const h=Math.hypot(tx-x,tz-z);
        ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(h,-h*.24);ctx.lineTo(h,h*.24);ctx.closePath();
        ctx.fillStyle='#fbcd4730';ctx.fill();ctx.strokeStyle='#ffda648a';ctx.lineWidth=1;ctx.stroke();ctx.restore();
      }
      if(large&&c.branch&&!zoom){
        const parent=cells.find(p=>p.slot===c.branch.parent);
        if(parent){
          ctx.setLineDash([2,5]);line(x,z,X(parent.x),Z(parent.z),'#b1fdf9bb',2);ctx.setLineDash([]);
        }
      }
      const path=track(c);
      ctx.beginPath();ctx.moveTo(x,z);
      for(const q of path)ctx.lineTo(X(q.x),Z(q.z));
      ctx.setLineDash([5,4]);ctx.strokeStyle='#ffffffce';ctx.lineWidth=1.6;ctx.stroke();ctx.setLineDash([]);
      if(c===focus)for(const q of path.slice(1)){
        if(q.t%15===0)ring(X(q.x),Z(q.z),large?1.9:3,'#fff',1.7);
      }
    }
    ctx.restore();
    if(mode===2)for(const report of land.damage.reports.values()){
      let prev=null;
      for(const pt of report.path){
        if(prev)line(X(prev.x),Z(prev.z),X(pt.x),Z(pt.z),'#ff779542',Math.max(2,pt.width*k));
        prev=pt;
      }
    }
    if(zoom){
      for(let i=1;i<=3;i++)ring(210,210,i*interval*k,'#d2faf894',1.2);
      const px=X(player.x),pz=Z(player.z);
      const a=Math.atan2(pz-210,px-210);
      const r=Math.min(173,Math.hypot(px-210,pz-210));
      const rx=210+r*Math.cos(a),rz=210+r*Math.sin(a);
      line(rx,rz,210,210,'#cefff9aa',1.6);
      caption('DOW',rx,rz-12,'#cefff9','bold 15px monospace');
      const beam=Math.PI/2+t*Math.PI/3+player.yaw;
      line(px,pz,px+Math.cos(beam)*7000*k,pz+Math.sin(beam)*7000*k,'#d3fff6a0',2.5);
    }
    if(large&&mode<2)ring(X(countySite.x),Z(countySite.z),5,'#a0fffb',1.5);
    if(mode===2)for(const o of land.damage.wrecks.keys()){
      ctx.fillStyle=o.repair?.building&&o.repair.active&&o.repair.stage?'#54efff':o.kind==='tree'?'#bbeb99':o.kind==='roof'?'#ffb534':'#ff5145';
      ctx.fillRect(X(o.x)-1.6,Z(o.z)-1.6,3.2,3.2);
    }
    if(!zoom)for(const town of towns){
      const tx=X(town.x),tz=Z(town.z);
      const warning=mode!==4&&warned(town,cells);
      if(warning)ring(tx,tz,k*218,'#ff765e',2);
      if(!large)caption('✚',X(town.x+52),Z(town.z-133)+6,'#9dffce','bold 20px system-ui');
      if(!large&&Math.hypot(tx-210,tz-210)<60)continue;
      const crowded=cells.some(c=>Math.hypot(X(c.x)-tx,Z(c.z)-tz-23)<37);
      caption(town.name.toUpperCase(),tx,tz+(crowded?-23:23),warning?'#ffac97':'#dbe6ec','bold '+(large?10:21)+'px system-ui');
    }
    if(mode!==4)for(const c of zoom?[focus]:cells){
      const x=X(c.x),z=Z(c.z);
      if(large&&mode<2&&Math.hypot(c.x-countySite.x,c.z-countySite.z)>countySite.range)continue;
      if(zoom){
        for(const sub of c.vortices)if(sub.opacity>.15)ring(X(sub.x),Z(sub.z),Math.max(3,sub.radius*k),'#ffe8ad',2);
        ring(x,z,4,'white',1.6);
        if(c.rank>=3)ring(x,z,k*c.radius,'#ffec87',2.5);
        continue;
      }
      if(c===focus)ring(x,z,large?17:38,'#fff',2);
      const [symbol,,color]=legend[c.rank];
      caption(symbol,x,z+8,color,'bold '+(large?24:40)+'px system-ui');
      if(c.rank>=3)ring(x,z,k*c.radius,color,1.5);
      caption(c.name+(large&&c.ef!=null?' EF'+c.ef:''),x,large&&z<34?z+31:z-(large?21:33),'#fff','bold '+(large?12:22)+'px monospace');
    }
    for(const p of [...crew.players].sort((a,b)=>Number(a.slot===crew.slot)-Number(b.slot===crew.slot))){
      const self=p.slot===crew.slot,q=self?player:p,units=self?field.probes:p.probes||(p.probe?[p.probe]:[]);
      for(const unit of units){
        ring(X(unit.x),Z(unit.z),5,self?'#ffd752':'#39edff',3);
        if(self&&large)caption('P'+unit.id,X(unit.x),Z(unit.z)+17,'#ffd752','bold 12px monospace');
      }
      ctx.save();ctx.translate(X(q.x),Z(q.z));ctx.rotate(q.yaw);if(!large)ctx.scale(1.65,1.65);
      ctx.beginPath();ctx.moveTo(0,-12);ctx.lineTo(8,9);ctx.lineTo(0,5);ctx.lineTo(-8,9);ctx.closePath();
      ctx.fillStyle=self?'white':'#39edff';ctx.strokeStyle='#06131e';ctx.lineWidth=2;ctx.fill();ctx.stroke();ctx.restore();
      if(!self){ctx.fillStyle='#8bfeff';ctx.font='bold 16px monospace';ctx.fillText(p.slot+1,X(q.x)+12,Z(q.z));}
    }
    ctx.textAlign='left';ctx.fillStyle='#d6fff8';ctx.font='bold '+(large?13:23)+'px monospace';
    if(!zoom){
      const pins=[desk?.pin,...(desk?.state.on?crew.players.filter(p=>p.slot!==crew.slot).map(p=>p.mark):[])];
      for(const m of pins)if(m){
        line(X(player.x),Z(player.z),X(m.x),Z(m.z),'#ffcd66aa',2);
        caption('◆',X(m.x),Z(m.z)+5,'#ffcd66','bold 22px monospace');
      }
    }
    // Both maps are north up, including the truck-centred scope.
    ctx.save();
    for(const [dir,x,z] of [['N',210,19],['E',401,210],['S',210,401],['W',19,210]]){
      const r=large?11:18;
      ctx.beginPath();ctx.arc(x,z,r,0,tau);ctx.fillStyle='#03101ee0';ctx.fill();
      caption(dir,x,z+(large?5:10),dir==='N'?'#7affc4':'#fff','bold '+(large?16:29)+'px monospace');
    }
    ctx.restore();
    if(zoom){
      caption('CELL '+focus.name+'   /   DOW VELOCITY',286,51,'#c9ffed','bold 17px monospace');
      caption(interval+' m rings',79,402,'white','bold 16px monospace');
      return;
    }
    if(large&&marks.length){
      for(const pt of marks)ring(X(pt.x),Z(pt.z),4,'#fff',2);
      if(marks.length===2)line(X(marks[0].x),Z(marks[0].z),X(marks[1].x),Z(marks[1].z),'white',2);
    }
    line(14,385,14+(large?1000:400)*k,385,'#e6ffef',3);
    ctx.fillText(large?'1 km':'400 m',14,409);
    ctx.textAlign='right';ctx.fillText(large?'JOPLIN':'MAP',405,408);
  }
  return (t,all,focus,field,dow)=>{
    cells=all;bands=rainBands(focus.time);
    const ready=dow&&player.wear.radar<.95&&player.deploying&&player.ram===1&&!player.altitude;
    if(ready!==scanning){
      scanning=ready;
      tabs[3].hidden=!ready;
      if(ready||layer===3)pickMode(ready?3:0);
    }
    paint(canvas,false,t,focus,field);
    if($('weather-map').hidden)return;
    $('dow-report').hidden=layer!==3;
    paint(atlas,true,t,focus,field);
    picks.forEach((b,i)=>{
      const cell=cells.find(c=>c.slot===i);
      b.hidden=!cell;
      if(!cell)return;
      b.textContent=cell.name+' '+legend[cell.rank][0];
      b.style.borderColor=legend[cell.rank][2];
      b.setAttribute('aria-pressed',cell===focus);
    });
    const c=focus;
    const reports=[...land.damage.reports.entries()].filter(([id])=>!cells.some(q=>q.id===id&&q.rank>=3));
    $('survey').hidden=layer!==2;
    $('survey').textContent=reports.length?'Survey · Last 6 minutes\n'+reports.sort((a,b)=>b[1].last-a[1].last).map(([,r])=>
      r.name+'  ·  '+(r.hits.size?'EF'+r.rating+' · '+r.hits.size+' damage indicators':'EFU · No damage evidence')).join('\n'):'No completed surveys in the last 6 min.';
    if(layer===2)repairList(focus.time);
    $('probe-data').textContent=field.report()+'\n'+field.goal();
    const town=towns.reduce((a,b)=>Math.hypot(c.x-a.x,c.z-a.z)<Math.hypot(c.x-b.x,c.z-b.z)?a:b);
    $('radar-town').textContent=layer===2?land.damage.wrecks.size+' damaged structures and trees':
      'Nearest town · '+town.name+' · '+Math.round(Math.hypot(c.x-town.x,c.z-town.z))+' m';
    $('headcount').textContent=crew.players.length+' / 4';
    const simple=$('reading-mode').getAttribute('aria-pressed')!=='true';
    const dir=compass(c.vx,c.vz),toward=compass(c.x-player.x,c.z-player.z);
    const miles=(Math.hypot(c.x-player.x,c.z-player.z)/1609).toFixed(1);
    const level=c.rank>=3?(c.split>.63?'Paired funnels':c.form+' tornado'):(c.rank===2?'Funnel above ground':c.rank===1?'Rotating cloud':'Rain');
    $('wx-data').textContent=simple?[
      'Storm '+c.name+' · '+level,
      miles+' mi '+toward+' of you · Moving '+dir+' at '+Math.round(Math.hypot(c.vx,c.vz)*2.237)+' mph',
      c.rank>=3?'On the ground · '+c.peak+' mph near the center':c.developing?'Chance of a tornado · '+c.risk+'%':'Fading · Tornado unlikely',
      c.type+(c.hail?' · '+(c.hail>=25?'Large hail':'Hail'):''),
      'Air feeding the storm · '+Math.round(c.inflow)+' mph',
      'Gusts blowing out · '+Math.round(c.outflow)+' mph',
      'At your truck · '+plainWeather(player.wx.sky)+' · '+player.wx.temp+' °F'
    ].join('\n'):c.name+'  ·  '+(c.rank>=3?c.form+' on ground':legend[c.rank][1])+'  ·  '+c.peak+' mph\n'+
      (c.rank>=3?'Confirmed · Est. EF'+c.ef+' · '+Math.round(c.radius*2)+' m wide':c.developing?'Tornado potential · '+c.risk+'%':'Weakening · Tornado unlikely')+'\n'+
      c.type+(c.hail?' · Hail up to '+c.hail+' mm':'')+'\n'+
      (c.wall>.35?'Wall cloud · ':'')+(c.vortices.length>=2?c.vortices.length+' vortices · ':'')+
      'Inflow '+Math.round(c.inflow)+' / Outflow '+Math.round(c.outflow)+' mph\n'+
      'Rising air '+(c.cape>2600?'strong':'limited')+' · Wind change '+(c.shear>35?'strong':'weak')+'\nDew point '+c.dew+' °F   ·   '+c.pressure+' hPa\n'+
      'Moving '+['N','NE','E','SE','S','SW','W','NW'][Math.round(Math.atan2(c.trackX-c.x,c.z-c.trackZ)*4/Math.PI+8)%8]+
      ' '+Math.round(Math.hypot(c.vx,c.vz)*2.237)+' mph  ·  '+Math.round(Math.hypot(c.x-player.x,c.z-player.z))+' m from you\n'+
      'Truck '+daylight(c.time).clock+' · '+player.wx.sky+' · '+player.wx.temp+' °F · '+player.wx.humidity+'% RH\n'+
      'Dew '+player.wx.dew+' °F · In '+player.wx.inflow+' / Out '+player.wx.outflow+' mph';
    if(c.evolution)$('wx-data').textContent+='\n'+c.evolution;
    $('roster').textContent=crew.players.map(p=>{
      const self=p.slot===crew.slot,wind=self?player.wind:p.wind;
      const pods=self?field.probes:(p.probes||[]);
      const peak=Math.max(0,...pods.map(q=>q.wind||0));
      return (p.slot+1)+' '+p.name+(self?' (you)':'')+(wind!=null?' · '+Math.round(wind)+' mph':'')+
        (peak?' · Probe '+peak+' mph':'');
    }).join('\n');
  };
}
export function engine() {
  let ctx,osc,gain,hiss,wind,siren,rain,master,enabled=false;
  const horns=[];
  function init() {
    ctx=new AudioContext();
    master=ctx.createGain();master.gain.value=0;
    master.connect(ctx.destination);
    siren=ctx.createGain();siren.gain.value=0;siren.connect(master);
    for(const ratio of [1,1.2]){
      const horn=ctx.createOscillator();horn.type='triangle';
      horn.connect(siren);horn.start();horns.push({horn,ratio});
    }
    osc=ctx.createOscillator();gain=ctx.createGain();osc.type='triangle';
    osc.connect(gain).connect(master);osc.start();
    const sound=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate);
    const samples=sound.getChannelData(0);
    for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
    hiss=ctx.createBufferSource();hiss.buffer=sound;hiss.loop=true;
    wind=ctx.createGain();const filter=ctx.createBiquadFilter();filter.frequency.value=580;
    hiss.connect(filter).connect(wind).connect(master);hiss.start();
    rain=ctx.createGain();rain.gain.value=0;
    const shower=ctx.createBiquadFilter();shower.type='highpass';shower.frequency.value=2800;
    hiss.connect(shower).connect(rain).connect(master);
    gain.gain.value=wind.gain.value=0;
  }
  return {
    get enabled(){return enabled;},
    toggle(){
      if(!window.AudioContext)return false;
      if(!ctx)init();
      enabled=!enabled;ctx.resume();
      if(!enabled)master.gain.setTargetAtTime(0,ctx.currentTime,.01);
      return enabled;
    },
    update(speed,windSpeed,active,altitude=0,wx={}){
      if(!ctx)return;
      const live=enabled&&active,t=ctx.currentTime;
      master.gain.setTargetAtTime(live?.68:0,t,.015);
      const wail=.5-.5*Math.cos(t*.87);
      for(const {horn,ratio} of horns)horn.frequency.setTargetAtTime((352+197*wail)*ratio,t,.12);
      siren.gain.setTargetAtTime(live?(wx.alarm||0)*(.052+.04*wail):0,t,.26);
      rain.gain.setTargetAtTime(live?(wx.rain||0)*.086:0,t,.12);
      osc.frequency.setTargetAtTime(42+Math.abs(speed)*2,ctx.currentTime,.12);
      gain.gain.setTargetAtTime(live?(altitude?.018:.075):0,ctx.currentTime,.04);
      wind.gain.setTargetAtTime(live?Math.min(.68,.016+Math.pow(windSpeed/195,2)*.61):0,ctx.currentTime,.12);
    },
    strain(){
      if(!enabled||!ctx)return;
      const t=ctx.currentTime,grain=ctx.createOscillator(),level=ctx.createGain();
      grain.type='sawtooth';grain.frequency.setValueAtTime(98,t);grain.frequency.exponentialRampToValueAtTime(41,t+.32);
      grain.connect(level).connect(master);level.gain.setValueAtTime(.057,t);
      level.gain.exponentialRampToValueAtTime(.001,t+.35);grain.start();grain.stop(t+.36);
    },
    hydraulics(opening,duration){
      if(!enabled)return;
      const t=ctx.currentTime;
      const pump=ctx.createOscillator(),noise=ctx.createBufferSource(),level=ctx.createGain(),valve=ctx.createBiquadFilter();
      noise.buffer=hiss.buffer;noise.loop=true;
      valve.type='bandpass';valve.frequency.value=1350;
      noise.connect(valve).connect(level);
      pump.type='triangle';pump.frequency.setValueAtTime(opening?184:87,t);
      pump.frequency.linearRampToValueAtTime(opening?87:184,t+duration);
      pump.connect(level);level.connect(master);
      level.gain.setValueAtTime(.046,t);level.gain.linearRampToValueAtTime(.001,t+duration);
      pump.start();noise.start();pump.stop(t+duration);noise.stop(t+duration);
    },
    impact(force){
      if(!enabled)return;
      const noise=ctx.createBufferSource(),level=ctx.createGain(),filter=ctx.createBiquadFilter();
      noise.buffer=hiss.buffer;filter.frequency.value=840;
      filter.frequency.exponentialRampToValueAtTime(72,ctx.currentTime+.24);
      noise.connect(filter).connect(level).connect(master);
      level.gain.setValueAtTime(.15+force*1.2,ctx.currentTime);
      level.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+.38);
      noise.start();noise.stop(ctx.currentTime+.4);
    },
    thunder(distance){
      if(!enabled)return;
      const sound=ctx.createBufferSource(),level=ctx.createGain(),filter=ctx.createBiquadFilter();
      sound.buffer=hiss.buffer;filter.frequency.value=105;
      sound.connect(filter).connect(level).connect(master);
      const t=ctx.currentTime+distance/343;
      level.gain.setValueAtTime(2.3/(1+distance/670),t);
      level.gain.exponentialRampToValueAtTime(.001,t+2.9);
      sound.start(t);sound.stop(t+2.9);
    }
  };
}
