import {bearing,mapPoint,relativePoint,zoomView} from './guidance.js';
import {MAP_EDGE} from './dynamics.js';

const $=id=>document.getElementById(id);
const centre=(a,b)=>({x:(a.x+b.x)/2,z:(a.z+b.z)/2});
const gap=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z);

export function mapControls(canvas,desk,selectStorm){
  const view={scale:1,x:0,z:0,marks:[]};
  const contacts=new Map();
  let mode='',start,observer,disabled=false;
  const info=$('ruler-info');
  function prompt(message){
    info.hidden=!message;
    info.textContent=message;
  }
  function choose(next){
    mode=next;view.marks=[];
    $('map-route').setAttribute('aria-pressed',mode==='route');
    $('map-pin').setAttribute('aria-pressed',mode==='pin');
    $('map-measure').setAttribute('aria-pressed',mode==='measure');
    prompt(mode==='route'?'Tap up to 8 stops. Tap Route again to finish.':mode==='pin'?('Tap to set a '+(desk.state.on?'team':'private')+' pin.'):
      mode==='measure'?'Tap two points for distance and bearing.':'');
  }
  function magnify(scale,x=view.x,z=view.z){
    view.scale=Math.max(1,Math.min(6,scale));
    view.x=view.scale===1?0:x;view.z=view.scale===1?0:z;
  }
  $('zoom-in').onclick=()=>magnify(view.scale*1.6,view.scale===1?observer.x:view.x,view.scale===1?observer.z:view.z);
  $('zoom-out').onclick=()=>magnify(view.scale/1.6);
  $('map-reset').onclick=()=>magnify(1);
  $('map-me').onclick=()=>magnify(Math.max(3,view.scale),observer.x,observer.z);
  $('map-route').onclick=()=>choose(mode==='route'?'':'route');
  $('map-pin').onclick=()=>choose(mode==='pin'?'':'pin');
  $('map-measure').onclick=()=>choose(mode==='measure'?'':'measure');
  $('clear-pin').onclick=()=>{desk.mark(null);choose('');};
  function tap(point){
    if(mode==='pin'||mode==='route'){
      if(Math.max(Math.abs(point.x),Math.abs(point.z))>MAP_EDGE){
        prompt('Outside the county. Tap inside the map border.');return;
      }
      if(mode==='route'){
        desk.append(point);
        if(desk.state.route.length===8)choose('');
        else prompt('Stop '+desk.state.route.length+' / 8 · Tap Route to finish.');
        return;
      }
      desk.mark(point);choose('');return;
    }
    if(mode==='measure'){
      const marks=view.marks;
      if(marks.length===2)marks.length=0;
      marks.push(point);
      if(marks.length===1){prompt('Tap the destination.');return;}
      const {distance,degrees,direction}=bearing(...marks);
      prompt(Math.round(distance)+' m · '+direction+' '+degrees+'° · Tap to restart');
      return;
    }
    selectStorm(point,view.scale);
  }
  const position=e=>relativePoint(canvas.getBoundingClientRect(),e);
  const inside=a=>Math.max(Math.abs(a.x),Math.abs(a.z))<=.5;
  canvas.onwheel=e=>{
    const a=position(e);
    if(disabled||!inside(a))return;
    e.preventDefault();
    Object.assign(view,zoomView(view,a,a,e.deltaY<0?1.3:1/1.3));
  };
  function begin(moved){
    const [a,b]=contacts.values();
    start=a&&{view:{...view},origin:b?centre(a,b):a,span:b?gap(a,b):0,moved};
  }
  canvas.onpointerdown=e=>{
    if(disabled||e.button!==0||contacts.size>=2)return;
    const point=position(e);
    if(!inside(point))return;
    canvas.setPointerCapture(e.pointerId);
    contacts.set(e.pointerId,point);
    begin(contacts.size===2);
  };
  canvas.onpointermove=e=>{
    if(!contacts.has(e.pointerId))return;
    contacts.set(e.pointerId,position(e));
    const [a,b]=contacts.values();
    if(!start.moved&&gap(a,start.origin)<.016)return;
    start.moved=true;
    const factor=b&&start.span?gap(a,b)/start.span:1;
    Object.assign(view,zoomView(start.view,start.origin,b?centre(a,b):a,factor));
  };
  function release(e){
    if(!contacts.delete(e.pointerId))return;
    const point=position(e);
    if(e.type==='pointerup'&&!start.moved&&inside(point)&&gap(point,start.origin)<.016)
      tap(mapPoint(view,point));
    begin(true); // A finger left after a pinch is never a tap.
  }
  canvas.onpointercancel=canvas.onlostpointercapture=canvas.onpointerup=release;
  function close(){contacts.clear();start=null;choose('');}
  return {view,magnify,close,locate(p){observer=p;},disable(value){disabled=value;if(value)close();}};
}
