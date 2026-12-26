'use strict';
(()=>{
  const via=new URLSearchParams(location.search).get('via');
  const key='ass.optInCampaign';
  const valid=code=>typeof code==='string'&&/^[a-f0-9]{24}$/.test(code);
  const api=window.ASS_CONFIG?.apiBase;
  if(!api)return;
  function send(action,code){
    return fetch(api+'/api/campaign',{method:'POST',keepalive:true,redirect:'error',credentials:'omit',
      headers:{'Content-Type':'application/json'},body:JSON.stringify({action,code})}).then(r=>r.ok).catch(()=>false);
  }
  let saved;
  try{saved=sessionStorage.getItem(key);}catch{return;}
  if(via&&!valid(via))return;
  if(!via&&!valid(saved))return;
  const panel=document.createElement('div');
  panel.className='optin-count';
  const info=document.createElement('span');
  const allow=document.createElement('button'),stop=document.createElement('button');
  for(const button of [allow,stop]){button.type='button';button.className='button';}
  function active(){
    info.textContent='Campaign counts are on for this tab. Only the campaign code and event are sent.';
    allow.hidden=true;stop.textContent='Stop counting';
  }
  if(via&&saved!==via){
    sessionStorage.removeItem(key);
    info.textContent='Did this video help? Allow counts for this visit and one Windows download click in this tab. Only the campaign code and event are sent. No account details.';
    allow.textContent='Allow counts';stop.textContent='No thanks';
  }else active();
  panel.append(info,allow,stop);
  const intro=document.querySelector('main .lede,main h1');
  if(intro)intro.after(panel);
  else document.querySelector('main')?.append(panel);
  let stopped=false;
  stop.onclick=()=>{stopped=true;sessionStorage.removeItem(key);panel.remove();};
  allow.onclick=async()=>{
    allow.disabled=true;
    if(await send('visit',via)){
      if(stopped)return;
      sessionStorage.setItem(key,via);active();
    }else{info.textContent='Could not connect. Counts are off.';allow.hidden=true;}
  };
  document.addEventListener('click',event=>{
    if(!event.target.closest('[data-installer]'))return;
    const code=sessionStorage.getItem(key);
    if(valid(code)){
      sessionStorage.removeItem(key);panel.remove();
      send('download',code);
    }
  },true);
})();
