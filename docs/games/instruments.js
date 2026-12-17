
import {scale as legend,reflectivity,slotCount,track,warned,radialVelocity} from './fronts.js';
const $=id=>document.getElementById(id);
const tau=Math.PI*2;
export function radar(canvas,player,land,crew,select){
  const {towns,farms}=land;
  const atlas=$('atlas'),keys=$('cell-picks');
  let layer=0,scanning=false;
  const countySite={x:-2000,z:2000};
  const tabs=[...document.querySelectorAll('#radar-modes button')];
  function pickMode(i){
    layer=i;
    tabs.forEach((b,n)=>b.setAttribute('aria-pressed',n===i));
    $('radar-scale').className=['reflect','velocity','damage','velocity'][i];
    $('radar-scale').textContent=['5 dBZ                               75 dBZ','−100 mph                         +100 mph','','−100 mph                         +100 mph'][i];
    if(i===2)$('radar-scale').innerHTML='<b>■ ROOF</b><b>■ TREE</b><b>■ OTHER</b>';
  }
  tabs.forEach((b,i)=>b.onclick=()=>pickMode(i));pickMode(0);
  // Cache quantized returns. The mobile close-up uses the truck's beam
  // direction and tighter sampling instead of enlarging the county image.
  const cache=new Map();
  function sweep(c,velocity,mobile=false,span=800){
    const site=mobile?player:countySite;
    const bearing=Math.atan2(c.z-site.z,c.x-site.x);
    const key=[c.sign,Math.round(c.rain*14),Math.round(c.rotation*9),
      velocity?[Math.round(bearing*12),Math.round(c.peak/10),Math.round(c.radius/15)].join('/'):'r',
      mobile?[c.id,span,Math.floor(c.age*3),Math.round(site.x),Math.round(site.z)].join('/'):''].join(',');
    if(cache.has(key))return cache.get(key);
    let inbound=0,outbound=0;
    const image=document.createElement('canvas');image.width=image.height=320;
    const g=image.getContext('2d');
    const palette=['#264f7a','#097b9a','#03a17b','#48cf55','#96e14e','#ffe93e','#fdb31f','#f46629','#ec3229','#bf1843','#ff72d8','#ffe4ff'];
    const vel=['#7bfaef','#38e59d','#18ac66','#247559','#345a55','#4e565f','#734054','#ba3845','#f34451','#ff9199','#ffd5a9'];
    for(let y=-160;y<160;y+=2)for(let x=-160;x<160;x+=2){
      const dx=x*span/160,dz=y*span/160,value=reflectivity(dx,dz,c);
      const r=Math.max(1,Math.hypot(dx,dz));
      if(value<.065&&!(velocity&&r<150*c.rotation))continue;
      g.globalAlpha=Math.min(.98,(velocity?.57:.19)+value*1.37);
      if(velocity){
        const radial=radialVelocity(c,dx,dz,site,mobile?span/80:55);
        if(mobile){
          inbound=Math.max(inbound,-radial);
          outbound=Math.max(outbound,radial);
        }
        g.fillStyle=vel[Math.max(0,Math.min(10,Math.round(5+radial/20)))];
      }else g.fillStyle=palette[Math.min(11,Math.floor(value*12))];
      g.fillRect(x+160,y+160,2,2);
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
  let cells=[];
  atlas.onclick=e=>{
    if(layer===3)return;
    const bounds=atlas.getBoundingClientRect();
    const side=Math.min(bounds.width,bounds.height);
    const x=(e.clientX-bounds.left-bounds.width/2)*4740/side,z=(e.clientY-bounds.top-bounds.height/2)*4740/side;
    const nearest=cells.map(c=>Math.hypot(c.x-x,c.z-z));
    if(Math.min(...nearest)<550)select(cells[nearest.indexOf(Math.min(...nearest))].slot);
  };
  function paint(target,large,t,focus,field){
    const ctx=target.getContext('2d'),size=target.width;
    const mode=large?layer:0,zoom=mode===3;
    const interval=focus.rank<3?150:focus.radius<28?25:focus.radius<75?75:focus.radius<150?150:250;
    const span=interval*3.5;
    const k=zoom?210/span:large?420/4740:.23;
    const X=x=>210+k*(x-(zoom?focus.x:large?0:player.x));
    const Z=z=>210+k*(z-(zoom?focus.z:large?0:player.z));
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
    ctx.fillStyle='#152d36';ctx.fillRect(X(-2150),Z(-2150),4300*k,4300*k);
    ctx.save();ctx.beginPath();ctx.rect(X(-2150),Z(-2150),4300*k,4300*k);ctx.clip();
    for(let i=-5;i<5;i++)for(let j=-5;j<5;j++){
      const x=X(i*440),z=Z(j*440);
      if(x>420||z>420||x<-440*k||z<-440*k)continue;
      ctx.fillStyle=['#1c3641','#152f3c','#132836','#1c3740'][Math.abs(83*i+17*j)%4];
      ctx.fillRect(x,z,215*k,431*k);
    }
    ctx.restore();
    for(const town of towns){
      ctx.fillStyle='#4d5c67';ctx.fillRect(X(town.x-153),Z(town.z-155),306*k,310*k);
      ctx.strokeStyle='#8592a6';ctx.lineWidth=large?.8:1.8;
      ctx.strokeRect(X(town.x-108),Z(town.z-108),216*k,216*k);
    }
    for(let i=-4;i<=4;i++){
      const c=i===0?'#d1b077':'#648190',w=(large?1:1.8)*(i===0?1.6:.84);
      line(X(i*440),Z(-2150),X(i*440),Z(2150),c,w);
      line(X(-2150),Z(i*440),X(2150),Z(i*440),c,w);
    }
    ctx.fillStyle='#a9bdc47a';
    for(const [x,z] of farms)ctx.fillRect(X(x),Z(z),2,2);
    if(!zoom)for(let i=1;i<=3;i++)ring(X(player.x),Z(player.z),k*i*(large?500:300),'#99cddd42',1);
    if(!large)line(210,210,210+Math.cos(t)*225,210+Math.sin(t)*225,'#94fdc358',4);
    for(const c of zoom?[focus]:cells){
      const x=X(c.x),z=Z(c.z),r=k*(zoom?span:800);
      ctx.globalAlpha=mode===2?.2:.9;
      ctx.save();ctx.translate(x,z);
      const scan=sweep(c,mode===1||zoom,zoom,zoom?span:800);
      ctx.drawImage(scan.image,-r,-r,r*2,r*2);
      if(zoom){
        $('dow-report').textContent='DOW · '+Math.round(Math.hypot(c.x-player.x,c.z-player.z))+' m to cell '+c.name+
          '\nInbound '+scan.inbound+' mph  ·  Outbound '+scan.outbound+' mph\nGreen moves toward your truck. Red moves away.';
      }
      ctx.restore();ctx.globalAlpha=1;
      const tx=X(c.trackX),tz=Z(c.trackZ),a=Math.atan2(tz-z,tx-x);
      if(c===focus&&!zoom){
        ctx.save();ctx.translate(x,z);ctx.rotate(a);
        const h=Math.hypot(tx-x,tz-z);
        ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(h,-h*.24);ctx.lineTo(h,h*.24);ctx.closePath();
        ctx.fillStyle='#fbcd4730';ctx.fill();ctx.strokeStyle='#ffda648a';ctx.lineWidth=1;ctx.stroke();ctx.restore();
      }
      const path=track(c);
      ctx.beginPath();ctx.moveTo(x,z);
      for(const q of path)ctx.lineTo(X(q.x),Z(q.z));
      ctx.setLineDash([5,4]);ctx.strokeStyle='#ffffffce';ctx.lineWidth=1.6;ctx.stroke();ctx.setLineDash([]);
      if(c===focus)for(const q of path.slice(1)){
        if(q.t%15===0)ring(X(q.x),Z(q.z),large?1.9:3,'#fff',1.7);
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
    if(mode===1)caption('◉ RADAR',X(-2000)+14,Z(2000)-11,'#fff','bold 10px system-ui');
    if(mode===2)for(const o of land.damage.wrecks.keys()){
      ctx.fillStyle=o.kind==='tree'?'#bbeb99':o.kind==='roof'?'#ffb534':'#ff5145';
      ctx.fillRect(X(o.x)-1.6,Z(o.z)-1.6,3.2,3.2);
    }
    if(!zoom)for(const town of towns){
      const tx=X(town.x),tz=Z(town.z);
      const warning=warned(town,cells);
      if(warning)ring(tx,tz,k*218,'#ff765e',2);
      if(!large&&Math.hypot(tx-210,tz-210)<60)continue;
      const crowded=cells.some(c=>Math.hypot(X(c.x)-tx,Z(c.z)-tz-23)<37);
      caption(town.name.toUpperCase(),tx,tz+(crowded?-23:23),warning?'#ffac97':'#dbe6ec','bold '+(large?10:21)+'px system-ui');
    }
    for(const c of zoom?[focus]:cells){
      const x=X(c.x),z=Z(c.z);
      if(zoom){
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
    if(!zoom)ctx.fillText('N ↑',13,26);
    if(zoom){
      caption('CELL '+focus.name+'   /   DOW VELOCITY',286,25,'#c9ffed','bold 17px monospace');
      caption(interval+' m rings',79,402,'white','bold 16px monospace');
      caption('N ↑',27,26,'white','bold 16px monospace');
      return;
    }
    line(14,385,14+(large?1000:400)*k,385,'#e6ffef',3);
    ctx.fillText(large?'1 km':'400 m',14,409);
    ctx.textAlign='right';ctx.fillText(large?'HARLOW':'MAP',405,408);
  }
  return (t,all,focus,field,dow)=>{
    cells=all;
    const ready=dow&&player.deploying&&player.ram===1&&!player.altitude;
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
    $('probe-data').textContent=field.report()+'\n'+field.goal();
    const town=towns.reduce((a,b)=>Math.hypot(c.x-a.x,c.z-a.z)<Math.hypot(c.x-b.x,c.z-b.z)?a:b);
    $('radar-town').textContent=layer===2?land.damage.wrecks.size+' damaged structures and trees':
      'Nearest town · '+town.name+' · '+Math.round(Math.hypot(c.x-town.x,c.z-town.z))+' m';
    $('headcount').textContent=crew.players.length+' / 4';
    $('wx-data').textContent=c.name+'  ·  '+(c.rank>=3?c.form+' on ground':legend[c.rank][1])+'  ·  '+c.peak+' mph\n'+
      (c.rank>=3?'Confirmed · Est. EF'+c.ef+' · '+Math.round(c.radius*2)+' m wide':c.developing?'Tornado potential · '+c.risk+'%':'Weakening · Tornado unlikely')+'\n'+
      c.type+(c.hail?' · Hail up to '+c.hail+' mm':'')+'\n'+
      'CAPE '+c.cape+' J/kg   ·   Shear '+c.shear+' kt\nDew '+c.dew+' °F   ·   '+c.pressure+' hPa\n'+
      'Moving '+['N','NE','E','SE','S','SW','W','NW'][Math.round(Math.atan2(c.trackX-c.x,c.z-c.trackZ)*4/Math.PI+8)%8]+
      ' '+Math.round(Math.hypot(c.vx,c.vz)*2.237)+' mph  ·  '+Math.round(Math.hypot(c.x-player.x,c.z-player.z))+' m from you';
    $('roster').textContent=crew.players.map(p=>(p.slot+1)+' '+p.name+(p.slot===crew.slot?' (you)':'')).join('   ·   ');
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
