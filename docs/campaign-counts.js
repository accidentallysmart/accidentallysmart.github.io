'use strict';
(()=>{
  const via=new URLSearchParams(location.search).get('via');
  const key='ass.optInCampaign.v2';
  const valid=code=>typeof code==='string'&&/^[a-f0-9]{24}$/.test(code);
  const api=window.ASS_CONFIG?.apiBase;
  if(!api)return;
  function request(data){
    return fetch(api+'/api/campaign',{method:'POST',keepalive:true,redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',
      headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}).then(r=>r.ok?r.json():null).catch(()=>null);
  }
  const saved=()=>{
    try{
      const value=JSON.parse(sessionStorage.getItem(key));
      if(valid(value?.code)&&Date.now()<value.until)return value;
      sessionStorage.removeItem(key);
    }catch{}
  };
  const topic=({crash:'crash',lab:'server','blocker-test':'filter',domains:'domains',ca:'domains',us:'domains'})[location.pathname.split('/')[1]];
  const main=document.querySelector('main');
  if(!main)return;
  if(topic){
    const options=document.createElement('div'),show=document.createElement('button');
    options.className='optin-count';show.type='button';show.className='button';
    show.textContent='Check related tools and partner links';
    options.append(show);main.append(options);
    show.onclick=async()=>{
      show.disabled=true;
      const data=await request({action:'offer',topic});
      if(!data?.partner&&!data?.shop){options.textContent=data?'No paid recommendations available.':'Could not load options.';return;}
      options.replaceChildren();
      if(data.shop){
        const a=document.createElement('a');a.href='/dashboard/';a.textContent='View products in My Domains';options.append(a);
      }
      if(data.partner){
        const {url,param,host}=data.partner,dest=new URL(url);
        if(dest.protocol!=='https:'||dest.hostname!==host)return;
        const note=document.createElement('span'),a=document.createElement('a');
        note.textContent='We may earn a commission if you buy through this link. ';
        a.href=dest.href;a.rel='sponsored noopener noreferrer';a.target='_blank';a.textContent='Visit '+host;
        options.append(note,a);
        if(param&&saved()){
          const label=document.createElement('label'),input=document.createElement('input');
          input.type='checkbox';label.append(input,' Share this video code with '+host+' for purchase tracking.');
          options.append(label);
          a.onclick=()=>{
            const link=new URL(url),code=saved()?.code;
            if(input.checked&&valid(code))link.searchParams.set(param,code);
            a.href=link.href;
            setTimeout(()=>{a.href=url;},0);
          };
        }
      }
    };
  }
  if(via&&!valid(via)||!via&&!saved())return;
  const panel=document.createElement('div');
  panel.className='optin-count';
  const info=document.createElement('span'),allow=document.createElement('button'),stop=document.createElement('button');
  for(const button of [allow,stop]){button.type='button';button.className='button';}
  function active(){
    info.textContent='Campaign counting is on for this tab for up to 24 hours. You can opt out again before creating an order.';
    allow.hidden=true;stop.textContent='Stop counting';
  }
  if(via&&saved()?.code!==via){
    try{sessionStorage.removeItem(key);}catch{return;}
    info.textContent='Did this video help? Allow one visit and Windows download click to be counted, and link checkout orders and their net proceeds to this video. This tab only, up to 24 hours. Optional.';
    allow.textContent='Allow counts';stop.textContent='No thanks';
  }else active();
  panel.append(info,allow,stop);
  const intro=main.querySelector('.lede,h1');
  if(intro)intro.after(panel);else main.append(panel);
  let stopped=false;
  stop.onclick=()=>{stopped=true;sessionStorage.removeItem(key);panel.remove();};
  allow.onclick=async()=>{
    allow.disabled=true;
    const result=await request({action:'visit',code:via,link:true});
    if(stopped)return;
    if(result?.ok){
      sessionStorage.setItem(key,JSON.stringify({code:via,proof:result.proof,until:Date.now()+86400000}));active();
    }else{info.textContent='Could not connect. Counts are off.';allow.hidden=true;}
  };
  document.addEventListener('click',event=>{
    if(!event.target.closest('[data-installer]'))return;
    const row=saved();
    if(row&&!row.download){
      sessionStorage.setItem(key,JSON.stringify({...row,download:true}));
      request({action:'download',code:row.code});
    }
  },true);
})();
