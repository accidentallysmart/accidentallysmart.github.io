import * as T from './lib/three.module.min.js';
const $=id=>document.getElementById(id);
export function cameraKit(screen,camera,field,publish){
  let armed=false,boost=false,latest,rec,until=0;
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
    boost=on;screen.style.filter=on?'brightness(1.8)':'';
    $('night-lens').setAttribute('aria-pressed',on);
  }
  function aim(v){
    pt.copy(v).project(camera);
    return Math.abs(pt.z)<1&&Math.max(Math.abs(pt.x),Math.abs(pt.y))<1?1-Math.hypot(pt.x,pt.y)*.48:0;
  }
  function snap(){
    if(!latest)return;
    const {subject,at,key,value}=latest;
    const repeated=key&&at-(seen.get(key)??-Infinity)<18;
    const award=repeated?0:value;
    if(award)seen.set(key,at);
    thumb.width=512;thumb.height=Math.min(800,Math.round(screen.height*512/screen.width));
    const ctx=thumb.getContext('2d');
    ctx.filter=boost?'brightness(1.8)':'none';
    ctx.drawImage(screen,0,0,thumb.width,thumb.height);
    publish(subject,award,thumb.toDataURL('image/jpeg',.73),at);
    label.textContent=subject+' · '+(repeated?'Already captured':'+$'+award)+' · Saved to replay';
    until=performance.now()+2100;
  }
  function frame(s,cells,p){
    const at=s.time;
    let best={subject:'Landscape',at,value:0};
    function pick(subject,key,base,framing){
      if(!framing)return;
      const steady=field.owned(8)&&(p.onFoot||Math.abs(p.speed)<.5);
      const value=Math.round(base*framing*(steady?1.23:1)*(.68+.32*Math.min(1,1/(Math.abs(p.speed)*.1||1)))*(1+s.night*(boost?.55:.18)));
      if(value>best.value)best={subject,key,at,value};
    }
    for(const c of cells){
      const d=Math.hypot(c.x-p.x,c.z-p.z);
      if(d>2300||c.rank<1)continue;
      const framing=aim({x:c.x,y:115,z:c.z});
      const size=Math.min(1,460*camera.zoom/Math.max(d,10));
      const td=c.rank>=3;
      pick(td?c.form+' tornado':c.rank===2?'Funnel cloud':'Wall cloud',c.id+'/'+c.rank,
        (td?190+c.peak:85)*size*(1+Math.max(0,1-d/600)),framing);
    }
    if(s.local.hail>0)pick('Hail','hail',115+s.local.hail*4,1);
    if(s.local.rain>.45)pick('Heavy rain','rain',55,1);
    const lightning=s.strike&&aim(s.strike);
    if(lightning)pick('Lightning','flash',835,lightning);
    latest=best;
    if(performance.now()>=until)label.textContent=best.subject+' · '+(best.value?'Aim near center':'Drag to frame');
    if(armed&&lightning){setArmed(false);snap();}
  }
  function setArmed(v){armed=v;$('trigger').textContent=v?'Waiting for strike…':'Arm shutter';$('trigger').setAttribute('aria-pressed',v);}
  $('trigger').onclick=()=>setArmed(!armed);
  $('photo-zoom').onclick=()=>zoom(camera.zoom===1?2:camera.zoom===2&&field.owned(5)?6:1);
  $('night-lens').onclick=()=>exposure(!boost);
  $('movie').onclick=()=>{
    if(rec)return rec.stop();
    try{
      const stream=screen.captureStream(24),chunks=[];
      const active=rec=new MediaRecorder(stream,{videoBitsPerSecond:2800000});
      active.ondataavailable=e=>chunks.push(e.data);
      active.onstop=()=>{
        stream.getTracks().forEach(t=>t.stop());
        if(chunks.length)download(new Blob(chunks,{type:active.mimeType}),active.mimeType.includes('mp4')?'mp4':'webm');
        rec=null;$('movie').textContent='Record clip';
      };
      active.start();$('movie').textContent='Stop & save';
      setTimeout(()=>{if(active.state==='recording')active.stop();},30000);
    }catch{rec=null;$('movie').hidden=true;}
  };
  return {snap,frame,download:()=>screen.toBlob(blob=>download(blob,'png')),
    start(){
      latest=null;until=0;$('trigger').hidden=!field.owned(7);$('night-lens').hidden=!field.owned(6);
      $('movie').hidden=!screen.captureStream||!window.MediaRecorder;
    },
    end(){
      if(rec?.state==='recording')rec.stop();
      latest=null;zoom(1);exposure(false);setArmed(false);
    }
  };
}
