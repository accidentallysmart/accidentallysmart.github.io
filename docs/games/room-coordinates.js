import {MAP_EDGE,MAX_ALTITUDE} from './dynamics.js';

// The original dashboard only relays positions inside a smaller square.
// Translate at the network boundary only. Leave the central towns and
// initial spawn coordinates unchanged. Velocities stay in metres/second.
const same=state=>state;
const native={encode:same,decode:same};
export function roomCoordinates(limit,ceiling=60){
  if(!Number.isFinite(limit)||limit<=0)limit=2140;
  limit=Math.min(limit,MAP_EDGE);
  const vertical=Math.min(1,ceiling/MAX_ALTITUDE);
  if(limit===MAP_EDGE&&vertical===1)return native;
  const inner=Math.min(1600,limit*.8);
  const scale=(limit-inner)/(MAP_EDGE-inner);
  function transform(factor,up){
    const axis=n=>Math.abs(n)<=inner?n:Math.sign(n)*(inner+(Math.abs(n)-inner)*factor);
    const point=q=>({...q,x:axis(q.x),z:axis(q.z)});
    return state=>{
      if(factor===1&&!state.altitude)return state;
      const next=point(state);
      if(state.altitude)next.altitude=state.altitude*up;
      if(state.foot)next.foot=point(state.foot);
      if(state.mark)next.mark=point(state.mark);
      if(state.team?.mark)next.team={...state.team,mark:point(state.team.mark)};
      if(state.route)next.route=state.route.map(point);
      if(state.team?.route)next.team={...next.team,route:state.team.route.map(point)};
      if(state.probe)next.probe=point(state.probe);
      if(state.probes)next.probes=state.probes.map(point);
      return next;
    };
  }
  return {encode:transform(scale,vertical),decode:transform(1/scale,1/vertical)};
}
