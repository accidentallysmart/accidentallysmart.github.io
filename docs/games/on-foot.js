// Input is relative to the horizontal camera direction. A driver walking
// south doesn't turn the camera, so holding Back can't flip the controls.
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
export const walkRadius=65;

export function besideTruck(x,z,truck,large){
  const dx=x-truck.x,dz=z-truck.z,c=Math.cos(truck.yaw),s=Math.sin(truck.yaw);
  const side=dx*c+dz*s,along=dx*s-dz*c;
  return Math.abs(side)>(large?1.72:1.48)||Math.abs(along)>(large?4.25:3.25);
}

// Draw the camera in before it can pass through a building or the parked
// truck. Lift the view when space is tight, keeping the chaser in frame.
export function walkCamera(foot,angle,free){
  let distance=4.6;
  const dx=-Math.sin(angle),dz=Math.cos(angle);
  for(let i=1;i<=23;i++){
    const r=i*.2;
    if(!free(foot.x+dx*r,foot.z+dz*r)){
      distance=Math.max(.1,r-.34);
      break;
    }
  }
  return {x:foot.x+dx*distance,z:foot.z+dz*distance,extra:Math.max(0,1-distance/3)*1.55};
}

export function walkStep(foot,view,forward,right,locked,dt,allowed){
  const moving=forward!==0||right!==0;
  foot.speed=0;foot.step=0;
  if(locked)foot.yaw=wrap(view);
  if(!moving)return;
  const direction=Math.atan2(right,forward),target=view+direction;
  if(!locked){
    // Plant a foot and turn before taking a step, even on a 180° reversal.
    const turn=wrap(target-foot.yaw),time=Math.abs(turn)/24;
    if(time>=dt){
      foot.yaw=wrap(foot.yaw+Math.sign(turn)*24*dt);
      return;
    }
    dt-=time;foot.yaw=wrap(target);
  }
  const x=foot.x+Math.sin(target)*4*dt,z=foot.z-Math.cos(target)*4*dt;
  if(!allowed(x,z))return;
  foot.x=x;foot.z=z;foot.speed=4;
  if(locked)foot.step=direction;
}

// Twisters poses are built locally for every model, including legacy saves.
// Left and right steps alternate, with a quiet weight shift between strides.
export function poseWalker(limbs,joints,elbows,p,t){
  const stride=Math.min(1,p.speed/3.2),rest=(1-stride)*(p.busy?0:1);
  const breath=Math.sin(t*1.78)*rest,sway=Math.sin(t*.83)*rest;
  const phase=t*11.6,cycle=Math.sin(phase)*stride,across=Math.sin(p.step||0);
  const swing=cycle*Math.cos(p.step||0),sideStep=cycle*across;
  const torso=limbs[0],head=limbs[1];
  torso.position.y=joints[0][1]+.0028*breath;
  torso.position.x=.005*sway;
  torso.rotation.set(.065*stride+.012*breath,-.115*swing,.014*sway-.019*sideStep);
  head.position.y=joints[1][1]+.0035*breath;
  head.position.x=.005*sway;
  head.rotation.set(.013*breath+.07*(p.busy?1:0),.1*Math.sin(t*.64)*rest,.012*sway);
  for(let i=0;i<2;i++){
    const side=i===0?-1:1,arm=limbs[i+2],leg=limbs[i+4];
    arm.position.y=joints[i+2][1]+.003*breath;
    arm.rotation.order='ZXY';
    arm.rotation.set(side*.44*swing+.023*sway-(p.busy?.86:0),0,
      side*(.068+.01*breath+.065*stride)-side*.086*sideStep);
    const elbow=elbows[i];
    elbow.rotation.x=-.105-.02*breath-.37*stride-.12*side*swing-(p.busy?.52:0);
    leg.position.y=joints[i+4][1]+.034*stride*Math.max(0,side*Math.cos(phase));
    leg.rotation.set(-side*.54*swing,side*.064,side*.027+side*.37*sideStep);
  }
}
