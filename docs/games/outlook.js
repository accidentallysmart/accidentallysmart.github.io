import {windKmh,speedKmh,knotsKmh,celsius,millimetres} from './units.js';
import {forecast,daylight,localWeather,season} from './fronts.js';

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
export function compass(dx,dz){
  return ['N','NE','E','SE','S','SW','W','NW'][(Math.round(Math.atan2(dx,-dz)*4/Math.PI)+8)%8];
}
// Compare broad target areas, using available energy and shear. Never
// resolve the forecast from a future touchdown or survey result.
// Weight the environmental readings from nearby cells. A town does not
// inherit a distant supercell's full sounding or its current rotation.
export function regional(t,point,all=forecast(t)){
  const wx=localWeather(point,all,[],t);
  const env={...all[0],...point,time:t};
  const w=all.map(c=>1/(1+((point.x-c.x)**2+(point.z-c.z)**2)/560000));
  const total=w.reduce((a,b)=>a+b,0);
  const local=Math.min(1,Math.max(...w)*1.2+.1),heat=daylight(t).sun;
  for(const key of ['inflow','outflow','life','rotation','cape','shear','vx','vz'])
    env[key]=all.reduce((sum,c,i)=>sum+c[key]*w[i],0)/total;
  env.cape=Math.round(Math.max(40,env.cape*(.28+.72*local)+Math.max(0,heat)*(wx.dew-32)*20));
  env.shear=Math.round(env.shear*(.56+.44*local));env.rotation*=local;env.life*=local;env.rain=wx.rain;
  return {env,wx};
}
export function morning(t,towns){
  const dawn=Math.floor((t+360)/1440)*1440-360;
  const f=briefing(dawn,towns,true);
  return {...f,summary:f.season+' · 06:00 outlook · '+f.risk+' risk · '+f.confidence+'% confidence'};
}
export function briefing(t,towns,daily=false){
  const dawn=t-daylight(t).minute+(daylight(t).minute<360?-1080:360);
  const day=Math.round((dawn+360)/1440),issue=dawn+Math.floor((t-dawn)/90)*90;
  let best=null,high=-1,second=-1;
  for(let j=0;j<12;j++){
    const at=issue+j*(daily?63:25)+20;
    for(const c of forecast(at)){
      const score=c.cape/3900*(c.shear/48)*(.88+.24*Math.cos(day*37+j*.74+c.slot))*(1-j*.014);
      if(score>high){second=high;high=score;best=c;}
      else second=Math.max(second,score);
    }
  }
  const signal=forecast(issue).find(c=>c.slot===best.slot&&c.start===best.start);
  const confidence=Math.round(Math.min(94,Math.max(34,68+Math.max(0,high-second)*75+
    (signal?14*signal.rotation:-9)-(best.time-issue)*.064-(best.branch?9:0))));
  const uncertainty=(100-confidence)*11;
  const x=best.x+uncertainty*Math.sin(day*16+issue*.007),z=best.z+uncertainty*Math.cos(day*7+issue*.004);
  const dist=p=>Math.hypot(p.x-x,p.z-z);
  const town=towns.reduce((a,b)=>dist(a)<dist(b)?a:b);
  const risk=labels[[.16,.32,.55,.88,1.16].filter(n=>high>n).length];
  const place=dist(town)<250?town.name:compass(x-town.x,z-town.z)+' of '+town.name;
  const chance=v=>v>.75?'High':v>.4?'Moderate':'Low';
  const tornado=chance(high*.84),hail=chance(best.cape/4100);
  const visibility=best.rain>.7?'Poor in rain':best.dew>62?'Haze after sunset':'Generally good';
  const seasonName=season(issue).name;
  return {day,issue,season:seasonName,tornado,hail,visibility,issued:daylight(issue).clock,town,risk,confidence,place,detail:'Watch '+place+' around '+daylight(Math.max(issue,best.time-60)).clock+'–'+daylight(best.time+60).clock+
    '. Storms could move '+compass(best.vx,best.vz)+' at '+speedKmh(Math.hypot(best.vx,best.vz))+' km/h. '+
    'Tornado potential '+tornado.toLowerCase()+' · Large hail '+hail.toLowerCase()+' · '+visibility+'. '+
    (confidence<55?'Low confidence. Check nearby storms too.':high>.65?'Watch for wind turning with height.':'Hail and lightning photos can still pay.')+(daily?'':' Next update '+daylight(issue+90).clock+'.')};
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
    g.fillText(knotsKmh(20*i),42*i-26,15);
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
export function weatherDesk(now,selected,towns){
  const $=id=>document.getElementById(id),modal=$('thermo');
  const sites=$('sounding-site');
  for(const [i,p] of towns.entries())sites.add(new Option(p.name,i));
  let advanced=false;
  const mode=$('reading-mode');
  try{advanced=localStorage.getItem('twisters.details')==='1';}catch{}
  function set(v){
    advanced=v;mode.setAttribute('aria-pressed',v);mode.textContent=v?'Use plain English':'Show measurements';
    try{localStorage.setItem('twisters.details',v?'1':'0');}catch{}
  }
  mode.onclick=()=>set(!advanced);set(advanced);
  function show(){
    const t=now(),days=outlook(t),cell=selected();
    const daily=morning(t,towns);
    $('daily-forecast').textContent=daily.summary+'\n'+daily.detail;
    const tabs=$('risk-days');
    tabs.replaceChildren();
    function pick(i){
      const target=i<0?cell:days[i].best;
      const place=towns[parseInt(sites.value,10)];
      const {env:c,wx}=place?regional(target.time,place):{env:target,wx:localWeather(target,forecast(target.time))};
      sites.onchange=()=>pick(i);
      const {winds,srh,stp,vtp}=sounding(c,wx);
      const phase=i<0?(place?'Town sounding':'Selected cell'):days[i].label+' · Peak setup';
      $('thermo-caption').textContent=phase+' '+c.name+' · '+daylight(c.time).clock+' · Game forecast';
      const cap=Math.round(15+(1-c.life)*190+(1-c.rotation)*38+(c.capped?95:0));
      const base=Math.max(70,Math.round((wx.temp-wx.dew)*69.4));
      const moisture=Math.round((wx.humidity*.018+c.rain*.53)*10)/10;
      const plain=[
        ['Storm energy',c.cape>2800?'Very high':c.cape>1400?'High':'Limited','Warmer rising air can build a taller, stronger storm.'],
        ['Wind changes',c.shear>40?'Strong':c.shear>25?'Moderate':'Weak','When wind changes with height, a storm can stay organized.'],
        ['Spin available',srh>150?'High':srh>75?'Moderate':'Low','Turning winds can feed rotation into the cloud.'],
        ['Cloud base',base<850?'Low':base<1600?'Medium':'High','A low base puts the bottom of the cloud closer to the ground.'],
        ['Storm lid',cap<45?'Weak':cap<110?'Moderate':'Strong','A strong lid keeps warm air from rising. It can stop storms from starting.'],
        ['Rain potential',moisture>1.6?'Heavy':moisture>1?'Moderate':'Light','Deep moisture can hide a funnel behind rain.'],
        ['Air moving in',windKmh(c.inflow)+' km/h','Air rushing toward the storm feeds it.'],
        ['Air rushing out',windKmh(c.outflow)+' km/h','Cold wind spreading away from the storm can push your vehicle around.']
      ];
      $('thermo-tip').textContent=advanced?'Select a measurement to see what it means. All values are simulated.':
        'Longer lines on the wind chart mean bigger changes in wind. A curved line means the wind turns as it rises.';
      $('thermo-toggle').textContent=advanced?'Plain English':'Show numbers';
      $('thermo-toggle').onclick=()=>{set(!advanced);pick(i);};
      Array.from(tabs.children).forEach((b,n)=>b.setAttribute('aria-pressed',n===i+1));
      drawWinds(winds);
      const values=$('thermo-values');values.replaceChildren();
      for(const [key,value,tip] of advanced?[
        ['CIN','−'+cap+' J/kg','A stronger cap prevents surface air rising. Values farther from zero make new storms less likely.'],
        ['LCL',base+' m','Estimated cloud base from temperature and dew point. Lower means closer to the ground.'],
        ['PWAT',millimetres(moisture)+' mm','Estimated water through the air column. Higher values support heavier rain.'],
        ['Temp',celsius(wx.temp)+' °C','Air temperature at this location.'],
        ['Dew point',celsius(wx.dew)+' °C','The temperature at which this air would become saturated.'],
        ['Humidity',wx.humidity+'%','Surface relative humidity at the storm. Your truck may be in drier air.'],
        ['CAPE',c.cape+' J/kg','Energy available for rising air. High values favor stronger updrafts.'],
        ['Shear',knotsKmh(c.shear)+' km/h','Change in the wind with height. Compare the colored points on the hodograph.'],
        ['0–3 km SRH',srh+' m²/s²','Storm-relative helicity estimates how much spin could feed into the updraft.'],
        ['STP*',stp.toFixed(1),'Game index combining instability, shear, helicity and moisture. A larger score favors significant tornadoes.'],
        ['VTP*',vtp.toFixed(1),'Game index emphasizing high instability and strong shear. Neither index predicts an EF rating.'],
        ['Inflow',windKmh(c.inflow)+' km/h','Air feeding the circulation.'],
        ['Outflow',windKmh(c.outflow)+' km/h','Wind spreading out below precipitation. Watch for sudden gusts.']
      ]:plain){
        const b=document.createElement('button'),v=document.createElement('b');
        v.textContent=value;b.append(key,v);b.title=tip;
        b.onfocus=b.onclick=b.onmouseenter=()=>$('thermo-tip').textContent=tip;values.append(b);
      }
    }
    for(let i=-1;i<3;i++){
      const b=document.createElement('button');
      b.textContent=i<0?'Now · '+cell.name:'Day '+(i+1)+' · '+days[i].label;
      if(i>=0)b.style.color=days[i].color;
      b.onclick=()=>pick(i);tabs.append(b);
    }
    pick(-1);modal.showModal();
  }
  $('open-thermo').onclick=show;
  $('thermo-close').onclick=()=>modal.close();
  return modal;
}
