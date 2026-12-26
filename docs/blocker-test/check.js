'use strict';
(() => {
  const byId = id => document.getElementById(id);
  const groups = [
    ['Advertising', [
      ['Google Ads','pagead2.googlesyndication.com'],
      ['DoubleClick','ad.doubleclick.net'],
      ['Google Ad Services','www.googleadservices.com'],
      ['Amazon Ads','aax.amazon-adsystem.com'],
      ['Yahoo Ads','ads.yahoo.com'],
      ['Microsoft Advertising','adnxs.com']
    ]],
    ['Analytics and tracking', [
      ['Google Analytics','www.google-analytics.com'],
      ['Meta Pixel','connect.facebook.net'],
      ['Microsoft UET','bat.bing.com'],
      ['Hotjar','static.hotjar.com'],
      ['LinkedIn Insight','snap.licdn.com'],
      ['Quantcast','pixel.quantserve.com']
    ]],
    ['Page elements', [
      ['Banner slot','.adsbox'],['Sidebar slot','.ad-banner'],['Sponsored slot','.adsbygoogle']
    ]]
  ];
  const controls=['www.cloudflare.com','www.wikipedia.org'];
  const statuses={waiting:'Ready',testing:'Checking…',blocked:'Likely blocked',passed:'Passed through',unknown:'Unclear'};
  const items=[];
  const list=byId('rows'), button=byId('begin');
  let selected='all', running=false;
  function node(type,text) {
    const el=document.createElement(type);
    if(text!==undefined) el.textContent=text;
    return el;
  }
  groups.forEach(([name,entries])=>{
    const section=node('section');
    section.append(node('h3',name));
    entries.forEach(([label,target])=>{
      const row=node('div'), left=node('div'), badge=node('span');
      row.className='check-row';
      left.append(node('b',label),node('code',target));
      row.append(left,badge);
      section.append(row);
      items.push({target,row,badge,state:'waiting',element:target.startsWith('.')});
    });
    list.append(section);
  });
  const empty=node('p','No checks in this group.');
  empty.id='empty';
  list.append(empty);
  function paint() {
    const counts={all:items.length,passed:0,blocked:0,unknown:0,waiting:0,testing:0};
    for (const test of items) {
      counts[test.state]++;
      test.badge.textContent=statuses[test.state];
      test.badge.dataset.state=test.state;
      test.row.hidden=selected!=='all' && test.state!==selected;
    }
    for (const section of list.querySelectorAll('section')) section.hidden=!section.querySelector('.check-row:not([hidden])');
    empty.hidden=counts[selected]>0;
    for (const tab of document.querySelectorAll('[data-filter]')){
      tab.setAttribute('aria-pressed',String(selected===tab.dataset.filter));
      tab.querySelector('b').textContent=counts[tab.dataset.filter];
    }
    const done=counts.blocked+counts.passed+counts.unknown;
    const network=items.filter(t=>!t.element);
    const boxes=items.filter(t=>t.element);
    const blocked=rows=>rows.filter(t=>t.state==='blocked').length;
    const conclusive=t=>t.state==='blocked'||t.state==='passed';
    const decided=network.filter(conclusive);
    const ratio=decided.length?Math.round(blocked(decided)/decided.length*100):0;
    byId('score').textContent=running?done+'/'+items.length:decided.length?ratio+'%':'—';
    byId('arc').setAttribute('stroke-dasharray',(running?100*done/items.length:ratio)+' 100');
    byId('score').nextElementSibling.textContent=running?'Completed':'Domains blocked';
    const share=byId('share-result');
    share.hidden=running||!done;
    byId('share-feedback').textContent='';
    share.onclick=async()=>{
      const snippet=byId('state').textContent+' · '+(network.length-decided.length)+' unclear · '+byId('elements').textContent+'. Browser test only. Try yours at https://accidentallysmart.github.io/blocker-test/';
      try{await navigator.clipboard.writeText(snippet);byId('share-feedback').textContent='Copied counts and a test link.';}
      catch{byId('share-feedback').textContent=snippet;}
    };
    if(running) byId('state').textContent='Testing this browser…';
    else if(done) {
      byId('state').textContent=decided.length?blocked(decided)+' of '+decided.length+' domains likely blocked':'Domain test inconclusive';
      const missing=network.length-decided.length;
      byId('context').textContent=missing?missing+' unclear · '+(decided.length?'excluded from the dial':'check your connection and retry'):'All 12 domain checks completed';
      const visible=boxes.filter(conclusive);
      byId('elements').textContent='Page elements · '+blocked(boxes)+' of '+boxes.length+' hidden'+
        (visible.length<boxes.length?' · '+(boxes.length-visible.length)+' unclear':'');
    }
  }
  let baseline=null;
  function compare() {
    const network=items.filter(t=>!t.element);
    const summary=byId('compare');
    if(!network.some(t=>t.state!=='unknown')) return;
    if(!baseline){
      baseline=network.map(t=>t.state);
      summary.textContent='First result saved in this tab. Run again to compare.';
      byId('reset-test').hidden=false;
      return;
    }
    const comparable=network.filter((t,i)=>t.state!=='unknown'&&baseline[i]!=='unknown');
    const before=baseline.filter((s,i)=>s==='blocked'&&network[i].state!=='unknown').length;
    const after=comparable.filter(t=>t.state==='blocked').length;
    summary.textContent=comparable.length?'First run '+before+' → now '+after+' likely blocked across '+comparable.length+' shared domain checks.':'No comparable domains. Try again.';
  }
  byId('reset-test').onclick=()=>{
    baseline=null;
    byId('compare').textContent='';
    byId('reset-test').hidden=true;
  };
  for(const tab of document.querySelectorAll('[data-filter]'))tab.onclick=()=>{
    selected=tab.dataset.filter;
    paint();
  };
  // HEAD responses are opaque across origins. Even a 404 proves a response
  // reached the browser. A timeout alone is never counted as blocking.
  async function probe(host) {
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),4800);
    try {
      await fetch('https://'+host+'/robots.txt',{
        method:'HEAD',mode:'no-cors',credentials:'omit',referrerPolicy:'no-referrer',
        cache:'no-store',redirect:'follow',signal:controller.signal
      });
      return 'passed';
    } catch {
      return controller.signal.aborted?'unknown':'failed';
    } finally {clearTimeout(timer);}
  }
  async function elements() {
    const fixtures=items.filter(t=>t.element);
    const holder=node('div');
    holder.className='layout-samples';
    holder.setAttribute('aria-hidden','true');
    const boxes=['reference',...fixtures.map(t=>t.target.slice(1))].map(name=>{
      const box=node('div','\u00a0');
      box.className=name; holder.append(box);
      return box;
    });
    try {
      document.body.append(holder);
      await new Promise(resolve=>setTimeout(resolve,600));
      const hidden=box=>{
        const style=getComputedStyle(box);
        return !box.isConnected || !box.offsetHeight || !box.offsetWidth || style.visibility==='hidden' || style.opacity==='0';
      };
      fixtures.forEach((t,i)=>t.state=hidden(boxes[0])?'unknown':hidden(boxes[i+1])?'blocked':'passed');
    } finally {holder.remove();paint();}
  }
  const controlNote=byId('control');
  const neutral='Connectivity checks · '+controls.join(' and ');
  controlNote.textContent=neutral;
  button.onclick=async()=>{
    if(running)return;
    running=true;selected='all';button.disabled=true;button.textContent='Running…';
    for(const t of items)t.state='testing';
    byId('context').textContent='No ads are loaded.';
    byId('compare').textContent=byId('elements').textContent='';
    controlNote.textContent=neutral;
    paint();
    try{
      const samples=elements();
      const network=items.filter(t=>!t.element);
      const [checks,results]=await Promise.all([
        Promise.all(controls.map(probe)),
        Promise.all(network.map(async t=>{
          const status=await probe(t.target);
          if(status!=='failed'){t.state=status;paint();}
          return status;
        }))
      ]);
      const online=navigator.onLine && checks.some(s=>s==='passed');
      network.forEach((t,i)=>{
        t.state=results[i]==='failed'?(online?'blocked':'unknown'):results[i];
      });
      controlNote.textContent=neutral+' · '+checks.filter(s=>s==='passed').length+' of 2 reached.'+
        (online?'':' Connection unconfirmed. Failed domain checks are marked unclear.');
      await samples;
    } finally {
      items.forEach(t=>{if(t.state==='testing')t.state='unknown';});
      running=false;paint();compare();button.textContent='Run again ↻';button.disabled=false;
    }
  };
  paint();
})();
