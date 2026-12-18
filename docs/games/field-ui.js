import {windKmh,kilometres,celsius} from './units.js';
import {plainWeather} from './fronts.js';
const $=id=>document.getElementById(id);

export function fieldPanel(field,towns){
  let nextReading=0;
  const log=$('chase-log'),station=$('station');
  station.add(new Option('Joplin · Main Street',''));
  towns.forEach((town,i)=>station.add(new Option(town.name+' · Station',String(i))));
  function show(){
    const stats=$('chase-profile'),p=field.profile;
    stats.replaceChildren();
    for(const [key,value] of [['Intercepts',p.intercepts],['Probe record',windKmh(p.record)+' km/h'],['Truck gust',windKmh(p.gust)+' km/h'],
      ['Distance',kilometres(p.metres)+' km'],['Largest hail',p.hail+' mm'],['Peak balance','$'+p.wealth.toLocaleString()]]){
      const label=document.createElement('div'),b=document.createElement('b');
      b.textContent=value;label.append(key,b);stats.append(label);
    }
    const root=$('records');
    root.replaceChildren();
    if(!field.journal.length)root.textContent='No intercepts yet. Get a probe or truck near a confirmed tornado, or track one with the leveled DOW.';
    for(const e of field.journal){
      const row=document.createElement('article');
      const title=document.createElement('strong');
      title.textContent=e.cell+' · Est. EF'+e.ef+' · '+(e.multi?'Multi-vortex':e.form)+' · '+e.width+' m';
      const readings=document.createElement('p');
      const lines=[new Date(e.start*1000).toLocaleString()+' · '+e.sources.join(' + ')];
      if(e.peak){
        lines.push('Peak '+windKmh(e.peak)+' km/h'+(e.peakTime?' at '+e.peakTime+' county time · '+e.weather:''));
        lines.push('Low '+e.pressure+' hPa · Max '+e.rh+'% RH · Closest '+e.closest+' m');
      }
      if(e.lifecycle)lines.push('Lifecycle observed · Touchdown through rope-out');
      if(e.radial)lines.push('DOW radial peak '+windKmh(e.radial)+' km/h');
      lines.push('Inflow '+windKmh(e.inflow)+' km/h · Outflow '+windKmh(e.outflow)+' km/h');
      readings.textContent=lines.join('\n');row.append(title,readings);root.append(row);
    }
    $('log-download').disabled=!field.journal.length;
    log.showModal();log.scrollTop=0;
  }
  $('open-log').onclick=$('menu-log').onclick=show;
  $('log-close').onclick=()=>log.close();
  $('log-download').onclick=()=>{
    const link=document.createElement('a');
    link.download='Twisters-chase-log.csv';
    link.href=URL.createObjectURL(new Blob([field.exportLog()],{type:'text/csv'}));
    link.click();setTimeout(()=>URL.revokeObjectURL(link.href),2000);
  };
  return {
    menu(mode,locked){
      $('transfer').hidden=mode!=='pause';
      $('transfer').disabled=locked;
    },
    spawn(slot){
      const town=towns[Number.parseInt(station.value,10)];
      if(!town)
        return {x:slot%2?-2.5:2.5,z:-18+9*Math.floor(slot/2),yaw:0};
      return {x:town.x+52+(slot%2?3:-3),z:town.z-133+10*Math.floor(slot/2),yaw:Math.PI};
    },
    selected(){return station.value!=='';},
    weather(storm,player){
      const now=performance.now();
      if(now<nextReading)return;
      nextReading=now+500;
      const wx=storm.local;
      $('county-time').textContent=storm.day.clock;
      const details=$('reading-mode').getAttribute('aria-pressed')==='true';
      $('sky-data').textContent=player.altitude>.15?(player.rise>0?'↑ ':'↓ ')+Math.abs(player.rise).toFixed(1)+' m/s · Peak '+Math.round(player.maxHeight)+' m':
        celsius(wx.temp)+' °C · '+(details?wx.pressure+' hPa · '+wx.sky:plainWeather(wx.sky));
      $('humidity').value=wx.humidity;
      $('rh-value').textContent=wx.humidity+(details?'% RH':'% humid');
    },
    open(){return log.open;},
    close(){if(log.open)log.close();}
  };
}
