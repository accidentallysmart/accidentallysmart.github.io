import {routes,creek,creekWidth,towns,radars} from './region.js';
import {heightAt,EXTENT,STEP} from './elevation.js';
import {MAP_EDGE} from './dynamics.js';

function relief(g){
  const layer=document.createElement('canvas'),n=EXTENT*2/STEP;
  layer.width=layer.height=n;
  const ctx=layer.getContext('2d'),image=ctx.createImageData(n,n);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const x=i*STEP-EXTENT,z=j*STEP-EXTENT;
    const y=heightAt(x,z);
    const light=heightAt(x+40,z)+heightAt(x,z+40)-heightAt(x-40,z)-heightAt(x,z-40);
    const p=(i+j*n)*4;
    image.data[p]=light>0?243:3;
    image.data[p+1]=light>0?229:11;
    image.data[p+2]=light>0?159:20;
    image.data[p+3]=light>0?light*2.75+y*.19:-light*7;
  }
  ctx.putImageData(image,0,0);
  g.drawImage(layer,-EXTENT,-EXTENT,EXTENT*2,EXTENT*2);
}

// One land layer shared by the radar, navigation view and illustrated guide.
export function atlasTerrain(){
  const map=document.createElement('canvas');map.width=map.height=1536;
  const g=map.getContext('2d'),ratio=map.width/6800;
  g.scale(ratio,ratio);g.translate(3400,3400);
  let seed=354;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  g.fillStyle='#1f3735';g.fillRect(-3400,-3400,6800,6800);
  for(let i=-16;i<16;i++)for(let j=-16;j<16;j++){
    const x=i*220,z=j*220;
    g.fillStyle=['#314434','#283d2e','#514d31','#304b39','#1d372c','#4f5737','#233b30'][Math.floor(rand()*7)];
    g.fillRect(x,z,218,218);
    if(rand()>.55){
      g.fillStyle='#aeb27612';
      for(let k=0;k<210;k+=15)g.fillRect(x+k,z,6,215);
    }
  }
  relief(g);
  for(let i=-7;i<=7;i++){
    g.fillStyle='#96aab181';
    g.fillRect(i*440-4,-3400,8,6800);g.fillRect(-3400,i*440-4,6800,8);
  }
  for(const t of towns){
    const area=t.city?310:125;
    g.fillStyle='#54626a';g.fillRect(t.x-area,t.z-area,area*2,area*2);
    g.strokeStyle='#b0c4cc';g.lineWidth=6;
    for(const r of t.city?[108,205,300]:[108])g.strokeRect(t.x-r,t.z-r,r*2,r*2);
    g.fillStyle='#afbbc8';
    g.fillRect(t.x-5,t.z-area,10,area*2);g.fillRect(t.x-area,t.z-5,area*2,10);
  }
  for(let x=-3400;x<3400;x+=6){
    const y=creek(x),r=creekWidth(x);
    g.fillStyle='#162e29';g.fillRect(x,y-r-16,7,2*r+32);
    g.fillStyle='#478eb0';g.fillRect(x,y-r,7,2*r);
  }
  g.strokeStyle='#eedfbb9e';g.lineWidth=5;g.setLineDash([45,24]);
  g.beginPath();g.moveTo(-940,-3400);g.lineTo(-940,3400);g.stroke();g.setLineDash([]);
  for(const {axis,offset,color} of routes){
    for(const w of [22,11]){
      g.fillStyle=w===22?'#161d1e':color;
      if(axis==='x')g.fillRect(offset-w/2,-3400,w,6800);else g.fillRect(-3400,offset-w/2,6800,w);
    }
  }
  g.strokeStyle='#d4be92';g.lineWidth=15;
  g.strokeRect(-MAP_EDGE,-MAP_EDGE,MAP_EDGE*2,MAP_EDGE*2);
  return map;
}

export function routeLabels(g,X,Z,k){
  g.save();g.textAlign='center';g.textBaseline='middle';
  for(const route of routes){
    for(const along of [-2840,-490,route.road==='49'?2010:2840]){
      const x=X(route.axis==='z'?along:route.offset),y=Z(route.axis==='z'?route.offset:along);
      if(y<22||y>393||x<15||x>404)continue;
      g.fillStyle='#15273b';g.strokeStyle=route.color;g.lineWidth=.95;
      g.beginPath();g.roundRect(x-7,y-5,14,10,2);g.fill();g.stroke();
      g.fillStyle='#fff';g.font='700 7px system-ui';g.fillText(route.road,x,y);
    }
  }
  g.font='italic 8px system-ui';g.fillStyle='#9adcff';g.fillText('Shoal Creek',X(-2900),Z(creek(-2900)+135));
  g.font='700 8px system-ui';g.fillStyle='#ffffffbb';
  g.fillText('KANSAS',X(-2000),Z(-3030));g.fillText('MISSOURI',X(260),Z(-3030));
  for(const s of radars){
    g.fillStyle='#8cfeff';g.beginPath();g.arc(X(s.x),Z(s.z),2.8,0,Math.PI*2);g.fill();
  }
  for(const t of towns){
    const x=X(t.x+52),z=Z(t.z-133);
    g.fillStyle='#132326';g.fillRect(x-4,z-4,8,8);
    g.fillStyle='#b0ffcb';g.fillRect(x-3,z-1,6,2);g.fillRect(x-1,z-3,2,6);
  }
  g.restore();
}

export function guideMap(canvas){
  const g=canvas.getContext('2d'),k=420/7400,X=v=>210+v*k;
  g.scale(canvas.width/420,canvas.height/420);
  g.fillStyle='#091c26';g.fillRect(0,0,420,420);
  g.drawImage(atlasTerrain(),X(-3400),X(-3400),k*6800,k*6800);
  routeLabels(g,X,X,k);
  g.textAlign='center';g.strokeStyle='#102025';g.lineWidth=3;g.fillStyle='#fff';g.lineJoin='round';
  for(const place of towns){
    g.font='700 '+(place.city?12:9)+'px system-ui';
    const x=X(place.x),z=X(place.z)+(place.name==='Webb City'?-15:place.city?10:14);
    g.strokeText(place.name,x,z);g.fillText(place.name,x,z);
  }
}
