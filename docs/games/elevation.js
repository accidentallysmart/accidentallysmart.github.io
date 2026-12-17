import {towns,creek,creekWidth} from './region.js';

// World metres. The ground mesh, highways, suspension and radar all sample
// this same surface. Keep the height field independent of render quality.
export const STEP=20, EXTENT=3400;
const N=2*EXTENT/STEP+1;
const heights=new Float32Array(N*N);
const ease=n=>n<=0?0:n>=1?1:n*n*(3-2*n);
const pad=towns.map(t=>({...t,r:t.city?340:220,
  // Keep the two towns on the floodplain at creek level.
  y:t.z===880?0:t.z===0?6:18+8*Math.cos(t.x/510)}));

function relief(x,z){
  const river=Math.abs(z-creek(x))-creekWidth(x);
  const foothills=ease((Math.max(Math.abs(x),Math.abs(z))-2440)/930);
  const ridge=x+.38*z+145*Math.sin(z/460);
  const long=11*Math.sin(ridge/352)+8*Math.cos((z-.24*x)/236);
  const rolls=6*Math.cos((x-.65*z)/144)+4*Math.sin((z+.31*x)/108);
  const field=1.8*Math.sin(x/53)*Math.cos(z/66)+1.3*Math.cos((x+z)/52);
  let h=(Math.max(1,25+long+rolls+field)+foothills*(23+8*Math.cos(ridge/77)))*ease((river-42)/530);
  for(const t of pad){
    const dx=Math.max(0,Math.abs(x-t.x)-t.r),dz=Math.max(0,Math.abs(z-t.z)-t.r);
    if(dx>340||dz>340)continue;
    const d=Math.hypot(dx,dz);
    if(!d)return t.y;
    h=t.y+(h-t.y)*ease(d/340);
  }
  return h*ease((river-54)/128);
}
// Keep the road bed level across each highway, blending back into the
// fields beyond the shoulders. Intersections are level in both directions.
function bed(n){
  const d=n-440*Math.round(n/440);
  return n-Math.sign(d)*Math.min(20,Math.abs(d))*(1-ease((Math.abs(d)-30)/130));
}
const coords=Array.from({length:N},(_,i)=>bed(i*STEP-EXTENT));
for(let j=0;j<N;j++)for(let i=0;i<N;i++)heights[j*N+i]=relief(coords[i],coords[j]);

// Limit grades over ridges and near the creek. Treat all three vertices
// across a road bed as one when smoothing so the asphalt stays flush.
function gradePass(start,stride){
  for(let i=1,k=start+stride;i<N;i++,k+=stride){
    const limit=coords[i]===coords[i-1]?0:2.65;
    heights[k]=Math.min(heights[k],heights[k-stride]+limit);
  }
}
for(let i=0;i<N;i++){
  gradePass(i*N,1);gradePass(i*N+N-1,-1);
}
for(let i=0;i<N;i++){
  gradePass(i,N);gradePass(i+N*(N-1),-N);
}

// Interpolate the same diagonal used in the indexed ground tiles.
export function heightAt(x,z){
  const u=Math.max(0,Math.min(N-1,(x+EXTENT)/STEP));
  const v=Math.max(0,Math.min(N-1,(z+EXTENT)/STEP));
  const i=Math.min(N-2,Math.floor(u)),j=Math.min(N-2,Math.floor(v));
  const a=u-i,b=v-j,k=i+j*N;
  return a+b<=1
    ?heights[k]*(1-a-b)+heights[k+1]*a+heights[k+N]*b
    :heights[k+N+1]*(a+b-1)+heights[k+N]*(1-a)+heights[k+1]*(1-b);
}

export function grade(x,z,yaw,span=3){
  const dx=Math.sin(yaw)*span,dz=-Math.cos(yaw)*span;
  return (heightAt(x+dx,z+dz)-heightAt(x-dx,z-dz))/(2*span);
}
