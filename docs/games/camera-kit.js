import * as T from './lib/three.module.min.js';
import {shotQuality} from './sightline.js';
const $=id=>document.getElementById(id);
export function cameraKit(screen,camera,field,publish,obstructed){
  let armed=false,boost=false,latest,rec,until=0;
  let ev=0,focus=0,burst=false,remaining=0,nextAt=0,roof=false;
  const filter=()=> 'brightness('+((boost?1.8:1)*2**ev)+')';
  const toggle=(id,value)=>$(id).setAttribute('aria-pressed',value);
  $('exposure-mode').onclick=()=>{
    ev=ev===0?1:ev===1?-1:0;screen.style.filter=filter();
    $('exposure-mode').textContent='EV '+(ev===1?'+1':ev);
  };
  $('focus-mode').onclick=()=>{
    focus=(focus+1)%3;$('focus-mode').textContent=['Auto focus','Near focus','Far focus'][focus];
  };
  $('burst-mode').onclick=()=>toggle('burst-mode',burst=!burst);
  $('roof-mode').onclick=()=>toggle('roof-mode',roof=!roof);
  function valueFor({value,key,at}){
    const prior=seen.get(key);
    if(!prior||at-prior.at>=24)return value;
    return Math.round(value*Math.max(.015,1/(1+prior.n*2.4))*(.3+.7*(at-prior.at)/24));
  }
  const seen=new Map(),thumb=document.createElement('canvas'),pt=new T.Vector3();
  const label=$('exposure');
  function download(blob,ext){
    if(!blob)return;
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);
    a.download='Twisters-'+Date.now()+'.'+ext;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }
  function zoom(n){
    camera.zoom=n;camera.updateProjectionMatrix();
    $('photo-zoom').textContent='Zoom '+n+'×';
  }
  function exposure(on){
    boost=on;screen.style.filter=filter();
    $('night-lens').setAttribute('aria-pressed',on);
  }
  function aim(v){
    pt.copy(v).project(camera);
    return Math.abs(pt.z)<1&&Math.max(Math.abs(pt.x),Math.abs(pt.y))<1?1-Math.hypot(pt.x,pt.y)*.48:0;
  }
  function snap(continuing=false){
    if(!latest||latest.captured)return;
    latest.captured=true;
    const {subject,at,key}=latest,award=valueFor(latest);
    if(key){
      const prev=seen.get(key);
      seen.set(key,{at,n:prev&&at-prev.at<24?prev.n+1:1});
      if(seen.size>120)seen.delete(seen.keys().next().value);
    }
    if(!continuing&&burst){remaining=2;nextAt=at+.18;}
    thumb.width=512;thumb.height=Math.min(800,Math.round(screen.height*512/screen.width));
    const ctx=thumb.getContext('2d');
    ctx.filter=filter();
    ctx.drawImage(screen,0,0,thumb.width,thumb.height);
    publish(subject,award,thumb.toDataURL('image/jpeg',.73),at);
    label.textContent=subject+' · +$'+award+(remaining?' · Burst':' · Captured');
    until=performance.now()+2100;
  }
  function frame(s,cells,p,density){
    const light=(1-s.night+(boost?.28:0)+s.flash*3)*2**ev;
    const framingLight=1/(1+Math.max(0,light-1.1)*.31);
    let hint='Drag to frame';
    function visible(point,illumination=light){
      const framing=aim(point);
      if(!framing)return 0;
      const shot=shotQuality(camera.position,point,density,illumination,obstructed);
      if(shot.hint)hint=shot.hint;
      return framing*shot.quality;
    }
    const at=s.time;
    const hits=[];
    let best={subject:'Landscape',at,value:0};
    function pick(subject,key,base,framing){
      if(!framing)return;
      const steady=roof||field.owned(8)&&Math.abs(p.speed)<.5;
      const value=Math.round(base*framing*framingLight*(steady?1.14:1)*(.68+.32*Math.min(1,1/(Math.abs(p.speed)*.1||1)))*(1+s.night*(boost?.55:.18)));
      if(value>best.value)best={subject,key,at,value};
    }
    for(const c of cells){
      const d=Math.hypot(c.x-p.x,c.z-p.z);
      if(d>2700||(!c.rank&&c.outflow<38))continue;
      const framing=visible({x:c.x,y:Math.max(c.base+25,115),z:c.z});
      if(!framing)continue;
      const sharp=focus===0?.94:((focus===1)===(d<550)?1:.54);
      const quality=framing*sharp*Math.min(1,780*camera.zoom/Math.max(d,10));
      const [label,base]=c.rank>=3?
        c.vortices.length>1?['Multi-vortex tornado',3450]:c.phase==='Touchdown'?['Tornado touchdown',1830]:[c.form+' tornado',730+c.peak*3]:
        c.rank===2?['Funnel cloud',900]:c.rank===1?['Rotating wall cloud',680]:['Shelf cloud',270];
      if(c.rank>=3)hits.push({q:quality,id:c.id});
      pick(label,c.id+'/'+label,base,quality);
    }
    if(s.local.hail>0)pick(s.local.hail>=25?'Large hail':'Hail','hail',Math.min(470,100+s.local.hail*6),1);
    if(s.local.rain>.45)pick('Heavy rain','rain',55,1);
    const lightning=s.strike&&visible(s.strike,1);
    if(lightning)pick('Lightning','flash'+Math.floor(at/8),640,lightning);
    hits.sort((a,b)=>b.q-a.q);
    if(hits.length>1)pick('Simultaneous tornadoes',hits.slice(0,2).map(h=>h.id).sort().join('/'),8900,Math.sqrt(hits[0].q*hits[1].q));
    if(hits.length&&lightning)pick('Lightning behind tornado',hits[0].id+'/bolt',6400,Math.sqrt(hits[0].q*lightning));
    latest=best;
    if(performance.now()>=until){
      label.textContent=best.subject+' · '+(best.value?'Est. $'+valueFor(best):hint);
    }
    if(remaining&&at>=nextAt){remaining--;nextAt=at+.18;snap(true);}
    else if(armed&&lightning){setArmed(false);snap();}
  }
  function setArmed(v){armed=v;$('trigger').textContent=v?'Waiting for strike…':'Arm shutter';$('trigger').setAttribute('aria-pressed',v);}
  $('trigger').onclick=()=>setArmed(!armed);
  $('photo-zoom').onclick=()=>zoom(camera.zoom===1?2:camera.zoom===2&&field.owned(5)?6:1);
  $('night-lens').onclick=()=>exposure(!boost);
  $('movie').onclick=()=>{
    if(rec){if(rec.state==='recording')rec.stop();return;}
    let stream;
    try{
      stream=screen.captureStream(24);
      const chunks=[];
      const active=rec=new MediaRecorder(stream,{videoBitsPerSecond:2800000});
      active.ondataavailable=e=>chunks.push(e.data);
      active.onstop=()=>{
        stream.getTracks().forEach(t=>t.stop());
        if(chunks.length)download(new Blob(chunks,{type:active.mimeType}),active.mimeType.includes('mp4')?'mp4':'webm');
        rec=null;$('movie').textContent='Record clip';
      };
      active.start();$('movie').textContent='Stop & save';
      setTimeout(()=>{if(active.state==='recording')active.stop();},30000);
    }catch{stream?.getTracks().forEach(t=>t.stop());rec=null;$('movie').hidden=true;}
  };
  function savePhoto(){
    if(!boost&&!ev)return screen.toBlob(blob=>download(blob,'png'));
    const copy=document.createElement('canvas');copy.width=screen.width;copy.height=screen.height;
    const ctx=copy.getContext('2d');
    ctx.filter=filter();ctx.drawImage(screen,0,0);
    copy.toBlob(blob=>download(blob,'png'));
  }
  return {snap,frame,download:savePhoto,
    get roof(){return roof;},
    start(walking){
      $('roof-mode').hidden=walking||!field.owned(10);
      $('burst-mode').hidden=!field.owned(9);
      roof=burst=false;remaining=0;
      toggle('burst-mode',false);toggle('roof-mode',false);screen.style.filter=filter();
      latest=null;until=0;$('trigger').hidden=!field.owned(7);$('night-lens').hidden=!field.owned(6);
      $('movie').hidden=!screen.captureStream||!window.MediaRecorder;
    },
    end(){
      if(rec?.state==='recording')rec.stop();
      latest=null;remaining=0;roof=false;zoom(1);exposure(false);setArmed(false);screen.style.filter='';
    }
  };
}
