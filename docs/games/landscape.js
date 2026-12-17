import * as T from './lib/three.module.min.js';
import {heightAt,STEP,EXTENT} from './elevation.js';
import {towns,water} from './region.js';

function surface(scene,material,vertices,faces,uv,normals,colors){
  const geo=new T.BufferGeometry();
  const put=(key,data,n)=>geo.setAttribute(key,new T.Float32BufferAttribute(data,n));
  put('position',vertices,3);put('uv',uv,2);geo.setIndex(faces);
  if(colors)put('color',colors,3);
  if(normals)put('normal',normals,3);else geo.computeVertexNormals();
  const mesh=new T.Mesh(geo,material);
  scene.add(mesh);return mesh;
}

// Separate tiles allow frustum culling. Sample adjacent tiles for normals
// so their seams don't show in grazing light.
export function pasture(scene,material){
  const size=34,span=size*STEP;
  material.vertexColors=true;
  for(let x0=-EXTENT;x0<EXTENT;x0+=span)for(let z0=-EXTENT;z0<EXTENT;z0+=span){
    const vertices=[],faces=[],uv=[],normals=[],colors=[];
    for(let j=0;j<=size;j++)for(let i=0;i<=size;i++){
      const x=x0+i*STEP,z=z0+j*STEP,y=heightAt(x,z);
      vertices.push(x,y,z);
      uv.push(.5+x/7920,.5-z/7920);
      const nx=(heightAt(x-STEP,z)-heightAt(x+STEP,z))/(2*STEP);
      const nz=(heightAt(x,z-STEP)-heightAt(x,z+STEP))/(2*STEP);
      const length=Math.hypot(nx,1,nz);
      normals.push(nx/length,1/length,nz/length);
      // Cool valley bottoms, dry ridges and pockets of shaded pasture.
      const a=.5+.25*Math.sin(x/107+z/75)+.25*Math.sin(z/31-x/67);
      const v=.82+a*.25+.52*nx-.36*nz;
      const dry=Math.min(1,y/48);
      colors.push(v*(.58+.6*dry),v*(.96+.17*a),v*(1.09-.25*dry));
      if(j<size&&i<size){
        const k=j*(size+1)+i;
        faces.push(k,k+size+1,k+1,k+size+1,k+size+2,k+1);
      }
    }
    surface(scene,material,vertices,faces,uv,normals,colors);
  }
}

// Every road strip breaks at the same vertices as the ground. Inside a
// junction both strips are level, so the paint can stop at the stop line.
export function highways(scene,asphalt){
  function ribbon(material,half,base,paint){
    const vertices=[],faces=[],uv=[];
    for(let i=-7;i<=7;i++)for(let dir=0;dir<2;dir++){
      const center=i*440;
      const left=dir?half:-half;
      for(let a=-EXTENT;a<EXTENT;a+=STEP){
        const b=a+STEP;
        const line=n=>n%440===0;
        const add=(start,end,crossing)=>{
          const id=vertices.length/3;
          for(const n of [start,end]){
            const x=dir?n:center,z=dir?center:n,y=heightAt(x,z)+base+(crossing?dir*.004:0);
            if(dir)vertices.push(x,y,z+left,x,y,z-left);
            else vertices.push(x+left,y,z,x-left,y,z);
            uv.push(crossing?.2:0,n/428,crossing?.4:1,n/428);
          }
          faces.push(id,id+2,id+1,id+2,id+3,id+1);
        };
        if(paint&&line(a)){add(a,a+half,true);add(a+half,b,false);}
        else if(paint&&line(b)){add(a,b-half,false);add(b-half,b,true);}
        else add(a,b,false);
      }
    }
    return surface(scene,material,vertices,faces,uv);
  }
  const shoulder=new T.MeshLambertMaterial({color:0x907e61});
  shoulder.onBeforeCompile=shader=>{
    shader.uniforms.chips={value:asphalt.map};
    shader.fragmentShader='uniform sampler2D chips;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      float stone=texture2D(chips,vec2(.55+vUv.x*.35,vUv.y*146.)).r;
      diffuseColor.rgb*=.42+stone*8.;
    `);
  };
  shoulder.defines={USE_UV:''};
  ribbon(shoulder,7.5,.031,false);
  return ribbon(asphalt,5.85,.11,true);
}

// One moving patch of seeded tufts. Only the roots change as the camera
// crosses a 10 m cell. The shader bends the tips with the local wind.
export function meadow(scene,farms){
  const positions=[],colors=[],normals=[];
  const rand=(i,j)=>{
    const a=Math.imul(i,142277)^Math.imul(j,104729);
    const b=Math.imul(a^(a>>>11),0x7feb352d);
    return ((b^(b>>>15))>>>0)/4294967296;
  };
  const light=matchMedia('(pointer:coarse)').matches;
  for(let i=0;i<(light?7:14);i++){
    const x=rand(i,54)-.5,z=rand(i,69)-.5,h=.21+.41*rand(i,77);
    const angle=i*2.38,dx=Math.sin(angle)*.035,dz=Math.cos(angle)*.035;
    positions.push(x-dx,-.06,z-dz,x+dx,-.06,z+dz,x-dz*4,h,z+dx*4);
    colors.push(.57,.63,.49,.64,.68,.5,1.14,1.09,.96);
    normals.push(0,1,0,0,1,0,0,1,0);
  }
  const geometry=new T.BufferGeometry();
  for(const [name,data] of Object.entries({position:positions,color:colors,normal:normals})){
    geometry.setAttribute(name,new T.Float32BufferAttribute(data,3));
  }
  const breeze={value:new T.Vector3()};
  const mat=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true});
  mat.onBeforeCompile=shader=>{
    shader.uniforms.breeze=breeze;
    // Both sides of a blade catch skylight.
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\nnormal *= faceDirection;');
    shader.vertexShader='uniform vec3 breeze;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      vec3 transformed=position;
      vec2 root=instanceMatrix[3].xz;
      float wave=sin(dot(root,vec2(.45,.24))-breeze.z*3.2);
      float fade=1.-smoothstep(21.,34.,distance(cameraPosition.xz,root));
      transformed.xz+=position.y*(vec2(.16,.11)*wave+breeze.xy*(.8+.3*wave));
      transformed.y=position.y*fade-.065*(1.-fade);
    `);
  };
  const tufts=new T.InstancedMesh(geometry,mat,6400);
  tufts.frustumCulled=false;scene.add(tufts);
  const matrix=new T.Matrix4(),color=new T.Color();
  const lane=n=>Math.abs(n-440*Math.round(n/440));
  let lastX,lastZ;
  return (viewer,time)=>{
    breeze.value.set(Math.tanh((viewer.windX||0)*.036),Math.tanh((viewer.windZ||0)*.036),time);
    const cx=Math.round(viewer.x/10)*10,cz=Math.round(viewer.z/10)*10;
    if(cx===lastX&&cz===lastZ)return;
    lastX=cx;lastZ=cz;
    const near=towns.filter(t=>Math.abs(t.x-cx)<390&&Math.abs(t.z-cz)<390);
    const yards=farms.filter(([x,z])=>Math.abs(x-cx)<95&&Math.abs(z-cz)<65);
    let count=0;
    for(let i=cx-40;i<cx+40;i++)for(let j=cz-40;j<cz+40;j++){
      if((i-cx)**2+(j-cz)**2>42*42)continue;
      const x=i+rand(i,j),z=j+rand(j,i);
      const edge=Math.min(lane(x),lane(z));
      if(edge<7.75||water(x,z,1)||near.some(t=>Math.max(Math.abs(x-t.x),Math.abs(z-t.z))<(t.city?309:183)))continue;
      if(yards.some(([a,b])=>Math.abs(x-a)<41&&Math.abs(z-b)<15))continue;
      const r=rand(i-107,j+42),patch=Math.sin(.47*x+.29*z)+Math.cos(.74*z);
      const size=(.24+r*.44+(edge<13?.36:.13))*(1+.29*patch);
      matrix.makeScale(1,size,1).setPosition(x,heightAt(x,z)-.013,z);
      tufts.setMatrixAt(count,matrix);
      color.setHex(r>.82?0xa59454:r>.4?0x858949:0x74803f);
      tufts.setColorAt(count++,color);
    }
    tufts.count=count;
    tufts.instanceMatrix.needsUpdate=true;
    if(count)tufts.instanceColor.needsUpdate=true;
  };
}
