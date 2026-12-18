import * as T from './lib/three.module.min.js';
import {heightAt} from './elevation.js';
import {localWeather,forecast} from './fronts.js';
// Ponding is sampled from recent public county weather, so arriving late
// or approaching an intersection from a different direction gives the same depth.
export function roadKit(scene,towns){
  const sheet=new T.PlaneGeometry(10.6,34).rotateX(-Math.PI/2);
  const wet=new T.MeshPhongMaterial({color:0x578697,transparent:true,opacity:.61,shininess:100,depthWrite:false});
  const pools=[];
  for(let i=-7;i<=7;i++)for(let j=-7;j<=7;j++){
    if((i*7+j*17)%4!==0||!i&&!j)continue;
    const x=i*440,z=j*440+96;
    if(heightAt(x,z)>13||towns.some(t=>Math.hypot(t.x-x,t.z-z)<190))continue;
    const mesh=new T.Mesh(sheet,wet);mesh.visible=false;mesh.position.set(x,heightAt(x,z)+.15,z);
    scene.add(mesh);pools.push({x,z,mesh,depth:0});
  }
  let checked=null;
  function sample(t,p){
    const at=Math.floor(t/6)*6;
    if(checked!==at){
      checked=at;
      const frames=Array.from({length:6},(_,i)=>forecast(at-i*12));
      for(const pool of pools){
        const wet=frames.reduce((a,c)=>a+localWeather(pool,c).rain,0)/frames.length;
        pool.depth=Math.max(0,Math.min(1,(wet-.32)*1.8));
        pool.mesh.visible=pool.depth>.12;
        pool.mesh.scale.set(.58+pool.depth*.37,1,.3+pool.depth*.7);
      }
    }
    p.flood=pools.find(q=>q.depth>.12&&Math.abs(q.x-p.x)<5.3*q.mesh.scale.x&&Math.abs(q.z-p.z)<17*q.mesh.scale.z)?.depth||0;
  }
  const glass=document.getElementById('windscreen'),g=glass.getContext('2d');
  let droplets=[],sweep=0,elapsed=0;
  function wipe(visible,dt,wx,mode){
    glass.hidden=!visible;
    if(!visible)return;
    elapsed+=dt;
    const w=glass.width,h=glass.height;
    const rate=mode==='High'?8:mode==='Low'?3:mode==='Off'?0:wx.rain>.04?2+wx.rain*6:0;
    sweep=rate?sweep+dt*rate:0;
    const angle=-.68+1.32*(.5-.5*Math.cos(sweep));
    for(let n=0;n<Math.floor(dt*wx.rain*480+Math.random())&&droplets.length<670;n++)
      droplets.push({x:Math.random()*w,y:Math.random()*h,r:.7+Math.random()*2.4,born:elapsed});
    g.clearRect(0,0,w,h);
    droplets=droplets.filter(d=>{
      d.y+=dt*d.r*4;
      if(d.y>h||elapsed-d.born>11)return false;
      const dx=d.x-(d.x<w/2?210:630),dy=h-d.y;
      if(rate&&Math.hypot(dx,dy)<398&&Math.abs(Math.atan2(dx,dy)-angle)<.14+dt*rate*.4)return false;
      g.fillStyle='#c4efff61';g.beginPath();g.ellipse(d.x,d.y,d.r,d.r*1.35,0,0,Math.PI*2);g.fill();
      g.fillStyle='#fff9';g.fillRect(d.x-1,d.y-d.r,1.4,1.4);
      return true;
    });
    if(rate)for(const x of [210,630]){
      g.save();g.translate(x,h);g.rotate(angle);g.fillStyle='#11181c';g.fillRect(-2,-220,5,230);g.fillRect(-4,-398,9,276);g.restore();
    }
  }
  return {sample,pools,wipe};
}
