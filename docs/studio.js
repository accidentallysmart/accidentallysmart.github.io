'use strict';
(()=>{
 const loader=document.currentScript,platform=loader.dataset.platform,asset=new URL('studio.css?v=debug-2',loader.src).href;
 const host=document.createElement('div');document.body.append(host);
 const root=host.attachShadow({mode:'open'}),$=id=>root.getElementById(id);
 const icons={
  files:'M2 6h8l2 2h10v12H2z M2 6V4h7l2 2',plus:'M12 5v14M5 12h14',back:'M10 5l-7 7 7 7M4 12h17',
  preview:'M3 4h18v16H3zM3 9h18M6 6.5h1M10 6.5h1',
  code:'M7 6l-5 6 5 6M17 6l5 6-5 6M14 3l-4 18',
  diff:'M7 5v11m-3-3 3 3 3-3m7 6V8m-3 3 3-3 3 3',
  checks:'M3 6l2 2 3-4M3 16l2 2 3-4M11 6h10M11 16h10',
  up:'M12 20V4M5 11l7-7 7 7',queue:'M4 6h16M4 12h12M4 18h8M17 16l4 2-4 2z',x:'M6 6l12 12M18 6 6 18',
  check:'M4 12l5 5L20 6',reload:'M4 11a8 8 0 1 1 2 7M4 4v7h7',
  gear:'M4 7h5m4 0h7M4 17h9m4 0h3M9 4v6h4V4zM13 14v6h4v-6z',
  spark:'M10 3l2.4 7L19 12l-6.6 2L10 21l-2.5-7L1 12l6.5-2ZM19 2v6M16 5h6',
  lock:'M6 10h12v11H6zM8 10V7a4 4 0 0 1 8 0v3',
  history:'M5 5v5h5M5 10a8 8 0 1 1 1 8M12 8v5l3 2',save:'M3 3h15l3 3v15H3zM7 3v6h9V3M7 21v-7h10v7',
  send:'M3 4l18 8L3 20l3-8zM6 12h10',upload:'M3 16v5h18v-5M12 15V3M7 8l5-5 5 5',
  phone:'M6 2h12v20H6zM11 19h2',branch:'M6 5v14m0-5q12 0 12-8M4 3h4v4H4zM16 3h4v4h-4zM4 17h4v4H4z'
 };
 const icon=n=>'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[n]+'"/></svg>';
 const esc=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const tool=(id,n,label)=>'<button type="button" id="'+id+'" aria-label="'+label+'" title="'+label+'">'+icon(n)+'</button>';
 const tabs=[['preview','Preview'],['code','Files'],['diff','Changes'],['checks','Checks']];
 root.innerHTML='<link rel="stylesheet" href="'+asset+'"><dialog id="studio" aria-label="Code Studio">'+
 '<header><div class="brand"><b class="mark"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linejoin="round" stroke-linecap="round"><path d="M2 14h4l4-9 4 14 3-9 2 4h3"/></svg></b><strong>AccidentallySmart</strong></div>'+
 '<div class="projects">'+icon('files')+'<select id="project" aria-label="Project"><option value="_inbox">No project</option></select>'+tool('new','plus','New project')+'</div>'+
 '<div class="right"><span id="online"><i></i> Local AI</span><button id="queue">'+icon('queue')+'<span id="amount">Tasks</span></button>'+tool('options','gear','Project settings')+
 tool('inspect','code','Show or hide files')+'<button id="leave">'+icon('back')+'Chat</button></div></header>'+
 '<main id="workspace"><section class="conversation"><div id="feed" role="log" aria-label="Conversation"></div>'+
 '<div id="notice" role="status" hidden></div><section class="draft"><form id="send"><textarea id="prompt" rows="2" maxlength="2400" aria-label="Message" placeholder="Ask anything, or describe a change…" required></textarea>'+
 '<div class="row"><select id="mode" aria-label="Task mode"><option value="auto">Auto</option><option value="debug">Debug</option><option value="build">Build</option><option value="plan">Plan first</option><option value="ask">Ask</option></select>'+
 '<span class="model" id="model" title="Automatic local model selection">Auto · Local</span><button class="primary end" aria-label="Send request">'+icon('up')+'</button></div></form>'+
 '<div class="hint">'+icon('lock')+' Private workspace · '+(platform==='owner'?'Use Chat for #agents':'Only visible to your account')+'</div></section></section>'+
 '<div id="split" aria-label="Resize workspace" role="separator" aria-orientation="vertical" aria-valuemin="20" aria-valuemax="80" tabindex="0" hidden></div><section class="inspect" id="side" hidden><nav>'+tabs.map(([n,title])=>'<button data-tab="'+n+'">'+icon(n)+title+'</button>').join('')+'</nav>'+
 '<section class="pane" id="preview"><div class="bar"><span id="entry">Preview</span><div class="end row">'+tool('phone','phone','Toggle phone width')+tool('refresh','reload','Refresh preview')+'</div></div>'+
 '<div id="viewport"><div id="previewNote"></div><iframe title="Isolated project preview" id="frame" sandbox="allow-scripts" referrerpolicy="no-referrer" hidden></iframe></div></section>'+
 '<section class="pane" id="code" hidden><div class="bar">'+tool('add','plus','Create file')+tool('upload','upload','Import a source folder')+
 '<span id="filename">Files</span><button data-act="impact" title="Show dependencies and affected files">Impact</button><button id="save" class="end">'+icon('save')+'Save</button></div>'+
 '<div class="editor"><div id="tree"></div><div class="source"><pre id="paint" aria-hidden="true"></pre><textarea spellcheck="false" autocorrect="off" autocapitalize="off" aria-label="Source editor" id="source" wrap="off"></textarea></div></div><div id="dependencies"></div></section>'+
 '<section class="pane" id="diff" hidden><div class="bar"><select id="diffFile" aria-label="Changed file"></select><span class="end small">Before / After</span></div><div id="lines"></div></section>'+
 '<section class="pane" id="checks" hidden><div class="bar">Verification<button id="runChecks" class="end">'+icon('checks')+'Run checks</button></div><div id="results"></div></section>'+
 '<div class="footer">'+icon('branch')+'<span id="version"></span><button class="end" id="history">'+icon('history')+'Checkpoints</button></div></section></main>'+
 '<div id="veil" hidden><aside><div class="bar"><strong id="panelTitle"></strong><div class="end">'+tool('dismiss','x','Close panel')+'</div></div><div id="panel"></div></aside></div>'+
 '<input type="file" id="folder" webkitdirectory multiple hidden></dialog>';
 const dialog=$('studio'),waiting=new Map();let serial=0;
 const dockMode=()=>platform==='owner'&&window.ASS_STUDIO_DOCK==='1';
 dialog.addEventListener('close',()=>{
   if(!dockMode())return;
   host.style.height='';host.style.display='';
   if(host.parentElement!==document.body)document.body.append(host);
   window.dispatchEvent(new CustomEvent('ass-studio-undocked'));
 });
 if(platform==='owner')window.chrome?.webview?.addEventListener('message',({data})=>{
   if(data?.type==='studio_result')waiting.get(data.requestId)?.(data);
 });
 function transport(payload){
   if(platform==='consumer')return invoke('studio',{payload});
   if(platform==='website')return api('/api/studio',{method:'POST',body:JSON.stringify(payload)});
   return new Promise((resolve,reject)=>{
     const requestId=++serial;
     const timer=setTimeout(()=>{waiting.delete(requestId);reject(Error('Studio timed out. Reload to reconnect.'));},15000);
     waiting.set(requestId,d=>{clearTimeout(timer);waiting.delete(requestId);d.error?reject(Error(d.error)):resolve(d.result);});
     window.chrome.webview.postMessage({type:'studio',requestId,payload});
   });
 }
 let epoch=0,order=0,key='_inbox',version=-1,tab='preview',file='',data={},dirty=false,pollTimer,drawer='',drafts=new Map(),openLogs=new Set(),vision=true,retries=2,previewId=0,changedOutside=false;
 const current=()=>data.files?.find(f=>f.path===file);
 const running=j=>['running','queued','approval','review'].includes(j.state);
 const inbox='_inbox',revealed=new Set(),traces=new Set();
 let match=null,review=true,visibleDraft='',steering='';
 function size(value){
   value=Math.max(20,Math.min(80,Math.round(value)));
   $('workspace').style.setProperty('--share',value+'%');
   $('split').setAttribute('aria-valuenow',value);
   try{localStorage.setItem('studio-split',String(value));}catch{}
 }
 try{size(Number(localStorage.getItem('studio-split'))||46);}catch{size(46);}
 const bar=$('split');
 bar.onpointerdown=e=>{if(e.button===0){bar.setPointerCapture(e.pointerId);$('workspace').classList.add('drag');}};
 bar.onpointermove=e=>{
   if(!bar.hasPointerCapture(e.pointerId))return;
   const box=$('workspace').getBoundingClientRect();size((e.clientX-box.left)/box.width*100);
 };
 bar.onlostpointercapture=()=>$('workspace').classList.remove('drag');
 bar.ondblclick=()=>size(46);
 bar.onkeydown=e=>{
   if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){
     e.preventDefault();size(e.key==='Home'?20:e.key==='End'?80:Number(bar.getAttribute('aria-valuenow'))+(e.key==='ArrowLeft'?-3:3));
   }
 };
 function hidePane(){
   $('workspace').classList.remove('split');$('side').hidden=bar.hidden=true;
   $('inspect').setAttribute('aria-pressed','false');$('frame').removeAttribute('src');previewId++;
 }
 function showPane(target){
   $('workspace').classList.add('split');$('side').hidden=bar.hidden=false;
   $('inspect').setAttribute('aria-pressed','true');view(target);
 }
 const note=text=>{$('notice').hidden=!text;$('notice').textContent=text||'';};
 const guard=f=>async(...args)=>{try{await f(...args);}catch(e){note(e.message||'Could not complete the request.');}};
 const bind=(id,fn)=>$(id).onclick=guard(fn);
 const button=(cmd,label,id='',type='')=>'<button class="'+type+'" data-act="'+cmd+'" data-id="'+esc(id)+'">'+label+'</button>';
 const option=(value,label=value)=>'<option value="'+esc(value)+'">'+esc(label)+'</option>';
 function view(n){
   tab=n;
   for(const [id] of tabs)$(id).hidden=n!==id;
   root.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tab===tab)));
   if(n==='preview'&&!$('side').hidden&&!$('frame').hasAttribute('src'))refreshPreview();
   if(n==='code')highlight();
   if(n==='diff')diff();
 }
 function schedule(){
   clearTimeout(pollTimer);if(!dialog.open)return;
   const active=data.queue?.length;
   pollTimer=setTimeout(()=>refresh('poll'),active?550:6500);
 }
 const refresh=guard(async(action='open',extra={})=>{
   const seq=++order,generation=epoch;clearTimeout(pollTimer);
   try{
     const result=await transport({key,action,version,...extra});
     if(generation!==epoch||seq!==order)return;
     if(result.id){await refresh('poll');return;}
     if(result.files&&dirty&&result.version!==version&&action==='poll'){
       changedOutside=true;note('A newer version is available. Your draft is still here. Copy it before reloading.');
       delete result.files;result.version=version;
     }
     data={...data,...result};version=result.version;
     $('online').innerHTML='<i></i> Local AI';
     $('project').innerHTML=result.projects.map(n=>option(n,n==='_inbox'?'No project':n)).join('');$('project').value=key;
     $('amount').textContent='Tasks'+(data.queue.length?' · '+data.queue.length:'');
     if(result.files){
       if(action!=='poll')dirty=changedOutside=false;
       if(!current())file=data.files[0]?.path||'';
       renderFiles();$('version').textContent=key+' · v'+version;
       $('diffFile').innerHTML=data.delta.map(d=>option(d.path,d.path+'  +'+d.added+' −'+d.removed)).join('');
       diff();$('frame').removeAttribute('src');if(tab==='preview'&&!$('side').hidden)refreshPreview();
     }
     const draft=data.jobs.find(j=>j.state==='review');
     const working=data.jobs.find(j=>!revealed.has(j.id)&&(
       j.state==='running'&&['Writing','Testing','Repairing','Reviewing','Saving','Applying changes'].includes(j.stage)||
       j.state==='review'||j.state==='done'&&j.mode!=='ask'&&action==='poll'));
     if(working){
       revealed.add(working.id);
       if($('side').hidden)showPane(working.mode==='test'?'checks':data.files?.some(f=>/\.html$/i.test(f.path))||!data.files?.length?'preview':'code');
     }
     if(visibleDraft!==(draft?.id||'')){
       visibleDraft=draft?.id||'';
       if(tab==='preview'&&!$('side').hidden)refreshPreview();
     }
     if(action==='open')data.jobs.filter(j=>!running(j)).forEach(j=>revealed.add(j.id));
     if(['save','importDiscord','restore'].includes(action)&&$('side').hidden)showPane(data.files.some(f=>/\.html$/i.test(f.path))?'preview':'code');
     if(data.queue.length===0&&$('online').textContent.includes('Reconnecting'))note('');
     renderFeed();renderChecks();if(drawer==='queue')queuePanel();
   }catch(e){
     if(generation!==epoch)return;
     if(action==='open'||action==='poll')$('online').textContent='Reconnecting…';
     note(e.message||'Studio unavailable');
   }finally{if(generation===epoch&&seq===order)schedule();}
 });
 const refreshPreview=guard(async()=>{
   const id=++previewId;
   $('frame').removeAttribute('src');
   $('frame').hidden=true;$('previewNote').hidden=false;
   const draft=data.jobs?.find(j=>j.state==='review'&&j.checks?.some(c=>/Markup, links/.test(c.command)));
   const entry=data.files?.find(f=>/^index\.html$/i.test(f.path))||data.files?.find(f=>/\.html$/i.test(f.path))||draft;
   $('entry').textContent=draft?'Proposed changes · unsaved':entry?.path||'Preview';
   if(!entry){
     $('previewNote').innerHTML=icon('preview')+'<h3>Preview your website</h3><p>Build an HTML page or import a folder to see it here.</p>'+button('upload','Import folder')+button('code','Open files');return;
   }
   $('previewNote').textContent='Loading isolated preview…';
   $('frame').src='about:blank';
   const res=await transport({key,action:'preview',id:draft?.id});
   if(id!==previewId||!dialog.open)return;
   $('frame').src=res.url;$('frame').hidden=false;$('previewNote').hidden=true;
 });
 function highlight(){
   const src=$('source').value;
   const pattern=/(\/\/[^\n]*|\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\x60[^\x60\n]*\x60)|(\b(?:class|await|export|async|import|return|if|else|while|for|const|var|new|let|function|public|def|from|true|false|null|static|int|void|using|switch|case|try|catch)\b)|(<\/?[\w-]+|#[0-9a-f]{3,8}\b|\b\d+\.?\d*\b)/gi;
   let at=0,html='';
   for(const m of src.matchAll(pattern)){
     html+=esc(src.slice(at,m.index))+'<span class="t'+(m[1]?1:m[2]?2:m[3]?3:4)+'">'+esc(m[0])+'</span>';at=m.index+m[0].length;
   }
   $('paint').innerHTML=html+esc(src.slice(at))+'\n';
   syncScroll();
 }
 function syncScroll(){$('paint').scrollTop=$('source').scrollTop;$('paint').scrollLeft=$('source').scrollLeft;}
 function renderFiles(){
   $('tree').innerHTML=data.files.map(f=>button('select',esc(f.path),f.path,file===f.path?'sel':'')).join('')||'<p>No files</p>';
   $('source').readOnly=!file;$('source').value=current()?.content||'';
   $('filename').textContent=file||'Files';$('save').disabled=!file;
   const info=data.index.find(o=>o.path===file);
   $('dependencies').textContent=info?['Imports '+(info.deps.join(', ')||'none'),info.symbols.length?'Symbols '+info.symbols.join(', '):''].filter(Boolean).join(' · '):'';
   highlight();
 }
 function diff(){
   const change=data.delta?.find(d=>d.path===$('diffFile').value);
   if(!change){$('lines').innerHTML='<p>No file changes yet.</p>';return;}
   const after=data.files.find(f=>f.path===change.path)?.content||'';
   const d=window.ASSDeveloperDiff.buildLineDiff(change.before,after);
   const cell=(type,txt)=>'<div class="'+type+'">'+esc(txt)+'</div>';
   if(!d.ok){$('lines').innerHTML=cell('remove',change.before)+cell('add',after);return;}
   let html='',removes=[],adds=[];
   const flush=()=>{for(let i=0;i<Math.max(removes.length,adds.length);i++)html+=cell(i<removes.length?'remove':'',removes[i])+cell(i<adds.length?'add':'',adds[i]);removes=[];adds=[];};
   for(const line of d.lines){
     if(line.kind==='remove')removes.push('− '+line.text);
     else if(line.kind==='add')adds.push('+ '+line.text);
     else{flush();html+=cell('',line.text).repeat(2);}
   }
   flush();$('lines').innerHTML=html;
 }

 function jobControls(j){
   if(j.state==='review')return button('review','Review '+(j.groups||'')+(j.groups===1?' change':' changes'),j.id,'primary')+button('stop','Discard',j.id,'danger');
   return (j.state==='approval'?button('approve','Approve plan',j.id,'primary'):'')+
     (['build','plan','debug'].includes(j.mode)&&['queued','running'].includes(j.state)&&!['Saving','Preparing review','Applying changes','Approved'].includes(j.stage)?button('steer','Steer',j.id):'')+
     (running(j)?button('stop','Stop',j.id,'danger'):j.state!=='done'?button('retry','Retry',j.id):'');
 }
 function codeTarget(text){
   const m=/^([\w./$-]+)(?:\(\))?(?::(\d+))?$/.exec(text.trim());
   if(!m)return;
   const direct=data.files?.find(f=>f.path===m[1]);
   if(direct)return [direct.path,Number(m[2])||1];
   const matches=data.index?.filter(f=>f.symbols?.includes(m[1]))||[];
   if(matches.length!==1)return;
   const item=data.files.find(f=>f.path===matches[0].path);
   if(!item)return;
   const lines=item.content.split('\n');
   const needle=m[1].replace(/\$/g,'\\$');
   const definition=lines.findIndex(l=>new RegExp('(?:function|class|const|let|def|var)\\s+'+needle+'(?![\\w$])').test(l));
   return [item.path,Math.max(0,definition<0?lines.findIndex(l=>l.includes(m[1])):definition)+1];
 }
 function markdown(value){
   // Encode every leaf. Only references resolved against the current snapshot are interactive.
   const inline=s=>s.split(/(\x60[^\x60\n]+\x60|\*\*[^*\n]+\*\*|\[[^\]\n]+\]\([\w./:$-]+\))/g).map((piece,i)=>{
     if(!(i%2))return esc(piece);
     if(piece.startsWith('**'))return '<strong>'+esc(piece.slice(2,-2))+'</strong>';
     const link=piece.match(/^\[([^\]]+)\]\((.+)\)$/);
     const code=link?link[2]:piece.slice(1,-1);
     return codeTarget(code)?button('jump',esc(link?link[1]:code),code,'ref'):'<code>'+esc(link?piece:code)+'</code>';
   }).join('');
   return String(value).split(/(\x60{3}[^\n]*\n[\s\S]*?\x60{3})/g).map((block,i)=>{
     if(i%2)return '<pre><code>'+esc(block.slice(block.indexOf('\n')+1,-3))+'</code></pre>';
     return block.split('\n').map(line=>{
       if(/^#{1,4} /.test(line))return '<strong class="mdtitle">'+inline(line.replace(/^#+ /,''))+'</strong>';
       if(/^[-*] /.test(line))return '<span class="bullet">• '+inline(line.slice(2))+'</span>';
       return inline(line);
     }).join('\n');
   }).join('');
 }
 function activity(j){
   const rows=j.activity||[];
   if(!rows.length)return '';
   const opened=traces.has(j.id);
   const step=rows.at(-1);
   const summary=running(j)&&j.state!=='review'&&j.state!=='approval'?step.command:rows.length+(rows.length===1?' step · ':' steps · ')+j.stage;
   return '<div class="trace">'+button('trace',icon('code')+esc(summary)+(opened?'  ▴':'  ▾'),j.id)+
     (opened?'<ol>'+rows.map(r=>{
       const label=r.state==='failed'?'Failed · ':r.state==='running'?'Running · ':r.state==='passed'?'Passed · ':r.state==='skipped'?'Skipped · ':'';
       const line=icon(r.state==='passed'?'check':'code')+esc(label+r.command);
       return '<li class="'+(r.state==='failed'?'red':'')+'">'+(r.output?'<details><summary>'+line+'</summary><pre>'+esc(r.output)+'</pre></details>':line)+'</li>';
     }).join('')+'</ol>':'')+'</div>';
 }
 function shots(j){
   const labels=j?.shots||[],paired=labels.filter(l=>l.startsWith('Before · ')&&labels.includes(l.replace('Before','After')));
   return '<div class="captures">'+paired.map(l=>button('compare',icon('preview')+' Compare '+esc(l.slice(9)),j.id+'|'+l.slice(9))).join('')+
     labels.filter(l=>!paired.some(k=>k===l||k.replace('Before','After')===l)).map(l=>button('shot',icon('preview')+' '+esc(l.includes(' · ')?l:'Failed · '+l),j.id+'|'+l)).join('')+'</div>';
 }
 function renderFeed(){
   const feed=$('feed'),bottom=feed.scrollHeight-feed.clientHeight-feed.scrollTop<80;
   const jobs=data.jobs||[];
   const total=prop=>data.delta.reduce((n,c)=>n+c[prop],0);
   const changes=data.delta?.length?'<div class="review"><div class="row">'+icon('code')+'<strong>'+data.delta.length+' file'+(data.delta.length===1?'':'s')+' changed</strong><span class="green">+'+total('added')+'</span><span class="red">−'+total('removed')+'</span>'+button('diff','View changes','','end')+'</div><div class="row"><code>'+esc(data.delta[0].path)+'</code>'+button('checks',data.checks.length?data.checks.filter(c=>c.state==='passed').length+' passed':'Check files','','end')+'</div></div>':'';
   const start='<div class="welcome">'+icon('spark')+'<h2>'+(key==='_inbox'?'What can I help with?':!data.files?.length?'What should we build?':esc(key))+'</h2><p>'+(!data.files?.length?(key==='_inbox'?'Ask a question or describe an edit. I’ll check where it belongs before changing existing files.':'Start with a prompt or import source files.'):'Ask about the project or describe a change.')+'</p><div class="row">'+(!data.files?.length?button('example','Try Pulse Counter')+button('upload','Import folder')+(data.owner?button('import','Copy from Discord'):''):button('code','Explore files')+button('runChecks','Run checks'))+'</div></div>';
   const recent=jobs.at(-1),active=recent&&['queued','running'].includes(recent.state);
   const tag=Object.values(recent?.models||{}).at(-1);
   $('model').textContent=tag||'Auto · Local';
   $('model').title=tag?'Model used in this task':'Models are chosen locally by task and available memory';
   let html='<div class="row muted">'+icon('lock')+(key==='_inbox'?'Private chat':'Private project')+'<span class="end">'+(key==='_inbox'?'Automatic workspace matching':(data.files?.length||0)+(data.files?.length===1?' file indexed':' files indexed'))+'</span></div>';
   if(!jobs.length)html+=start;
   for(const j of jobs){
     const last=j===jobs.at(-1);
     const review=j.log?.filter(m=>m.name==='Critic').at(-1);
     const message=j.error||(j.state==='done'?(j.mode==='ask'?j.output:j.mode==='test'?'Checks complete.':j.updates?.length||review?.text?.includes('Please revise')?'Changes saved and checked.':review?.text?.replace(/^Builder,\s*/,'')||'Project saved.'):j.detail);
     html+='<div class="ask">'+esc(j.prompt)+'</div><article class="'+(last&&active?'busy':'')+'"><div class="row identity">'+icon('spark')+esc(j.mode==='ask'?'Assistant':'Agent team')+'<span class="end '+(j.state==='done'?'green':j.state==='failed'?'red':'muted')+'">'+esc(j.stage)+'</span></div>'+
       (j.proof?'<div class="proof"><b>'+esc(j.proof.stage)+'</b> · '+esc(j.proof.baseline)+(j.proof.attempt?' · Draft '+Number(j.proof.attempt):'')+'</div>':'')+
       (message?'<div class="answer">'+markdown(message)+'</div>':'')+
       (j.updates||[]).map(u=>'<div class="ask">'+esc(u)+'</div>').join('')+activity(j)+shots(j)+
       (j.plan&&j.state==='approval'?'<div class="plan">'+esc(j.plan)+'</div>':'')+
       (j.state==='running'&&j.output?'<pre class="stream">'+esc(j.output.slice(-3600))+'</pre>':'')+
       (j.log?.length?button('log',icon('branch')+(openLogs.has(j.id)?'Hide work':'Show work')+' · '+j.log.length,j.id,'log'):'')+
       (openLogs.has(j.id)?'<div class="detail">'+j.log.map(l=>'<b>'+esc(l.name)+' · '+esc(j.models[l.name]||'')+'</b><div class="answer">'+markdown(l.text)+'</div>').join('')+'</div>':'')+
       '<div class="row">'+jobControls(j)+'</div></article>';
     if(last&&['running','queued'].includes(j.state)&&j.mode!=='ask')html+='<div class="pending">Working in the background. You can leave Studio.</div>';
   }
   if(!active)html+=changes;
   if(feed._html!==html){
     const scroll=feed.scrollTop;
     const expanded=new Set([...feed.querySelectorAll('details[open]')].map(el=>el.querySelector('summary').textContent));
     feed.innerHTML=html;feed._html=html;
     for(const d of feed.querySelectorAll('details'))d.open=expanded.has(d.querySelector('summary').textContent);
     feed.querySelectorAll('.stream').forEach(p=>p.scrollTop=p.scrollHeight);
     feed.scrollTop=bottom?feed.scrollHeight:scroll;
   }
 }
 function renderChecks(){
   const jobs=data.jobs||[],latest=jobs.filter(j=>j.mode!=='ask').at(-1);
   const active=jobs.some(j=>running(j)),inFlight=latest&&['queued','running'].includes(latest.state);
   $('runChecks').disabled=active||key===inbox||!data.files?.length;
   const items=inFlight||['review','failed'].includes(latest?.state)?latest.checks||[]:data.checks||[];
   const status=inFlight?'<p class="working" role="status">'+esc(latest.stage)+' · Current run</p>':'';
   const failed=!inFlight&&items.some(c=>c.state==='failed');
   $('results').innerHTML=status+(items.map(c=>'<section><div class="row"><strong>'+esc(c.command)+'</strong><span class="end '+(c.state==='passed'?'green':c.state==='failed'?'red':'muted')+'">'+esc(c.state)+'</span></div><p>'+esc(c.detail)+'</p></section>').join('')||(!inFlight?'<p>Run checks to test the saved project.</p>':''))+
     (failed&&!active?button('debug','Debug failed checks','','primary'):'')+shots(latest);
 }
 function panel(type,title,html){
   $('veil').classList.toggle('wide',['review','screenshot'].includes(type));
   drawer=type;$('veil').hidden=false;$('panelTitle').textContent=title;$('panel').innerHTML=html;
 }
 function dismiss(){drawer='';$('veil').hidden=true;}
 function queuePanel(){
   const jobs=[...(data.queue||[]),...(data.jobs||[]).filter(j=>!running(j)).reverse()];
   panel('queue','Background tasks',jobs.map(j=>'<section><div class="row">'+button('project',j.key==='_inbox'?'Private chat':esc(j.key),j.key)+'<span class="end muted">'+esc(j.stage)+'</span></div><p>'+esc(j.prompt)+'</p><div class="row">'+
     (j.key===key?jobControls(j):button('project','Open task',j.key))+'</div></section>').join('')||'<p>No tasks queued.</p>');
 }
 function historyPanel(){
   panel('history','Project checkpoints',data.history.slice().reverse().map(h=>'<section><b>Before version '+(h.version+1)+'</b><p>'+esc(h.summary)+'</p>'+button('restore','Restore v'+h.version,h.version)+'</section>').join('')||'<p>Checkpoints appear after your first save.</p>');
 }
 function settings(){
   panel('options','Project settings','<section><h3>Agent team</h3><p>Automatic routing considers task complexity, local GPU memory and vision support. Debug runs the original test again before saving.</p><label>Automatic repair attempts <select id="retries">'+[0,1,2,3,4].map(n=>option(n)).join('')+'</select></label><label><input type="checkbox" id="vision"> Review browser screenshots with the local vision model</label></section>'+
     '<section><h3>Project files</h3><p>Source is saved on the host in your private account. Import up to 180 text files and 512,000 characters. Exclude sensitive files.</p><div class="row">'+button('upload','Import folder')+(data.owner?button('import','Copy from Discord'):'')+button('reload','Reload project')+'</div></section>'+
     '<section><h3>Browser testing</h3><p>For an exact test, include actions such as <code>click "Add point" =&gt; "1"</code>. Previews block external requests.</p></section>');
   if(key!==inbox){
     const revision=data.preferencesRevision||0;
     $('panel').insertAdjacentHTML('afterbegin','<section><h3>Project memory</h3><label for="notes">Coding preferences and project conventions</label><textarea id="notes" maxlength="1500" rows="4" placeholder="Use plain JavaScript. Preserve keyboard navigation."></textarea><div class="row">'+button('remember','Save preferences','','primary')+'<span id="remembered" role="status"></span></div><small>Private to this project. Clear and save to forget these notes.</small></section>');
     $('notes').value=data.preferences||'';
     $('notes').dataset.revision=revision;
   }
   $('retries').value=retries;$('vision').checked=vision;
   $('vision').parentElement.insertAdjacentHTML('afterend','<label><input type="checkbox" id="reviewMode"> Review individual changes before saving</label>');
   $('reviewMode').checked=review;$('reviewMode').onchange=e=>{review=e.target.checked;savePrefs();};
   $('retries').onchange=e=>{retries=Number(e.target.value);savePrefs();};
   $('vision').onchange=e=>{vision=e.target.checked;savePrefs();};
 }
 function savePrefs(){try{localStorage.setItem('studio-preferences',JSON.stringify({retries,vision,review}));}catch{}}
 function field(kind,title,label,initial=''){
   panel(kind,title,'<form id="field"><label>'+label+'<input id="value" autocomplete="off" value="'+esc(initial)+'" required maxlength="180"></label><button class="primary">Continue</button></form>');
   $('field').onsubmit=guard(async e=>{
     e.preventDefault();
     const val=$('value').value.trim();
     if(!val)return;
     if(kind==='steer'){
       dismiss();await refresh('steer',{id:steering,text:val});
     }else if(kind==='new'){
       if(!/^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/.test(val)){ $('value').setCustomValidity('Use up to 40 letters, numbers, - or _.');$('value').reportValidity();return;}
       dismiss();await switchKey(val.toLowerCase(),true);
     }else if(kind==='add'){
       dismiss();if(data.files.some(f=>f.path.toLowerCase()===val.toLowerCase()))return note('That filename already exists.');
       await refresh('save',{files:[{path:val,content:''}]});
       if(data.files?.some(f=>f.path===val)){file=val;renderFiles();showPane('code');$('source').focus();}
     }else{dismiss();if(key===inbox&&!await autoCreate(val))return;await refresh('importDiscord',{name:val});}
   });
   $('value').oninput=e=>e.target.setCustomValidity('');$('value').focus();
 }
 function confirmChange(title,body,yes,fn){
   panel('confirm',title,'<p>'+esc(body)+'</p><div class="row"><button id="no">Cancel</button><button class="primary" id="yes">'+esc(yes)+'</button></div>');
   bind('no',dismiss);bind('yes',async()=>{dismiss();await fn();});
 }
 function clean(){
   if(!dirty&&!changedOutside)return true;
   note('Save your draft first or choose Reload project in settings to discard it.');return false;
 }
 async function switchKey(next,create=false){
   if(!clean()){$('project').value=key;return;}
   if(next===key&&!create)return;
   if(create&&data.projects?.includes(next))return note('That project is already in your list.');
   drafts.set(key,$('prompt').value);
   $('prompt').value=drafts.get(next)||'';
   epoch++;previewId++;key=next;version=0;file='';visibleDraft='';data={};dismiss();note('');hidePane();
   $('feed').innerHTML='';$('feed')._html=null;$('frame').removeAttribute('src');$('frame').hidden=true;
   $('source').value='';$('tree').replaceChildren();$('paint').textContent='';$('lines').replaceChildren();$('results').replaceChildren();
   await refresh(create?'create':'open');
   view('preview');return !!data.files;
 }
 async function autoCreate(base){
   let name=base.toLowerCase().replace(/[^a-z0-9-]+/g,'-').replace(/^-+/,'').slice(0,28)||'untitled';
   const stem=name;
   for(let n=2;data.projects?.includes(name)||/^(con|prn|aux|nul|lpt\d|com\d)$/.test(name);n++)name=stem+'-'+n;
   return switchKey(name,true);
 }
 async function chooseSpace(choice){
   const {mode,prompt,suggestion}=match;
   if(choice?.kind==='desktop'){
     if(platform!=='owner'||!window.openPrivateSource)return note('Open the owner app to edit this source.');
     if(!window.openPrivateSource(choice,prompt,mode))return;
     $('prompt').value='';dismiss();dialog.close();return;
   }
   dismiss();
   if(choice?!await switchKey(choice.name):!await autoCreate(suggestion.key))return;
   drafts.delete(inbox);$('prompt').value=prompt;
   await run(mode,prompt,true);
 }
 async function run(mode,prompt,confirmed=false){
   if(!prompt||!clean())return;
   note('');
   const gen=epoch;
   if(key===inbox&&!confirmed){
     const s=await transport({key,action:'suggest',prompt,mode});
     if(gen!==epoch||!dialog.open)return;
     mode=s.mode;match={mode,prompt,suggestion:s};
     if(s.confirm){
       panel('match','Is this the right workspace?','<p>'+esc(prompt)+'</p>'+
         s.choices.map((c,i)=>button('match',esc(c.name)+'<small>'+esc(c.reason||'Saved project')+'</small><small>'+
           (c.kind==='desktop'?'Continue in private owner chat · local source':mode==='ask'?'Ask about this project':'Use this project')+'</small>',i,'choice'+(!i&&c.score?' primary':''))).join('')+
         (s.choices.length?'':'<p>No matching source yet. Import a folder or choose a project from the header.</p>')+
         '<div class="row">'+(mode==='ask'?button('free','Ask without a project'):button('fresh','Start fresh'))+button('upload','Import folder')+button('cancel','Cancel')+'</div>');
       return;
     }
     if(mode!=='ask')return chooseSpace(null);
   }
   const result=await transport({action:'run',key,version,prompt,mode,retries,vision,review});
   if(gen!==epoch||!result.id)return;
   if(mode!=='test')$('prompt').value='';
   else showPane('checks');
   $('feed').scrollTop=$('feed').scrollHeight;
   await refresh('poll');
 }
 async function save(){
   if(!file||!dirty)return;
   if(changedOutside)return note('The saved copy changed. Copy your draft and reload to merge it.');
   note('');await refresh('save',{files:[{path:file,content:$('source').value}]});
 }
 function upload(){if(clean()){dismiss();$('folder').click();}}
 bind('inspect',()=>{if(!$('side').hidden)return hidePane();if(key===inbox)return field('new','New project','Project name','untitled');showPane(data.files?.some(f=>/\.html$/i.test(f.path))?'preview':'code');});
 bind('phone',()=>$('viewport').classList.toggle('phone'));
 bind('refresh',refreshPreview);bind('leave',()=>dialog.close());bind('dismiss',dismiss);bind('save',save);
 bind('new',()=>{if(clean())field('new','New project','Project name');});
 bind('add',()=>{if(clean())field('add','Create a file','Relative source path','index.html');});
 bind('upload',upload);bind('queue',queuePanel);bind('history',historyPanel);bind('options',settings);
 bind('runChecks',()=>run('test','Verify the current project'));
 $('folder').onchange=guard(async e=>{
   const files=Array.from(e.target.files);e.target.value='';
   const sources=[];
   for(const f of files){
     const path=(f.webkitRelativePath||f.name).replace(/^[^/]+\//,'');
     if(!/\.(html|css|js|mjs|cjs|ts|tsx|jsx|py|json|cs|lua|luau|md|txt|rs|go|java|cpp|h|c|sql)$/i.test(path)||/(^|\/)(\.|node_modules\/|bin\/|obj\/|dist\/|build\/|vendor\/|(?:settings|config|credentials?|token|secrets?|package-lock)\.)/i.test(path))continue;
     if(sources.length>=180||f.size>160000)return note('Choose a smaller source folder.');
     sources.push({path,content:await f.text()});
   }
   if(!sources.length)return note('No supported source files found.');
   const folder=files[0].webkitRelativePath?.split('/')[0]||'imported';
   confirmChange('Import folder','Save '+sources.length+' source files to '+(key===inbox?'a private copy of '+folder:key)+' on the host? Existing matching files will be replaced. Exclude secrets before importing.','Import',async()=>{
     const prompt=$('prompt').value;
     if(key===inbox&&!await autoCreate(folder))return;
     $('prompt').value=prompt;await refresh('save',{files:sources});
   });
 });
 $('source').oninput=()=>{dirty=$('source').value!==current()?.content;$('filename').textContent=file+(dirty?' •':'');highlight();};
 $('source').onscroll=syncScroll;
 $('source').onkeydown=e=>{
   if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();guard(save)();}
   if(e.key==='Tab'&&!e.shiftKey){e.preventDefault();const t=e.target;t.setRangeText('  ',t.selectionStart,t.selectionEnd,'end');t.oninput();}
 };
 $('project').onchange=guard(e=>switchKey(e.target.value));
 $('diffFile').onchange=diff;
 $('send').onsubmit=guard(async e=>{
   e.preventDefault();const button=$('send').querySelector('button');if(button.disabled)return;
   button.disabled=true;
   try{await run($('mode').value,$('prompt').value.trim());}finally{button.disabled=false;}
 });
 $('mode').onchange=()=>{$('prompt').placeholder={auto:'Ask anything, or describe a change…',ask:'Ask about your code…',debug:'What went wrong? Include the expected result…',plan:'Describe a change to plan before editing…',build:'Describe what to build or change…'}[$('mode').value];};
 $('prompt').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();$('send').requestSubmit();}};
 $('veil').onclick=e=>{if(e.target===$('veil'))dismiss();};
 dialog.oncancel=e=>{if(drawer){e.preventDefault();dismiss();}};
 dialog.onclose=()=>{clearTimeout(pollTimer);$('frame').removeAttribute('src');previewId++;};
 root.addEventListener('click',guard(async e=>{
   const b=e.target.closest('button');if(!b)return;
   const {act,id,tab:page}=b.dataset;
   if(act==='remember'){
     const gen=epoch,n=$('notes');b.disabled=true;
     try{
       const result=await transport({key,action:'preferences',notes:n.value,revision:Number(n.dataset.revision)});
       if(epoch!==gen||!n.isConnected)return;
       Object.assign(data,result);n.dataset.revision=result.preferencesRevision;$('remembered').textContent='Saved';
     }catch(err){if(n.isConnected)$('remembered').textContent=err.message;}finally{b.disabled=false;}
     return;
   }
   if(act==='jump'){
     const target=codeTarget(id);
     if(!target||!clean())return;
     file=target[0];showPane('code');renderFiles();
     const source=$('source'),lines=source.value.split('\n'),line=Math.min(target[1],lines.length)-1;
     const start=lines.slice(0,line).reduce((n,l)=>n+l.length+1,0);
     source.focus();source.setSelectionRange(start,start+lines[line].length);
     source.scrollTop=Math.max(0,(line-3)*(parseFloat(getComputedStyle(source).lineHeight)||20));syncScroll();return;
   }
   if(act==='debug'){
     const latest=data.jobs.filter(j=>j.mode!=='ask').at(-1);
     const checks=latest?.state==='failed'?latest.checks:data.checks;
     $('mode').value='debug';$('mode').onchange();
     $('prompt').value=('Reproduce and fix these failed checks. '+(checks||[]).filter(c=>c.state==='failed').map(c=>c.command+' — '+c.detail).join('\n')).slice(0,1800);
     $('prompt').focus();return;
   }
   if(act==='compare'){
     const gen=epoch,[job,viewport]=id.split('|');
     const pair=await Promise.all(['Before','After'].map(side=>transport({key,action:'screenshot',id:job,label:side+' · '+viewport})));
     if(epoch!==gen||!dialog.open)return;
     panel('screenshot','Compare · '+viewport,'<div class="comparison">'+['Before','After'].map(side=>'<figure><figcaption>'+side+'</figcaption><img alt="'+side+' change"></figure>').join('')+'</div>');
     $('panel').querySelectorAll('img').forEach((img,i)=>{img.src='data:image/jpeg;base64,'+pair[i].image;});return;
   }
   if(act==='impact'){
     if(!file||!clean())return;
     const gen=epoch,graph=await transport({key,action:'impact',path:file});
     if(gen!==epoch||!dialog.open)return;
     panel('impact','Dependencies and impact','<p>'+esc(file)+' · '+graph.indexed+(graph.indexed===1?' file':' files')+' inspected</p><h3>Potentially affected</h3><p>'+
       esc(graph.dependents.join(', ')||'No references found')+'</p><h3>References</h3>'+
       graph.edges.map(e=>'<section><strong>'+esc(e.from)+' → '+esc(e.to)+'</strong><p>'+esc(e.because)+'</p></section>').join('')+
       '<p>Symbol and data matches are suggestions. Dynamically loaded files may be missing.</p>');
     return;
   }
   if(act==='trace'){traces.has(id)?traces.delete(id):traces.add(id);renderFeed();return;}
   if(act==='steer'){
     if(!clean())return;
     steering=id;field('steer','Steer this run','Add a follow-up for the next step');$('value').maxLength=600;return;
   }
   if(act==='review'){
     if(!clean())return;
     const gen=epoch,reply=await transport({key,action:'changes',id});
     if(epoch!==gen||!dialog.open)return;
     const chunks=reply.changes.map(g=>'<label class="chunk"><input type="checkbox" name="chunk" checked value="'+g.id+'"> '+esc(g.path)+' · line '+g.line+
       '<pre class="remove">'+esc(g.whole?g.before:g.remove.join('\n'))+'</pre><pre class="add">'+esc(g.whole?g.after:g.add.join('\n'))+'</pre></label>');
     panel('review','Review proposed changes','<p>Uncheck any change to leave it out. Partial selections are tested again before saving.</p>'+
       '<div class="row">'+button('apply','Apply selected',id,'primary')+button('stop','Discard all',id,'danger')+button('cancel','Back')+'</div>'+chunks.join(''));
     return;
   }
   if(act==='apply'){
     const selection=[...root.querySelectorAll('[name=chunk]:checked')].map(el=>Number(el.value));
     if(!selection.length){$('panel').querySelector('p').textContent='Choose at least one change or discard all.';return;}
     dismiss();return refresh('apply',{id,selection});
   }
   if(act==='shot'){
     const gen=epoch,[job,label]=id.split('|');
     const {image}=await transport({key,action:'screenshot',id:job,label});
     if(gen!==epoch||!dialog.open)return;
     panel('screenshot','Browser capture · '+label,'<img alt="Browser at the point of failure">');
     $('panel').querySelector('img').src='data:image/jpeg;base64,'+image;
     return;
   }
   if(act==='match')return chooseSpace(match.suggestion.choices[Number(id)]);
   if(act==='fresh')return chooseSpace(null);
   if(act==='free'){dismiss();return run('ask',match.prompt,true);}
   if(act==='cancel')return dismiss();
   if(page)return view(page);
   if(['code','diff','checks'].includes(act))return showPane(act);
   if(act==='upload')return upload();
   if(act==='runChecks')return run('test','Verify the current project');
   if(act==='project'){dismiss();return switchKey(id);}
   if(act==='select'&&clean()){file=id;renderFiles();}
   if(act==='log'){openLogs.has(id)?openLogs.delete(id):openLogs.add(id);renderFeed();}
   if(act==='example'){$('prompt').value='Build a responsive Pulse Counter in index.html with a dark plum card, white text and two buttons labeled Add point and Reset. Start at zero. Use inline CSS and JS. Test: click "Add point" => "1", click "Reset" => "0".';$('prompt').focus();}
   if(act==='import'&&clean()){
     if(data.files?.length){dismiss();note('Create a new empty project with + before copying from Discord.');return;}
     field('import','Copy a Discord project','Discord project name','pulse-counter');
   }
   if(act==='reload')confirmChange('Reload project','This discards the current unsaved editor draft.','Reload',()=>refresh());
   if(act==='restore'&&clean())confirmChange('Restore version '+id,'Replace the current files with this checkpoint? A new checkpoint keeps the current version.','Restore',()=>refresh('restore',{revision:Number(id)}));
   if(['stop','retry','approve'].includes(act)){if(!clean())return;if(drawer==='review')dismiss();b.disabled=true;try{await refresh(act,{id});}finally{b.disabled=false;}}
 }));
 function reset(){
   match=null;revealed.clear();traces.clear();hidePane();
   if(dialog.open)dialog.close();
   epoch++;order++;previewId++;key='_inbox';version=-1;file='';data={};dirty=changedOutside=false;drafts.clear();openLogs.clear();dismiss();note('');
   for(const n of ['feed','tree','paint','lines','results','project','dependencies','diffFile','panel','filename','version','entry'])$(n).replaceChildren();
   $('feed')._html=null;$('source').value=$('prompt').value='';$('frame').removeAttribute('src');
 }
 async function open(){
   if(dialog.open)return;
   try{const pref=JSON.parse(localStorage.getItem('studio-preferences'));if(pref){vision=pref.vision!==false;retries=pref.retries??2;review=pref.review!==false;}}catch{}
   if(dockMode()){
     const slot=document.getElementById('studio-dock-slot');
     if(slot){slot.append(host);host.style.height='100%';host.style.display='block';}
     dialog.classList.add('docked');
     if(!dialog.open)dialog.show();
     window.dispatchEvent(new CustomEvent('ass-studio-docked'));
   }else dialog.showModal();
   note('');
   await refresh(dirty?'poll':'open');view(tab);
 }
 document.addEventListener('click',e=>{if(e.target.closest('[data-open-studio]'))open();});
 window.CodeStudio={open,reset,close:()=>{if(dialog.open)dialog.close();}};
})();
