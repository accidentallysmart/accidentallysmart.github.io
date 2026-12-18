import {guidance} from './guidance.js';
const $=id=>document.getElementById(id);
const names=['Driver','Radar','Probes','Camera'];
const calls=['Turn left','Turn right','Stop here','Deploy probes','Retreat','Path changed','Need a tow','Tow offered','Continue straight','Need driver','Need radar','Need probes','Need camera'];
const fresh=()=>({on:false,open:false,share:false,jobs:0,ride:null,mark:null,route:[],earned:0,private:false});
export function crewDesk(room,player,notice,credit,onSeatChange=()=>{}){
  let state=fresh(),previous='',paid=0,lastCall=0;
  let sequence=0,party,invite,ignored,gps=true,leg=0,routeKey='';
  function call(text){
    if(!state.on||!calls.includes(text))return;
    state.call={text,seq:Date.now()};$('crew-tip').textContent='Sent · '+text;
  }
  function command(type,other,name){
    if((type==='create'||type==='accept')&&(state.ride!=null||state.loan!=null||state.open)){
      $('crew-tip').textContent='Close seats and return to your own truck first.';return;
    }
    if(type==='accept'||type==='create'){
      state.share=false;state.mark=null;state.route=[];delete state.call;
    }
    state.on=true;
    state.partyAction={type,name,key:other?.key,id:Date.now()+'-'+(++sequence)};
    $('crew-tip').textContent='Updating team…';
  }
  function request(kind,other,offer){
    state.action={kind,key:other?.key,offer:offer?.id,id:Date.now()+'-'+(++sequence)};
    $('crew-tip').textContent=kind==='offer'?'Waiting for '+other.name+' · 20 s':'Updating seats…';
  }
  // Apply a server-approved transfer even if the player is on radar or
  // parked in a menu. A stale packet cannot move the original driver back.
  function seats(msg){
    if(msg.partyAck&&msg.partyAck===state.partyAction?.id){
      const op=state.partyAction.type;delete state.partyAction;
      $('crew-tip').textContent=op==='invite'?'Invite sent · 45 seconds':op==='decline'?'Invite dismissed':msg.party?'Chasing with '+msg.party.name:'Invite unavailable. You’re on the county team.';
    }
    party=msg.party;
    if(!msg.invite)ignored=null;
    if(msg.invite?.key===ignored&&ignored)msg={...msg,invite:null};
    if(msg.invite?.key&&msg.invite.key!==invite?.key)notice(msg.invite.from+' invited you to '+msg.invite.name+' · Radar → Chase team');
    invite=msg.invite;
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
    const signature=JSON.stringify([party,invite,state.on,state.partyAction?.id])+JSON.stringify(people.map(p=>[p.name,p.team,p.open,p.ride,p.jobs,p.share,p.key,p.offer?.id,p.relief]));
    if(previous===signature)return;previous=signature;
    const panel=$('crew-controls');panel.replaceChildren();
    if(people.length===1&&!people[0].key){
      const info=document.createElement('p');info.textContent='Solo practice · All tools available. Join the live county to invite players.';panel.append(info);return;
    }
    if(invite){
      action(panel,'Join '+invite.name+' · '+invite.from,()=>command('accept',invite),true);
      action(panel,'Decline invitation',()=>{if(state.on)command('decline');else {ignored=invite.key;invite=null;}});
    }
    if(!party)action(panel,'Create chase team',()=>{
      const name=window.prompt('Team name · up to 28 characters','');
      if(name?.trim())command('create',null,name.trim().slice(0,28));
    });
    action(panel,state.on?'Leave team':'Join county team',()=>{
      if(state.loan!=null&&!stowed())return;
      if(state.ride!=null)detach();
      party=null;state={...fresh(),rev:state.rev,private:state.private,earned:state.earned,on:!state.on};
      $('crew-tip').textContent=state.on?'Pins placed now are shared with your team.':'Your next pin will be private.';
    },state.on);
    if(!state.on)return;
    const group=document.createElement('p');group.textContent=(party?.name||'County team')+' · Pick any jobs or none. Tags tell others what you plan to do. Every tool stays available.';panel.append(group);
    names.forEach((job,i)=>action(panel,job,()=>state.jobs^=1<<i,!!(state.jobs&(1<<i))));
    for(const p of people){
      const self=p.slot===room.slot;
      if(!self&&!p.team){if(party)action(panel,'Invite '+p.name,()=>command('invite',p));continue;}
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
    const help=document.createElement('p');help.textContent=party?'Active sharers split 80% equally and 20% by recent tasks. Driving, route planning, probes and paid shots count.':'When sharing, keep 20% and split 80% with players sharing who contributed in the last minute.';panel.append(help);
    const waypoints=document.createElement('p');
    waypoints.textContent='Use Pin above the map to share a waypoint with the team.';panel.append(waypoints);
    for(const text of calls)action(panel,text,()=>call(text));
  }
  function settle(){
    if(room.balance!==paid){credit(room.balance-paid);paid=room.balance;}
  }
  function tick(observer=player){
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
    const parts=[];
    if(mate)parts.push(mate.offer?.slot===room.slot?'Wheel offered · Open radar':'Riding with '+mate.name);
    if(state.loan!=null)parts.push('Driving team truck');
    const goal=destination();
    const points=route();
    if(goal&&points.length&&leg<points.length-1&&Math.hypot(goal.x-observer.x,goal.z-observer.z)<30)leg++;
    if(gps&&goal)parts.push((points.length?(leg+1)+'/'+points.length+' · ':'')+guidance(observer,destination()));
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
  function route(){
    const points=state.route.length?state.route:state.mark?[]:state.on&&room.players.find(p=>p.slot!==room.slot&&p.team&&p.route?.length)?.route||[];
    const key=JSON.stringify(points);
    if(routeKey!==key){routeKey=key;leg=0;}
    return points;
  }
  function destination(){
    const points=route();
    return points[leg]||state.mark||(state.on&&room.players.find(p=>p.team&&p.slot!==room.slot&&p.mark)?.mark)||null;
  }
  return {driver,call,route,set gps(value){gps=value;},tick,follow,settle,seats,destination,get state(){return state;},get pin(){return state.mark;},
    mark(point){
      state.mark=point;state.route=[];
    },
    append(point){
      if(state.route.length>=8)return;
      state.route.push({x:Math.round(point.x),z:Math.round(point.z)});
      state.mark=state.route.at(-1);
    },
    reset(){party=invite=null;leg=0;routeKey='';state=fresh();previous='';paid=lastCall=0;$('nav-line').textContent='';$('crew-tip').textContent='';}
  };
}
