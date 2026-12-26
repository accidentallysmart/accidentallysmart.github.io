'use strict';
const $=id=>document.getElementById(id);
let pending=false;
function render(data){
  $('vote').value=data.mine?.vote||'';
  $('note').value=data.mine?.note||'';
  $('join').checked=data.mine?.waitlist===true;
  const options=Array.from($('vote').options).slice(1);
  $('counts').replaceChildren(...options.map(o=>{
    const el=document.createElement('div'),n=document.createElement('strong');
    el.className='line';n.textContent=data.totals[o.value]||0;
    el.append(o.textContent,n);
    return el;
  }));
  $('owner').hidden=!Array.isArray(data.responses);
  if(data.responses){
    $('waiting').textContent=data.responses.filter(r=>r.waitlist).length+' on the waitlist';
    $('entries').replaceChildren(...data.responses.map(r=>{
      const p=document.createElement('p');
      p.textContent=[r.id,r.waitlist?'Waitlist':'',r.vote,r.note].filter(Boolean).join(' · ');
      return p;
    }));
  }
  $('save').disabled=false;
  $('clear').disabled=!data.mine;
  $('login').hidden=true;
}
async function sync(action){
  if(pending)return;
  pending=true;
  $('entries').replaceChildren();$('owner').hidden=true;
  $('save').disabled=$('clear').disabled=$('refresh').disabled=true;
  $('login').hidden=false;
  try{
    const token=localStorage.getItem('ass_api_token');
    if(!token)throw Error('Sign in to see totals and save. Return here and refresh after signing in.');
    const payload=action==='save'?{action,vote:$('vote').value,note:$('note').value,waitlist:$('join').checked}:{action};
    $('status').textContent='Connecting…';
    const response=await fetch(window.ASS_CONFIG.apiBase+'/api/ideas',{
      method:'POST',credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000),
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(payload)
    });
    if(token!==localStorage.getItem('ass_api_token'))throw Error('Account changed. Refresh to continue.');
    if(!response.ok)throw Error(response.status===401?'Please sign in again.':'Could not save or load your choices. Try again.');
    render(await response.json());
    $('status').textContent=action==='clear'?'Your entry was cleared.':action==='save'?'Saved to your account.':'Your choices are up to date.';
  }catch(error){$('status').textContent=error.message;}
  finally{pending=false;$('refresh').disabled=false;}
}
$('plan').onsubmit=e=>{e.preventDefault();sync('save');};
$('clear').onclick=()=>sync('clear');
$('refresh').onclick=()=>sync('read');
window.addEventListener('storage',e=>{if(!e.key||e.key==='ass_api_token')location.reload();});
sync('read');
