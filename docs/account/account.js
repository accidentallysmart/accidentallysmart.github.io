'use strict';
(()=>{
  const $=id=>document.getElementById(id);
  const params=new URLSearchParams(location.search);
  const storage='ass_api_token';
  const token=()=>localStorage.getItem(storage);
  let mode='login',busy=false;
  function message(text='',error=false){
    $('message').textContent=text;
    $('message').classList.toggle('error',error);
    if(error) $('message').scrollIntoView({block:'nearest'});
  }
  function show(id){
    for(const name of ['signed-in','signed-out','backup'])$(name).hidden=name!==id;
    $('logout').hidden=id!=='signed-in';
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
    message(type==='login'?'Use your AccidentallySmart @username or Discord.':type==='register'?'Choose your own username and a unique passphrase.':'Enter your recovery code and choose a new password.');
  }
  async function call(action,data={}){
    const existing=token();
    const response=await fetch(window.ASS_CONFIG.apiBase+(action==='logout'?'/auth/logout':'/api/accounts'),{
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
    catch(e){message(e instanceof TypeError?'The account service is unavailable. Check your connection and try again.':e.message,true);}
    finally{busy=false;controls.forEach(el=>el.disabled=false);}
  }
  function submit(id,work){
    $(id).onsubmit=e=>{e.preventDefault();run(async()=>{
      const input=$(id).querySelector('input[type=password]');
      const result=await work(input.value);
      $(id).reset();
      if(result.accessToken) {
        localStorage.removeItem('ass_me_cache_v1');
        localStorage.setItem(storage,result.accessToken);
        if(result.recovery){
          $('recovery-code').textContent=result.recovery;
          show('backup'); message('Signed in as '+result.handle+'.');
        } else await afterLogin();
      } else await load();
    });};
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
    $('method').textContent=profile.method==='password'?'Site account':'Discord sign-in';
    $('profile').textContent=profile.display||profile.currentDiscord;
    $('tag').textContent=profile.handle;
    $('settings').hidden=!profile.handle;
    $('unlink').hidden=!profile.discord;
    $('link').hidden=!!profile.handle||profile.method!=='discord';
    $('link-handle').value=sessionStorage.getItem('clip-link-handle')||'';
    if(profile.discord)sessionStorage.removeItem('clip-link-handle');
    $('connect').hidden=!!profile.discord && profile.method==='discord';
    $('connect').textContent=profile.method==='discord'?'Verify Discord again ↗':profile.discord?'Switch to Discord sign-in ↗':'Connect Discord ↗';
    $('identity').textContent=profile.discord?'Discord connected · '+profile.discord:
      profile.method==='discord'?'Signed into Discord as '+profile.currentDiscord+'. Enter your own existing site account below to connect it.':
      'Sign in to Discord and confirm your site password to connect this @username.';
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
  $('new-account').onclick=()=>form('register');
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
  submit('entry',password=>call(mode,{handle:$('handle').value,password,newPassword:password,recovery:$('recovery').value}));
  submit('link',password=>call('link',{handle:$('link-handle').value,password}));
  submit('unlink',password=>call('unlink',{password}));
  submit('display',password=>call('display',{password,display:$('display-name').value}));
  submit('change',password=>call('password',{password,newPassword:$('new-password').value}));
  window.addEventListener('storage',e=>{if(!e.key||e.key===storage)location.reload();});
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
  run(load);
})();
