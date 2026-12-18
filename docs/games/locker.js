import * as T from './lib/three.module.min.js';
import {character} from './chaser.js';

const $=key=>document.getElementById('kit-'+key);
const sample={head:'#c18c6a',hair:'#4a3026',top:'#0e8792',pants:'#34475f',trim:'#f8b555',
  hairdo:'short',hat:'cap',eyes:'none',pack:'pack',width:1,hood:true};

function turntable(){
  const canvas=$('canvas'),scene=new T.Scene();
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(2,window.devicePixelRatio));
  const camera=new T.OrthographicCamera(-1,1,1,-1,.1,20);
  camera.position.set(0,2.29,6);camera.lookAt(0,1,0);
  scene.add(new T.HemisphereLight(0xd9edff,0xffdece,1.8));
  function light(x,y,z,color,intensity){
    const l=new T.DirectionalLight(color,intensity);l.position.set(x,y,z);scene.add(l);
  }
  light(-4,6,3,0xfff4e9,2.2);light(2,2,-3,0xc9eeff,3.6);
  for(const [radius,y,color] of [[.73,-.045,0x162e39],[.736,-.06,0x72f9cf],[.744,-.088,0x132834]]){
    const base=new T.Mesh(new T.CylinderGeometry(radius,radius,.034,64),new T.MeshLambertMaterial({color}));
    base.position.y=y;scene.add(base);
  }
  const shadow=new T.Mesh(new T.CircleGeometry(.42,36),new T.MeshBasicMaterial({color:0x000810,transparent:true,opacity:.48}));
  shadow.rotation.x=-Math.PI/2;shadow.position.y=-.021;shadow.scale.y=.65;scene.add(shadow);
  let fig,yaw=.2,last,frame,walk=false,rendered=0;
  const still=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function draw(time){
    if(!fig)return;
    const t=(time||0)*.001;
    fig.pose({yaw:Math.PI-yaw,x:0,z:0,speed:walk?2.2:0},t);
    fig.actor.position.set(0,walk?.036*Math.abs(Math.sin(t*9)):0,0);
    renderer.render(scene,camera);
  }
  function run(t){
    if(!fig)return;
    if(t-rendered>=1000/(walk?40:24)){draw(t);rendered=t;}
    if(walk||!still)frame=requestAnimationFrame(run);
  }
  function start(){
    cancelAnimationFrame(frame);rendered=-100;run(performance.now());
  }
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!(w&&h))return;
    const half=Math.max(1.35,1.02*h/w);
    camera.top=half;camera.bottom=-half;camera.right=half*w/h;camera.left=-camera.right;
    camera.updateProjectionMatrix();renderer.setSize(w,h,false);draw();
  }
  new ResizeObserver(resize).observe(canvas);
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);last=e.clientX;};
  canvas.onpointermove=e=>{
    if(canvas.hasPointerCapture(e.pointerId)){
      yaw+=(e.clientX-last)*.018;last=e.clientX;draw(performance.now());
    }
  };
  canvas.onkeydown=e=>{
    if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;
    e.preventDefault();yaw+=e.key==='ArrowLeft'?-.36:.36;draw(performance.now());
  };
  $('walk').onclick=()=>{
    walk=!walk;$('walk').textContent=walk?'Stand':'Walk';$('walk').setAttribute('aria-pressed',walk);start();
  };
  function clear(){
    cancelAnimationFrame(frame);
    if(!fig)return;
    fig.actor.traverse(m=>{m.geometry?.dispose();m.material?.dispose();});
    scene.remove(fig.actor);fig=null;
  }
  return {show(style){
    clear();fig=character({style});scene.add(fig.actor);resize();start();
  },clear};
}

export function characterLocker(send,preview,token){
  const dialog=document.getElementById('characters'),open=document.getElementById('open-characters');
  let data,selected,changes,stage,session,loading=false,tuning=false;
  const account=()=>preview?'practice':token();
  const current=()=>data?.items.find(x=>x.id===selected);
  const note=(s='',error=false)=>{
    const stale=data?.items&&data.limit&&data.converter!==2;
    if(stale&&!error)s=preview?'Older converter running. Close the preview console and run START.bat → 7 again.':
      'The host is using an older avatar converter. Ask the owner to restart web hosting.';
    $('note').textContent=s;$('note').classList.toggle('problem',!!error||!!stale);
  };
  function add(parent,text,run){
    const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=run;parent.append(b);return b;
  }
  function controls(){
    const x=current(),tools=$('tools');tools.replaceChildren();
    if(!x)return;
    if(tuning){
      const save=add(tools,'Save as new',()=>request('copy',{id:x.id,changes}));
      save.className='locker-main';save.disabled=!Object.keys(changes).length;
      add(tools,'Cancel',()=>select(x.id));return;
    }
    add(tools,'Rename',()=>{
      const name=prompt('Character name',x.name);
      if(name?.trim())request('rename',{id:x.id,name:name.trim()});
    });
    if(data.active)add(tools,'Use default',()=>request('wear',{id:null}));
    add(tools,'Delete',()=>{
      if(confirm('Delete “'+x.name+'” from your characters? Your other versions will stay saved.'))request('delete',{id:x.id});
    }).className='remove-kit';
  }
  function customize(x){
    const root=$('options');root.replaceChildren();
    // Legacy saves retain their original field suit until a new version is saved.
    const values={outer:'gear',facial:'none',build:'classic',bottom:'pants',
      graphic:'none',footwear:'shoes',shoeColor:x.style.outer==='suit'?'#19181a':'#222533',...x.style};
    function field(label,key,options){
      const row=document.createElement('label');row.textContent=label;
      const input=document.createElement(options?'select':'input');
      if(options)for(const [value,name] of Object.entries(options))input.add(new Option(name,value));
      else input.type='color';
      input.value=values[key];
      input.oninput=()=>{
        if(values[key].toLowerCase()===input.value)delete changes[key];
        else changes[key]=input.value;
        const style={...x.style,...changes};
        if(changes.top||changes.outer==='suit'){delete style.armL;delete style.armR;}
        if(changes.pants||changes.outer==='suit')delete style.legR;
        stage.show(style);controls();
      };
      row.append(input);root.append(row);
    }
    field('Hair','hairdo',{none:'None',short:'Short',long:'Long',layers:'Layered',pony:'Ponytail',twins:'Twins',curls:'Curls'});
    field('Headwear','hat',{none:'None',cap:'Cap',santa:'Santa',beanie:'Beanie',brim:'Wide brim',ears:'Ears',crown:'Crown',phones:'Headphones'});
    field('Face','eyes',{none:'None',shades:'Sport shades',aviators:'Aviators',mask:'Mask',lashes:'Lashes'});
    field('Back','pack',{none:'None',pack:'Radio pack',wings:'Wings'});
    field('Outfit','outer',{plain:'Plain',suit:'Suit & tie',hoodie:'Hoodie',tee:'T-shirt',gear:'Field gear'});
    field('Beard','facial',{none:'None',goatee:'Goatee',stache:'Mustache',beard:'Full'});
    field('Build','build',{classic:'Classic',broad:'Broad',slim:'Slim',slender:'Slender'});
    field('Print','graphic',{none:'None',monster:'Monster'});
    field('Bottoms','bottom',{pants:'Pants',shorts:'Shorts'});
    field('Footwear','footwear',{shoes:'Shoes',boots:'Boots',fur:'Fur boots'});
    for(const [label,key] of [['Shoe tint','shoeColor'],['Skin','head'],['Hair tint','hair'],['Top','top'],['Bottom tint','pants'],['Trim','trim']])field(label,key);
  }
  function select(id,edit=false){
    selected=id;changes={};note();
    const x=current(),worn=x&&data.active===id;
    tuning=!!(x&&edit);
    $('tune').disabled=!x;
    $('tune').setAttribute('aria-pressed',tuning);
    $('collection').setAttribute('aria-pressed',!tuning);
    $('options').hidden=!tuning;$('entries').hidden=tuning;
    $('tag').textContent=tuning?'New variation':worn?'Wearing':x?'Preview':'Sample';
    $('wear').disabled=!x||worn;$('wear').hidden=tuning;$('wear').textContent=worn?'Wearing':'Wear';
    $('name').textContent=x?.name||'Field scout';
    $('label').textContent=x?'@'+x.source+' · v'+x.version:'Drag to rotate';
    if(x)$('user').value=x.source;
    stage.show(x?.style||sample);
    if(tuning)customize(x);
    for(const entry of $('entries').children)entry.setAttribute('aria-pressed',entry.dataset.id===id);
    controls();
  }
  function populate(next){
    const list=$('entries');list.replaceChildren();
    $('collection').textContent='Saved · '+data.items.length+'/'+data.limit;
    if(!data.items.length){
      const empty=document.createElement('p');empty.textContent='Enter your username or a friend’s to create your first chaser.';list.append(empty);
    }
    for(const x of data.items){
      const entry=add(list,'',()=>select(x.id));
      entry.dataset.id=x.id;
      const palette=document.createElement('span');palette.className='kit-swatch';
      palette.style.background='linear-gradient(133deg,'+x.style.trim+' 26%,'+x.style.top+' 27% 65%,'+x.style.pants+' 66%)';
      const caption=document.createElement('span'),title=document.createElement('b'),meta=document.createElement('span');
      title.textContent=x.name;
      meta.textContent='@'+x.source+' · '+new Date(x.time).toLocaleDateString(undefined,{month:'short',day:'numeric'})+' · v'+x.version;
      caption.append(title,meta);entry.append(palette,caption);
      if(data.active===x.id){
        const badge=document.createElement('span');badge.className='kit-active';badge.textContent='Wearing';entry.append(badge);
      }
    }
    select(data.items.find(a=>a.id===next)?.id||data.active||data.items[0]?.id);
    const pick=list.querySelector('[aria-pressed="true"]');
    if(pick)list.scrollTop=Math.max(0,pick.offsetTop+pick.offsetHeight-list.clientHeight);
  }
  async function request(action,fields={}){
    if(loading)return;
    const attempt=session;
    if(!session||session.account!==account()){dialog.close();return;}
    loading=true;
    const busy=dialog.querySelector('.locker-grid');busy.inert=true;
    note(action==='create'?'Reading public outfit…':action==='list'?'Opening characters…':'Saving…');
    try{
      const result=await send('characters',{action,...fields});
      if(attempt!==session||!dialog.open)return;
      if(session.account!==account()){dialog.close();return;}
      data=result;
      populate(data.created||selected);
      if(data.created)note('New version saved. Choose Wear to use it.');
      if(action==='wear')note(fields.id?'Equipped. Park and exit the cab to see your character.':'Using your default character.');
      if(action==='delete')note('Character removed.');
    }catch(e){
      if(attempt===session)note(e.status===401?'Sign in again to open your characters.':e.status===404&&action==='list'?'Restart the updated web host to enable characters.':e.status?e.message:'Cannot reach the host. Reopen Characters to refresh.',true);
    }finally{
      if(attempt===session){busy.inert=false;loading=false;}
    }
  }
  $('form').onsubmit=e=>{e.preventDefault();request('create',{username:$('user').value});};
  $('wear').onclick=()=>request('wear',{id:selected});
  $('tune').onclick=()=>select(selected,true);
  $('collection').onclick=()=>select(selected);
  document.getElementById('locker-close').onclick=()=>dialog.close();
  dialog.onclose=()=>{
    session=null;stage?.clear();data=null;selected=null;loading=false;
    $('user').value='';$('entries').replaceChildren();$('tools').replaceChildren();$('options').replaceChildren();
  };
  open.onclick=()=>{
    if(!preview&&!token())return;
    document.getElementById('locker-type').textContent=preview?'Practice · this PC':'Your account';
    session={account:account()};data={items:[],active:null,limit:64,converter:2};selected=null;
    dialog.showModal();stage??=turntable();populate();request('list');
  };
  window.addEventListener('storage',()=>{
    if(dialog.open&&session?.account!==account())dialog.close();
  });
  return dialog;
}
