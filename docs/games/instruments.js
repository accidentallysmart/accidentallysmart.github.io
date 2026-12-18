import {windKmh,speedKmh,celsius} from './units.js';
import {compass,regional} from './outlook.js';
import {bearing,closestPass,metres} from './guidance.js';
import {mapControls} from './map-controls.js';
import {formatRate} from './fieldwork.js';
import {radars} from './region.js';
import {atlasTerrain,routeLabels} from './atlas.js';

import {forecast,plainWeather,scale as legend,reflectivity,slotCount,track,warned,radialVelocity,rainBands,daylight} from './fronts.js';
const $=id=>document.getElementById(id);
const tau=Math.PI*2;
const palette=['#264777','#4b9dd7','#84e2fc','#22da59','#189040','#ffed4b','#fc9324','#f83228','#a10c21','#fff5fd','#e13df2','#4cdded'];
const vel=['#7bfaef','#38e59d','#18ac66','#247559','#345a55','#4e565f','#734054','#ba3845','#f34451','#ff9199','#ffd5a9'];
export const windTint=radial=>vel[Math.max(0,Math.min(10,Math.round(5+radial/20)))];
export const rainTint=value=>palette[Math.min(11,Math.floor(value*12))];
export function radar(canvas,player,land,crew,select,desk){
  const {towns,farms}=land;
  const atlas=$('atlas'),keys=$('cell-picks');
  const sites=$('radar-site');
  const labels=[...sites.options].map(o=>o.text);
  new ResizeObserver(()=>{
    if(!sites.clientWidth)return;
    const narrow=sites.clientWidth<112;
    for(const [i,label] of labels.entries()){
      const text=narrow?label.split(' · ')[0]:label;
      if(sites.options[i].text!==text)sites.options[i].text=text;
      sites.options[i].title=label;
    }
  }).observe(sites);
  let layer=0,scanning=false;
  const show={env:false,tracks:false,strikes:true};
  const bolts=new Map(),trails=new Map(),energy=new Map();
  let sweepTime=-1,energyTime=-1;
  for(const key of Object.keys(show)){
    const button=$('overlay-'+key);
    button.onclick=()=>{show[key]=!show[key];button.setAttribute('aria-pressed',show[key]);};
  }
  function overlays(t){
    const end=Math.floor(t/3)*3;
    for(const [id,b] of bolts)if(t-b.t>45||t<b.t)bolts.delete(id);
    if(show.tracks&&end!==sweepTime){
      trails.clear();sweepTime=end;
      for(let at=end-120;at<=end;at+=3)for(const cell of forecast(at)){
        if(cell.rank<3)continue;
        if(!trails.has(cell.id))trails.set(cell.id,[]);
        trails.get(cell.id).push(cell);
      }
    }
    if(show.env&&end!==energyTime){
      energyTime=end;
      for(const town of towns)energy.set(town,regional(t,town,cells).env.cape);
    }
  }
  let countySite=radars[0];
  const terrain=atlasTerrain();
  let cells=[],bands=[],observer=player;
  const controls=mapControls(atlas,desk,({x,z},scale)=>{
    if(layer===4)return;
    const visible=cells.filter(c=>layer===2||Math.hypot(c.x-countySite.x,c.z-countySite.z)<=countySite.range);
    const nearest=visible.map(c=>Math.hypot(c.x-x,c.z-z));
    const d=Math.min(...nearest);
    if(d<500/scale)select(visible[nearest.indexOf(d)].slot);
  });
  const tabs=[...document.querySelectorAll('#radar-modes button')];
  function pickMode(i){
    layer=i;
    tabs.forEach((b,n)=>b.setAttribute('aria-pressed',n===i));
    $('radar-scale').className=['reflect','velocity','damage','velocity','damage'][i];
    $('radar-scale').textContent=['−5 dBZ                            85 dBZ','−161 km/h                       +161 km/h','','−161 km/h                       +161 km/h'][i];
    $('map-tools').hidden=i===3;
    $('radar-site').disabled=i>1;
    controls.disable(i===3);
    if(i===4)$('radar-scale').textContent='✚ Station   ·   ● Radar   ·   ⚠ Lane closed   ·   ≈ Water';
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
      velocity?[Math.round(c.vx),Math.round(c.vz),Math.round(Math.hypot(c.x-site.x,c.z-site.z)/80),
        c.vortices.length?c.id+'-'+Math.floor(c.age*2):''].join('/'):'',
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
    el.innerHTML='<b>'+glyph+'</b> '+name+['','','',' <185',' 185–273',' 274+'][i];
    el.firstChild.style.color=color;$('legend').append(el);
  });
  const footer=document.createElement('div');
  footer.textContent='Wind in km/h · Dots every 15 s · White arrow = you · Gold = pin or probe · Cyan = teammate · Drag to pan, pinch or scroll to zoom';
  $('legend').append(footer);
  const crews=towns.map(town=>{
    const b=document.createElement('button'),count=document.createElement('span'),note=document.createElement('em');
    b.hidden=true;b.append(town.name,count,note);
    b.onclick=()=>{
      controls.magnify(6,town.x,town.z);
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
  function paint(target,large,t,focus,field){
    const {x:cx,z:cz,scale,marks}=controls.view;
    const ctx=target.getContext('2d'),size=target.width;
    const mode=large?layer:0,zoom=mode===3;
    const interval=focus.rank<3?150:focus.radius<28?25:focus.radius<75?75:focus.radius<150?150:250;
    const span=interval*3.5;
    const k=zoom?210/span:large?420*scale/7400:.23;
    const X=x=>210+k*(x-(zoom?focus.x:large?cx:observer.x));
    const Z=z=>210+k*(z-(zoom?focus.z:large?cz:observer.z));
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
    if(!zoom)for(let i=1;i<=3;i++)ring(X(observer.x),Z(observer.z),k*i*(large?500:300),'#99cddd42',1);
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
        $('dow-report').textContent='DOW · '+metres(Math.hypot(c.x-player.x,c.z-player.z))+' to cell '+c.name+
          '\nInbound '+windKmh(scan.inbound)+' km/h  ·  Outbound '+windKmh(scan.outbound)+' km/h\nGreen moves toward your truck. Red moves away.';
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
    if(large&&!zoom){
      overlays(focus.time);
      if(show.tracks)for(const path of trails.values()){
        for(let i=1;i<path.length;i++){
          const a=path[i-1],b=path[i];line(X(a.x),Z(a.z),X(b.x),Z(b.z),'#fa607d',2.6);
        }
      }
      if(show.strikes)for(const b of bolts.values())caption('ϟ',X(b.x),Z(b.z),'#fff58a','bold 21px system-ui');
    }
    if(large&&!zoom)for(const q of land.closures)caption('⚠',X(q.x),Z(q.z)+6,'#ffaf54','bold 16px system-ui');
    if(large&&!zoom)for(const q of land.pools)if(q.depth>.12)caption('≈',X(q.x),Z(q.z)+4,'#57cfff','bold 17px monospace');
    if(!zoom)for(const town of towns){
      const tx=X(town.x),tz=Z(town.z);
      if(large&&show.env){
        const value=energy.get(town),color=value>3000?'#ff808c':value>1700?'#ffc967':'#81ffde';
        ring(tx,tz,16,color,1.5);
        caption(String(value),tx,tz+4,color,'bold 12px monospace');
      }
      if(large&&land.outages.has(town.name))caption('OUT',tx,tz-9,'#ffbc7d','bold 10px monospace');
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
    if(!zoom){
      const goal=desk.destination(),route=desk.route();
      for(const [i,q] of route.entries()){
        const x=X(q.x),z=Z(q.z);
        if(i)line(X(route[i-1].x),Z(route[i-1].z),x,z,'#7df7ec',large?2.5:4);
        ring(x,z,large?6:11,'#132530',3);
        caption(String(i+1),x,z+(large?4:7),q===goal?'#ffe267':'#affff0','bold '+(large?12:20)+'px monospace');
      }
      if(route.length&&goal)line(X(observer.x),Z(observer.z),X(goal.x),Z(goal.z),'#ffe267',large?2:3);
      const pins=route.length?[]:[desk.pin,...(desk.state.on?crew.players.filter(p=>p.team&&p.slot!==crew.slot).map(p=>p.mark):[])];
      for(const m of pins)if(m){
        const x=X(m.x),z=Z(m.z),color=m===desk.pin?'#ffcd66':'#82ecff';
        if(m===goal){
          ctx.save();ctx.setLineDash(large?[4,3]:[8,5]);
          line(X(observer.x),Z(observer.z),x,z,color,large?1.6:3.4);ctx.restore();
          if(large&&mode!==4){
            const pass=closestPass(track(focus),m);
            ring(X(pass.x),Z(pass.z),6,color,2);
            line(x,z,X(pass.x),Z(pass.z),color,1);
          }
        }
        if(large||Math.max(Math.abs(x-210),Math.abs(z-210))<180)
          caption('◆',x,z+(large?5:10),color,'bold '+(large?22:34)+'px monospace');
      }
      if(!large){
        // Keep bearings visible when a target is beyond the local scope.
        for(const [pt,label,color,r] of [[focus,focus.name,legend[focus.rank][2],140],[goal,'◆','#ffcd66',175]]){
          if(!pt)continue;
          const x=X(pt.x)-210,z=Z(pt.z)-210,d=Math.max(Math.abs(x),Math.abs(z));
          if(d<180)continue;
          const tx=210+r*x/d,tz=210+r*z/d;
          ctx.fillStyle='#081822ed';ctx.beginPath();ctx.arc(tx,tz,19,0,tau);ctx.fill();
          ring(tx,tz,19,color,3);caption(label,tx,tz+10,color,'bold 30px monospace');
        }
      }
    }
    if(observer!==player&&!zoom){
      const x=X(player.x),z=Z(player.z);
      ctx.save();ctx.setLineDash([4,4]);ring(x,z,k*65,'#89f8ffab',large?1:2);ctx.restore();
      if(Math.hypot(x-X(observer.x),z-Z(observer.z))>8){
        ctx.fillStyle='#80f6ff';ctx.fillRect(x-4,z-4,8,8);
      }
      if(!large)caption('CAB',x,z+(z<=210?-29:39),'#83edf7','bold 20px monospace');
    }
    for(const p of [...crew.players].sort((a,b)=>Number(a.slot===crew.slot)-Number(b.slot===crew.slot))){
      const self=p.slot===crew.slot,q=self?observer:p.foot||p,units=self?field.probes:p.probes||(p.probe?[p.probe]:[]);
      for(const unit of units){
        ring(X(unit.x),Z(unit.z),5,self?'#ffd752':'#39edff',3);
        if(self&&large)caption('P'+unit.id,X(unit.x),Z(unit.z)+17,'#ffd752','bold 12px monospace');
      }
      ctx.save();ctx.translate(X(q.x),Z(q.z));ctx.rotate(q.yaw);if(!large)ctx.scale(1.65,1.65);
      ctx.beginPath();ctx.moveTo(0,-12);ctx.lineTo(8,9);ctx.lineTo(0,5);ctx.lineTo(-8,9);ctx.closePath();
      ctx.fillStyle=self?'white':'#39edff';ctx.strokeStyle='#06131e';ctx.lineWidth=2;ctx.fill();ctx.stroke();ctx.restore();
      if(!self){ctx.fillStyle='#8bfeff';ctx.font='bold 16px monospace';ctx.fillText(p.slot+1,X(q.x)+12,Z(q.z));}
    }
    // Both maps are north up.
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
    const bar=!large?400:scale>4?250:scale>2?500:1000;
    ctx.textAlign='left';ctx.fillStyle='#d6fff8';ctx.font='bold '+(large?13:23)+'px monospace';
    line(14,385,14+bar*k,385,'#e6ffef',3);
    ctx.fillText(bar===1000?'1 km':bar+' m',14,409);
    ctx.textAlign='right';ctx.fillText(large?'JOPLIN':'MAP',405,408);
  }
  const stations=new Map();
  function readings(field,c){
    const root=$('probe-stations');
    for(const [unit,row] of stations){
      if(!field.probes.includes(unit)){row.card.remove();stations.delete(unit);}
    }
    const path=track(c);
    for(const unit of field.probes){
      if(!stations.has(unit)){
        const card=document.createElement('section');
        card.className='station-readout';
        card.innerHTML='<strong></strong><canvas width="200" height="50" aria-label="Last 30 seconds of wind"></canvas><span></span><small></small><button></button>';
        const [title,chart,earnings,approach,move]=card.children;
        const diagnostics=document.createElement('span'),recover=document.createElement('button');
        diagnostics.className='probe-quality';
        recover.onclick=()=>field.recover(unit.id);
        chart.setAttribute('aria-label','Wind in mint and pressure in gold, last 30 seconds');
        card.append(diagnostics,recover);
        move.onclick=()=>field.choose(unit.id);
        root.append(card);
        stations.set(unit,{card,title,chart,earnings,approach,move,diagnostics,recover});
      }
      const {title,chart,earnings,approach,move,diagnostics,recover}=stations.get(unit);
      const pass=closestPass(path,unit),selected=field.selected===unit.id;
      title.textContent='P'+unit.id+' · '+windKmh(unit.wind)+' km/h · Peak '+windKmh(unit.peak);
      earnings.textContent=formatRate(unit.rate)+' · $'+Math.floor(unit.cash).toLocaleString()+' earned';
      approach.textContent=c.name+(pass.t>=c.ahead-.01?' approaching ':' closest ')+pass.when+' · '+metres(pass.distance);
      move.textContent=selected?'Cancel move':'Move P'+unit.id+' next';
      move.setAttribute('aria-pressed',selected);
      const range=Math.hypot(observer.x-unit.x,observer.z-unit.z);
      recover.disabled=range>12||player.altitude>0;
      recover.textContent=range<=12?'Retrieve':'↔ '+metres(range);
      recover.title='Move within 12 m to retrieve';
      diagnostics.textContent=(unit.pressure??'–')+' hPa · '+Math.round(unit.health)+'% health · '+(unit.quality??1).toFixed(2)+'× data';
      const ctx=chart.getContext('2d'),samples=unit.history;
      ctx.clearRect(0,0,200,50);
      ctx.fillStyle='#95dffe40';
      for(let i=0;i<4;i++)ctx.fillRect(i*66,0,1,50);
      ctx.fillRect(0,24,200,1);
      const max=Math.max(50,Math.ceil(Math.max(...samples)/50)*50);
      const rise=n=>47-44*n/max;
      ctx.beginPath();
      samples.forEach((n,i)=>ctx.lineTo(198-(samples.length-1-i)*3.3,rise(n)));
      ctx.strokeStyle='#80ffce';ctx.lineWidth=3;ctx.stroke();
      ctx.fillStyle='#caffed';ctx.fillRect(194,rise(samples.at(-1)||0)-3,6,6);
      ctx.beginPath();
      unit.pressures.forEach((n,i)=>ctx.lineTo(198-(unit.pressures.length-1-i)*3.3,Math.min(48,3+(1015-n)*.58)));
      ctx.strokeStyle='#ffcf6c';ctx.lineWidth=2;ctx.stroke();
      chart.title='30 s · Wind 0–'+windKmh(max)+' km/h · Pressure 935–1015 hPa';
    }
    const stored=Array.from({length:field.capacity()},(_,i)=>i+1).filter(n=>!field.probes.some(p=>p.id===n));
    const spread=field.probes.filter(p=>p.history.length).sort((a,b)=>a.x-b.x);
    const line=spread.length<2?'':'\nWest → east · '+spread.map(p=>'P'+p.id+' '+windKmh(p.wind)).join(' / ')+' km/h · '+
      metres(Math.hypot(spread.at(-1).x-spread[0].x,spread.at(-1).z-spread[0].z))+' apart';
    $('probe-data').textContent=(stored.length?'Stored · '+stored.map(id=>'P'+id+(field.hasCamera(id)?' + camera':'')).join(', ')+'\n':'')+(stations.size?'Wind (mint) / pressure (gold) · 30 s · '+formatRate(field.rate())+' total':field.report())+line+'\n'+field.goal();
  }
  function draw(t,all,focus,field,dow,walker){
    observer=walker||player;
    controls.locate(observer);
    cells=all;bands=rainBands(focus.time);
    const ready=dow&&player.wear.radar<.95&&player.wear.battery<.95&&player.deploying&&player.ram===1&&!player.altitude;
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
    const goal=desk.destination(),point=goal||observer,pass=closestPass(track(c),point);
    const aim=desk.route().length?'Stop '+(desk.route().indexOf(goal)+1):goal?(desk.pin?(desk.state.on?'Team pin':'Your pin'):'Crew pin'):'Your position';
    const b=bearing(observer,point);
    $('clear-pin').hidden=!desk.pin;
    $('pass-title').textContent='Storm '+c.name+' · '+aim;
    const atEnd=c.ahead>.5&&pass.t>=c.ahead-.01;
    $('pass-distance').textContent=atEnd?'Approaching · '+metres(pass.distance)+' away '+pass.when:
      'Closest pass '+pass.when+' · '+metres(pass.distance)+' away';
    $('pass-note').textContent=goal?
      (b.distance<12?'At pin':metres(b.distance)+' '+b.direction+' · '+b.degrees+'°')+'  /  Next '+Math.ceil(c.ahead)+' s':
      'Next '+Math.ceil(c.ahead)+' s · Use Pin to check another spot';
    const reports=[...land.damage.reports.entries()].filter(([id])=>!cells.some(q=>q.id===id&&q.rank>=3));
    $('survey').hidden=layer!==2;
    $('survey').textContent=reports.length?'Survey · Last 6 minutes\n'+reports.sort((a,b)=>b[1].last-a[1].last).map(([,r])=>
      r.name+'  ·  '+(r.hits.size?'EF'+r.rating+' · '+r.hits.size+' damage indicators':'EFU · No damage evidence')).join('\n'):'No completed surveys in the last 6 min.';
    if(layer===2)repairList(focus.time);
    readings(field,c);
    const town=towns.reduce((a,b)=>Math.hypot(c.x-a.x,c.z-a.z)<Math.hypot(c.x-b.x,c.z-b.z)?a:b);
    $('radar-town').textContent=layer===2?land.damage.wrecks.size+' damaged structures and trees':
      'Nearest town · '+town.name+' · '+metres(Math.hypot(c.x-town.x,c.z-town.z));
    $('headcount').textContent=crew.players.length+' / 4';
    const simple=$('reading-mode').getAttribute('aria-pressed')!=='true';
    const dir=compass(c.vx,c.vz),toward=compass(c.x-observer.x,c.z-observer.z);
    const stormRange=metres(Math.hypot(c.x-observer.x,c.z-observer.z));
    const level=c.rank>=3?(c.split>.63?'Paired funnels':c.form+' tornado'):(c.rank===2?'Funnel above ground':c.rank===1?'Rotating cloud':'Rain');
    $('wx-data').textContent=simple?[
      'Storm '+c.name+' · '+level,
      c.phase,
      stormRange+' '+toward+' of you · Moving '+dir+' at '+speedKmh(Math.hypot(c.vx,c.vz))+' km/h',
      c.rank>=3?'On the ground · '+windKmh(c.peak)+' km/h near the center':c.developing?'Chance of a tornado · '+c.risk+'%':'Fading · Tornado unlikely',
      c.type+(c.hail?' · '+(c.hail>=25?'Large hail':'Hail'):''),
      'Air feeding the storm · '+windKmh(c.inflow)+' km/h',
      'Gusts blowing out · '+windKmh(c.outflow)+' km/h',
      'At your truck · '+plainWeather(player.wx.sky)+' · '+celsius(player.wx.temp)+' °C'
    ].join('\n'):c.name+'  ·  '+(c.rank>=3?c.form+' on ground':legend[c.rank][1])+'  ·  '+windKmh(c.peak)+' km/h\n'+
      (c.rank>=3?'Confirmed · Est. EF'+c.ef+' · '+Math.round(c.radius*2)+' m wide':c.developing?'Tornado potential · '+c.risk+'%':'Weakening · Tornado unlikely')+'\n'+
      c.type+(c.hail?' · Hail up to '+c.hail+' mm':'')+'\n'+
      (c.wall>.35?'Wall cloud · ':'')+(c.vortices.length>=2?c.vortices.length+' vortices · ':'')+
      'Inflow '+windKmh(c.inflow)+' / Outflow '+windKmh(c.outflow)+' km/h\n'+
      'Rising air '+(c.cape>2600?'strong':'limited')+' · Wind change '+(c.shear>35?'strong':'weak')+'\nDew point '+celsius(c.dew)+' °C   ·   '+c.pressure+' hPa\n'+
      'Moving '+['N','NE','E','SE','S','SW','W','NW'][Math.round(Math.atan2(c.trackX-c.x,c.z-c.trackZ)*4/Math.PI+8)%8]+
      ' '+speedKmh(Math.hypot(c.vx,c.vz))+' km/h  ·  '+stormRange+' from you\n'+
      'Truck '+daylight(c.time).clock+' · '+player.wx.sky+' · '+celsius(player.wx.temp)+' °C · '+player.wx.humidity+'% RH\n'+
      'Dew '+celsius(player.wx.dew)+' °C · In '+windKmh(player.wx.inflow)+' / Out '+windKmh(player.wx.outflow)+' km/h';
    if(c.evolution)$('wx-data').textContent+='\n'+c.evolution;
    $('roster').textContent=crew.players.map(p=>{
      const self=p.slot===crew.slot,wind=self?player.wind:p.wind;
      const pods=self?field.probes:(p.probes||[]);
      const peak=Math.max(0,...pods.map(q=>q.wind||0));
      return (p.slot+1)+' '+p.name+(self?' (you)':'')+(wind!=null?' · '+windKmh(wind)+' km/h':'')+
        (peak?' · Probe '+windKmh(peak)+' km/h':'');
    }).join('\n');
  }
  draw.strike=(t,q)=>{
    const key=Math.floor(t/8);
    if(!bolts.has(key))bolts.set(key,{t,x:q.x,z:q.z});
    if(bolts.size>16)bolts.delete(bolts.keys().next().value);
  };
  draw.close=controls.close;
  draw.reset=()=>{controls.close();controls.magnify(1);pickMode(0);};
  return draw;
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
    alarm(){
      if(!enabled||!ctx)return;
      const t=ctx.currentTime,o=ctx.createOscillator(),a=ctx.createGain();
      o.frequency.setValueAtTime(660,t);o.frequency.setValueAtTime(490,t+.14);
      a.gain.setValueAtTime(.052,t);a.gain.exponentialRampToValueAtTime(.001,t+.32);
      o.connect(a).connect(master);o.start(t);o.stop(t+.33);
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
