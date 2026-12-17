// Southwest Missouri and southeast Kansas, compressed to the driving grid.
// Coordinates are game metres east and south of downtown Joplin.
export const towns=[
  {name:'Joplin',x:0,z:0,city:true},
  {name:'Carl Junction',x:-880,z:-1320},
  {name:'Webb City',x:440,z:-880},
  {name:'Carthage',x:2200,z:-1320,city:true},
  {name:'Galena',x:-1320,z:0},
  {name:'Baxter Springs',x:-2200,z:880},
  {name:'Neosho',x:1320,z:2640,city:true},
  {name:'Diamond',x:1760,z:880},
  {name:'Seneca',x:-1320,z:2200}
];
export const creek=x=>574+27*Math.sin(x/145)+19*Math.cos(x/86)+
  62*Math.exp(-((x/1070)**2))+17*Math.cos(x/55);
export const creekWidth=x=>14+7*Math.cos(x/142)+9*Math.sin(x/209)**2;
export const water=(x,z,margin=0)=>Math.abs(creek(x)-z)<creekWidth(x)+margin;
export const routes=[
  {road:'44',axis:'z',offset:440,color:'#f3ad69'},
  {road:'49',axis:'x',offset:1320,color:'#f3ad69'},
  {road:'66',axis:'z',offset:0,color:'#f5dd84'}
];
export const radars=[{name:'Joplin',x:-238,z:-242,range:5600,gate:55},{name:'Carthage',x:1960,z:-1556,range:2850,gate:22}];
