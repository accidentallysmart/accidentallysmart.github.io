
import {scale as legend} from './fronts.js';
const $=id=>document.getElementById(id);
const tau=Math.PI*2;
export function radar(canvas,player,farms,crew,select){
  const atlas=$('atlas'),keys=$('cell-picks');
  const sweeps=Array.from({length:6},(_,rank)=>{
    const image=document.createElement('canvas');image.width=image.height=256;
    const g=image.getContext('2d');
    for(let y=-128;y<128;y+=2)for(let x=-128;x<128;x+=2){
      const cloud=Math.hypot((x-24)*.73,y+40+x*.39);
      const core=Math.hypot((x+12)*1.4,y+36);
      const a=Math.atan2(y,x),ring=Math.abs(Math.hypot(x,y)-(19+6*a));
      const value=Math.max(1-cloud/88,1.12-core/42,rank>0&&a<2.58?.94-ring/23:0)*(.55+rank*.1)+Math.sin(x*173+y*43)*.082;
      if(value<.14)continue;
      g.fillStyle=['#18616e','#209869','#90d044','#e8d754','#f78c24','#ed412d','#bc3067'][Math.min(6,Math.floor(value*6))];
      g.fillRect(x+128,y+128,2,2);
    }
    return image;
  });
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
    ctx.fillStyle='#081824';ctx.fillRect(0,0,420,420);
    function line(x,y,x2,y2,col,w=1){
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.strokeStyle=col;ctx.lineWidth=w;ctx.stroke();
    }
    function ring(x,y,r,color,w=1){
      ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.strokeStyle=color;ctx.lineWidth=w;ctx.stroke();
    }
    for(let i=-5;i<=5;i++){
      const c=i===0?'#769599':'#304a54';
      line(X(i*440),Z(-2200),X(i*440),Z(2200),c);
      line(X(-2200),Z(i*440),X(2200),Z(i*440),c);
    }
    ctx.fillStyle='#91c7ad88';
    for(const [x,z] of farms)ctx.fillRect(X(x),Z(z),3,3);
    if(!large){
      ring(210,210,100,'#9adcb936');ring(210,210,187,'#9adcb936');
      line(210,210,210+Math.cos(t)*225,210+Math.sin(t)*225,'#94fdc358',4);
    }
    for(const c of cells){
      const x=X(c.x),z=Z(c.z),r=k*670;
      ctx.globalAlpha=.82;ctx.drawImage(sweeps[c.rank],x-r,z-r,r*2,r*2);ctx.globalAlpha=1;
      ctx.setLineDash([5,4]);line(x,z,X(c.trackX),Z(c.trackZ),'#ffffffce',1.7);ctx.setLineDash([]);
      if(c===focus)ring(x,z,large?20:38,'#d9fff5',2);
      const [symbol,,color]=legend[c.rank];
      ctx.textAlign='center';ctx.font='bold '+(large?25:40)+'px system-ui';
      ctx.lineWidth=4;ctx.strokeStyle='#101d21';ctx.strokeText(symbol,x,z+8);
      ctx.fillStyle=color;ctx.fillText(symbol,x,z+8);
      ctx.font='bold '+(large?14:22)+'px monospace';
      ctx.strokeText(c.name,x,z-16);ctx.fillStyle='#fff';ctx.fillText(c.name,x,z-16);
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
