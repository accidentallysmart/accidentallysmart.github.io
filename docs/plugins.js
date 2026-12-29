'use strict';
window.AssPlugins=(()=>{
  // These commands are handled by assistant-tools on both clients.
  const tools=[
    ['Web research','Look up public topics and cite sources','/research '],
    ['News','Find recent headlines','/news '],
    ['Weather','Check conditions in a city','/weather '],
    ['Documentation','Find official developer references','/docs '],
    ['Research papers','Search academic literature','/papers '],
    ['Release tracker','Check a public GitHub release','/release '],
    ['Web reader','Read a public HTTPS page','/browse '],
    ['Deep research','Investigate a public topic in depth','/deep '],
    ['AI overview','Compare sources for a public topic','/overview '],
    ['Agent panel','Ask local specialists for different perspectives','/panel '],
    ['Calculator','Evaluate a math expression','/calc '],
    ['Units','Convert measurements','/convert '],
    ['World clock','Find the time in a city','/time '],
    ['JSON','Validate and format JSON','/json '],
    ['JavaScript tests','Check a small JavaScript function','/test '],
    ['Local chat','Skip external lookups for one question','/local ']
  ];
  const marks={github:'GH',gitlab:'GL',slack:'S',linear:'L',gmail:'M',calendar:'31',drive:'D',tasks:'✓',youtube:'▶',outlook:'O',onedrive:'OD',todo:'To'};
  const node=(tag,text,cls)=>{
    const el=document.createElement(tag);
    if(text)el.textContent=text;
    if(cls)el.className=cls;
    return el;
  };
  let generation=0, current;
  function reset(){generation++;current?.replaceChildren();current=null;}
  async function mount(root,{api,open,draft,personal,music}){
    reset();
    const version=generation;
    current=root;
    const active=()=>version===generation;
    const message=node('p','','plug-notice');
    message.setAttribute('role','status');
    const alert=text=>{
      if(!active())return;
      message.textContent=text;
      if(text)message.scrollIntoView({block:'nearest'});
    };
    function button(text,fn,cls=''){
      const b=node('button',text,cls);
      b.type='button';
      b.onclick=async()=>{
        b.disabled=true;alert('');
        try{await fn();}catch(e){alert(e.message||'Please try again.');}
        finally{b.disabled=false;}
      };
      return b;
    }
    const intro=node('div','','plug-intro');
    intro.append(node('small','STEVE  /  SENIOR TECH & EMOTIONAL VALIDATION ENGINE'),node('h1','Plugins'),
      node('p','STEVE picks a specialist for each question. Connect an account for read-only lookups, or start with the tools below.'));
    const search=node('input');
    search.type='search';search.placeholder='Search plugins';search.setAttribute('aria-label',search.placeholder);
    const filters=node('div','','plug-filters'),grid=node('div','','plug-grid');
    const tabs=node('div','','plug-tabs');
    filters.append(tabs,search);
    let filter='All',items=[];
    const empty=node('p','No plugins match your search.');
    function display(){
      for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.textContent===filter));
      let visible=0;
      for(const item of items){
        const match=filter==='All'||filter===item.group||(filter==='Connected'&&item.linked);
        item.card.hidden=!match||!item.text.includes(search.value.trim().toLowerCase());
        if(!item.card.hidden)visible++;
      }
      empty.hidden=!!visible;
    }
    for(const name of ['All','Connected','Accounts','Tools'])tabs.append(button(name,()=>{filter=name;display();}));
    search.oninput=display;
    function card(id,title,description,group,linked,label){
      const box=node('article','','plug-card');
      const head=node('div','','plug-head');
      head.append(node('span',marks[id]||id,'plug-mark'),node('h2',title));
      box.dataset.plugin=id;
      const foot=node('div','','plug-foot');
      foot.append(node('span',label,linked?'plug-linked':''));
      box.append(head,node('p',description),foot);
      grid.append(box);
      items.push({card:box,group,linked,text:(title+' '+description+' '+label).toLowerCase()});
      return {box,foot};
    }
    function render(plugins){
      items=[];grid.replaceChildren();
      card('DC','Discord','Your sign-in account for chats, messages and servers. Sign out to switch accounts.','Accounts',true,'Signed in');
      for(const p of [...plugins].sort((a,b)=>Number(b.linked)-Number(a.linked)||Number(b.ready)-Number(a.ready))){
        const spotify=p.id==='spotify';
        const {box,foot}=card(p.id,p.title,p.detail,'Accounts',p.linked,p.linked?'Linked':p.ready?(spotify?'Music playback':'Read only'):'Host setup needed');
        if(spotify)box.querySelector('.plug-mark').textContent='♫';
        const call=(action,extra={})=>api({action,id:p.id,...extra});
        const update=async()=>{const data=await api({action:'list'});if(active())render(data.plugins);};
        if(spotify && p.linked){
          if(music)foot.append(button('Open player',music.open));
          foot.append(button('Disconnect',async()=>{
            if(!confirm('Disconnect Spotify from this account?'))return;
            await call('disconnect');
            music?.reset();
            await update();
          }));
        }else if(p.linked){
          const preview=node('div','','plug-preview');
          box.append(preview);
          foot.append(button('Preview',async()=>{
            if(preview.childElementCount){preview.replaceChildren();return;}
            const {rows}=await call('read');
            if(active())preview.replaceChildren(...(rows.length?rows:['No items found.']).map(s=>node('p',s)));
          }),button('Disconnect',async()=>{
            if(!confirm('Remove '+p.title+' from this account? Revoke the grant in the provider’s settings as well to remove provider access.'))return;
            await call('disconnect');await update();
          }));
          box.append(node('p','Try “Show my '+p.title+'” in chat. Chat results are saved to that conversation. Previews stay here.','plug-hint'));
        }else if(p.ready){
          foot.append(button('Connect',async()=>{
            const {url}=await call('begin');
            if(!active())return;
            const input=node('input');
            input.placeholder='One-time code';input.autocomplete='off';input.spellcheck=false;input.maxLength=24;
            input.setAttribute('aria-label',p.title+' one-time code');
            foot.replaceChildren(button('Open sign-in ↗',()=>open(url)),input,button('Finish',async()=>{
              await call('confirm',{code:input.value.trim()});input.value='';await update();
            }));
            box.append(node('p','Approve access in your browser, then enter the code here within 10 minutes.','plug-hint'));
            if(personal)await open(url);
          }));
        }
      }
      for(const [title,detail,cmd] of tools){
        const {foot}=card('/'+cmd.charAt(1).toUpperCase(),title,detail,'Tools',false,cmd.trim());
        foot.append(button('Try in chat',()=>draft(cmd)));
      }
      display();
    }
    root.append(intro,filters,message,grid,empty);
    if(personal){
      const more=node('details','','plug-extra');
      more.append(node('summary','Personal AI providers'));
      more.append(node('p','Optional, single-use API access. Only this question goes directly to your provider. Your provider may bill you. Use a model ID your account can access.'));
      const provider=node('select'),model=node('input'),question=node('textarea'),answer=node('pre');
      for(const name of ['Gemini','Anthropic','Mistral','Groq'])provider.add(new Option(name,name));
      provider.setAttribute('aria-label','Provider');model.placeholder='Model ID';model.setAttribute('aria-label','Model ID');
      question.placeholder='Ask one question';question.maxLength=8000;question.setAttribute('aria-label',question.placeholder);
      const submit=button('Enter my key and ask…',async()=>{
        if(!model.value.trim()||!question.value.trim()){answer.textContent='Enter a model ID and question first.';return;}
        answer.textContent='Waiting for approval…';
        try{const result=await personal({provider:provider.value,model:model.value.trim(),question:question.value.trim()});
          if(active())answer.textContent=result?.answer||'Cancelled.';
        }catch(e){answer.textContent=e.message;}
      });
      more.append(provider,model,question,submit,answer);root.append(more);
    }
    render([]);
    try{
      const result=await api({action:'list'});
      if(!Array.isArray(result.plugins))throw Error();
      if(active())render(result.plugins);
    }catch{alert('Account links are unavailable. Check the host backend version and sign-in.');}
  }
  return {mount,reset};
})();
