import {windKmh} from './units.js';
import {repairCost,stability} from './dynamics.js';
const $=id=>document.getElementById(id);
const contracts=[
  ['Wind watch','seconds',90,600,'Log 90 seconds at 40 km/h or more'],
  ['Find the core','intercepts',1,1150,'Record a new direct crossing'],
  ['Storm portfolio','paidPhotos',5,750,'Earn credits on five pictures'],
  ['Road survey','metres',6000,450,'Drive six kilometres'],
  ['Lightning week','bolts',3,3500,'Photograph three different lightning strikes'],
  ['Intercept week','intercepts',6,6000,'Sample six different tornado cores'],
  ['Instrument week','seconds',600,4200,'Log ten minutes at 40 km/h or more']
];
export function assignments(profile,now){
  const day=Math.floor((now+360)/1440);
  const week=Math.floor((now+3*86400)/604800);
  const jobs=profile.contracts??={};
  return [0,1,2,3,4+(week%3+3)%3].map(i=>{
    const [name,key,goal,award,detail]=contracts[i];
    const period=i<4?day:week;
    const id=i<4?i:4;
    if(jobs[id]?.period!==period)jobs[id]={period};
    const job=jobs[id];
    const value=profile[key]||0;
    const progress=Math.min(goal,Math.floor(value-(job.start??value)));
    return {name,detail,goal,progress,award,job,start:()=>{job.start??=value;},
      claim(){
        if(job.paid||progress<goal||job.start==null)return 0;
        job.paid=true;profile.credits+=award;
        profile.fulfilled=(profile.fulfilled||0)+1;return award;
      }};
  });
}

export function fieldDesk({profile,p,rig,save,clock,tape,notice,rescue,team,driving}){
  const modal=$('field-desk'),body=$('desk-content');
  const opts=profile.controls??={alerts:true,gps:true,beacons:true,lights:'Auto',wipers:'Auto'};
  let page=0,displayedPeriod=-1,last=-1,lastTalk=-100,autoReady=true,opportunity='';
  function text(value,tag='p'){
    const el=document.createElement(tag);el.textContent=value;body.append(el);return el;
  }
  function action(label,fn,pressed,disabled=false){
    const b=text(label,'button');
    if(pressed!=null)b.setAttribute('aria-pressed',pressed);
    b.disabled=disabled;b.onclick=()=>{fn();save();if(modal.open)render();};
    return b;
  }
  function switcher(k,label){action(label+' · '+(opts[k]?'On':'Off'),()=>opts[k]=!opts[k],!!opts[k]);}
  function cycle(k,label,values){
    action(label+' · '+opts[k],()=>opts[k]=values[(values.indexOf(opts[k])+1)%values.length]);
  }
  function render(){
    body.replaceChildren();
    [...$('desk-tabs').children].forEach((b,i)=>b.setAttribute('aria-pressed',i===page));
    const v=rig(),driver=driving();
    if(page===0){
      displayedPeriod=Math.floor(((clock()||Date.now()/1000)+360)/1440);
      text('Field contracts','h3');
      text('Accept before collecting. Claim here when complete. Daily work resets at 06:00 county time. Weekly work resets Monday UTC.');
      for(const row of assignments(profile,clock()||Date.now()/1000)){
        const {name,detail,award,progress,goal,job}=row;
        const group=text('','article'),copy=document.createElement('div'),title=document.createElement('b');
        title.textContent=name+' · $'+award.toLocaleString();copy.append(title,document.createElement('br'),detail);
        const ready=progress>=goal;
        const button=action(job.paid?'Paid':job.start==null?'Accept':ready?'Claim':progress+' / '+goal,()=>{
          const fresh=assignments(profile,clock()||Date.now()/1000).find(r=>r.job===job);
          if(!fresh)return;
          if(job.start==null)return fresh.start();
          const amount=fresh.claim();
          if(amount){tape.pay(amount,'contracts');tape.note('Contract · '+name,clock());}
        },ready&&!job.paid,job.paid||job.start!=null&&!ready);
        group.append(copy,button);
      }
      text('Balance $'+profile.credits.toLocaleString()+' · '+(profile.fulfilled||0)+' completed');
    }else if(page===1){
      text(v.name+' · '+(p.damageEnabled?'Damage on':'Damage off'),'h3');
      text('','div').id='rig-live';
      cycle('lights','Headlights',['Auto','On','Off']);
      switcher('beacons','Warning lights');
      cycle('wipers','Wipers',['Auto','Low','High','Off']);
      if(driver){
        action('Parking brake',()=>p.parking=!p.parking,p.parking,!!p.altitude||p.groundSpeed>1.4||p.onFoot);
        if(v.hydraulics)action('Emergency retract',()=>{p.deploying=false;p.emergency=true;p.hydraulicLock=4;autoReady=false;},false,!p.ram);
      }
      if(!v.tiv&&!v.hydraulics){
        text('Outfit & paint · saved for this vehicle','h3');
        const kit=(profile.fittings??={})[v.name]??={rack:!!v.trail};
        for(const [id,label] of [['rack','Cargo rack'],['stripes','Reflective stripes'],['antenna','Radio antenna']]){
          action(label,()=>kit[id]=!kit[id],!!kit[id]);
        }
        const colors=profile.paint??={};
        for(const [label,col] of [['Factory',v.color],['Ice',0xbee3e9],['Plum',0x903669],['Forest',0x207364],['Cherry',0xba283d],['Slate',0x434b60]]){
          const swatch=action(label,()=>colors[v.name]=col,(colors[v.name]??v.color)===col);
          swatch.style.borderBottom='5px solid #'+col.toString(16).padStart(6,'0');
        }
      }
      text('Hold still to set the parking brake. Throttle releases it. B switches headlights, L toggles warning lights and V cycles wipers.');
    }else if(page===2){
      text('Chase assistance','h3');
      text('Jobs are optional. These switches work for any player. Automatic actions start off.');
      for(const [k,v] of [['alerts','Storm alerts'],['manual','Pause automatic probe logging'],['gps','Pin directions'],['best','Track strongest nearby cell'],['deploy','Auto deploy when parked in high wind'],['voice','Spoken alerts'],['clean','Compact driver display'],['private','Hide me from new teammate replays']]){
        if(k!=='voice'||'speechSynthesis' in window)switcher(k,v);
      }
      text('Probes normally record while deployed. Pausing logs suspends probe earnings. Arm the lightning shutter in Photo after purchasing it. Auto deployment triggers at 105 km/h wind for a stopped interceptor. Moving resets the trigger.');
    }else{
      text('Recovery · $'+profile.credits.toLocaleString(),'h3');
      text('Park and stow equipment first. Recovery costs at most 10% of your balance and is free before your first intercept. A tow keeps your vehicle and upgrades.');
      const locked=!driver||p.altitude>0||p.groundSpeed>1.5||p.ram>0||p.deploying;
      for(const [name,type,price] of [['Right vehicle','flip',50],['Nearest station','tow',400],['Tire service','tires',100],['Hydraulics','hydraulics',600],['Bodywork','armor',1200],['Full service','repair',2500]]){
        const fee=profile.intercepts?repairCost(p,profile.credits,price,type!=='repair'):0;
        const needed=type==='repair'?p.hp<100||Object.values(p.wear).some(x=>x>0):type==='armor'?p.wear.armor>0||p.hp<85:
          type==='hydraulics'?p.wear.hydraulics>0||p.wear.anchors>0:type==='tires'?p.wear.tires>0:true;
        action(name+' · $'+fee,()=>{if(!driving()||p.altitude||p.groundSpeed>1.5||p.ram||p.deploying)return;modal.close();rescue(type,profile.intercepts?repairCost(p,profile.credits,price,type!=='repair'):0);},
          false,locked||!needed||type==='flip'&&Math.abs(p.roll)<.25);
      }
      action('Request teammate tow',()=>team.call('Need a tow'),false,!team.state.on);
      text(locked?'Return to your own parked vehicle to enable services.':'Use Menu for the garage and station selector.');
    }
    refresh();
  }
  function refresh(){
    const out=$('rig-live');if(!out)return;
    const v=rig(),percent=n=>Math.round(n*100)+'%';
    const lowering=v.hydraulics&&!v.dow&&!v.tiv?Math.min(1,p.ram/.66):0;
    const bite=v.name==='TIV 1'?p.ram:Math.max(0,(p.ram-(v.tiv?.60:.66))/(v.tiv?.40:.34));
    const clearance=Math.round(v.clearance*100*(1-.94*lowering));
    const grip=Math.max(0,Math.min(1,p.anchorGrip??1));
    out.textContent='Stability '+stability(p,v)+'% · '+(p.surface||'Road')+' · '+windKmh(p.wind)+' km/h wind\n'+
      'Ground clearance '+clearance+' cm · Travel '+Math.round(v.travel*100)+' cm · '+Math.round(v.mass).toLocaleString()+' kg\n'+
      (v.hydraulics?'Deployment '+percent(p.ram)+' · Pressure '+percent((1-p.wear.hydraulics)*Math.min(1,p.ram*2))+
      ' · Stress '+percent(p.stress)+'\n'+(v.holding?'Anchor stroke '+percent(bite)+' · Grip '+percent(bite*grip)+' · '+(grip<.8?'Poor ground or worn gear':'Good footing')+'\n':'')+(v.gear||'')+'\n':'')+
      'Body '+Math.ceil(p.hp)+'% · '+(Object.entries(p.wear).filter(([,n])=>n>.02).map(([k,n])=>k+' '+percent(1-n)).join(' · ')||'Systems normal');
  }
  [...$('desk-tabs').children].forEach((b,i)=>b.onclick=()=>{page=i;render();});
  $('open-console').onclick=$('radar-console').onclick=()=>{render();modal.showModal();};
  $('desk-close').onclick=()=>modal.close();
  function alert(message,t){
    if(!opts.alerts)return;
    notice(message);
    if(opts.voice&&'speechSynthesis'in window&&t-lastTalk>12&&!speechSynthesis.speaking){
      lastTalk=t;speechSynthesis.speak(new SpeechSynthesisUtterance(message));
    }
  }
  function tick(t,cells){
    if(t-last<.5&&t>=last)return;
    last=t;
    if(modal.open){
      if(!page&&displayedPeriod!==Math.floor((t+360)/1440))render();
      else refresh();
    }
    const nearby=cells.filter(c=>Math.hypot(c.x-p.x,c.z-p.z)<1550);
    const subject=nearby.find(c=>c.rank>=3&&(c.branch?.satellite||c.split>.63||c.phase==='Touchdown'));
    const chance=subject?subject.id+'-'+subject.phase:'';
    if(chance&&opportunity!==chance){
      opportunity=chance;
      alert('Photo opportunity · '+subject.name+' · '+(subject.branch?.satellite?'Satellite tornado':subject.split>.63?'Paired funnels':subject.phase),t);
    }
    if(p.groundSpeed>3||p.wind<45)autoReady=true;
    if(opts.deploy&&autoReady&&!modal.open&&$('weather-map').hidden&&p.wear.hydraulics<.95&&p.wear.battery<.95&&driving()&&rig().hydraulics&&!rig().dow&&!p.onFoot&&!p.altitude&&p.wind>=65&&p.groundSpeed<.5&&!p.ram&&!p.deploying&&p.hp&&p.load>=.4&&!p.hydraulicLock){
      autoReady=false;p.deploying=true;notice('Auto deployment · H to retract');
    }
  }
  return {modal,opts,tick,alert,shortcut(code){
    if(code==='KeyL')opts.beacons=!opts.beacons;
    else if(code==='KeyB')opts.lights=opts.lights==='Off'?'Auto':opts.lights==='Auto'?'On':'Off';
    else if(code==='KeyV')opts.wipers=({Auto:'Low',Low:'High',High:'Off',Off:'Auto'})[opts.wipers];
    else return;
    save();notice('Headlights '+opts.lights+' · Beacons '+(opts.beacons?'on':'off')+' · Wipers '+opts.wipers);
  }};
}
