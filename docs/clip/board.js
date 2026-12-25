'use strict';
(() => {
  const el = id => document.getElementById(id);
  const query = new URLSearchParams(location.search);
  const scope = query.has('pair') ? 'secure' : query.has('mine') ? 'mine' : 'community';
  el(scope).setAttribute('aria-current','page');
  if (scope==='secure') return;
  const mine = scope === 'mine';
  const field=el('post'), label=el('device'), error=el('board-error');
  const read=k=>{try {return localStorage.getItem(k)||'';} catch{return '';}};
  function save(k,value) {try {localStorage.setItem(k,value);}catch{}}
  const auth = ()=>mine ? read('ass_api_token') : '';
  let revision='', timer, generation=0, pending=false;
  let receipts={};
  try { receipts=JSON.parse(read('clip-receipts')||'{}')||{}; } catch {}
  const hint = new URLSearchParams(location.hash.slice(1)).get('device');
  if (/^[a-z0-9][a-z0-9_.-]{0,31}$/i.test(hint||'')) {
    save('clip-device',hint);
    history.replaceState(null,'',location.pathname+location.search);
  }
  label.value=read('clip-device')||hint||'';
  label.onchange=()=>{if (label.checkValidity()) save('clip-device',label.value);};
  el('board').hidden=false;
  el('notice').textContent=mine ? 'Private · Only your account can see this board.' :
    'Public · Anyone on the internet can read and post here. No login or PIN.';
  el('share').textContent=mine ? 'Save privately' : 'Post publicly';
  el('workspace').hidden=mine;
  el('discord').onclick=()=>{
    const state=makeBrowserState();
    sessionStorage.setItem('ass_oauth_browser_state',state);
    sessionStorage.setItem('clip-login-state',state);
    sessionStorage.removeItem('arcade-login-state');
    sessionStorage.removeItem('paste-return');
    location.assign(window.ASS_CONFIG.apiBase+'/auth/login?client_state='+encodeURIComponent(state));
  };
  function update() {
    const bytes=new TextEncoder().encode(field.value).length;
    el('size').textContent=(bytes/1024).toFixed(1)+' / 32 KB';
    el('share').disabled=pending || !field.value.trim() || bytes>32768;
  }
  field.oninput=update;
  el('board-paste').onclick=async()=>{
    try {
      const text=await navigator.clipboard.readText();
      field.setRangeText(text,field.selectionStart,field.selectionEnd,'end');
      update();
    } catch {error.textContent='Paste with Ctrl+V in the text box.';}
    field.focus();
  };
  function part(tag,text) {
    const node=document.createElement(tag);
    node.textContent=text;
    return node;
  }
  function render(items) {
    revision=items.map(p=>p.id).join('.');
    const posts=el('posts');
    posts.replaceChildren();
    if (!items.length) posts.append(part('p',mine?'Your clipboard is empty.':'No public posts yet.'));
    if (!mine) {
      receipts=Object.fromEntries(items.filter(p=>receipts[p.id]).map(p=>[p.id,receipts[p.id]]));
      save('clip-receipts',JSON.stringify(receipts));
    }
    for (const item of items) {
      const card=part('article',''), row=part('div',''), tools=part('div','');
      row.className='row';
      tools.className='board-tools';
      row.append(part('b',item.name),part('small',new Date(item.time).toLocaleString(undefined,{dateStyle:'short',timeStyle:'short'})));
      const pre=part('pre',item.text), copy=part('button','Copy');
      copy.onclick=async()=>{
        try {
          await navigator.clipboard.writeText(item.text);
          copy.textContent='Copied';
          setTimeout(()=>copy.textContent='Copy',1700);
        } catch {
          const range=document.createRange(); range.selectNodeContents(pre);
          getSelection().removeAllRanges(); getSelection().addRange(range);
          error.textContent='Press Ctrl+C to copy the selected post.';
        }
      };
      tools.append(copy);
      if (mine || receipts[item.id]) {
        const remove=part('button','Delete');
        remove.onclick=()=>run('remove',{id:item.id,receipt:mine?undefined:receipts[item.id]});
        tools.append(remove);
      }
      card.append(row,pre,tools);
      posts.append(card);
    }
  }
  function signedOut() {
    revision='';
    el('posts').replaceChildren();
    el('workspace').hidden=true;
    el('signin').hidden=false;
    el('notice').textContent='Private · Sign in to see your clipboard.';
  }
  async function run(op='read',params={}) {
    if (pending) return;
    clearTimeout(timer);
    const token=auth(), id=++generation;
    if (mine&&!token) return signedOut();
    if(op!=='read'){pending=true;error.textContent='';update();}
    try {
      const response=await fetch(window.ASS_CONFIG.apiBase+'/api/clipboard',{
        method:'POST',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',redirect:'error',
        headers:{'Content-Type':'application/json',...(mine?{Authorization:'Bearer '+token}:{})},
        body:JSON.stringify({action:'board-'+op,scope,revision,...params}),signal:AbortSignal.timeout(9000)
      });
      const data=await response.json();
      if(id!==generation||token!==auth()) return;
      if(mine && response.status===401) return signedOut();
      if(!response.ok || data.scope!==scope) throw Error(data.error||'Board unavailable.');
      el('workspace').hidden=false;
      el('signin').hidden=true;
      if(mine) el('notice').textContent='Private · Only your account ('+data.profile+') can see this board.';
      if(data.posted) receipts[data.posted]=data.receipt;
      if(op==='post' && field.value===params.text) {field.value='';update();}
      if(!data.unchanged) render(data.posts);
      if(el('connection').textContent==='Reconnecting…')error.textContent='';
      el('connection').textContent='Live';
    } catch(e) {
      if(id!==generation)return;
      if(op==='read')el('connection').textContent='Reconnecting…';
      error.textContent=e instanceof TypeError ? 'Can’t reach the API. Check your connection and browser local network permission.' : e.message;
    } finally {
      if(id===generation) {
        pending=false;
        update();
        if(!document.hidden && el('signin').hidden) timer=setTimeout(()=>run(),el('connection').textContent==='Live'?2400:8000);
      }
    }
  }
  el('publish').onsubmit=e=>{
    e.preventDefault();
    if (el('share').disabled) return;
    save('clip-device',label.value);
    run('post',{name:label.value,text:field.value});
  };
  function reset() {
    if(!mine)return;
    ++generation;
    pending=false;
    field.value='';
    signedOut();
    run();
  }
  addEventListener('storage',e=>{if(!e.key||e.key==='ass_api_token') reset();});
  addEventListener('pageshow',e=>{if(e.persisted)mine?reset():run();});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)run();else clearTimeout(timer);});
  update();
  run();
})();
