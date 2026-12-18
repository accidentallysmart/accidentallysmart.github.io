// All positions are in county metres. North points along negative Z.
import {compass} from './outlook.js';

export function bearing(from,to){
  const dx=to.x-from.x,dz=to.z-from.z,distance=Math.hypot(dx,dz);
  const angle=Math.atan2(dx,-dz);
  return {distance,angle,direction:compass(dx,dz),degrees:(Math.round(angle*180/Math.PI)+360)%360};
}

export const metres=n=>n<1000?Math.round(n)+' m':(n/1000).toFixed(2)+' km';

export function guidance(origin,pin){
  const b=bearing(origin,pin);
  if(b.distance<12)return '◆ At pin';
  const diff=b.angle-origin.yaw;
  const turn=Math.atan2(Math.sin(diff),Math.cos(diff));
  const hint=Math.abs(turn)<.23?'Ahead':Math.abs(turn)>2.76?'Behind':turn<0?'Left':'Right';
  return '◆ '+hint+' · '+b.direction+' '+metres(b.distance);
}

// Project onto each *visible* segment. Never extend beyond the last forecast
// dot or use a future simulation state to reveal touchdowns or storm cycles.
export function closestPass(path,point){
  let best=null;
  for(let i=0;i<path.length;i++){
    const a=path[i],b=path[i+1]||a;
    const dx=b.x-a.x,dz=b.z-a.z;
    const u=Math.max(0,Math.min(1,((point.x-a.x)*dx+(point.z-a.z)*dz)/(dx*dx+dz*dz||1)));
    const x=a.x+u*dx,z=a.z+u*dz,t=a.t+u*(b.t-a.t);
    const distance=Math.hypot(point.x-x,point.z-z);
    if(!best||distance<best.distance)best={x,z,t,distance};
  }
  if(!best)return null;
  best.when=best.t<.5?'now':'in ~'+Math.round(best.t)+' s';
  return best;
}

// Coordinates relative to the square radar image, even when the canvas is
// letterboxed. Pinching can translate and zoom at the same time.
export function relativePoint(rect,point){
  const size=Math.min(rect.width,rect.height);
  return {x:(point.clientX-rect.left-rect.width/2)/size,z:(point.clientY-rect.top-rect.height/2)/size};
}
export function mapPoint(view,point){
  return {x:view.x+point.x*7400/view.scale,z:view.z+point.z*7400/view.scale};
}
export function zoomView(origin,anchor,now,factor){
  const fixed=mapPoint(origin,anchor),scale=Math.max(1,Math.min(6,origin.scale*factor));
  const offset=mapPoint({x:0,z:0,scale},now);
  const axis=d=>scale===1?0:Math.max(-3400,Math.min(3400,d));
  return {x:axis(fixed.x-offset.x),z:axis(fixed.z-offset.z),scale};
}
