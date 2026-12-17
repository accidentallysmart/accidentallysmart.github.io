'use strict';
// Browser and score verifier use identical fixed-rate physics. Only steering and
// fire inputs travel over the wire. Drawing never consumes the gameplay RNG.
(function () {
  const HZ=30, LIMIT=HZ*60*15, W=960, H=600, Y=532;
  const kinds=['rapid','shield','slow','spread','repair'];
  const hits=(a,b,r)=>(a.x-b.x)**2+(a.y-b.y)**2<r*r;
  function begin(seed){
    return {seed,tick:0,x:W/2,y:Y,hull:3,maxHull:3,level:1,xp:0,goal:6,guns:1,kills:0,leaks:0,score:0,
      rocks:[],drops:[],bolts:[],effects:{},reload:0,spawn:0,dropAt:HZ*9,immune:0,boss:false,combo:0,streak:0};
  }
  function random(s){
    s.seed=(Math.imul(1664525,s.seed)+1013904223)>>>0;
    return s.seed/4294967296;
  }
  function addDrop(s,x,y){
    const type=kinds[Math.floor(random(s)*kinds.length)];
    s.drops.push({x,y,type});
  }
  function advance(s,command,signal){
    if(s.hull<=0||s.tick>=LIMIT)return;
    s.tick++;
    const fire=command>=1024, target=command%1024;
    s.x+=Math.min(24,Math.max(-24,target-s.x));
    for(const k of Object.keys(s.effects))if(--s.effects[k]<=0)delete s.effects[k];
    if(s.streak>0 && --s.streak===0)s.combo=0;
    if(s.immune>0)s.immune--;
    if(s.tick===s.dropAt){
      addDrop(s,70+random(s)*820,-16);
      s.dropAt+=HZ*(12+Math.floor(random(s)*5));
    }
    if(--s.spawn<=0){
      const boss=s.boss;
      s.boss=false;
      const r=boss?61:17+random(s)*23;
      const hp=boss?10+s.level*3:1+Math.floor(s.level/4)+(r>32&&s.level>1?1:0);
      const x=boss?s.x:Math.min(W-r,Math.max(r,s.tick===1?480:random(s)*W));
      s.rocks.push({x,y:-r,r,hp,total:hp,boss,drift:s.tick===1?0:random(s)*3.2-1.6,
        speed:boss?1.6:3+random(s)*1.8+Math.min(6,.42*s.level+.004*s.tick/HZ),id:s.tick});
      s.spawn=Math.max(7,Math.floor(26*Math.pow(.90,s.level-1)));
    }
    if(--s.reload<=0&&fire){
      const count=s.guns+(s.effects.spread?2:0);
      for(let i=0;i<count;i++){
        const shift=i-(count-1)*.5;
        s.bolts.push({x:s.x+shift*11,y:Y-21,dx:shift*(s.effects.spread?1.7:.98)});
      }
      s.reload=s.effects.rapid?2:Math.max(3,5-Math.floor(s.level/8));
    }
    for(const bolt of s.bolts){bolt.x+=bolt.dx;bolt.y-=22;}
    function damage(){
      if(s.effects.shield||s.immune)return;
      s.hull--;s.immune=43;s.combo=0;
      if(signal)signal('damage',s);
    }
    s.rocks=s.rocks.filter(rock=>{
      const scale=s.effects.slow?.48:1;
      rock.y+=rock.speed*scale;rock.x+=rock.drift*scale;
      if(rock.x<rock.r)rock.drift=Math.abs(rock.drift);
      if(rock.x>W-rock.r)rock.drift=-Math.abs(rock.drift);
      for(const bolt of s.bolts){
        if(bolt.used||!hits(bolt,rock,rock.r+4))continue;
        bolt.used=true;rock.flash=3;
        if(--rock.hp>0)continue;
        s.kills++;s.combo++;s.streak=HZ*3;
        s.score+=(rock.boss?200:10)*Math.min(5,1+Math.floor(s.combo/5));
        if(signal)signal('break',rock);
        if(rock.boss||random(s)<.14)addDrop(s,rock.x,rock.y);
        if(++s.xp>=s.goal){
          s.xp=0;s.level++;s.goal=Math.min(24,6+3*(s.level-1));
          s.guns=Math.min(7,s.level);s.maxHull=Math.min(9,s.maxHull+1);
          s.hull=Math.min(s.maxHull,s.hull+1);
          s.leaks=0;s.boss=s.level%4===0;
          if(s.level>7)s.effects.rapid=HZ*10;
          if(signal)signal('level',s);
        }
        return false;
      }
      if(hits(s,rock,rock.r+16)){damage();return false;}
      if(rock.y>H+rock.r){
        if(rock.boss||++s.leaks>=4){s.leaks=0;damage();}
        return false;
      }
      if(rock.flash)rock.flash--;
      return true;
    });
    s.bolts=s.bolts.filter(b=>!b.used&&b.y>-30);
    s.drops=s.drops.filter(drop=>{
      drop.y+=5;
      if(!hits(drop,s,45))return drop.y<H+20;
      if(drop.type==='repair'){
        if(s.hull===s.maxHull)s.score+=50;
        else if(s.hull>0)s.hull++;
      }else s.effects[drop.type]=HZ*(drop.type==='shield'?8:12);
      if(signal)signal('pickup',drop);
      return false;
    });
  }
  const api={HZ,LIMIT,W,H,Y,begin,advance};
  if(typeof module==='object' && module.exports)module.exports=api;
  else globalThis.AsteroidFlight=api;
})();
