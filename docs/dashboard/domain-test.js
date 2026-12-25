'use strict';
window.ownerDomainTest=async function(root,api){
  const panel=document.createElement('section');
  panel.className='md-wrap';
  root.append(panel);
  const el=(tag,label)=>{const node=document.createElement(tag);node.textContent=label;panel.append(node);return node;};
  function button(title,payload){
    const b=el('button',title);
    b.type='button';b.onclick=()=>run(payload());return b;
  }
  async function run(payload){
    panel.inert=true;
    try{
      const {enabled,order}=await api('/api/domains/test',{method:'POST',body:JSON.stringify(payload)});
      panel.replaceChildren();
      el('small','OWNER ONLY · PROVIDER SANDBOXES');
      if(!enabled){el('p','PayPal and Dynadot test accounts are disconnected. See the private Domain sales guide.');return;}
      el('p','Only sandbox accounts and generated names. Provider tests stay separate from the practice list.');
      if(order)el('h3',order.name+' · $'+order.value+' USD · '+order.status);
      if(!order||order.status==='registered'){
        const select=el('select','');select.setAttribute('aria-label','Test extension');
        for(const t of ['com','net','org','xyz','dev'])select.add(new Option('.'+t,t));
        button('Create sandbox order',()=>({action:'start',tld:select.value}));
      }else{
        if(order.status==='awaiting'&&/^https:\/\/www\.sandbox\.paypal\.com\/checkoutnow\?token=[A-Z0-9]+$/.test(order.approval)){
          button('Open PayPal sandbox',()=>({})).onclick=()=>window.open(order.approval,'_blank','noopener,noreferrer');
          button('Capture and register in sandbox',()=>({action:'finish',name:order.name}));
        }else el('p','Check this order in both sandboxes before clearing. Registration will not be retried.');
        button('Clear after checking',()=>({action:'discard',name:order.name}));
      }
    }catch(error){el('p',error.message);}
    finally{panel.inert=false;}
  }
  await run({action:'status'});
};
