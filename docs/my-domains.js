'use strict';
window.AssDomains=(()=>{
  let generation=0,root;
  // Desktop builds without the website region selector use the API's USD prices.
  const usd={currency:'USD',amount:n=>'$'+(n/100).toFixed(2),
    quote:(start,annual,years)=>({start,annual,total:start+(years-1)*annual})};
  function reset(){generation++;root?.replaceChildren();root=null;}
  async function mount(target,api){
    reset();
    root=target;
    const id=generation;
    const regions=window.DomainRegions;
    let region=regions?.current(),market=regions?.pricing(region) || usd;
    const el=(tag,text,style)=>{
      const node=document.createElement(tag);
      if(text!==undefined)node.textContent=text;
      if(style)node.className=style;
      return node;
    };
    function button(title,action,style){
      const b=el('button',title,style);
      b.type='button'; b.onclick=action;
      return b;
    }
    const shop=el('section',undefined,'md-wrap');
    shop.hidden=true;
    const box=el('div',undefined,'md-wrap');
    box.innerHTML='<small>DOMAIN LAB &nbsp; / &nbsp; SIMULATION</small><h1>My Domains</h1>'+
      '<p>Practice with sample names. No real registration, PayPal charge or DNS change. Use example data only. Your account saves the simulation across devices.</p>'+
      '<div class="md-message" role="status"></div><div class="md-body"></div>';
    target.replaceChildren(shop,box);
    const msg=box.querySelector('.md-message'),body=box.querySelector('.md-body');
    let state,busy=false,selected,search='',suffix='com';
    async function send(action,fields={},note=''){
      if(busy||id!==generation)return;
      busy=true;body.inert=true;msg.textContent='Loading…';
      try{
        const next=await api({action,revision:state?.revision,...fields});
        if(id!==generation)return;
        if(next?.mode!=='simulation')throw Error('The domain simulator is unavailable.');
        state=next;
        shop.hidden=!next.shop||!regions;
        if(!shop.hidden){
          const sandbox=next.shop.mode==='sandbox',plus=next.shop.digitalOnly;
          const cta=button(sandbox?'Open provider test':plus?'Open Address Plus':'Buy or renew with PayPal',async()=>{
            cta.disabled=true;
            try{
              const response=await api({action:'checkout'});
              if(id!==generation)return;
              const url=new URL(response.url);
              if(url.protocol!=='https:'||url.origin!==next.shop.origin||
                 ![window.ASS_CONFIG.apiBase,'https://accidentallysmartstuff.ca'].includes(url.origin)||
                 url.pathname!=='/checkout/'||url.username||url.password||url.search||!/^#[a-f0-9-]{36}$/.test(url.hash))throw Error('Unexpected checkout address.');
              const params=new URLSearchParams({ticket:url.hash.slice(1),currency:market.currency});
              try{
                const link=JSON.parse(sessionStorage.getItem('ass.optInCampaign.v2'));
                if(link?.proof&&link.until>Date.now())params.set('referral',link.proof);
              }catch{}
              if(search)params.set('name',search+'.'+suffix);
              url.hash=params.toString();
              location.assign(url.href);
            }catch(err){msg.textContent=err.message;cta.disabled=false;}
          },'md-main');
          if(plus)shop.replaceChildren(el('small','MINECRAFT JAVA'),el('h2','Minecraft Address Plus'),
            el('p',next.shop.paused?'Purchases are paused. Manage your existing pass here.':
              next.shop.monthly?'Reserve one confirmed name and connect your own subdomain. Requires the Windows launcher and IPv6. CA$4.99 per month until cancelled.'+
                (next.shop.giftPrice===0?' You can also send a free 30-day owner gift or redeem a code.':
                  next.shop.giftPrice===499?' Send a 30-day gift for CA$4.99 once or redeem a code.':''):
              'Reserve a confirmed name for 30 days and connect your own subdomain. Requires the Windows launcher and IPv6. No automatic renewal.'),cta);
          else shop.replaceChildren(el('small',sandbox?'OWNER SANDBOX':'DOMAIN REGISTRATION'),
            el('h2',sandbox?'Test checkout and domain management':'Domains and digital products'),
            el('p',sandbox?'Use test accounts and fictional contact information.':'Manage DNS, renew a domain, transfer a name or review products and payments. Practice names below are separate.'),cta);
        }
        if(action==='register')selected=fields.name;
        render();msg.textContent=note;
      }catch(error){
        if(id!==generation)return;
        msg.replaceChildren(document.createTextNode(error.message+' '),button('Refresh',()=>send('list')));
      }finally{busy=false;body.inert=false;}
    }
    function checkout(name,renew){
      const prices=state.prices[name.split('.')[1]], cents=prices[renew?1:0];
      // Only display amounts are localized. Approval sends the original USD quote.
      const {start,annual}=market.quote(...prices,1);
      const card=el('section');
      card.append(el('small','PAYPAL CHECKOUT SIMULATION'),el('h2',name),
        el('p',(renew?'One-year renewal':'First year')+' · '+market.amount(renew?annual:start)+' '+market.currency+'. Following years estimated at '+market.amount(annual)+' each. No automatic renewals.'),
        el('p','This is a practice order. Availability is fictional. No payment details are needed.'),
        button('Simulate approval',()=>send(renew?'renew':'register',{name,cents,confirm:'simulate'},renew?'Test renewal saved.':'Test domain saved.'),'md-main'),
        button('Cancel',render));
      body.replaceChildren(card);
      card.querySelector('button').focus();
    }
    function render(){
      const form=el('form');
      form.innerHTML='<div class="md-line"><label>Sample name<input name="label" required autocomplete="off" maxlength="63" pattern="[a-zA-Z0-9]([a-zA-Z0-9\\-]{0,61}[a-zA-Z0-9])?" placeholder="yourproject"></label><label>Ending<select name="ending"></select></label><button class="md-main">Preview order</button></div><p></p>';
      const field=form.elements.label,ending=form.elements.ending;
      field.value=search;
      for(const key of Object.keys(state.prices))ending.add(new Option('.'+key,key));
      ending.value=suffix;
      if(regions){
        const regionLabel=el('label','Pricing region');
        const select=el('select');
        for(const [key,m] of Object.entries(regions.markets)){
          select.add(new Option(m.country+' · '+m.currency,key));
        }
        select.value=region;
        select.onchange=()=>{
          region=select.value;
          regions.remember(region);
          market=regions.pricing(region);
          render();
          body.querySelector('[name=region]').focus();
        };
        select.name='region';
        regionLabel.append(select);
        form.querySelector('.md-main').before(regionLabel);
      }
      const quote=()=>{
        const [a,b]=state.prices[suffix=ending.value];
        const {amount,quote,currency}=market;
        const {start,annual,total}=quote(a,b,3);
        const note=region==='ca'?' · Planning rate CA$'+(market.rate/100).toFixed(2)+' per US$1.00':'';
        form.querySelector('p').textContent=amount(start)+' first year   /   '+amount(annual)+' per renewal year   /   '+amount(total)+' over 3 years · '+currency+note;
      };
      field.oninput=()=>search=field.value;
      ending.onchange=quote;quote();
      form.onsubmit=e=>{
        e.preventDefault();
        const name=field.value.toLowerCase()+'.'+suffix;
        if(state.items.some(d=>d.name===name)){selected=name;render();msg.textContent='Already in your test list.';return;}
        checkout(name,false);
      };
      const list=el('div',undefined,'md-list');
      list.append(el('h2','Saved names · '+state.items.length),button('Refresh',()=>send('list')));
      body.replaceChildren(form,list);
      if(!state.items.length){body.append(el('p','Preview an order to try DNS records and renewals.'));return;}
      const item=state.items.find(d=>d.name===selected)||state.items[0];
      const {name,records,servers,locked,expires}=item;
      for(const d of state.items)list.append(button(d.name,()=>{selected=d.name;render();},d===item?'md-chosen':''));
      const details=el('section');
      body.append(details);
      const modify=(action,data={})=>send(action,{name,...data},'Simulation saved.');
      const days=Math.ceil((expires-Date.now())/86400000);
      details.append(el('h2',name),el('p','Test expiry · '+new Date(expires).toISOString().slice(0,10)+(days<=30?(days<=0?' · Expired':' · Renewal due soon'):'')+'    /    Transfer '+(locked?'locked':'unlocked')),
        button('Renew for '+market.amount(market.quote(...state.prices[name.split('.')[1]],1).annual)+(region?' '+market.currency:''),()=>checkout(name,true)),
        button(locked?'Unlock transfer':'Lock transfer',()=>modify('lock')));
      const ns=el('form');
      ns.innerHTML='<label>Nameservers<input name="servers" placeholder="Default DNS" maxlength="1024"></label><p>Separate 2–4 names with spaces. Clear to restore default DNS.</p><button>Save nameservers</button>';
      ns.elements.servers.value=servers.join(' ');
      ns.onsubmit=e=>{e.preventDefault();modify('servers',{servers:ns.elements.servers.value});};
      details.append(ns,el('h3','DNS records'));
      if(servers.length)details.append(el('p','Records are inactive while custom nameservers are selected.'));
      for(const r of records){
        const row=el('div',undefined,'md-line');
        const text=r.type==='Minecraft'?'SRV   _minecraft._tcp'+(r.key==='@'?'':'.'+r.key)+' → 0 5 '+r.port+' '+r.value+'.':r.type+'   '+r.key+' → '+r.value;
        row.append(el('code',text),button('Delete',()=>modify('deleteRecord',{id:r.id})));
        details.append(row);
      }
      if(!servers.length){
        const add=el('form');
        add.innerHTML='<div class="md-line"><label>Type<select name="type"><option>A</option><option>AAAA</option><option>CNAME</option><option value="Minecraft">Minecraft Java (SRV)</option></select></label><label>Host<input name="key" required value="@" maxlength="63"></label><label>Target<input name="value" required maxlength="253"></label><label hidden>Port<input type="number" name="port" required value="25565" min="1" max="65535"></label><button>Add record</button></div><p></p>';
        const f=add.elements;
        f.type.onchange=()=>{
          const type=f.type.value;
          f.port.parentNode.hidden=f.port.disabled=type!=='Minecraft';
          f.value.placeholder=({A:'192.0.2.1',AAAA:'2001:db8::1'})[type]||'node.example.org';
          add.querySelector('p').textContent=type==='Minecraft'?'Use play for play.'+name+' and point it to a server hostname.':type==='CNAME'?'Use a subdomain such as www and a target hostname.':'Use @ for the root or a label like play.';
        };
        f.type.onchange();
        add.onsubmit=e=>{e.preventDefault();modify('record',{type:f.type.value,key:f.key.value,value:f.value.value,port:Number(f.port.value)});};
        details.append(add);
      }
      const remove=button('Remove test domain',()=>{
        remove.replaceWith(button('Confirm removal of '+name,()=>modify('remove')),button('Keep',render));
      });
      details.append(remove);
    }
    try{
      const handoff=JSON.parse(sessionStorage.getItem('ass.domain.handoff'));
      sessionStorage.removeItem('ass.domain.handoff');
      if(handoff&&Date.now()-handoff.time<300000&&/^[a-z0-9-]{1,63}$/.test(handoff.label)&&/^(com|net|org|xyz|dev)$/.test(handoff.suffix)){
        search=handoff.label;suffix=handoff.suffix;
      }
    }catch{}
    await send('list');
  }
  return {mount,reset};
})();
