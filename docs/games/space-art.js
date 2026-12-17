const TAU=2*Math.PI;
export const perks={
  rapid:['R','Rapid fire','#ffbd68'],shield:['S','Shield','#67faff'],slow:['T','Slow time','#ba94ff'],
  spread:['W','Wide shot','#ff87c6'],repair:['+','Repair','#74ffa8']
};
export function artwork(canvas) {
  const c=canvas.getContext('2d'),W=canvas.width,H=canvas.height;
  const stars=Array.from({length:235},()=>[Math.random()*W,Math.random()*H,.35+Math.random()*1.45]);
  const back=document.createElement('canvas');back.width=W;back.height=H;
  const bg=back.getContext('2d');
  bg.fillStyle='#070d21';bg.fillRect(0,0,W,H);
  function cloud(x,y,r,color){
    const gradient=bg.createRadialGradient(x,y,0,x,y,r);
    gradient.addColorStop(0,color);gradient.addColorStop(1,'transparent');bg.fillStyle=gradient;
    bg.fillRect(x-r,y-r,2*r,2*r);
  }
  cloud(770,140,700,'#5b408b');cloud(240,370,480,'#153767');
  for(let i=0;i<290;i++){
    const x=Math.random()*W;cloud(x,520-x*.53+(Math.random()-.5)*213,Math.random()*105+14,i%3?'#9958c01c':'#3badfc20');
  }
  bg.save();bg.translate(822,108);bg.rotate(-.33);
  bg.strokeStyle='#e8b5ff44';bg.lineWidth=11;bg.beginPath();bg.ellipse(0,0,205,27,0,Math.PI,TAU);bg.stroke();
  const planet=bg.createRadialGradient(-54,-60,8,-5,0,109);
  planet.addColorStop(0,'#cea6ff');planet.addColorStop(.43,'#805abb');planet.addColorStop(.91,'#201f54');planet.addColorStop(1,'#8975de');
  bg.fillStyle=planet;bg.beginPath();bg.arc(0,0,104,0,TAU);bg.fill();
  bg.strokeStyle='#ffdbc368';bg.beginPath();bg.ellipse(0,0,205,27,0,0,Math.PI);bg.stroke();
  bg.lineWidth=2;bg.beginPath();bg.ellipse(0,0,222,31,0,0,TAU);bg.stroke();bg.restore();
  let sparks=[],shake=0;
  function polygon(color,...coords){
    c.beginPath();for(let i=0;i<coords.length;i+=2)c.lineTo(coords[i],coords[i+1]);
    c.fillStyle=color;c.closePath();c.fill();
  }
  function circle(x,y,r,fill,stroke){
    c.beginPath();c.arc(x,y,r,0,TAU);
    if(fill){c.fillStyle=fill;c.fill();}
    if(stroke){c.strokeStyle=stroke;c.lineWidth=2;c.stroke();}
  }
  function burst(item,color,count){
    if(!color){sparks=[];shake=0;return;}
    if(color==='#ff696b')shake=10;
    for(let k=0;k<count;k++){
      const a=Math.random()*TAU,v=30+Math.random()*210;
      sparks.push({x:item.x,y:item.y,dx:Math.cos(a)*v,dy:Math.sin(a)*v,t:.14+Math.random()*.37,color});
    }
  }
  function rock(item,t) {
    c.save();c.translate(item.x,item.y);c.rotate(item.id+t*.42);
    const r=item.r;c.scale(r,r);
    const outline=item.boss?'#ff7368':item.hp>1?'#ffc787':'#d7bdf9';
    const mat=c.createLinearGradient(0,-1,.4,1);
    mat.addColorStop(0,item.flash?'white':item.boss?'#ed876d':'#9984b6');
    mat.addColorStop(1,item.boss?'#57263e':'#34264d');
    c.beginPath();
    for(let j=0;j<13;j++){
      const a=j*TAU/13,b=.9+.14*Math.sin(item.id*j+1);
      c.lineTo(b*Math.cos(a),b*Math.sin(a));
    }
    c.closePath();c.fillStyle=mat;c.fill();c.strokeStyle=outline;c.lineWidth=2/r;c.stroke();
    for(const [x,y,m] of [[-.3,-.36,.25],[-.36,.26,.14],[.3,.15,.32],[.44,-.45,.09]]){
      circle(x,y+.05,m,'#d9aef657');circle(x,y,m,'#21193499');
    }
    c.restore();
    if(item.total>1){
      c.fillStyle='#17142b';c.fillRect(item.x-r*.73,item.y-r-9,r*1.46,5);
      c.fillStyle=outline;c.fillRect(item.x-r*.73,item.y-r-9,r*1.46*item.hp/item.total,5);
    }
  }
  function draw(s,delta,ready){
    const time=s.tick/30;
    c.save();
    c.drawImage(back,0,0);
    if(shake){c.translate((Math.random()-.5)*shake,(Math.random()-.5)*shake);shake=Math.max(0,shake-75*delta);}
    for(const [x,y,r] of stars){
      c.fillStyle=r>1.38?'#d1fbff':'#b8cdf5b0';c.fillRect(x,(y+r*time*16)%H,r,r*1.4);
    }
    if(ready)for(const [x,y,r] of [[124,242,44],[273,118,24],[742,385,32],[873,473,55]])rock({x,y,r,id:x},time);
    for(const item of s.rocks)rock(item,time);
    for(const item of s.drops){
      const [glyph,,color]=perks[item.type];
      c.shadowBlur=19;c.shadowColor=color;circle(item.x,item.y,19,'#14243e',color);
      c.fillStyle=color;c.textAlign='center';c.font='bold 23px monospace';c.fillText(glyph,item.x,item.y+8);c.shadowBlur=0;
    }
    c.fillStyle=s.effects.rapid?'#ffb768':'#59fcff';
    for(const b of s.bolts){
      c.fillRect(b.x-2.5,b.y-13,5,20);c.fillStyle='#fff';c.fillRect(b.x-1,b.y-15,2,17);
      c.fillStyle=s.effects.rapid?'#ffb768':'#59fcff';
    }
    c.save();c.translate(s.x,s.y);
    if(s.immune&&s.immune%6>2)c.globalAlpha=.48;
    if(s.effects.shield||s.immune)circle(0,0,48,'#63fafd21','#72ffff');
    const count=s.guns+(s.effects.spread?2:0);
    for(let i=0;i<count;i++){
      const x=(i-(count-1)/2)*11;
      c.fillStyle='#918bff';c.fillRect(x-4,-19,8,30);
      c.fillStyle='#7fffff';c.fillRect(x-3,-25,6,12);
    }
    const span=32+Math.max(0,count-3)*3;
    polygon('#7463e9',0,-24,-span,21,0,13,span,21);
    for(const k of [-1,1]){
      polygon('#ecedff',k*6,-11,k*span,21,k*13,13);
      polygon('#9173ff',k*22,6,k*span,0,k*span,20);
      polygon('#67ffff',k*4,13,k*12,13,k*8,32+5*Math.sin(42*time));
    }
    polygon('#e2eaff',0,-37,-13,17,13,17);polygon('#312744',0,-23,-6,2,6,2);
    polygon('#4ee6ff',0,-19,-3,-4,4,-4);c.restore();
    for(const p of sparks){
      p.x+=p.dx*delta;p.y+=p.dy*delta;p.t-=delta;
      c.fillStyle=p.color;c.globalAlpha=Math.min(1,Math.max(0,p.t*4));c.fillRect(p.x,p.y,4,4);
    }
    sparks=sparks.filter(p=>p.t>0);c.restore();
  }
  return {draw,burst};
}
