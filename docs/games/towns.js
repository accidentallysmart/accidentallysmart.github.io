import * as T from './lib/three.module.min.js';

export const towns=[
  {name:'Harlow',x:0,z:0},
  {name:'Red Oak',x:-880,z:-440},
  {name:'Milton',x:880,z:440},
  {name:'Harper',x:440,z:-1320},
  {name:'Willow',x:-440,z:1320}
];
export const inTown=(x,z,r=183)=>towns.some(t=>Math.abs(t.x-x)<r&&Math.abs(t.z-z)<r);
export function localRoad(x,z){
  return towns.some(t=>{
    const a=Math.abs(t.x-x),b=Math.abs(t.z-z);
    return (a<113&&Math.abs(b-108)<4.6)||(b<113&&Math.abs(a-108)<4.6);
  });
}

function surface(w,h,paint,cutout=false){
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  paint(canvas.getContext('2d'));
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return new T.MeshLambertMaterial({map,alphaTest:cutout?.48:0,side:cutout?T.DoubleSide:T.FrontSide});
}

export function planting({shape,box,solid,random,begin,end,tube,shadow}){
  const plane=new T.PlaneGeometry();
  // Layered clusters of fine leaves on crossed branches keep the canopy
  // silhouette irregular without modelling individual leaves on every tree.
  function canopy(pine){
    const mat=surface(256,256,g=>{
      for(let b=0;b<76;b++){
        const y=random(),angle=random()*6.28;
        const reach=pine?.12+.85*y:Math.sqrt(Math.max(0,1-(y*2-1)**2));
        const cx=128+Math.cos(angle)*90*reach,cy=30+y*187;
        g.strokeStyle='#70624a';g.lineWidth=2;
        g.beginPath();g.moveTo(128,cy+42);g.lineTo(cx,cy);g.stroke();
        const light=27+random()*16+(1-y)*22;
        for(let j=0;j<135;j++){
          const a=random()*6.28,r=Math.sqrt(random())*31*(pine?reach:1);
          g.fillStyle='hsl('+(pine?100:75)+' 33% '+(light+random()*15-Math.sin(a)*9)+'%)';
          g.fillRect(cx+Math.cos(a)*r,cy+Math.sin(a)*r*.86,3+random()*6,3+random()*5);
        }
      }
    },true);
    mat.onBeforeCompile=shader=>{
      shader.vertexShader=shader.vertexShader.replace('#include <beginnormal_vertex>',
        '#include <beginnormal_vertex>\nobjectNormal=vec3(0.,1.,.1);');
    };
    return mat;
  }
  const leaves=[canopy(false),canopy(true)];
  return function tree(x,z,h){
    const pine=random()<.21,wide=pine?.54:.87;
    const tint=pine?0x699986:[0xbac58b,0x86ad76,0x859b66,0xd1c379,0x70a66b][Math.floor(random()*5)];
    const structure=begin(x,z,'tree',h*.67,0x574023,72+random()*42);
    solid({x,z,w:1.24,d:1.24,h:h*.6,structure});
    shape(tube,x,h*.31,z,h*.025,h*.62,h*.025,0x594738);
    for(let i=0;i<3;i++){
      shape(plane,x,h*.665,z,h*wide,h*(pine?1:.82),1,tint,0,x+i*Math.PI/3,leaves[+pine]);
    }
    shadow(x+1,inTown(x,z)&&Math.abs(x-Math.round(x/440)*440)<12?.29:.064,z,h*1.1,h*.82);
    end();
  };
}

export function buildTowns({box,shape,begin,end,lamps,solid,random,tube,cone,shadow,glow},tree,farms){
  const plane=new T.PlaneGeometry(),signs=new Map();
  const trim=0xe0d7c4,metal=0x364049,glass=0x263d4a;
  function label(text,x,y,z,w,h,ry,bg='#235953',ink='#fff3cc'){
    if(!signs.has(text)){
      const mat=surface(512,112,g=>{
        g.fillStyle=bg;g.fillRect(0,0,512,112);
        g.strokeStyle=ink;g.lineWidth=4;g.strokeRect(6,6,500,100);
        g.textAlign='center';g.fillStyle=ink;g.font='900 63px Arial';
        g.fillText(text,256,79,480);
      });
      mat.emissiveMap=mat.map;mat.emissive.setHex(0x999999);
      signs.set(text,mat);
    }
    shape(plane,x,y,z,w,h,1,0xffffff,0,ry,signs.get(text));
  }
  const brick=surface(512,256,g=>{
    g.fillStyle='#b6a49b';g.fillRect(0,0,512,256);
    for(let i=0;i<18;i++)for(let j=-1;j<=13;j++){
      g.fillStyle='hsl(20 20% '+(55+random()*21)+'%)';
      g.fillRect(j*40+i%2*20,i*15,39,14);
    }
  });
  const shingles=surface(512,256,g=>{
    g.fillStyle='#5d6062';g.fillRect(0,0,512,256);
    for(let y=0;y<256;y+=9)for(let x=-23;x<512;x+=23){
      g.fillStyle='hsl(210 5% '+(55+random()*22)+'%)';
      g.fillRect(x+(y%2)*11,y,22,8);
    }
  });
  const cube=new T.BoxGeometry();
  const profile=new T.Shape();
  profile.moveTo(-.5,0);profile.lineTo(.5,0);profile.lineTo(0,1);profile.closePath();
  const gable=new T.ExtrudeGeometry(profile,{depth:1,bevelEnabled:false}).translate(0,0,-.5);
  const wallColors=[0xc2c8b5,0x8eabbb,0xdac8a8,0x82948a,0xd6bb81,0xb38571];
  function windowAt(x,y,z,w,h){
    box(x,y,z,.15,h+.24,w+.22,trim);
    box(x,y,z,.18,h,w,random()>.61?0xf4bb74:glass,0,0,lamps);
    box(x,y,z,.23,.065,w,trim);
    box(x,y,z,.23,h,.06,trim);
  }
  function home(x,z,side,barn=false){
    const h=barn?7.3:random()<.36?6.1:3.65,w=barn?16:10+random()*3,d=barn?25:13+random()*3;
    const color=barn?0xac3d32:wallColors[Math.floor(random()*wallColors.length)];
    const face=x+side*w/2;
    const porchSeed=Math.abs(Math.floor(x*13+z*31));
    if(!barn){
      // Hedge rows, retaining fences, mailboxes and yard paths.
      const lane=x+side*16;
      if(porchSeed%3!==1){
        begin(lane,z+8.8,'fence',1.16,0x84725a,71);
        for(let i=0;i<6;i++)box(lane-i*side*2.83,.64,z+8.8,.15,1.28,.15,0x817366);
        for(const y of [.41,.96])box(lane-side*7,y,z+8.8,14.5,.14,.13,0xc2b7a1);
        end();
      }
      begin(lane,z+3,'post',1.3,0x6d665c,88);
      box(lane,.57,z+3,.12,1.15,.12,metal);
      box(lane,1.27,z+3,.56,.31,.34,porchSeed%2?0x9b4039:trim);
      box(lane,1.54,z+3.19,.18,.26,.04,0xff5e25);
      end();
    }
    box(x,.14,z,w+.5,.32,d+.48,0x716e64);
    const wall=begin(x,z,'wall',h,color,barn?137:149);
    solid({x,z,w:w/2+1.2,d:d/2+1.12,h,structure:wall});
    shadow(x+1,.149,z,2*w,1.75*d);
    box(x,h/2,z,w,h,d,color);
    for(const s of [-1,1]){
      box(x+s*w*.498,h*.5,z,.21,.34,d+.1,trim);
      box(x,h*.46,z+s*d*.5,1.8,1.55,.15,glass);
      for(const t of [-1,1])box(x+s*w*.49,h*.5,z+t*d*.49,.26,h,.27,trim);
    }
    if(barn){
      for(let i=-5;i<=5;i++)box(face,h*.5,z+i*2,.16,h,.13,0xe28c69);
      box(face,2.7,z,.29,5.45,6.1,trim);
      box(face,2.68,z,.32,5.32,5.66,0x4c2824);
      for(const a of [-1,1])shape(cube,face+side*.18,2.72,z,.16,.16,7.4,trim,a*.76,Math.PI/2);
    }else{
      for(const dir of [-1,1]){
        box(x,h*.55,z+dir*d*.51,1.58,1.63,.13,trim);
        box(x,h*.55,z+dir*d*.52,1.33,1.42,.18,porchSeed%4===0?0xe8b879:glass,0,0,lamps);
        box(x,h*.55,z+dir*d*.526,.08,1.4,.17,trim);
      }
      if(porchSeed%3===1){
        for(const dz of [-3.4,3.4])box(face+side*.43,.61,z+dz,.85,.94,2.26,0x334927);
      }
      box(face,1.32,z,.29,2.57,1.42,0x3a3736);
      box(face,1.82,z,.31,.77,.87,0xf4c184,0,0,lamps);
      box(face+side*.88,.34,z,2.8,.32,5.5,0xa79983);
      box(face+side*.97,2.92,z,2.65,.19,5.89,metal);
      for(const t of [-1,1]){
        box(face+side*2,1.58,z+t*2.48,.17,2.56,.17,trim);
        for(const s of [-1,1])windowAt(x+s*w*.5,1.88,z+t*d*.285,2.3,1.53);
        if(h>5)windowAt(face,4.63,z+t*3,1.9,1.63);
      }
    }
    end();
    begin(x,z,'roof',h+1.6,0x615b55,barn?82:99);
    const roof=random()>.5?0x696974:0x805b4e;
    for(const s of [-1,1]){
      shape(cube,x+s*w*.25,h+w*.103,z,w*.62,.36,d+1.65,roof,-s*.44,0,shingles);
      box(x+s*w*.52,h-.11,z,.17,.28,d+1.5,trim);
    }
    shape(gable,x,h-.05,z,w,w*.22,d,color);
    if(!barn){
      box(x-side*2,h+1.3,z-3,.86,3.68,.84,0x8f5240);
      box(x-side*2,h+3.13,z-3,1.09,.21,1.08,metal);
      if(porchSeed%2){
        box(x+side*3.6,h+.63,z,2.31,1.7,2.65,color);
        box(x+side*3.6,h+1.48,z,2.65,.16,3.21,metal);
        box(x+side*4.77,h+.82,z,.07,1.06,1.46,glass);
      }
    }
    end();
  }
  const stores=['DRUG STORE','COUNTY BANK','DINER','MARKET','HARDWARE','CINEMA','MOTEL','AUTO PARTS','BAKERY','GENERAL STORE'];
  const colors=['#864229','#234944','#b02927','#1e3f5b','#373439'];
  function shop(x,z,side,n){
    const h=7.9+(n%3)*3.05,front=x+side*9;
    const wall=begin(x,z,'wall',h,0x965d44,156+(n%3)*19);
    solid({x,z,w:10,d:10.65,h,structure:wall});
    shadow(x,.269,z,32,26);
    box(x,.2,z,18.4,.45,19,0x94918a);
    shape(cube,x,h*.5,z,18,h,18.9,[0xb96545,0xf2dfba,0xce876f,0xa5735c][n%4],0,0,brick);
    box(front,1.83,z,.25,3.02,16.8,glass);
    for(const s of [-1,1]){
      box(front+side*.16,1.33,z+s*.95,.25,2.53,1.73,0x122c34);
      box(front+side*.3,1.27,z+s*.24,.055,.35,.055,0xdcc8a2);
      box(front+side*.18,1.58,z+s*4.55,.12,.84,1.62,s>0?0xa15d36:0x57788b);
    }
    for(let j=-4;j<=4;j++){
      box(front,1.86,z+j*2.07,.32,3.2,.16,trim);
      if(j%2===0)box(front+side*.18,2.91,z+j*1.85,.07,.12,2.2,0xffd17c,0,0,lamps);
    }
    for(let j=0;j<1+n%3;j++)for(let k=-2;k<=2;k++)windowAt(front,6.38+j*3,z+3.31*k,1.63,2);
    for(const s of [-1,1]){
      box(front,2.26,z+s*8.65,.58,4.6,.7,trim);
      box(x,h-.5,z+s*9.5,18,.42,.33,trim);
      for(let k=-2;k<=2;k++)box(x+k*3.23,4.6,z+s*9.48,1.54,2,.08,glass);
    }
    box(front+side*.73,3.58,z,2.23,.35,17.92,[0xbb3731,0x275b56,0xa05333][n%3]);
    box(front,4.37,z,.52,1.57,18.32,trim);
    label(stores[n%stores.length],front+side*.28,4.4,z,9.7,1.47,side*Math.PI*.5,colors[n%5]);
    end();
    begin(x,z,'roof',h,metal,117);
    box(x,h,z,18.6,.6,19.2,metal);
    box(front,h+.45,z,.5,1.28,19,trim);
    box(x+2,h+.88,z,2,1.27,3,0x787f7e);
    end();
  }

  function tower(x,z,name){
    const body=begin(x,z,'tower',23,0x9ba5a6,194);
    solid({x,z,w:5,d:5,h:31,structure:body});
    for(const s of [-1,1])for(const t of [-1,1]){
      box(x+s*3.55,10,z+t*3.55,.36,20,.36,metal);
      box(x,10,z+t*3.55,.2,20.2,.2,metal,s*.35);
      box(x,10,z+t*3.55,7.4,.25,.25,metal);
    }
    shape(tube,x,22.5,z,5.9,6.8,5.9,0xd2d6cf);
    shape(tube,x,20.48,z,6,.52,6,0xbd4233);
    shape(cone,x,27.34,z,6.35,3.23,6.35,0x674843);
    box(x,29,z,.26,.62,.26,0xff4322,0,0,lamps);
    for(const s of [-1,1])label(name.toUpperCase(),x,23,z+s*5.97,8,1.95,s===1?0:Math.PI,'#223e50');
    end();
  }
  function fillingStation(x,z){
    const wall=begin(x,z,'wall',5,0xb94632,107);
    for(const s of [-1,1]){
      box(x,2.8,z+s*7,.55,5.6,.55,trim);
      box(x,1,z+s*7,1.34,2,2.4,0xb62b24);
      box(x,1.54,z+s*7,1.41,.53,1.94,glass);
      solid({x,z:z+s*7,w:1.88,d:2.42,h:6,structure:wall});
    }
    glow(x,.13,z,23,36);
    box(x,5.3,z,13,.44,24,trim);
    box(x,5.84,z,13.1,.75,24.1,0xd93826);
    for(let k=-2;k<=2;k++)box(x,5.07,z+k*5,8,.12,.29,0xffedc4,0,0,lamps);
    label('PRAIRIE FUEL',x,5.57,z+12.08,8.9,1.14,0,'#bb2320');
    end();
  }

  for(let i=-5;i<5;i++)for(let j=-5;j<5;j++){
    const x=i*440+42+random()*36,z=j*440+60+random()*320;
    if(inTown(x,z,220))continue;
    home(x,z,-1,true);farms.push([x,z]);
    box(x-21,.075,z,36,.06,7,0x988970);
    for(const dx of [20,32]){
      const structure=begin(x+dx,z,'silo',16,0xb5b7ae,175);
      shape(tube,x+dx,8,z,5,16,5,0xaaa99c);shape(cone,x+dx,18,z,5.2,4,5.2,0x6e777a);
      for(let k=1;k<8;k++)shape(tube,x+dx,k*2,z,5.1,.11,5.1,metal);
      solid({x:x+dx,z,w:6,d:6,h:19,structure});end();
    }
  }
  towns.forEach(({name,x,z},index)=>{
    // Main street and an outer square of residential side streets.
    box(x,.012,z,362,.012,362,0x626d46);
    for(const s of [-1,1]){
      box(x+s*108,.067,z,9.2,.075,225,0x44484b);
      for(const r of [-1,1]){
        box(x+s*108+r*4.24,.119,z,.14,.014,215,0xdbd7c8);
        box(x,.119,z+s*108+r*4.24,215,.014,.14,0xdbd7c8);
        box(x+s*108+r*5.1,.079,z,.9,.06,215,0x897f69);
        box(x,.079,z+s*108+r*5.1,215,.06,.9,0x897f69);
      }
      box(x,.064,z+s*108,225,.07,9.2,0x46484b);
      for(let n=-12;n<=12;n++){
        if(Math.abs(n)<1)continue;
        box(x+s*108,.117,z+n*8,.1,.02,3.8,0xece2c7);
        box(x+n*8,.117,z+s*108,3.8,.02,.1,0xece2c7);
      }
      for(const t of [-1,1]){
        // Curb, sidewalk, pedestrian crossing, planting strip.
        box(x+s*9,.14,z+t*55,5.7,.22,95,0xaba69d);
        box(x+s*6.23,.202,z+t*55,.23,.27,95,0xd7d1ba);
        box(x+s*55,.12,z+t*8.5,95,.2,4.76,0x9c9d95);
        for(let m=1;m<25;m++)box(x+s*9,.258,z+t*(7+m*3.8),5.28,.015,.042,0x585956);
        for(let k=0;k<7;k++){
          box(x-4.8+k*1.6,.135,z+t*9,.79,.026,2.8,0xdad7c4);
          box(x+t*9,.135,z-4.8+k*1.6,2.8,.026,.79,0xdad7c4);
        }
        for(let k=0;k<4;k++){
          const dz=t*(22+k*19.25);
          if(s===1&&t===-1&&k<2){
            if(!k){
              box(x+28,.052,z-33,33,.042,43,0x696a65);
              fillingStation(x+24,z-33);
            }
          }else shop(x+s*21,z+dz,-s,(index*3+k+(s>0?4:0)+(t>0?2:0))%10);
          const treeZ=z+dz+t*9;
          tree(x+s*10.36,treeZ,6+random()*3);
          const lx=x+s*7.7,lz=z+dz;
          const post=begin(lx,lz,'pole',6,metal,109);
          glow(lx-s*3.75,.152,lz,14,18);
          shadow(lx,.28,lz,2.4,2.4);
          box(lx,3.68,lz,.145,7.36,.145,metal);
          box(lx-s*1.03,7.26,lz,2.2,.12,.2,metal);
          box(lx-s*2.15,7.13,lz,1.2,.18,.45,0xffda86,0,0,lamps);
          solid({x:lx,z:lz,w:1.1,d:1.1,h:7.3,structure:post});end();
        }
        const px=x+7*s,pz=z+7*t;
        const signal=begin(px,pz,'pole',5,metal,104);
        box(px,3.26,pz,.21,6.52,.21,metal);
        box(x+4.7*s,6.32,pz,4.77,.17,.19,metal);
        box(x+2.45*s,5.73,pz,.63,1.66,.54,0x1c2023);
        for(let k=0;k<3;k++)box(x+2.45*s,6.19-k*.48,pz,.33,.33,.58,k===2?0x43fe98:0x371d1d,0,0,lamps);
        label(t===1?'MAIN ST':'COUNTY RD',px,3.62,pz,3.2,.72,0);
        solid({x:px,z:pz,w:1.08,d:1.08,h:6.5,structure:signal});end();
        for(let k=0;k<4;k++){
          const hz=z+t*(19+k*23);
          for(const outside of [false,true]){
            const hx=x+s*(outside?132:84);
            home(hx,hz,outside?-s:s);
            box(hx+s*(outside?-12:12),.073,hz,15,.048,4.1,0xaaa595);
            if((k+index+(outside?1:0))%3===0){
              const ax=hx+s*(outside?-12:12),az=hz+1.11;
              const car=begin(ax,az,'car',1.7,0x585857,146);
              solid({x:ax,z:az,w:3.38,d:2.05,h:1.62,structure:car});
              shadow(ax,.105,az,7,3.3);
              box(ax,.63,az,4.6,.66,1.89,[0x2b4f5b,0xa24337,0xd1ccc2,0x4e5361][k]);
              box(ax,1.14,az,2.39,.57,1.72,glass);
              box(ax,1.47,az,2.31,.16,1.83,metal);
              for(const q of [-1,1]){
                box(ax+q*1.46,.38,az,.72,.69,2.02,0x222328);
                box(ax+q*2.31,.76,az,.03,.24,1.61,0xa44335);
              }
              end();
            }
            tree(hx+s*(outside?-13:13),hz+8,8+random()*5);
          }
          home(x+s*23,z+t*(130+k*22),-s);
          box(x+s*10,.083,z+t*(130+k*22),12,.038,4.15,0x96938b);
        }
        for(let k=0;k<11;k++)tree(x+s*(42+random()*20),z+t*(16+random()*88),8+random()*8);
      }
    }
    tower(x+52,z-64,name);
  });
}
