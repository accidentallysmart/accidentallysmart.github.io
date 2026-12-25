'use strict';
(()=>{
  const $=id=>document.getElementById(id);
  const params=new URLSearchParams(location.search);
  const storage='ass_api_token';
  const token=()=>localStorage.getItem(storage);
  const labels={google:'Google',steam:'Steam',discord:'Discord',password:'Password'};
  const storageKey='ass-provider-request';
  let mode='login',busy=false,pending=null,options={},desktop=null,connectDiscord=false;
  function desktopIntent(){
    const key='ass-consumer-intent';
    if(params.get('ass_desktop_login')==='1'){
      const clientState=params.get('client_state'), redirectUri=params.get('redirect_uri');
      const target=new URL(redirectUri);
      if(!/^[A-Za-z0-9_-]{32,100}$/.test(clientState||'')||target.origin+target.pathname!==redirectUri||
          target.protocol!=='http:'||target.hostname!=='127.0.0.1'||Number(target.port)<1024||target.pathname!=='/auth/complete')
        throw Error('Invalid Consumer request. Restart sign-in from the app.');
      sessionStorage.setItem(key,JSON.stringify({clientState,redirectUri,deviceId:params.get('device_id'),
        deviceName:params.get('device_name')?.slice(0,80),until:Date.now()+5*60000}));
      history.replaceState({},'',location.pathname);
    }
    const intent=JSON.parse(sessionStorage.getItem(key)||'null');
    if(!intent||intent.until<Date.now()){sessionStorage.removeItem(key);return;}
    desktop=intent;
    $('desktop').hidden=false;
    $('device').textContent='Continue only if you started sign-in from Consumer on this computer. Device · '+(desktop.deviceName||'Consumer');
  }
  function message(text='',error=false){
    $('message').textContent=text;
    $('message').classList.toggle('error',error);
    if(error) $('message').scrollIntoView({block:'nearest'});
  }
  function show(id){
    for(const name of ['signed-in','signed-out','backup'])$(name).hidden=name!==id;
    $('logout').hidden=id!=='signed-in';
    $('handoff').hidden=!desktop||id!=='signed-in';
  }
  function form(type){
    mode=type;
    show('signed-out');
    $('entry').reset();
    $('enter').textContent=$('form-title').textContent=type==='register'?'Create account':type==='login'?'Sign in':'Reset password';
    $('switch').textContent=type==='login'?'Create account':'Sign in';
    $('rules').hidden=type!=='register';
    $('recover-label').hidden=type!=='recover';
    $('forgot').hidden=type!=='login';
    $('recovery').required=type==='recover';
    $('password').autocomplete=type==='login'?'current-password':'new-password';
    $('pw-label').textContent=type==='recover'?'New password':'Password';
    $('alternatives').hidden=!!pending||connectDiscord;
    $('pending').hidden=!$('alternatives').hidden;
    $('forgot').hidden=type!=='login'||!!pending;
    if(pending||connectDiscord){
      const provider=pending?labels[pending.provider]:'Discord';
      $('pending-name').textContent=provider+' verified';
      $('pending-detail').textContent=(pending?.name||$('profile').textContent)+' · This sign-in will open your chats, servers and files. Only connect an account you own.';
      $('form-title').textContent=type==='register'?'Create account':'Connect your account';
      $('enter').textContent=(type==='register'?'Create and connect ':'Connect ')+provider;
      $('handle').value=type==='register'?'':pending?.handle||'';
      $('handle').readOnly=!!pending?.handle;
      $('switch').hidden=!!pending?.handle||connectDiscord;
    }
    message(type==='login'?(pending?'Confirm your existing username and password to finish linking.':'Use your username or a connected sign-in.'):type==='register'?'Choose your own username and a unique passphrase.':'Enter your recovery code and choose a new password.');
  }
  async function call(action,data={}){
    const existing=token();
    const path=action==='logout'?'/auth/logout':action==='handoff'?'/auth/desktop-handoff':'/api/accounts';
    const response=await fetch(window.ASS_CONFIG.apiBase+path,{
      method:'POST',headers:{'Content-Type':'application/json',...(existing?{Authorization:'Bearer '+existing}:{})},
      body:JSON.stringify({action,...data}),credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(15000)
    });
    const result=await response.json();
    if(!response.ok)throw Object.assign(Error(result.error||'Account unavailable.'),{status:response.status});
    return result;
  }
  async function run(work){
    if(busy)return;
    busy=true;
    const controls=[...document.querySelectorAll('button,input')];
    controls.forEach(el=>el.disabled=true);
    message('Working…');
    try{await work();}
    catch(e){message(e instanceof TypeError?'Could not reach the account service. Check your connection and visit /status/ for browser permission help.':e.message,true);}
    finally{busy=false;controls.forEach(el=>el.disabled=false);}
  }
  function submit(id,work){
    $(id).onsubmit=e=>{e.preventDefault();run(async()=>{
      const input=$(id).querySelector('input[type=password]');
      const result=await work(input.value);
      $(id).reset();
      if(result.accessToken) {
        saveLogin(result);
        if(result.recovery){
          $('recovery-code').textContent=result.recovery;
          show('backup'); message('Signed in as '+result.handle+'.');
        } else await afterLogin();
      } else await load();
    });};
  }
  function saveLogin(result){
    localStorage.removeItem('ass_me_cache_v1');
    localStorage.setItem(storage,result.accessToken);
    pending=null;
    connectDiscord=false;
    sessionStorage.removeItem('clip-link-handle');
  }
  function startProvider(provider,handle=''){
    run(async()=>{
      const clientState=makeBrowserState(),connect=!!handle;
      const result=await call('provider-start',{provider,clientState,connect});
      sessionStorage.setItem(storageKey,JSON.stringify({clientState,handle,clip:params.has('clip')}));
      if(provider==='google'){
        sessionStorage.setItem('ass-google-start',JSON.stringify({...result,connect}));
        location.assign('/account/google/');
      }else{
        if(new URL(result.url).origin!=='https://steamcommunity.com')throw Error('Unexpected Steam destination.');
        location.assign(result.url);
      }
    });
  }
  function connections(profile){
    const select=$('disconnect-method');
    const panel=$('other-connections');
    panel.replaceChildren();
    select.replaceChildren();
    for(const provider of ['discord','google','steam']){
      if(profile[provider]){
        select.add(new Option(labels[provider],provider));
        if(provider==='discord')continue;
        const line=document.createElement('p');
        line.textContent=labels[provider]+' connected · '+profile[provider];
        panel.appendChild(line);
      }else if(profile.handle&&options[provider]){
        const button=document.createElement('button');
        button.dataset.provider=provider;
        button.textContent='Connect '+labels[provider]+' ↗';
        button.onclick=()=>startProvider(provider,profile.handle);
        panel.appendChild(button);
      }
    }
    $('unlink').hidden=!select.length;
    $('import-panel').hidden=!profile.handle||profile.method!=='discord';
  }
  async function start(){
    desktopIntent();
    const ticket=new URLSearchParams(location.hash.slice(1)).get('proof');
    if(ticket)history.replaceState({},'',location.pathname);
    options=await call('providers').catch(()=>({}));
    document.querySelectorAll('[data-provider]').forEach(button=>{
      button.hidden=!options[button.dataset.provider];
      button.onclick=()=>startProvider(button.dataset.provider);
    });
    if(ticket){
      const attempt=JSON.parse(sessionStorage.getItem(storageKey)||'null');
      sessionStorage.removeItem(storageKey);
      try{
        if(!attempt)throw Error('Start sign-in from this browser.');
        const result=await call('provider-login',{clientState:attempt.clientState,ticket});
        if(attempt.clip)params.set('clip','1');
        if(result.accessToken){saveLogin(result);return afterLogin();}
        pending={...result,handle:attempt.handle};
        return form('login');
      }catch(e){await load();throw e;}
    }
    await load();
    if(params.get('login')==='failed')message('Sign-in was canceled or expired. Try again.',true);
  }
  async function afterLogin(){
    if(params.has('clip')) {location.replace('/clip/?mine');return;}
    if(params.has('recover')) {location.replace('/account/');return;}
    await load();
  }
  async function load(){
    if(params.has('recover'))return form('recover');
    if(!token())return form(params.has('signup')?'register':'login');
    let profile;
    try{profile=await call('profile');}
    catch(e){
      if(e.status!==401)throw e;
      localStorage.removeItem(storage);
      form('login');return;
    }
    show('signed-in');
    $('method').textContent=labels[profile.method]+' sign-in';
    $('profile').textContent=profile.display||profile.currentDiscord;
    $('tag').textContent=profile.handle;
    $('settings').hidden=!profile.handle;
    connections(profile);
    $('handoff').textContent='Continue as '+(profile.handle||profile.currentDiscord);
    $('link').hidden=!!profile.handle||profile.method!=='discord';
    $('link-handle').value=sessionStorage.getItem('clip-link-handle')||'';
    if(profile.discord)sessionStorage.removeItem('clip-link-handle');
    if(profile.method==='discord'&&profile.handle&&!profile.serversSaved){
      // Refresh the read-only community list when connecting for the first time.
      fetch(window.ASS_CONFIG.apiBase+'/api/me',{headers:{Authorization:'Bearer '+token()},
        credentials:'omit',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)}).catch(()=>{});
    }
    $('connect').textContent=profile.method==='discord'?'Verify Discord again ↗':profile.discord?'Switch to Discord sign-in ↗':'Connect Discord ↗';
    $('identity').textContent=profile.discord?'Discord connected · '+profile.discord:
      profile.method==='discord'?'Signed into Discord as '+profile.currentDiscord+'. Enter your own existing site account below to connect it.':
      'Choose a sign-in below and confirm your password to connect it to this username.';
    message(profile.handle?'Signed in as '+profile.handle+'.':'Discord verified. Create or connect a site username below.');
  }
  document.querySelectorAll('.discord').forEach(el=>el.onclick=()=>{
    const state=makeBrowserState();
    if($('tag').textContent)sessionStorage.setItem('clip-link-handle',$('tag').textContent);
    sessionStorage.setItem('ass_oauth_browser_state',state);
    sessionStorage.setItem('account-login-state',state);
    sessionStorage.removeItem('arcade-login-state');
    sessionStorage.removeItem('paste-return');
    location.assign(window.ASS_CONFIG.apiBase+'/auth/login?client_state='+encodeURIComponent(state));
  });
  $('switch').onclick=()=>form(mode==='login'?'register':'login');
  $('new-account').onclick=()=>{connectDiscord=true;form('register');};
  $('forgot').onclick=()=>form('recover');
  $('copy').onclick=async()=>{
    try{await navigator.clipboard.writeText($('recovery-code').textContent);message('Copied. Store the code privately.');}
    catch{message('Select and copy the recovery code.',true);}
  };
  $('saved').onclick=()=>{ $('recovery-code').textContent='';run(afterLogin); };
  $('logout').onclick=()=>run(async()=>{
    await call('logout');
    localStorage.removeItem(storage);localStorage.removeItem('ass_me_cache_v1');
    location.replace('/account/');
  });
  $('handoff').onclick=()=>run(async()=>{
    if(!desktop||desktop.until<=Date.now())throw Error('Start sign-in again from Consumer.');
    const result=await call('handoff',{...desktop,consumer:true});
    if(!result.code||result.clientState!==desktop.clientState||result.redirectUri!==desktop.redirectUri)
      throw Error('Could not verify your Consumer request.');
    const url=new URL(desktop.redirectUri);
    url.searchParams.set('oauth_code',result.code);
    url.searchParams.set('oauth_state',desktop.clientState);
    sessionStorage.removeItem('ass-consumer-intent');
    location.replace(url.href);
  });
  submit('entry',password=>call(pending&&mode==='login'?'link':mode,{handle:$('handle').value,
    password,newPassword:password,recovery:$('recovery').value,claim:pending?.claim,connectDiscord}));
  submit('link',password=>call('link',{handle:$('link-handle').value,password}));
  submit('unlink',password=>call('unlink',{password,provider:$('disconnect-method').value}));
  $('import').onsubmit=e=>{
    e.preventDefault();
    run(async()=>{
      const result=await call('import',{password:$('import').querySelector('input').value});
      $('import').reset();
      message('Imported '+result.chats+' chats, '+result.items+' workspace items and '+result.hosts+' server hosts.');
    });
  };
  submit('display',password=>call('display',{password,display:$('display-name').value}));
  submit('change',password=>call('password',{password,newPassword:$('new-password').value}));
  window.addEventListener('storage',e=>{if(!e.key||e.key===storage)location.reload();});
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
  run(start);
})();
