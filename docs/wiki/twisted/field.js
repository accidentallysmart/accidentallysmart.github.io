import {speedKmh,windKmh} from '../../games/units.js';
import {guideMap} from '../../games/atlas.js';
import {fleet} from '../../games/dynamics.js';
import {radars} from '../../games/region.js';
import {daylight,forecast,radialVelocity,reflectivity} from '../../games/fronts.js';
import {windTint,rainTint} from '../../games/instruments.js';

const table=document.getElementById('fleet');
for(const v of [...fleet].sort((a,b)=>a.cost-b.cost)){
  const row=table.insertRow();
  for(const text of [v.name,v.cost?v.cost.toLocaleString('en-CA'):'Starter',speedKmh(v.speed),
    v.gear||(v.trail?'All-terrain tires':v.armor>2?'Heavy armor':v.speed>50?'Road speed':'Balanced handling')]){
    row.insertCell().textContent=text;
  }
}
guideMap(document.getElementById('region'));

const slider=document.getElementById('pass');
const scans=['reflect','velocity-scan'].map(id=>document.getElementById(id));
let px=230,py=188;
function replay(){
  const time=Number(slider.value),c=forecast(time)[0],site=radars[0];
  const read=(x,y)=>{
    const dx=(x-200)*4,dz=(y-200)*4;
    return [reflectivity(dx,dz,c),radialVelocity(c,dx,dz,site,site.gate)];
  };
  const [rain,wind]=scans.map(canvas=>canvas.getContext('2d'));
  for(const ctx of [rain,wind]){
    ctx.fillStyle='#07141f';ctx.fillRect(0,0,400,400);
    ctx.strokeStyle='#264459';ctx.lineWidth=1;
    for(const r of [50,100,150,200]){
      ctx.beginPath();ctx.arc(200,200,r,0,Math.PI*2);ctx.stroke();
    }
  }
  for(let y=0;y<400;y+=5)for(let x=0;x<400;x+=5){
    const [value,speed]=read(x,y);
    if(value>=.065){rain.fillStyle=rainTint(value);rain.fillRect(x,y,5,5);}
    if(value>=.065||Math.hypot(x-200,y-200)*4<150*c.rotation){
      wind.fillStyle=windTint(speed);wind.fillRect(x,y,5,5);
    }
  }
  for(const ctx of [rain,wind]){
    ctx.beginPath();ctx.arc(px,py,10,0,2*Math.PI);
    ctx.strokeStyle='#07141f';ctx.lineWidth=7;ctx.stroke();ctx.strokeStyle='#fff';ctx.lineWidth=3;ctx.stroke();
  }
  const [value,speed]=read(px,py);
  const echo=value>=.065;
  const beam=echo||Math.hypot(px-200,py-200)*4<150*c.rotation;
  document.getElementById('stamp').textContent=daylight(time).clock+' · '+c.form;
  document.getElementById('sample').textContent=(echo?Math.round(value*90-5)+' dBZ':'No echo')+' · '+
    (beam?windKmh(Math.abs(speed))+' km/h '+(speed<0?'toward':'away from')+' radar':'No velocity return');
}
for(const canvas of scans)canvas.onclick=e=>{
  const box=canvas.getBoundingClientRect();
  px=400*(e.clientX-box.left)/box.width;py=400*(e.clientY-box.top)/box.height;replay();
};
slider.oninput=replay;
replay();
