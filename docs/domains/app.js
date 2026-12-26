'use strict';
(() => {
  const {region,route}=document.documentElement.dataset;
  const {pricing,current,remember}=window.DomainRegions;
  const preferred=current();
  if(route==='domains' && preferred!==region){
    location.replace('/'+preferred+'/'+location.search+location.hash);
    return;
  }
  const {currency,quote,amount}=pricing(region);
  const byId=id=>document.getElementById(id);
  const label=byId('label'),years=byId('years'),hint=byId('hint');
  const suggestions=byId('suggestions'),review=byId('review');
  const dialog=document.querySelector('dialog');
  const rows=[...document.querySelectorAll('tr[data-ending]')];
  const help=hint.textContent;
  const text=(id,value)=>{byId(id).textContent=value;};
  const selected=()=>document.querySelector('input[name="ending"]:checked');

  // Send only the explicit switch to the next page in this tab, never a URL or API.
  const key='ass.pricing.switch';
  try {
    const state=JSON.parse(sessionStorage.getItem(key));
    sessionStorage.removeItem(key);
    if(state?.to===region && Date.now()-state.time<30000){
      if(typeof state.label==='string')label.value=state.label.slice(0,63);
      if([...years.options].some(o=>o.value===state.years))years.value=state.years;
      const row=rows.find(r=>r.dataset.ending===state.ending);
      if(row)row.querySelector('input').checked=true;
    }
  } catch {}
  document.querySelectorAll('.regions a').forEach(link=>{
    link.addEventListener('click',event=>{
      if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
      if(link.dataset.region===region){event.preventDefault();return;}
      try {
        sessionStorage.setItem(key,JSON.stringify({to:link.dataset.region,time:Date.now(),
          label:label.value,years:years.value,ending:selected().value}));
      } catch {}
    });
  });

  function update(){
    const name=label.value.trim().toLowerCase();
    const valid=!name||/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(name);
    label.setAttribute('aria-invalid',String(!valid));
    hint.textContent=valid?help:'Use letters, digits and internal hyphens only. Leave off the extension.';
    review.disabled=!valid;
    const count=Number(years.value),term=years.selectedOptions[0].textContent;
    text('term',term);
    for(const row of rows){
      const {cents,renew,ending}=row.dataset;
      const {start,annual,total}=quote(Number(cents),Number(renew),count);
      row.querySelector('span').textContent=valid?name:'';
      row.cells[3].textContent=amount(total);
      if(!row.querySelector('input').checked)continue;
      const domain=(valid && name || label.placeholder)+'.'+ending;
      byId('renew-row').hidden=count===1;
      const renewals=(count-1)+' renewal'+(count>2?'s':'')+' × '+amount(annual);
      const renewed=amount(total-start);
      text('domain',valid?domain:'Check the name');
      text('start',amount(start));
      text('renew-label',renewals);
      text('renew',renewed);
      text('duration','Total for '+term);
      text('total',amount(total));
      text('review-name',domain);
      text('review-first',amount(start));
      text('review-years',count===1?'Renewals included':renewals);
      text('review-renew',count===1?'None':renewed);
      text('review-term',term+' · '+currency);
      text('review-total',amount(total));
    }
  }
  for(const row of rows){
    const radio=row.querySelector('input');
    radio.disabled=false;
    radio.addEventListener('change',update);
    row.addEventListener('click',event=>{
      if(!event.target.closest('label'))radio.click();
    });
  }
  document.querySelector('a[href="/dashboard/#domains"]')?.addEventListener('click',()=>{
    const value=label.value.trim().toLowerCase();
    if(value&&label.getAttribute('aria-invalid')!=='true'){
      try{sessionStorage.setItem('ass.domain.handoff',JSON.stringify({time:Date.now(),label:value,suffix:selected().value}));}catch{}
    }
  });
  review.onclick=()=>dialog.showModal();
  label.addEventListener('input',()=>{suggestions.replaceChildren();update();});
  years.addEventListener('change',update);
  byId('suggest').onclick=()=>{
    suggestions.replaceChildren();
    const seed=label.value.trim().toLowerCase();
    if(seed && label.getAttribute('aria-invalid')==='true'){label.focus();return;}
    const pick=list=>list[Math.floor(Math.random()*list.length)];
    const stem=seed.slice(0,51).replace(/-+$/,'')||pick(['cedar','sunset','frost','moss','orbit','river']);
    const ideas=[stem+pick(['forge','club','valley','craft']),pick(['join','play','try','hello'])+stem,stem+pick(['lab','node','base','cloud'])];
    for(const name of ideas){
      const button=document.createElement('button');
      button.type='button';button.textContent=name;
      button.onclick=()=>{label.value=name;update();};
      suggestions.append(button);
    }
    hint.textContent='Try a suggestion to compare prices. Availability has not been checked.';
  };
  label.disabled=years.disabled=byId('suggest').disabled=false;
  document.querySelector('.estimate').hidden=false;
  remember(region);
  update();
  addEventListener('pageshow',()=>{remember(region);update();});
})();
