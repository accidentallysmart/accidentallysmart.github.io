'use strict';
// Load Google's client only on the dedicated screen, away from the site
// password, recovery code and account settings forms.
(()=>{
  const status=document.getElementById('status');
  const target=document.getElementById('google-button');
  const context=JSON.parse(sessionStorage.getItem('ass-google-start')||'null');
  sessionStorage.removeItem('ass-google-start');
  if(!context?.nonce||!context.clientId){
    status.textContent='Start Google sign-in from your account page.';
    return;
  }
  const script=document.createElement('script');
  script.src='https://accounts.google.com/gsi/client';
  script.onerror=()=>{status.textContent='Google could not load. Go back and try again.';};
  script.onload=()=>{
    status.textContent=context.connect?'Choose the Google account you want to connect.':'Choose a Google account to continue.';
    google.accounts.id.initialize({client_id:context.clientId,nonce:context.nonce,auto_select:false,
      callback:async({credential})=>{
        target.hidden=true;
        status.textContent='Verifying your Google account…';
        try{
          const response=await fetch(window.ASS_CONFIG.apiBase+'/api/accounts',{
            method:'POST',headers:{'Content-Type':'application/json'},credentials:'omit',redirect:'error',
            body:JSON.stringify({action:'provider-google',nonce:context.nonce,credential}),signal:AbortSignal.timeout(20000)
          });
          const data=await response.json();
          if(!response.ok||!data.ticket)throw Error();
          location.replace('/account/#proof='+encodeURIComponent(data.ticket));
        }catch{status.textContent='Google sign-in could not be verified. Go back and try again.';}
      }
    });
    google.accounts.id.renderButton(target,{theme:'outline',size:'large',text:'continue_with'});
  };
  document.head.appendChild(script);
})();
