import {speedKmh,windKmh} from './units.js';
import * as T from './lib/three.module.min.js';
import {vehicle} from './vehicles.js';
import {fleet} from './dynamics.js';

const $=id=>document.getElementById(id);
const dollars=n=>'$'+n.toLocaleString('en-US');
export function showroom(profile,commit){
  const dialog=$('showroom'),canvas=$('truck-model'),action=$('truck-action'),deploy=$('truck-deploy');
  const owned=i=>!!(profile.unlocked&(1<<i));
  let renderer,scene,model,cam,angle,ram,id,locked;
  function draw(){
    if(!dialog.open)return;
    if(!renderer){
      renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true});
      renderer.setPixelRatio(Math.min(2,devicePixelRatio));
      scene=new T.Scene();
      model=vehicle(scene);
      cam=new T.PerspectiveCamera(32,1,.1,70);
      const key=new T.DirectionalLight(0xfff4d5,3),rim=new T.DirectionalLight(0x86dcff,4);
      key.position.set(5,8,-5);rim.position.set(-5,3,3);
      scene.add(key,rim,new T.HemisphereLight(0xe0f3ff,0x93abba,1.85));
      const disk=new T.Mesh(new T.CylinderGeometry(4.6,4.7,.13,80),new T.MeshStandardMaterial({color:0x253f50}));
      disk.position.y=-.074;scene.add(disk);
      model.shadow.position.y=.012;
    }
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    renderer.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();
    model.select(id,ram,0);
    const distance=Math.max(fleet[id].dow?11:9.1,14/cam.aspect);
    const y=fleet[id].dow?1.9:1.23;
    cam.position.set(Math.sin(angle)*distance,y+distance*.23,-Math.cos(angle)*distance);
    cam.lookAt(0,y,0);
    renderer.render(scene,cam);
  }
  new ResizeObserver(draw).observe(canvas);
  let last=0;
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);last=e.clientX;};
  canvas.onpointermove=e=>{
    if(!canvas.hasPointerCapture(e.pointerId))return;
    angle+=(e.clientX-last)*.014;last=e.clientX;draw();
  };
  deploy.onclick=()=>{ram=1-ram;deploy.textContent=ram?'Stow':'Deploy';draw();};
  $('truck-close').onclick=()=>dialog.close();
  function details(){
    const v=fleet[id],price=$('truck-price');
    $('truck-name').textContent=v.name;
    $('truck-specs').replaceChildren();
    for(const [key,value] of [['Top speed',speedKmh(v.speed)+' km/h'],['Mass',v.mass.toLocaleString()+' kg'],['Armor',v.armor+'×'],['Deploy',v.hydraulics?v.hydraulics+' s':'—']]){
      const stat=document.createElement('div'),caption=document.createElement('span');
      caption.textContent=key;stat.append(caption,value);$('truck-specs').append(stat);
    }
    $('truck-gear').textContent=(v.gear||(v.trail?'All-terrain tires':['Balanced handling','Road speed specialist','Heavy armor'][id]))+
      (v.holding?' · Anchor limit '+windKmh(v.holding)+' km/h on pavement':'');
    deploy.hidden=!v.hydraulics;
    const have=owned(id),active=id===profile.truck,deficit=v.cost-profile.credits;
    action.textContent=have?(active?'Selected':'Select vehicle'):'Buy now';
    action.disabled=have?(active||locked):deficit>0;
    price.textContent=(have?(locked?'Stow equipment before switching':'Owned'):dollars(v.cost)+(deficit>0?' · Need '+dollars(deficit)+' more':''))+
      '\nBalance '+dollars(profile.credits);
  }
  function inspect(i){
    id=i;angle=.94;ram=0;deploy.textContent='Deploy';
    details();dialog.showModal();dialog.scrollTop=0;draw();
  }
  action.onclick=()=>{
    if(!dialog.open)return;
    if(!owned(id)){
      const cost=fleet[id].cost;
      if(profile.credits<cost)return;
      profile.credits-=cost;profile.unlocked|=1<<id;
      commit();details();
    }else if(!locked){
      profile.truck=id;commit();dialog.close();
    }
  };
  return {
    open:()=>dialog.open,close:()=>dialog.close(),
    list(blocked){
      locked=blocked;
      for(const have of [true,false]){
        const label=document.createElement('strong');
        label.textContent=have?'Owned · '+fleet[profile.truck].name+' selected':'Unowned · Preview any vehicle';
        $('garage').append(label);
        for(const i of [0,6,1,2,3,4,5,9,7,8,10]){
          if(owned(i)!==have)continue;
          const b=document.createElement('button'),v=fleet[i];
          b.type='button';b.textContent=v.name+(have?'':' · '+dollars(v.cost));
          b.dataset.truck=i;b.setAttribute('aria-haspopup','dialog');
          b.setAttribute('aria-pressed',i===profile.truck);
          b.style.setProperty('--paint','#'+v.color.toString(16).padStart(6,'0'));
          b.onclick=()=>inspect(i);$('garage').append(b);
        }
      }
    }
  };
}
