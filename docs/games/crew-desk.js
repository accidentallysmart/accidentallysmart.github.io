import {compass} from './outlook.js';
const $=id=>document.getElementById(id);
const names=['Driver','Radar','Probes','Camera'];
const calls=['Turn left','Turn right','Stop here','Deploy probes','Retreat','Path changed','Need a tow','Tow offered'];
const fresh=()=>({on:false,open:false,share:false,jobs:0,ride:null,mark:null,earned:0});
export function crewDesk(room,player,notice,credit,onSeatChange=()=>{}){
  let state=fresh(),marking=false,previous='',paid=0,lastCall=0;
  let sequence=0;
  function request(kind,other,offer){
    state.action={kind,key:other?.key,offer:offer?.id,id:Date.now()+'-'+(++sequence)};
    $('crew-tip').textContent=kind==='offer'?'Waiting for '+other.name+' · 20 s':'Updating seats…';
  }
  // Apply a server-approved transfer even if the player is on radar or
  // parked in a menu. A stale packet cannot move the original driver back.
  function seats(msg){
    if(msg.ack&&msg.ack===state.action?.id)delete state.action;
    if(!msg.revision||msg.revision===state.rev)return;
    const self=room.players.find(p=>p.slot===room.slot);
    if(!self)return;
    const lead=room.players.find(p=>p.slot===self.ride);
    state.rev=msg.revision;state.on=true;state.open=!!self.open;state.relief=false;
    state.ride=lead?.slot??null;state.driverKey=lead?.key??null;
    state.loan=msg.borrowed?self.truck:null;delete state.action;
    for(const key of ['x','z','yaw','speed','vx','vz','altitude','rise','pitch','roll','ram','wind','vortex','ejected']){
      if(self[key]!=null)player[key]=self[key];
    }
    player.groundSpeed=Math.hypot(player.vx,player.vz);
    player.deploying=!lead&&player.ram>.05;
    player.rack=0;player.slip=0;
    previous='';
    const text=lead?'Riding with '+lead.name:'You have the wheel';
    $('crew-tip').textContent=text;notice(text);
    onSeatChange();
  }
  function stowed(){
    if(player.altitude||player.groundSpeed>1||player.ram||player.deploying){
      $('crew-tip').textContent='Park and stow equipment before returning the truck.';return false;
    }
    return true;
  }
  function driver(){
    return room.players.find(p=>p.slot===state.ride&&p.key===state.driverKey&&p.team&&p.open&&p.ride==null);
  }
  function detach(){
    player.ram=0;
    state.ride=null;state.driverKey=null;state.relief=false;player.deploying=false;
    if(!player.altitude){
      player.speed=player.groundSpeed=player.vx=player.vz=0;
      const behind=6+room.slot*3;
      const x=player.x-Math.sin(player.yaw)*behind,z=player.z+Math.cos(player.yaw)*behind;
      if(Math.max(Math.abs(x),Math.abs(z))<3380){player.x=x;player.z=z;}
    }
    notice('Driving your own truck');
  }
  function action(el,name,run,active=false){
    const b=document.createElement('button');b.textContent=name;
    b.setAttribute('aria-pressed',active);el.append(b);b.onclick=()=>{run();previous='';paint();};
    return b;
  }
  function paint(){
    const people=room.players;
    const signature=JSON.stringify(people.map(p=>[p.name,p.team,p.open,p.ride,p.jobs,p.share,p.key,p.offer?.id,p.relief]));
    if(previous===signature)return;previous=signature;
    const panel=$('crew-controls');panel.replaceChildren();
    action(panel,state.on?'Leave team':'Join county team',()=>{
      if(state.loan!=null&&!stowed())return;
      if(state.ride!=null)detach();
      state={...fresh(),rev:state.rev,earned:state.earned,on:!state.on};marking=false;
    },state.on);
    if(!state.on)return;
    const group=document.createElement('p');group.textContent='Pick any jobs or none. Tags tell others what you plan to do. Every tool stays available.';panel.append(group);
    names.forEach((job,i)=>action(panel,job,()=>state.jobs^=1<<i,!!(state.jobs&(1<<i))));
    for(const p of people){
      const self=p.slot===room.slot;
      if(!self&&!p.team)continue;
      const line=document.createElement('p'),jobs=self?state.jobs:p.jobs;
      line.textContent=(self?'You':p.name)+' · '+(names.filter((n,i)=>jobs&(1<<i)).join(' + ')||'Unassigned')+(p.share?' · Sharing':'');panel.append(line);
      if(!self&&p.ride===room.slot&&state.open){
        const sent=people.find(q=>q.slot===room.slot)?.offer?.key===p.key;
        action(panel,sent?'Cancel offer':'Offer wheel to '+p.name,()=>{
          if(player.altitude||player.onFoot){$('crew-tip').textContent='Return to the cab on the ground first.';return;}
          request(sent?'cancel':'offer',p);
        },sent);
      }
      if(driver()===p&&p.offer?.key===people.find(q=>q.slot===room.slot)?.key){
        action(panel,'Take the wheel',()=>request('accept',p,p.offer),true);
        action(panel,'Decline',()=>request('decline',p,p.offer));
      }
      if(!self&&p.open&&p.ride==null&&state.ride==null&&state.loan==null){
        action(panel,'Ride with '+p.name,()=>{
          if(player.altitude||player.groundSpeed>1||p.altitude||Math.abs(p.speed)>1||player.deploying||p.foot||player.onFoot){
            $('crew-tip').textContent='Both trucks must stop. Return to the cab and stow equipment first.';return;
          }
          state.ride=p.slot;state.driverKey=p.key;state.open=false;
        });
      }
    }
    if(state.ride==null)action(panel,state.loan!=null?'Return borrowed truck':state.open?'Close seats':'Offer seats',()=>{
      if(state.loan!=null&&!stowed())return;
      state.loan=null;state.open=!state.open;
    },state.open);
    else action(panel,'Return to my truck',()=>{if(!player.altitude&&player.groundSpeed<2)detach();else $('crew-tip').textContent='Wait until the driver parks.';});
    if(state.ride!=null)action(panel,state.relief?'Backup driver on':'Take over if driver leaves',()=>state.relief=!state.relief,state.relief);
    action(panel,'Share earnings',()=>state.share=!state.share,state.share);
    const help=document.createElement('p');help.textContent='When sharing, keep 20% and split 80% with players sharing who contributed in the last minute.';panel.append(help);
    action(panel,marking?'Tap the map…':'Place waypoint',()=>marking=!marking,marking);
    if(state.mark)action(panel,'Clear waypoint',()=>state.mark=null);
    for(const text of calls)action(panel,text,()=>{state.call={text,seq:Date.now()};$('crew-tip').textContent='Sent · '+text;});
  }
  function settle(){
    if(room.balance!==paid){credit(room.balance-paid);paid=room.balance;}
  }
  function tick(){
    const mate=driver();
    if(!mate&&state.ride!=null)detach();
    settle();
    if(!$('weather-map').hidden)paint();
    const partners=state.on?room.players.filter(p=>p.team&&p.slot!==room.slot):[];
    const call=partners.filter(p=>p.call).sort((a,b)=>b.call.time-a.call.time)[0];
    if(call&&call.call.time>lastCall){
      lastCall=call.call.time;notice(call.name+' · '+call.call.text);
      $('crew-tip').textContent=call.name+' · '+call.call.text;
    }
    const pin=state.mark||partners.find(p=>p.mark)?.mark;
    const parts=[];
    if(mate)parts.push(mate.offer?.slot===room.slot?'Wheel offered · Open radar':'Riding with '+mate.name);
    if(state.loan!=null)parts.push('Driving team truck');
    if(pin){
      const x=pin.x-player.x,z=pin.z-player.z;
      parts.push('◆ '+compass(x,z)+' '+Math.round(Math.hypot(x,z))+' m');
    }
    $('nav-line').textContent=parts.join(' · ');
  }
  function follow(dt){
    const p=driver();
    if(!p)return false;
    const k=Math.hypot(p.x-player.x,p.z-player.z)>65?1:1-Math.exp(-dt*21);
    for(const n of ['x','z','altitude','vx','vz','rise','ram','wind'])player[n]+=((p[n]||0)-player[n])*k;
    for(const n of ['yaw','pitch','roll']){
      const a=(p[n]||0)-player[n];player[n]+=Math.atan2(Math.sin(a),Math.cos(a))*k;
      player[n]=Math.atan2(Math.sin(player[n]),Math.cos(player[n]));
    }
    player.speed=p.speed;player.groundSpeed=Math.hypot(player.vx,player.vz);
    return true;
  }
  return {driver,tick,follow,settle,seats,get state(){return state;},get pin(){return state.mark;},
    mark(x,z){
      if(!marking)return false;
      if(Math.max(Math.abs(x),Math.abs(z))<=3390){state.mark={x,z};marking=false;previous='';}
      return true;
    },
    reset(){state=fresh();previous='';paid=lastCall=0;marking=false;$('nav-line').textContent='';$('crew-tip').textContent='';}
  };
}
