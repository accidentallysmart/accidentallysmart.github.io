
import {scale as legend} from './fronts.js';
const $=id=>document.getElementById(id);
const tau=Math.PI*2;
export function radar(canvas,player,land,crew,select){
  const {towns,farms}=land;
  const atlas=$('atlas'),keys=$('cell-picks');
  let layer=0;
  const tabs=[...document.querySelectorAll('#radar-modes button')];
  function pickMode(i){
    layer=i;
    tabs.forEach((b,n)=>b.setAttribute('aria-pressed',n===i));
    $('radar-scale').className=['reflect','velocity','damage'][i];
    $('radar-scale').textContent=['LIGHT                                       HEAVY','INBOUND                             OUTBOUND',''][i];
    if(i===2)$('radar-scale').innerHTML='<b>■ ROOF</b><b>■ TREE</b><b>■ COLLAPSE</b>';
  }
  tabs.forEach((b,i)=>b.onclick=()=>pickMode(i));pickMode(0);
  // Polar returns are cached per strength and layer instead of recalculated
  // for every pixel on both scopes while driving.
  const cache=new Map();
  function sweep(rank,velocity){
    const key=rank+(velocity?6:0);
    if(cache.has(key))return cache.get(key);
    const image=document.createElement('canvas');image.width=image.height=320;
    const g=image.getContext('2d');
    const palette=['#264f7a','#097b9a','#03a17b','#48cf55','#96e14e','#ffe93e','#fdb31f','#f46629','#ec3229','#bf1843','#ff72d8','#ffe4ff'];
    const vel=['#7bfaef','#38e59d','#18ac66','#247559','#345a55','#4e565f','#734054','#ba3845','#f34451','#ff9199','#ffd5a9'];
    for(let y=-160;y<160;y+=2)for(let x=-160;x<160;x+=2){
      const noise=.047*Math.sin(.26*x+.09*y)+.044*Math.cos(.14*y-.12*x)+.026*Math.sin(x*.65+y*.49)+.037*Math.cos(x*61+y*17);
      const tx=x+Math.sin(y*.14)*3,ty=y+Math.cos(x*.09)*4;
      const shield=Math.hypot((tx-31)*.73,ty+51+tx*.38);
      const core=Math.hypot((tx+9)*1.23,ty+44);
      const az=Math.atan2(ty,tx),r=Math.hypot(tx,ty);
      const curl=Math.abs(r-(23+5.65*az));
      const value=Math.max(1-shield/89,1.09-core/47,rank&&az<2.7?.96-curl/19:0, .76-Math.hypot(tx+55,ty+29)*.028)*(.53+rank*.104)+noise;
      if(value<.085)continue;
      g.globalAlpha=Math.min(.98,.19+value*1.37);
      if(velocity){
        const couplet=(ty*.88-tx*.37)/Math.max(14,r)*Math.min(1,35/Math.max(1,r));
        const radial=couplet*(.45+.17*rank)+noise*1.3-.15;
        g.fillStyle=vel[Math.max(0,Math.min(10,Math.round(5+radial*5)))];
      }else g.fillStyle=palette[Math.min(11,Math.floor(value*11))];
      g.fillRect(x+160,y+160,2,2);
    }
    cache.set(key,image);return image;
  }
  const picks=['A','B','C'].map((id,i)=>{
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
  footer.textContent='Wind in mph · Dashed path ahead · White arrow is you';
  $('legend').append(footer);
  let cells=[];
  atlas.onclick=e=>{
    const bounds=atlas.getBoundingClientRect();
    const side=Math.min(bounds.width,bounds.height);
    const x=(e.clientX-bounds.left-bounds.width/2)*4740/side,z=(e.clientY-bounds.top-bounds.height/2)*4740/side;
    const nearest=cells.map(c=>Math.hypot(c.x-x,c.z-z));
    if(Math.min(...nearest)<550)select(nearest.indexOf(Math.min(...nearest)));
  };
  function paint(target,large,t,focus,probe){
    const ctx=target.getContext('2d'),size=target.width;
    const k=large?420/4740:.23;
    const X=x=>210+k*(x-(large?0:player.x)),Z=z=>210+k*(z-(large?0:player.z));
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
    for(let i=1;i<=3;i++)ring(X(player.x),Z(player.z),k*i*(large?500:300),'#99cddd42',1);
    if(!large)line(210,210,210+Math.cos(t)*225,210+Math.sin(t)*225,'#94fdc358',4);
    const mode=large?layer:0;
    for(const c of cells){
      const x=X(c.x),z=Z(c.z),r=k*(790+32*c.rank);
      ctx.globalAlpha=mode===2?.2:.9;
      ctx.save();ctx.translate(x,z);ctx.scale(c.trackX<c.x?-1:1,1);
      ctx.drawImage(sweep(c.rank,mode===1),-r,-r,r*2,r*2);
      ctx.restore();ctx.globalAlpha=1;
      const tx=X(c.trackX),tz=Z(c.trackZ),a=Math.atan2(tz-z,tx-x);
      if(c===focus){
        ctx.save();ctx.translate(x,z);ctx.rotate(a);
        const h=Math.hypot(tx-x,tz-z);
        ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(h,-h*.24);ctx.lineTo(h,h*.24);ctx.closePath();
        ctx.fillStyle='#fbcd4730';ctx.fill();ctx.strokeStyle='#ffda648a';ctx.lineWidth=1;ctx.stroke();ctx.restore();
      }
      ctx.setLineDash([5,4]);line(x,z,tx,tz,'#ffffffce',1.6);ctx.setLineDash([]);
    }
    if(mode===2)for(const o of land.damage.wrecks.keys()){
      ctx.fillStyle=o.kind==='roof'?'#ffb534':o.kind==='tree'?'#bbeb99':'#ff5145';
      ctx.fillRect(X(o.x)-1.6,Z(o.z)-1.6,3.2,3.2);
    }
    for(const town of towns){
      const tx=X(town.x),tz=Z(town.z);
      if(!large&&Math.hypot(tx-210,tz-210)<60)continue;
      const crowded=cells.some(c=>Math.hypot(X(c.x)-tx,Z(c.z)-tz-23)<37);
      caption(town.name.toUpperCase(),tx,tz+(crowded?-23:23),'#dbe6ec','bold '+(large?10:21)+'px system-ui');
    }
    for(const c of cells){
      const x=X(c.x),z=Z(c.z);
      if(c===focus)ring(x,z,large?17:38,'#fff',2);
      const [symbol,,color]=legend[c.rank];
      caption(symbol,x,z+8,color,'bold '+(large?24:40)+'px system-ui');
      caption(c.name,x,z-(large?21:33),'#fff','bold '+(large?14:22)+'px monospace');
    }
    for(const p of [...crew.players].sort((a,b)=>Number(a.slot===crew.slot)-Number(b.slot===crew.slot))){
      const self=p.slot===crew.slot,q=self?player:p,unit=self?probe:p.probe;
      if(unit)ring(X(unit.x),Z(unit.z),5,'#ffd752',3);
      ctx.save();ctx.translate(X(q.x),Z(q.z));ctx.rotate(q.yaw);if(!large)ctx.scale(1.65,1.65);
      ctx.beginPath();ctx.moveTo(0,-12);ctx.lineTo(8,9);ctx.lineTo(0,5);ctx.lineTo(-8,9);ctx.closePath();
      ctx.fillStyle=self?'white':'#39edff';ctx.strokeStyle='#06131e';ctx.lineWidth=2;ctx.fill();ctx.stroke();ctx.restore();
      if(!self){ctx.fillStyle='#8bfeff';ctx.font='bold 16px monospace';ctx.fillText(p.slot+1,X(q.x)+12,Z(q.z));}
    }
    ctx.textAlign='left';ctx.fillStyle='#d6fff8';ctx.font='bold '+(large?13:23)+'px monospace';
    ctx.fillText('N ↑',13,26);
    line(14,385,14+(large?1000:400)*k,385,'#e6ffef',3);
    ctx.fillText(large?'1 km':'400 m',14,409);
    ctx.textAlign='right';ctx.fillText(large?'HARLOW':'MAP',405,408);
  }
  return (t,all,focus,probe)=>{
    cells=all;
    paint(canvas,false,t,focus,probe);
    if($('weather-map').hidden)return;
    paint(atlas,true,t,focus,probe);
    picks.forEach((b,i)=>{
      b.textContent=cells[i].name+' '+legend[cells[i].rank][0];
      b.setAttribute('aria-pressed',cells[i]===focus);
    });
    const c=focus;
    const town=towns.reduce((a,b)=>Math.hypot(c.x-a.x,c.z-a.z)<Math.hypot(c.x-b.x,c.z-b.z)?a:b);
    $('radar-town').textContent=layer===2?land.damage.wrecks.size+' damaged structures and trees':
      'Nearest town · '+town.name+' · '+Math.round(Math.hypot(c.x-town.x,c.z-town.z))+' m';
    $('headcount').textContent=crew.players.length+' / 4';
    $('wx-data').textContent=c.name+'  ·  '+(c.rank>=3?c.form+' on ground':legend[c.rank][1])+'  ·  '+c.peak+' mph\n'+
      (c.rank>=3?'Tornado confirmed':c.developing?'Tornado potential · '+c.risk+'%':'Weakening · Tornado unlikely')+'\n'+
      'CAPE '+c.cape+' J/kg   ·   Shear '+c.shear+' kt\nDew '+c.dew+' °F   ·   '+c.pressure+' hPa\n'+
      'Moving '+['N','NE','E','SE','S','SW','W','NW'][Math.round(Math.atan2(c.trackX-c.x,c.z-c.trackZ)*4/Math.PI+8)%8]+
      '  ·  '+Math.round(Math.hypot(c.x-player.x,c.z-player.z))+' m from you';
    $('roster').textContent=crew.players.map(p=>(p.slot+1)+' '+p.name+(p.slot===crew.slot?' (you)':'')).join('   ·   ');
  };
}
export function engine() {
  let ctx,osc,gain,hiss,wind,enabled=false;
  function init() {
    ctx=new AudioContext();
    osc=ctx.createOscillator();gain=ctx.createGain();osc.type='triangle';
    osc.connect(gain).connect(ctx.destination);osc.start();
    const sound=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate);
    const samples=sound.getChannelData(0);
    for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
    hiss=ctx.createBufferSource();hiss.buffer=sound;hiss.loop=true;
    wind=ctx.createGain();const filter=ctx.createBiquadFilter();filter.frequency.value=580;
    hiss.connect(filter).connect(wind).connect(ctx.destination);hiss.start();
    gain.gain.value=wind.gain.value=0;
  }
  return {
    toggle(){if(!ctx)init();enabled=!enabled;ctx.resume();return enabled;},
    update(speed,windSpeed,active,altitude=0){
      if(!ctx)return;
      const live=enabled&&active;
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
      pump.connect(level);level.connect(ctx.destination);
      level.gain.setValueAtTime(.046,t);level.gain.linearRampToValueAtTime(.001,t+duration);
      pump.start();noise.start();pump.stop(t+duration);noise.stop(t+duration);
    },
    impact(force){
      if(!enabled)return;
      const noise=ctx.createBufferSource(),level=ctx.createGain(),filter=ctx.createBiquadFilter();
      noise.buffer=hiss.buffer;filter.frequency.value=840;
      filter.frequency.exponentialRampToValueAtTime(72,ctx.currentTime+.24);
      noise.connect(filter).connect(level).connect(ctx.destination);
      level.gain.setValueAtTime(.15+force*1.2,ctx.currentTime);
      level.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+.38);
      noise.start();noise.stop(ctx.currentTime+.4);
    },
    thunder(){
      if(!enabled)return;
      const sound=ctx.createBufferSource(),level=ctx.createGain(),filter=ctx.createBiquadFilter();
      sound.buffer=hiss.buffer;filter.frequency.value=105;
      sound.connect(filter).connect(level).connect(ctx.destination);
      level.gain.setValueAtTime(1.7,ctx.currentTime);
      level.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+2);
      sound.start();sound.stop(ctx.currentTime+2);
    }
  };
}
