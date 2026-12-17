import * as T from './lib/three.module.min.js';
import {MAP_EDGE} from './dynamics.js';
import {heightAt} from './elevation.js';

const hash=(x,z)=>{
  let n=Math.imul(x,1597334677)^Math.imul(z,3812015801);
  n=Math.imul(n^(n>>>15),2246822519);
  return ((n^(n>>>13))>>>0)/4294967296;
};
const mix=(a,b,t)=>a+(b-a)*t;
function noise(x,z,period){
  x/=period;z/=period;
  const i=Math.floor(x),j=Math.floor(z);
  return mix(mix(hash(i,j),hash(i+1,j),x-i),mix(hash(i,j+1),hash(i+1,j+1),x-i),z-j);
}

// Interpolate along four connected sides, sharing endpoints including
// the elevation and rock profile. No gaps when driving into a corner.
function rim(u,r){
  const s=Math.floor(u)%4,a=(u-Math.floor(u))*2-1;
  if(s===0)return [r*a,-r];
  if(s===1)return [r,r*a];
  if(s===2)return [-r*a,r];
  return [-r,-r*a];
}

export function ranges(scene,backdrop){
  const grain=new Uint8Array(256*256);
  for(let i=0;i<grain.length;i++)grain[i]=hash(i,778)*256;
  const rock=new T.DataTexture(grain,256,256,T.RedFormat);
  rock.wrapS=rock.wrapT=T.RepeatWrapping;
  rock.generateMipmaps=true;rock.minFilter=T.LinearMipmapLinearFilter;rock.magFilter=T.LinearFilter;rock.needsUpdate=true;
  const uniforms={
    rock:{value:rock},sun:{value:new T.Vector3()},night:{value:0},dusk:{value:0},
    haze:{value:scene.fog.color},density:{value:0},flash:{value:0}
  };
  const material=new T.ShaderMaterial({uniforms,side:T.DoubleSide,
    vertexShader:`
      attribute vec2 strata;
      varying vec3 point;
      varying vec2 detail;
      void main(){
        point=position;
        detail=strata;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 point;
      varying vec2 detail;
      uniform sampler2D rock;
      uniform vec3 sun,haze;
      uniform float night,dusk,density,flash;
      float grain(vec2 p){return texture2D(rock,p/256.).r;}
      void main(){
        vec3 n=normalize(cross(dFdx(point),dFdy(point)));
        float dist=length(cameraPosition-point);
        float side=dot(n,sun);
        float steep=1.-abs(n.y);
        vec2 p=vec2(point.x+point.z,point.y);
        float low=grain(p*.044);
        float rough=grain(p*.31)*.48+grain(p*1.68)*.33+grain(p*7.)*.19;
        float seam=p.y*.32+sin(p.x*.047)+2.6*low+rough;
        float band=grain(vec2(p.x*.12,seam*3.));
        float fractures=grain(vec2(p.x*.23+low*3.,p.y*.042));
        vec3 stone=mix(vec3(.086,.074,.071),vec3(.39,.319,.24),low*.5+band*.5);
        float strataFade=1.-smoothstep(.15,.61,fwidth(seam));
        stone*=.26+.71*rough+.56*fractures+.09*sin(seam*5.)*strataFade;
        vec3 green=mix(vec3(.035,.058,.032),vec3(.17,.213,.104),rough);
        vec3 base=mix(stone,green,smoothstep(.31,.69,n.y+.44*low-.1)*smoothstep(.35,.98,detail.y));
        base*=mix(.57,1.,smoothstep(.0,.21,detail.y));
        if(detail.x>.5){
          float ridge=grain(p*.008)+.47*low;
          vec3 peak=mix(vec3(.055,.083,.106),vec3(.235,.242,.27),rough);
          float snow=smoothstep(754.,905.,point.y+175.*ridge-290.*steep);
          base=mix(mix(green*.73,peak,smoothstep(180.,580.,point.y+120.*steep)),vec3(.88,.92,.98),snow);
        }
        vec3 lit=base*(vec3(.45,.54,.64)+max(side,0.)*mix(vec3(1.,.92,.79),vec3(1.36,.61,.29),dusk));
        lit*=mix(vec3(1.),vec3(.009,.014,.024),night);
        lit+=flash*base*vec3(.25,.34,.53);
        // Clear-air ridges recede into blue aerial perspective. The extra
        // extinction from rain, fog or the debris cloud still obscures them.
        float depth=dist*(.000238+max(0.,density-.00064));
        float air=1.-exp(-depth*depth);
        vec3 mist=mix(haze,vec3(.2,.285,.39),.4*(1.-night));
        mist=mix(mist,haze,smoothstep(.0007,.00165,density));
        float fade=clamp(air+smoothstep(0.,1450.,dist)*.12,0.,.96);
        gl_FragColor=vec4(mix(lit,mist,fade),1.);
        #include <colorspace_fragment>
      }`
  });
  // The foot of the rock face is exactly at the driving limit. Each
  // successive shelf recedes, leaving the whole road network accessible.
  const profile=[[-.1,-.1],[0,0],[3,.052],[7,.085],[10,.22],[18,.25],[26,.51],
    [37,.54],[45,.72],[54,.74],[72,.94],[91,1],[146,.98],[195,.57],[290,.04]];
  const pines=[],outcrops=[];
  for(let layer=0;layer<3;layer++){
    const columns=[512,204,160][layer],rows=layer?17:profile.length;
    const points=[],idx=[],strata=[];
    for(let i=0;i<=4*columns;i++){
      const u=i/columns;
      const [x,z]=rim(u,MAP_EDGE);
      const y=heightAt(x,z),crag=noise(x,z,68),crack=noise(x,z,14);
      const h=48+103*noise(x,z,375)+34*crag+16*crack;
      for(let j=0;j<rows;j++){
        if(!layer){
          const [run,f]=profile[j];
          const [a,b]=rim(u,MAP_EDGE+run*(.33+1.5*crag+.56*crack));
          const top=y+f*h;
          points.push(a,top,b);strata.push(0,f);
          if(i&&[3,5,7,9,11].includes(j)&&noise(x+j*15,z-j*19,78)+hash(i,j)*.5>.86){
            const scale=1.5+hash(j,i)*Math.min(run*.78,9);
            outcrops.push([a,top-scale*.3,b,scale]);
          }
          if(i&&[3,5,7,9,11].includes(j)&&noise(x+j*31,z,86)>.49){
            const h=10+hash(i,j+6)*19;
            pines.push([a,top-h*.17,b,h]);
          }
        }else{
          const t=j/(rows-1);
          const radius=MAP_EDGE+(layer===1?90+1540*t:990+2640*t);
          const [a,b]=rim(u,radius);
          const ridge=1-Math.abs(2*noise(a,b,558)-1);
          const teeth=.5*noise(a,b,258)+.29*noise(a,b,147)+.15*noise(a,b,71)+.06*noise(a,b,35);
          const massif=.46+.64*noise(x,z,1260);
          const rise=(layer===1?590:1470)*(.12+.39*ridge+.59*teeth)*massif;
          points.push(a,-70+Math.sin(t*Math.PI)*rise,b);
          strata.push(layer,t);
        }
        if(j&&i){
          const k=i*rows+j;
          idx.push(k-rows-1,k-1,k,k-rows-1,k,k-rows);
        }
      }
    }
    const mesh=new T.BufferGeometry();
    mesh.setAttribute('position',new T.Float32BufferAttribute(points,3));
    mesh.setAttribute('strata',new T.Float32BufferAttribute(strata,2));
    mesh.setIndex(idx);
    const band=new T.Mesh(mesh,material);
    band.renderOrder=-10;
    (layer?backdrop:scene).add(band);
  }
  const rockMesh=new T.InstancedMesh(new T.IcosahedronGeometry(1),new T.MeshLambertMaterial({flatShading:true}),outcrops.length);
  // Small stands of firs perched on shelves. Two crossed, cutout planes
  // per stand keep the distant tree line cheap on phones.
  const stand=document.createElement('canvas');stand.width=stand.height=256;
  const ctx=stand.getContext('2d');
  for(let tree=0;tree<6;tree++){
    const x=tree*40+26,h=tree===3?250:105+hash(tree,961)*129;
    ctx.fillStyle='#372f22';ctx.fillRect(x-2,256-h,4,h);
    for(let j=0;j<95;j++){
      const f=j/95,y=256-h+f*h*.94;
      const len=(.32+hash(tree,j+46)*.68)*(4+f*h*.23);
      ctx.fillStyle=['#1d3025','#213929','#2c4332','#384f32'][Math.floor(hash(j,tree+12)*4)];
      for(const s of [-1,1]){
        ctx.beginPath();ctx.moveTo(x,y-10);
        ctx.lineTo(x+s*len,y+7+hash(j,tree+31)*13);
        ctx.lineTo(x,y+4);ctx.fill();
      }
    }
  }
  const needles=new T.CanvasTexture(stand);needles.colorSpace=T.SRGBColorSpace;
  const fir=new T.MeshLambertMaterial({map:needles,alphaTest:.42,side:T.DoubleSide});
  const treeMesh=new T.InstancedMesh(new T.PlaneGeometry(),fir,pines.length*2);
  const part=new T.Object3D(),color=new T.Color();
  outcrops.forEach(([x,y,z,r],i)=>{
    part.position.set(x,y,z);
    part.rotation.set(.26*Math.cos(i),i,.24*Math.sin(i));part.scale.set(r*1.16,r*.77,r);
    part.updateMatrix();rockMesh.setMatrixAt(i,part.matrix);
    rockMesh.setColorAt(i,color.setHex([0x756859,0x70675e,0x584e45,0x867462][i%4]));
  });
  pines.forEach(([x,y,z,h],i)=>{
    for(let j=0;j<2;j++){
      part.rotation.set(0,i+j*Math.PI*.5,0);
      part.position.set(x,y+h*.5,z);
      part.scale.set(h*1.18,h,1);part.updateMatrix();
      treeMesh.setMatrixAt(2*i+j,part.matrix);
    }
  });
  scene.add(rockMesh,treeMesh);
  return (day,flash)=>{
    uniforms.night.value=day.night;
    uniforms.dusk.value=day.dusk;
    uniforms.flash.value=flash;
    uniforms.density.value=scene.fog.density;
    uniforms.sun.value.set(Math.cos(day.angle),.21+Math.abs(day.sun),-.46).normalize();
  };
}
