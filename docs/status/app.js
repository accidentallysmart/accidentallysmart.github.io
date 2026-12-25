'use strict';
const checks=[
  ['site','/',async r=>(await r.text()).includes('AccidentallySmart')?'Reachable':null],
  ['api',window.ASS_CONFIG?.apiBase+'/api/health',async r=>(await r.json()).ok===true?'Reachable':null],
  ['debian','/downloads/server.json',async r=>(await r.json()).version],
  ['windows','/downloads/builds.json',async r=>(await r.json())[0].version]
];
const button=document.querySelector('#check');
async function update(){
  button.disabled=true;
  document.querySelector('#network-help').hidden=true;
  document.querySelector('#when').textContent='Checking from your browser…';
  await Promise.all(checks.map(async ([id,url,read])=>{
    const el=document.getElementById(id);
    el.textContent='Checking…';
    el.className='';
    const abort=new AbortController();
    const timer=setTimeout(()=>abort.abort(),8000);
    try{
      if(id==='api'&&!window.ASS_CONFIG?.apiBase)throw Error();
      const r=await fetch(url,{signal:abort.signal,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});
      const value=r.ok&&await read(r);
      if(!value)throw Error();
      el.textContent=value;el.className='good';
    }catch{
      el.textContent='Could not verify';el.className='warn';
      if(id==='api')document.querySelector('#network-help').hidden=false;
    }
    finally{clearTimeout(timer);}
  }));
  document.querySelector('#when').textContent='Last checked '+new Date().toLocaleString();
  button.disabled=false;
  button.textContent='Check again';
}
document.querySelector('#when').textContent='Start a check when you’re ready.';
button.disabled=false;
button.onclick=update;
