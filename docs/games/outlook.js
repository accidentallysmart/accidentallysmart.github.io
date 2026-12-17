import {forecast,daylight,localWeather} from './fronts.js';

const ranks=['TSTM','MRGL','SLGT','ENH','MDT','HIGH'];
const labels=['Thunderstorms','Marginal','Slight','Enhanced','Moderate','High'];
const tones=['#9ce2c6','#76e581','#ffed83','#ffb366','#ff8382','#f69cee'];
// Synthetic sounding. Scale the wind profile to each game's forecast
// motion and bulk shear. Composites are scenarios, not operational SPC products.
export function sounding(c,wx){
  const turn=c.rotation*1.36,theta=Math.atan2(-c.vz,c.vx);
  const winds=[0,.5,1,2,3,4.5,6].map(h=>{
    const a=theta-turn*(1-h/6),speed=7+c.inflow*.35+c.shear*h/6;
    return {h,u:speed*Math.cos(a),v:speed*Math.sin(a)};
  });
  let srh=0;
  for(let i=1;i<=4;i++){
    const a=winds[i-1],b=winds[i];
    srh+=(b.u-c.vx*1.944)*(a.v+c.vz*1.944)-(a.u-c.vx*1.944)*(b.v+c.vz*1.944);
  }
  srh=Math.round(Math.abs(srh)*.51444**2);
  const stp=c.cape/1500*Math.min(1.5,c.shear/39)*srh/150*Math.max(0,1-(wx.temp-wx.dew)/32);
  return {winds,srh,stp,vtp:stp*c.cape/3500*Math.max(0,(c.shear-25)/35)};
}
export function outlook(time){
  const midnight=time-daylight(time).minute;
  return [0,1,2].map(day=>{
    let best=null,score=-1;
    const start=midnight+1440*day;
    for(let j=0;j<48;j++){
      const cells=forecast(start+15+j*30);
      const rotating=cells.filter(c=>c.rotation>.48).length;
      for(const c of cells){
        const potential=c.cape/4000*c.shear/60*(.54+.14*rotating);
        if(potential>score){score=potential;best=c;}
      }
    }
    const rank=[.52,.66,.77,.89,1.05].filter(x=>score>=x).length;
    return {best,code:ranks[rank],label:labels[rank],color:tones[rank]};
  });
}
function drawWinds(points){
  const g=document.getElementById('hodograph').getContext('2d');
  g.save();g.fillStyle='#08161f';g.fillRect(0,0,360,360);g.translate(180,180);
  g.lineWidth=1;g.strokeStyle='#375564';g.fillStyle='#adc6d2';g.font='14px monospace';
  for(let i=1;i<=4;i++){
    g.beginPath();g.arc(0,0,42*i,0,Math.PI*2);g.stroke();
    g.fillText(20*i,42*i-19,15);
  }
  g.beginPath();g.moveTo(-180,0);g.lineTo(180,0);g.moveTo(0,-180);g.lineTo(0,180);g.stroke();
  g.fillText('N',6,-155);g.fillText('E',159,-8);
  g.lineWidth=5;g.lineCap='round';
  points.forEach(({h,u,v},i)=>{
    const x=u*2.1,y=-v*2.1;
    g.strokeStyle=g.fillStyle=['#7cf5c8','#69e9ff','#8fc5ff','#ce95fb','#ff98ba','#ffb077','#fbdf75'][i];
    if(i){const a=points[i-1];g.beginPath();g.moveTo(a.u*2.1,-a.v*2.1);g.lineTo(x,y);g.stroke();}
    g.beginPath();g.arc(x,y,5,0,Math.PI*2);g.fill();
    if([0,3,6].includes(h)){g.font='bold 16px system-ui';g.fillText(h+' km',x+(x>115?-46:9),y-8);}
  });
  g.restore();
}
export function weatherDesk(now,selected){
  const $=id=>document.getElementById(id),modal=$('thermo');
  function show(){
    const t=now(),days=outlook(t),cell=selected();
    const tabs=$('risk-days');
    tabs.replaceChildren();
    function pick(i){
      const c=i<0?cell:days[i].best,wx=localWeather(c,forecast(c.time));
      const {winds,srh,stp,vtp}=sounding(c,wx);
      const phase=i<0?'Selected cell':days[i].label+' · Peak setup';
      $('thermo-caption').textContent=phase+' '+c.name+' · '+daylight(c.time).clock+' · Game forecast';
      $('thermo-tip').textContent='Select a measurement for an explanation. Indices and winds aloft are modeled for play.';
      Array.from(tabs.children).forEach((b,n)=>b.setAttribute('aria-pressed',n===i+1));
      drawWinds(winds);
      const values=$('thermo-values');values.replaceChildren();
      for(const [key,value,tip] of [
        ['Temp',wx.temp+' °F','Air temperature at the center of this cell.'],
        ['Dew point',wx.dew+' °F','The temperature at which this air would become saturated.'],
        ['Humidity',wx.humidity+'%','Surface relative humidity at the storm. Your truck may be in drier air.'],
        ['CAPE',c.cape+' J/kg','Energy available for rising air. High values favor stronger updrafts.'],
        ['Shear',c.shear+' kt','Change in the wind with height. Compare the colored points on the hodograph.'],
        ['0–3 km SRH',srh+' m²/s²','Storm-relative helicity estimates how much spin could feed into the updraft.'],
        ['STP*',stp.toFixed(1),'Game index combining instability, shear, helicity and moisture. A larger score favors significant tornadoes.'],
        ['VTP*',vtp.toFixed(1),'Game index emphasizing high instability and strong shear. Neither index predicts an EF rating.'],
        ['Inflow',Math.round(c.inflow)+' mph','Air feeding the circulation.'],
        ['Outflow',Math.round(c.outflow)+' mph','Wind spreading out below precipitation. Watch for sudden gusts.']
      ]){
        const b=document.createElement('button'),v=document.createElement('b');
        v.textContent=value;b.append(key,v);b.title=tip;
        b.onfocus=b.onclick=b.onmouseenter=()=>$('thermo-tip').textContent=tip;values.append(b);
      }
    }
    for(let i=-1;i<3;i++){
      const b=document.createElement('button');
      b.textContent=i<0?'Now · '+cell.name:'Day '+(i+1)+' · '+days[i].code;
      if(i>=0)b.style.color=days[i].color;
      b.onclick=()=>pick(i);tabs.append(b);
    }
    pick(-1);modal.showModal();
  }
  $('open-thermo').onclick=show;
  $('thermo-close').onclick=()=>modal.close();
  return modal;
}
