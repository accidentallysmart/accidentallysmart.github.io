// Approximate the same extinction curve as the scene's exponential fog.
// Screen overlays and HUD brightness must never affect the capture score.
export function shotQuality(eye,target,density,daylight,obstructed){
  const dx=target.x-eye.x,dy=target.y-eye.y,dz=target.z-eye.z;
  const range=Math.hypot(dx,dy,dz);
  const light=Math.max(0,Math.min(1,daylight));
  if(light<.11)return {quality:0,hint:'Wait for lightning'};
  const clarity=Math.exp(-((density*range)**2));
  if(clarity<.12)return {quality:0,hint:'Too much haze'};
  // Sample close walls finely, then widen the step over open land.
  for(let d=1;d<range;d+=d<75?1.5:d<350?3:6){
    const u=d/range;
    if(obstructed(eye.x+dx*u,eye.y+dy*u,eye.z+dz*u))return {quality:0,hint:'View obstructed'};
  }
  return {quality:Math.sqrt(clarity*light)};
}
