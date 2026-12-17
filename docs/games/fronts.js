// Three moving cells follow a shared simulation clock. No player action can
// restart the weather. These are game parameters, not a real forecast.
const clamp=x=>Math.max(0,Math.min(1,x));
const hash=n=>{const f=Math.sin(n*128.782)*43758.5453;return f-Math.floor(f);};
export const scale=[
  ['○','Rain','#85dbff'],['△','Rotation','#ffe477'],['▽','Funnel','#ffad58'],
  ['▼','Weak','#ff7463'],['▲','Strong','#ff5ba8'],['◆','Violent','#dc9bff']
];
export function forecast(time) {
  return ['A','B','C'].map((name,i)=>{
    const age=time/480+[.5,0,.25][i],cycle=Math.floor(age),u=age-cycle;
    const seed=cycle*37+i*9;
    const strength=i===2?.17+hash(seed)*.8:.76+hash(seed)*.24;
    const life=clamp(Math.sin(Math.PI*u)*1.12);
    const moisture=51+life*(12+strength*10);
    const cape=380+strength*life*3550;
    const shear=18+strength*33+life*13;
    const rotation=clamp((cape/3500*.45+(shear-25)/38*.31+(moisture-52)/21*.24)*1.12);
    // Outlook follows the same ingredients as the moving storm. Don't
    // project a new cell through the end of this one's life cycle.
    const ahead=Math.min(90,480*(1-u));
    const growth=clamp(Math.sin(Math.PI*Math.min(.5,u+ahead/480))*1.12)-life;
    const outlook=rotation+growth*(3550*strength/3500*.45+13/38*.31+(12+strength*10)/21*.24)*1.12;
    const risk=u>=.5?0:Math.round(99*clamp((outlook-.47)*2));
    const contact=clamp((rotation-.66)*16);
    const peak=Math.round(20+43*rotation+contact*(28+clamp((rotation-.7)*3.5)*(11+hash(seed+6)**1.65*121)));
    const rank=contact===1?(peak>=170?5:peak>=115?4:3):rotation>.57?2:rotation>.4?1:0;
    const sign=hash(seed+1)>.5?1:-1;
    const wave=u*6.283+hash(seed+3)*4;
    const x=sign*(u-.5)*3820;
    // Leave the depot at the center safe for joining and recovering.
    const curve=i===1?175:325;
    const lane=i===1?(hash(seed+4)>.5?485:-485):(i-1)*1180+hash(seed+4)*400-200;
    const z=lane+Math.sin(wave)*curve;
    return {name,id:name+cycle,x,z,trackX:x+sign*3820*ahead/480,trackZ:z+curve*(Math.sin(wave+ahead*6.283/480)-Math.sin(wave)),
      cape:Math.round(cape),dew:Math.round(moisture),shear:Math.round(shear),risk,rank,contact,peak,
      pressure:Math.round(1015-rotation*15-contact*peak*.17),rotation,
      form:rank<3?scale[rank][1]:peak>=170?'Wedge':peak>=115?'Cone':'Rope',
      width:.42+.77*rotation,developing:u<.5};
  });
}
