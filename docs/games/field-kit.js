import * as T from './lib/three.module.min.js';
import {tailoredPart} from './tailor.js';

// Original field gear. Bake all the small details into one colored mesh per limb.
export function kitPart(limb,i,s,forearm=false){
  const points=[],colors=[],normals=[];
  function add(geo,x,y,z,w,h,d,color,rz=0,rx=0,ry=0){
    const mesh=geo.index?geo.toNonIndexed():geo;
    mesh.scale(w,h,d);mesh.rotateX(rx);mesh.rotateY(ry);mesh.rotateZ(rz);mesh.translate(x,y,z);
    const tint=new T.Color(color);
    points.push(...mesh.attributes.position.array);
    normals.push(...mesh.attributes.normal.array);
    for(let j=0;j<mesh.attributes.position.count;j++)colors.push(tint.r,tint.g,tint.b);
    geo.dispose();if(mesh!==geo)mesh.dispose();
  }
  const box=(...args)=>add(new T.BoxGeometry(),...args);
  const oval=(...args)=>add(new T.SphereGeometry(.5,12,8),...args);
  const drum=(...args)=>add(new T.CylinderGeometry(.5,.5,1,12),...args);
  const shade=(c,f=.65)=>new T.Color(c).multiplyScalar(f);
  const ink='#182533',boot='#232739',light='#eff5ed',accent=s.trim;
  // Taper each ring in the curve's local frame so the tips can curl over.
  function lock(path,radii,color,folds=0){
    const curve=new T.CatmullRomCurve3(path.map(p=>new T.Vector3(...p)));
    const count=folds?22:10,sides=folds?32:7;
    const tube=new T.TubeGeometry(curve,count,1,sides,false);
    const v=tube.getAttribute('position'),p=new T.Vector3();
    for(let i=0;i<=count;i++){
      const u=i/count,origin=curve.getPointAt(u);
      const k=u*(radii.length-1),j=Math.min(radii.length-2,Math.floor(k));
      const r=T.MathUtils.lerp(radii[j],radii[j+1],k-j);
      for(let a=0;a<=sides;a++){
        const idx=i*(sides+1)+a;
        const ridge=1+folds*Math.sin(Math.PI*12*a/sides+u*4);
        p.fromBufferAttribute(v,idx).sub(origin).multiplyScalar(r*ridge).add(origin);
        v.setXYZ(idx,p.x,p.y,p.z);
      }
    }
    tube.computeVertexNormals();add(tube,0,0,0,1,1,1,color);
  }
  const tailored=s.outer&&s.outer!=='gear';
  const classicFace=tailored||s.eyes==='aviators'||s.facial&&s.facial!=='none';
  if(i===1?classicFace:tailored)tailoredPart(i,s,{add,box,oval,drum,shade},forearm);
  if(i===0){
    if(!tailored){
      // Windbreaker, equipment belt, field radio and reflective trim.
      drum(0,.23,0,.103,.126,.097,s.head);
      drum(0,.104,0,.248,.27,.17,s.top);
      oval(0,.22,0,.265,.105,.178,s.top);
      drum(0,.026,0,.253,.024,.174,shade(s.top));
      drum(0,-.012,0,.243,.053,.178,ink);
      box(0,-.009,.095,.061,.034,.013,accent);
      box(0,-.009,.103,.037,.017,.007,ink);
      box(0,.133,.086,.009,.188,.009,shade(s.top,.39));
      box(.006,.191,.094,.012,.025,.007,light);
      for(const sign of [-1,1]){
        box(sign*.063,.08,.075,.066,.041,.013,shade(s.top),sign*.16,0,sign*.36);
        box(sign*.064,.099,.08,.066,.009,.014,accent,sign*.16,0,sign*.36);
        if(s.stripe)box(sign*.059,.164,.08,.097,.028,.01,light,0,0,sign*.36);
      }
      box(-.068,.184,.074,.055,.037,.015,ink,0,0,-.38);
      box(-.067,.184,.084,.034,.012,.011,accent,0,0,-.38);
      box(.076,.192,.076,.044,.069,.025,ink);
      box(.089,.237,.076,.008,.038,.008,ink);
      box(.076,.207,.09,.024,.01,.004,accent);
      if(s.hood)oval(0,.201,-.064,.255,.178,.134,shade(s.top));
      if(s.scarf){
        drum(0,.246,0,.224,.067,.204,accent);
        box(-.052,.178,.101,.047,.117,.023,accent,-.24);
      }else{
        drum(0,.246,0,.155,.038,.15,shade(s.top));
      }
      box(0,.132,-.087,.16,.026,.011,light);
    }
    if(s.pack==='pack'){
      for(const sign of [-1,1])box(sign*.092,.151,.061,.026,.19,.031,ink,-sign*.04);
      box(0,.129,-.12,.215,.233,.103,ink);
      box(0,.126,-.175,.185,.182,.036,shade(s.top));
      box(0,.15,-.195,.18,.021,.01,accent);
      box(.075,.261,-.129,.008,.148,.012,ink);
    }
    if(s.pack==='wings')for(const sign of [-1,1]){
      for(let j=0;j<5;j++)oval(sign*(.167-.013*j),.199-.043*j,-.148,.105,.42-.04*j,.046,
        j%2?shade(accent):accent,-sign*(.87+.14*j));
    }
  }else if(i===1){
    const hair=s.hair,skin=s.head;
    if(!classicFace){
      oval(0,.106,0,.249,.262,.227,skin);
      for(const sign of [-1,1]){
        oval(sign*.122,.092,0,.041,.064,.035,skin);
        oval(sign*.046,.105,.105,.028,.046,.019,'#221e2a');
        oval(sign*.046-.004,.114,.114,.01,.012,.005,light);
        oval(sign*.046,.141,.099,.047,.011,.015,shade(hair,.45),sign*-.12);
        oval(sign*.073,.078,.091,.032,.012,.01,shade(skin,.81));
        oval(sign*.01,.054,.103,.026,.008,.01,ink,sign*.25);
      }
    }
    if(s.hairdo==='layers'){
      oval(0,.144,-.047,.303,.272,.226,hair);
      for(let j=-5;j<=5;j++){
        const k=j/5,q=j%2;
        lock([[k*.104,.214,-.084],[k*.143,.102,-.139+.064*k*k],
          [k*.153,-.069,-.164+.096*k*k],[k*.137+.024*q,-.172-.043*Math.cos(j*5),-.159+.047*k*k],
            [k*.207,-.241-.06*Math.cos(j*5),-.143+.075*k*k]],[.033,.046,.035,.017,.0005],shade(hair,.58+.125*(j+5)));
      }
      for(const side of [-1,1]){
        for(let j=0;j<3;j++){
          const d=side*(.118+j*.012);
          lock([[side*.09,.219,.023],[d,.115,.054-j*.025],
            [d+.023*side,.003,.045-.04*j],[d+.006*side,-.097+j*.037,.063-j*.064],
            [d+side*.027,-.112+j*.031,.081-j*.084]],[.027,.029,.019,.011,.0006],shade(hair,1+j*.35));
        }
        lock([[.114*side,.094,-.041],[.156*side,.02,-.088],[.172*side,-.053,-.108],
          [.204*side,-.109,-.115],[.192*side,-.169,-.108]],[.028,.021,.016,.009,.0005],shade(hair,1.32));
        for(let j=0;j<4;j++){
          const x=j*.018;
          lock([[x*side,.245,.112],[side*(.051+x),.191,.128-x*.75],
            [side*(.109+x*.42),.128-j*.008,.096-x],[side*(.132+x*.21),.089-j*.018,.055-x]],
            [.014,.021,.013,.0005],shade(hair,1+j*.28));
        }
      }
      lock([[-.026,.215,.133],[.004,.179,.137],[.022,.156,.13]],[.006,.003,.0001],hair);
    }else if(s.hairdo!=='none'){
      oval(0,.17,-.036,.277,.191,.228,hair);
      for(let j=-2;j<=2;j++)oval(j*.044,.196-.008*Math.abs(j),.079-Math.abs(j)*.012,.08,.098,.082,
        shade(hair,.88+.035*j),-.55+j*.06);
      for(const sign of [-1,1]){
        oval(sign*.112,.134,-.004,.047,.129,.165,hair);
        if(s.hairdo==='long'){
          oval(.087*sign,.017,-.078,.121,.358,.137,hair,sign*.11);
          oval(sign*.114,.049,.045,.041,.228,.041,shade(hair,1.2),sign*.06);
        }
        if(s.hairdo==='twins'){
          oval(sign*.155,.175,-.04,.132,.13,.134,hair);
          oval(sign*.162,.075,-.049,.099,.202,.125,shade(hair,.8),sign*.25);
          drum(sign*.146,.136,-.046,.108,.024,.112,accent);
        }
      }
      if(s.hairdo==='pony'){
        oval(0,.134,-.16,.139,.14,.126,hair);
        oval(0,.057,-.183,.121,.212,.097,shade(hair,.86),0,.25);
        drum(0,.142,-.169,.134,.025,.121,accent);
      }
      if(s.hairdo==='curls')for(let j=0;j<12;j++){
        const a=j*Math.PI/6;
        oval(.114*Math.cos(a),.2+.02*Math.sin(3*a),.096*Math.sin(a),.09,.107,.096,shade(hair,.88+.1*Math.cos(a)));
      }
    }
    if(s.eyes==='shades'){
      box(0,.11,.118,.106,.012,.012,ink);
      for(const k of [-1,1]){
        oval(k*.056,.105,.11,.105,.073,.04,'#122638');
        oval(k*.058,.119,.13,.057,.008,.005,'#84d6e1',.16);
        box(k*.11,.107,.057,.011,.012,.118,ink,0,0,-k*.1);
      }
    }else if(s.eyes==='mask'){
      oval(0,.056,.079,.208,.099,.102,ink);
      box(0,.055,.13,.068,.01,.004,accent);
    }
    if(s.hat==='cap'||s.hat==='brim'){
      oval(0,.214,-.01,.3,.165,.285,accent);
      drum(0,.195,0,.303,.035,.29,shade(accent));
      if(s.hat==='cap'){
        drum(0,.18,.121,.257,.017,.193,accent,0,-.07);
        box(0,.228,.133,.043,.027,.009,light);
      }else drum(0,.182,0,.411,.019,.384,accent);
    }
    if(s.hat==='santa'){
      const fur='#f5f3ef';
      oval(0,.287,-.003,.331,.174,.317,accent);
      lock([[0,.234,-.008],[.001,.275,-.009],[-.019,.319,.01],[-.116,.302,.055],
        [-.167,.222,.09],[-.194,.139,.1]],[.158,.143,.118,.082,.059,.039,.009],accent,.09);
      oval(0,.228,0,.388,.117,.372,fur,.073);
      for(let j=0;j<52;j++){
        const a=j*Math.PI/26;
        oval(Math.cos(a)*.162,.226+.011*Math.cos(a)+.004*Math.sin(a*13),Math.sin(a)*.156,
          .062,.088+.01*Math.sin(a*9),.061,shade(fur,.93+.065*Math.cos(11*a)));
      }
      lock([[-.097,.313,.097],[-.163,.28,.131],[-.19,.215,.144],[-.198,.133,.114]],[.044,.037,.023,.013],shade(accent,.93));
      oval(-.195,.125,.11,.103,.099,.105,fur);
      for(let j=0;j<11;j++)oval(-.195+.036*Math.cos(j*2.4),.127+.034*Math.sin(j*2.4),.119+.016*Math.sin(j*4),
        .038,.034,.037,fur);
    }
    if(s.hat==='beanie'){
      oval(0,.229,0,.307,.19,.29,accent);
      drum(0,.2,0,.325,.053,.3,shade(accent));
      oval(0,.332,0,.07,.07,.07,light);
    }
    if(s.hat==='crown'){
      drum(0,.235,0,.258,.064,.239,'#ffbd4b');
      for(let j=0;j<8;j++)add(new T.ConeGeometry(.5,1,5),.111*Math.sin(j*.7854),.291,.104*Math.cos(j*.7854),.067,.09,.057,'#f9cc67');
    }
    if(s.hat==='phones')add(new T.TorusGeometry(.142,.014,6,18,Math.PI),0,.109,0,1,1,1,ink);
    for(const k of [-1,1]){
      if(s.hat==='phones'){
        oval(k*.14,.104,0,.069,.111,.103,ink);
        oval(k*.158,.104,0,.05,.075,.071,accent);
      }
      if(s.hat==='ears')add(new T.ConeGeometry(.5,1,5),k*.1,.253,-.022,.091,.145,.095,accent,-k*.35);
    }
  }else if(!tailored&&i<4){
    const sleeve=(i===2?s.armL:s.armR)||s.top;
    oval(0,-.017,0,.099,.115,.129,sleeve);
    drum(0,-.135,0,.095,.263,.116,sleeve);
    drum(0,-.095,0,.098,.026,.119,accent);
    drum(0,-.228,0,.096,.015,.119,light);
    drum(0,-.265,0,.094,.034,.115,shade(sleeve));
    oval(0,-.317,.008,.085,.112,.096,s.head);
    oval(i===2?.028:-.028,-.306,.035,.036,.054,.038,s.head);
  }else if(!tailored){
    const pants=(i===5&&s.legR)||s.pants,sign=i===4?-1:1;
    drum(0,-.224,0,.133,.435,.148,pants);
    box(.051*sign,-.165,.005,.036,.111,.103,shade(pants,.74));
    box(0,-.282,.062,.091,.071,.027,shade(pants));
    drum(0,-.413,0,.137,.034,.148,ink);
    oval(0,-.46,.025,.148,.104,.222,boot);
    box(0,-.496,.024,.13,.027,.196,ink);
    box(0,-.446,.092,.085,.014,.029,accent);
  }
  const g=new T.BufferGeometry();
  for(const [key,array] of [['position',points],['normal',normals],['color',colors]])g.setAttribute(key,new T.Float32BufferAttribute(array,3));
  limb.add(new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true})));
}
