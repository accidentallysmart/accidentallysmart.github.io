import * as T from './lib/three.module.min.js';

// A section is [height, half width, half depth, optional forward offset].
// Rings share normals at the seam. Flattening the sides leaves room for lapels.
function shell(rings,round=.46){
  const p=[],tri=[],n=32;
  const power=x=>Math.sign(x)*Math.abs(x)**round;
  rings.forEach(([y,w,d,z=0],j)=>{
    for(let k=0;k<n;k++){
      const a=k*Math.PI*2/n;
      p.push(w*power(Math.sin(a)),y,z+d*power(Math.cos(a)));
      if(!j)continue;
      const a0=(j-1)*n+k,b=(j-1)*n+(k+1)%n;
      tri.push(a0,b,a0+n,b,b+n,a0+n);
    }
  });
  const last=(rings.length-1)*n;
  for(let k=1;k<n-1;k++)tri.push(0,k+1,k,last,last+k,last+k+1);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3));geo.setIndex(tri);geo.computeVertexNormals();
  return geo;
}

export function proportions(s){
  const wide=s.build==='broad',slim=s.build==='slim';
  if(s.build==='slender')return [[0,.39],[0,.742],[-.147,.659],[.147,.659],[-.066,.397],[.066,.397]];
  const x=wide?.222:slim?.172:.218;
  return [[0,.39],[0,.747],[-x,.675],[x,.675],[-.081,.397],[.081,.397]];
}

export function tailoredPart(i,s,{add,box,oval,drum,shade},forearm){
  const dark='#101013',fabric=s.top,pants=i===5&&s.legR||s.pants;
  const suit=s.outer==='suit',wide=s.build==='broad',thin=s.build==='slender',slim=thin||s.build==='slim';
  function solid(rings,color,round,x=0,z=0,scale=1){
    add(shell(rings,round),x,0,z,scale,1,1,color);
  }
  // Tailored panels follow the slope of the chest, including the back of each fold.
  function panel(color,coords){
    const pos=[];
    for(let j=2;j<coords.length;j++){
      let a=coords[0],b=coords[j-1],c=coords[j];
      if((b[0]-a[0])*(c[1]-a[1])<(c[0]-a[0])*(b[1]-a[1]))[b,c]=[c,b];
      pos.push(...a,...b,...c);
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.computeVertexNormals();
    add(geo,0,0,0,1,1,1,color);
  }
  if(i===0){
    const waist=thin?.096:slim?.108:wide?.132:.154,chest=thin?.119:slim?.139:wide?.185:.156;
    solid([[-.024,waist,.078],[.009,waist,.085],[.072,waist-.007,.078],
      [.187,chest-.008,.093],[.248,chest,.096],[.296,chest-.011,.089],
      [.327,chest-.042,.078],[.343,.087,.069]],fabric,.43);
    drum(0,.343,0,.117,.062,.121,s.head);
    if(suit){
      // White shirt, tie, knot, folded collar and notched lapels.
      const shirt=[[.007,.023,.089],[.072,.03,.084],[.187,.044,.097],[.248,.052,.1],[.296,.057,.095],[.332,.051,.085]];
      for(let j=1;j<shirt.length;j++){
        const [y,w,z]=shirt[j-1],[Y,W,Z]=shirt[j];
        panel('#d8d7d6',[[-w,y,z],[w,y,z],[W,Y,Z],[-W,Y,Z]]);
        if(j===shirt.length-1)continue;
        const v=.015-y*.018,V=.015-Y*.018;
        panel(s.trim,[[-v,y,z+.002],[v,y,z+.002],[V,Y,Z+.002],[-V,Y,Z+.002]]);
      }
      panel(shade(s.trim,1.2),[[-.009,.275,.103],[.009,.275,.103],[.02,.315,.098],[-.02,.315,.098]]);
      for(const a of [-1,1]){
        const flap=(color,v)=>panel(color,v.map(([x,y,z])=>[a*x,y,z]));
        flap('#eceae7',[[.013,.303,.102],[.034,.273,.105],[.054,.324,.093],[.033,.339,.082]]);
        flap(shade(fabric,.66),[[.021,.01,.09],[.105,.236,.099],[.079,.256,.101],[.048,.32,.096]]);
        flap(shade(fabric,1.43),[[.033,.126,.096],[.048,.32,.099],[.065,.328,.092],[.096,.27,.102],[.071,.267,.104]]);
        flap(shade(fabric,1.18),[[.019,.038,.092],[.062,.265,.104],[.1,.245,.101]]);
        box(a*.089,.046,.081,.059,.009,.006,shade(fabric,.42),a*.14);
        box(a*(waist-.012),.005,.054,.014,.025,.036,shade(pants,.72));
      }
      solid([[-.022,waist+.006,.089],[.005,waist+.005,.089]],dark,.39);
      box(0,-.008,.096,.049,.029,.008,'#888583');
      box(0,-.008,.102,.038,.02,.006,'#131318');
      box(.009,-.008,.106,.023,.004,.003,'#bdb9a8');
    }else if(s.outer==='hoodie'){
      oval(0,.281,-.069,.323,.189,.172,shade(fabric));
      for(const a of [-1,1])box(a*.043,.242,.102,.007,.129,.009,s.trim,-.075*a);
      box(0,.082,.083,.166,.074,.014,shade(fabric,.85));
      box(0,.123,.092,.154,.005,.005,shade(fabric,.56));
    }else if(s.stripe){
      box(0,.211,.095,chest*1.58,.041,.01,s.trim);
    }
    if(s.outer==='tee'){
      drum(0,.323,0,.159,.021,.161,shade(fabric,.72));
      drum(0,.334,0,.125,.018,.14,s.head);
      solid([[.008,waist+.004,.087],[.026,waist+.003,.086]],shade(fabric,.69),.47);
    }
    if(s.graphic==='monster'&&(s.outer==='tee'||s.outer==='plain')){
      // A small toothy print wraps over the front of the shirt.
      const point=(x,y,d)=>[x,y,.099+(y-.17)*.09+d];
      const print=(col,d,...pts)=>panel(col,pts.map(([x,y])=>point(x,y,d)));
      for(const k of [-1,1]){
        oval(k*.044,.236,.099,.084,.082,.014,shade(fabric,.36));
        oval(k*.044,.236,.102,.067,.06,.012,shade(fabric,1.47));
        oval(k*.044,.233,.109,.028,.029,.009,'#112433');
        oval(k*.047,.241,.113,.009,.011,.005,'#c2eaff');
      }
      print('#152733',0,[-.081,.187],[-.066,.082],[.066,.082],[.081,.187]);
      print('#9e3938',.002,[-.071,.176],[-.057,.092],[.057,.092],[.071,.176]);
      for(let j=-2;j<=2;j++){
        const x=j*.026;
        print('#eee9e1',.004,[x-.012,.176],[x+.012,.176],[x,.15]);
        print('#eee9e1',.004,[x-.011,.093],[x+.011,.093],[x,.115]);
      }
    }
    if(s.bottom==='shorts'){
      solid([[-.029,.139,.084],[-.004,.128,.09],[.014,waist+.008,.087]],shade(s.pants,.78),.42);
      box(0,.001,.092,.023,.019,.006,'#bebbc2');
    }
    if(s.scarf)drum(0,.334,0,.242,.053,.227,s.trim);
    return;
  }
  if(i===1){
    const skin=s.head,ink='#0e0c0e',hair=s.hair;
    if(thin)solid([[-.001,.071,.074],[.005,.087,.091],[.029,.112,.115],[.074,.121,.121],
      [.163,.124,.122],[.201,.114,.113],[.225,.084,.091],[.24,.056,.062]],skin,.87);
    else solid([[-.003,.097,.096],[.001,.111,.11],[.01,.119,.118],[.023,.123,.122],
      [.227,.123,.122],[.241,.119,.118],[.25,.109,.108],[.253,.097,.096]],skin,1);
    const zAt=x=>.123*Math.sqrt(Math.max(.001,1-(x/.123)**2));
    const mark=(x,y,rx,ry,depth,color,r=0)=>oval(x,y,zAt(x),rx,ry,depth,color,r,0,Math.asin(x/.123));
    for(const side of [-1,1]){
      if(s.eyes==='lashes'){
        const x=side*.052;
        mark(x,.114,.064,.054,.011,'#100d10',side*.04);
        mark(x,.134,.078,.016,.014,'#09080b',side*.16);
        mark(x-side*.004,.122,.009,.012,.023,'#b5a9ac');
        for(let j=0;j<5;j++)mark((.03+j*.014)*side,.144+j*.001,.008,.026+j*.004,.013,ink,-side*(.1+j*.18));
        for(let j=0;j<3;j++)mark((.041+j*.017)*side,.089,.005,.019,.011,ink,side*(j-.6)*.41);
      }else if(s.eyes==='aviators'){
        const x=side*.049;
        oval(x,.137,.12,.088,.075,.016,'#080709',side*.05,0,side*.23);
        box(side*.05,.167,.122,.095,.009,.011,ink,side*.024,0,side*.24);
        box(side*.104,.156,.054,.007,.009,.133,ink,0,0,-side*.16);
        oval(side*.086,.16,.112,.009,.005,.004,'#555259');
      }else{
        mark(side*.045,.135,.02,.036,.01,ink);
        mark(side*.046,.164,.045,.008,.008,ink,side*.16);
      }
    }
    if(s.eyes==='aviators')box(0,.148,.133,.039,.008,.009,ink);
    if(s.eyes==='lashes'&&s.facial==='none')return;
    // The expression wraps along the face, so it still reads in profile.
    for(let j=-8;j<=8;j++){
      const x=j*.0068;
      mark(x,.062+.003*j/8+.003*(j/8)**4,.012,.0045,.004,ink,.08);
    }
    mark(.059,.071,.004,.024,.005,ink,-.45);
    mark(.07,.087,.003,.035,.004,shade(skin,.26),-.32);
    mark(-.056,.061,.003,.011,.005,ink,.25);
    const facial=s.facial||'none';
    if(facial!=='none'){
      for(const side of [-1,1]){
        mark(side*.021,.091,.053,.024,.009,hair,-.25*side);
        if(facial!=='stache')mark(side*.011,.019,.046,.032,.009,hair,.2*side);
        if(facial==='beard')mark(side*.063,.033,.089,.051,.012,hair,side*.51);
      }
      // Fixed tufts, baked once with the face. No flickering noise while turning.
      for(let k=0;k<78;k++){
        const a=2.39996*k,x=Math.sin(a),y=Math.cos(a),r=.74+.26*((k*13)%17)/16;
        const chin=k%2;
        if(chin&&facial==='stache')continue;
        const u=x*r*(chin?.037:.05),v=chin?.019+y*r*.02:.097+y*r*.013-.012*Math.abs(x);
        const size=.002+.005*(k%9)/8;
        mark(u,v,size,size*1.22,.007,shade(hair,.58+(k%7)*.16));
      }
    }
    return;
  }
  if(i===2||i===3){
    const tee=s.outer==='tee',sleeve=tee?s.head:(i===2?s.armL:s.armR)||fabric;
    const ratio=thin?.46:slim?.77:1;
    if(!forearm){
      if(tee){
        const r=thin?.034:slim?.047:.069;
        solid([[-.156,r*.89,r*.95],[-.079,r,r*1.05],[.006,r,r]],sleeve,.87);
        solid([[-.054,r*1.28,r*1.31],[-.048,r*1.31,r*1.32],[.008,r*1.26,r*1.38],
          [.044,r*.92,r*.91],[.051,r*.41,r*.44]],fabric,.7);
        return;
      }
      solid([[-.145,.068,.075],[-.088,.076,.086],[-.014,.082,.091],
        [.036,.073,.081],[.059,.05,.059],[.067,.024,.029]],sleeve,.68,0,0,ratio);
      return;
    }
    if(thin){
      solid([[-.144,.022,.022],[-.065,.029,.032],[.007,.031,.033],[.021,.022,.024]],sleeve,.88);
      solid([[-.211,.018,.026],[-.181,.031,.039],[-.153,.026,.032],[-.137,.022,.024]],s.head,.58);
      oval(i===2?.024:-.024,-.174,.021,.021,.051,.027,s.head,i===2?.34:-.34);
      return;
    }
    solid([[-.143,.062,.066],[-.121,.068,.071],[-.038,.072,.078],[.012,.067,.069],
      [.034,.05,.052]],sleeve,.54,0,0,ratio);
    if(suit){
      solid([[-.151,.06,.063],[-.132,.061,.064]],'#e3dfd9',.54,0,0,ratio);
      solid([[-.133,.067,.071],[-.121,.067,.071]],shade(fabric,.56),.5,0,0,ratio);
    }
    // A chamfered fist, curled fingers and an inward thumb stay readable
    // both at the end of a swinging arm and foreshortened in the action pose.
    const side=i===2?-1:1;
    solid([[-.268,.036,.038,.009],[-.254,.057,.054,.009],[-.216,.062,.064,.006],
      [-.172,.061,.064],[-.148,.048,.049]],s.head,.58,0,0,ratio);
    solid([[-.254,.027,.029,.032],[-.242,.039,.037,.032],
      [-.201,.04,.039,.032],[-.193,.03,.033,.032]],shade(s.head,.93),.48,-side*.025,0,ratio);
    oval(-side*.054*ratio,-.192,.035,.048,.079,.067,s.head,-side*.22,.55);
    return;
  }
  const scale=slim?.8:1;
  const shoe=s.shoeColor||(suit?'#19181a':'#222533');
  if(s.bottom==='shorts'){
    const skin=s.head;
    solid([[-.347,.046,.051],[-.207,.054,.057],[-.094,.072,.07],[-.051,.074,.074]],skin,.57,0,0,scale);
    solid([[-.08,.08,.079],[-.044,.086,.085],[.007,.074,.076]],pants,.43,0,0,scale);
    solid([[-.083,.081,.08],[-.068,.083,.083]],shade(pants,1.75),.48,0,0,scale);
  }else solid([[-.344,.066,.071],[-.309,.072,.077],[-.195,.063,.07],[-.163,.067,.077],
    [-.069,.078,.083],[-.012,.078,.082],[.01,.065,.063]],pants,.42,0,0,scale);
  if(s.footwear==='fur'||s.footwear==='boots'){
    solid([[-.365,.081,.088],[-.318,.077,.08],[-.252,.081,.084],[-.224,.088,.085]],shoe,.57,0,0,scale);
    if(s.footwear==='fur'){
      solid([[-.29,.091,.089],[-.243,.094,.094],[-.214,.09,.089]],shade(shoe,1.24),.81,0,0,scale);
      for(let j=0;j<26;j++){
        const a=j*Math.PI/13;
        oval(Math.cos(a)*.083*scale,-.253,.086*Math.sin(a),.029,.076+.013*Math.cos(j*4),.026,shade(shoe,1.4+.62*Math.sin(j*7)),.18*Math.sin(j));
      }
    }
  }
  solid([[-.395,.076,.106,.027],[-.376,.081,.112,.031],[-.348,.079,.108,.026],
    [-.328,.071,.08,.003]],shoe,.51,0,0,scale);
  solid([[-.396,.078,.108,.028],[-.386,.079,.111,.029]],dark,.5,0,0,scale);
}
