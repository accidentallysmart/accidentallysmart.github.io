'use strict';
(() => {
  const tools = /^\/(auto|research|news|docs|papers|weather|calc|deep|browse|test|debate|panel|convert|time|json|release|local|tools|chrome|overview)(?:\s+|$)/i;
  function route(message) {
    const text=String(message||'').trim();
    const explicit=text.match(tools);
    if(explicit)return {key:explicit[1].toLowerCase(),command:text,manual:true};
    if(!text||text.startsWith('/'))return null;
    const make=(key,input)=>({key,command:'/'+key+' '+input.trim(),manual:false});
    if(!/\b(?:repo|folder|project|files?|codebase)\b|[A-Z]:\\/i.test(text) && /^(?:(?:can|could|would)\s+you\s+)?(?:please\s+)?(?:(?:write|build|create|implement|make|test|debug|fix)\b.*\b(?:javascript|js)\b.*\b(?:function|test|tests)\b|(?:test|run|debug|fix)\b[\s\S]*?(?:```(?:js|javascript)|function\s+\w+\s*\())/i.test(text))
      return make('test',text);
    if(/^(?:format|validate|pretty[- ]?print)\s+(?:this\s+)?json\b/i.test(text))
      return make('json',text.replace(/^[^\[{]*/,''));
    if(text.length>5500 || /[\r\n]/.test(text))return null;
    const q=text.replace(/^(?:hey[ ,]+)?(?:(?:can|could|would|will)\s+you\s+)?(?:please\s+)?/i,'').replace(/[?!.]+$/,'').trim();
    // Natural-language Chrome requests translate to the owner chrome tool:
    // "open example.com in my Chrome", "screenshot my browser tab 12", ...
    if(/\b(?:chrome|browser)\b/i.test(q)){
      const chromeMake=input=>({key:'chrome',command:'/chrome '+input,manual:false});
      if(/\btabs?\b|\bwindows?\b/i.test(q)&&/\b(?:what|show|list|open|got)\b/i.test(q)&&!/\b(?:open|visit|go to)\s+https?:/i.test(q))return chromeMake('tabs');
      let cm=q.match(/\b(?:open|go to|visit|navigate(?:\s+to)?|load|pull up)\s+(https?:\/\/\S+|[a-z0-9-]+(?:\.[a-z]{2,})(?:\/\S*)?)/i);
      if(cm)return chromeMake('open '+cm[1]);
      cm=q.match(/\bclick(?:\s+on)?\s+(e\d+)\b/i);
      if(cm)return chromeMake('click '+cm[1]+(q.match(/\b(\d+)\s*$/)&&q.match(/\b(\d+)\s*$/)[1]!==cm[1].slice(1)?' '+q.match(/\b(\d+)\s*$/)[1]:''));
      if(/\b(?:screenshot|screen ?shot|screen ?grab)\b/i.test(q))return chromeMake('shot'+(q.match(/\b(\d+)\s*$/)?.[1]?' '+q.match(/\b(\d+)\s*$/)[1]:''));
      if(/\b(?:snapshot|show me (?:the )?page|what'?s on (?:the )?page|read (?:the )?page)\b/i.test(q))return chromeMake('snapshot'+(q.match(/\b(\d+)\s*$/)?.[1]?' '+q.match(/\b(\d+)\s*$/)[1]:''));
      if(/\b(?:connected|status|working)\b/i.test(q))return chromeMake('status');
    }
    const expr=q.replace(/^(?:calculate|compute|evaluate|what(?:'s| is)|how much is)\s+/i,'')
      .replace(/%\s+of\s+/i,'% * ').replace(/(\d)\s+x\s+(\d)/gi,'$1 * $2');
    if(/^[\d.,+*×÷/^%() −-]+$/.test(expr)&&/\d/.test(expr)&&/[+*×÷/^%−-]/.test(expr)&&!/^\d{4}-\d\d-\d\d$/.test(expr))
      return make('calc',expr.replace(/(\d),(?=\d{3}\b)/g,'$1'));
    let m=q.match(/^(?:convert\s+)?(-?\d+(?:\.\d+)?\s*°?[a-z]+)\s+(?:in|to|into)\s+(°?[a-z]+)$/i);
    if(m)return make('convert',m[1]+' to '+m[2]);
    m=q.match(/^(?:what(?:'s| is) (?:the )?(?:current )?time (?:in|at)|what time is it in|time in)\s+(.+)$/i);
    if(m)return make('time',m[1]);
    if(/^(?:debate|have (?:the )?agents debate|ask (?:the )?agents to debate)\s+/i.test(q))return make('panel',q);
    if(/^(?:read|summari[sz]e|open|browse|check|visit|explain|review|look at)\b/i.test(q)&&/https:\/\/\S+/i.test(text))
      return make('browse',text);
    if(/^https:\/\/\S+$/i.test(text))return make('browse',text);
    if(q.length>220 || /[\r\n@\\]|https?:|(?:password|token|secret|api.?key|private|confidential|my files?|our code|my project|attached|localhost)\b/i.test(q))return null;
    m=q.match(/^(?:what(?:'s| is) (?:the )?|how(?:'s| is) (?:the )?|check (?:the )?|show (?:me )?(?:the )?)?(?:current )?weather(?: like)? (?:in|for|at) (.+?)(?: right now| today| now)?$/i);
    if(m)return make('weather',m[1]);
    m=q.match(/^(?:what(?:'s| is) (?:the )?)?latest (?:github )?(?:release|version) (?:of|for) ([\w.-]+\/[\w.-]+)$/i);
    if(m)return make('release',m[1]);
    for(const [key,pattern] of [
      ['deep',/^(?:do (?:some |a )?)?(?:deep research|deep dive|deeply research|research in depth|investigate in depth)(?: (?:on|into|about))?\s+(.+)/i],
      ['papers',/^(?:find|search for|show me)?\s*(?:academic |research |scientific )?(?:papers|studies) (?:about|on|for) (.+)/i],
      ['docs',/^(?:find|look up|check|search|read)\s+(?:the )?(?:developer |official )?(?:documentation|docs)(?: for| on| about)?\s+(.+)/i],
      ['news',/^(?:what(?:'s| is) |show me |get |find )?(?:the )?(?:latest |recent |current )?(?:news|headlines)(?: about| on| for| in)? (.+)/i],
      ['research',/^(?:research|google|look up|check online|search(?: online| the web| the internet)?(?: for)?|find sources for|fact[- ]?check)\s+(.+)/i],
      ['research',/^((?:what|who|which|when|how)\b.*\b(?:latest|current|today|currently|recent|right now|this week)\b.*)/i]
    ]){
      m=q.match(pattern);
      if(m && !/^(?:for )?(?:a |the )?(?:file|directory|folder|repo|codebase|project|workspace)\b/i.test(m[1]))return make(key,m[1]);
    }
    // Search-style fragments ("gta 6 rockstar announcement", "when is the
    // next eclipse") get a cited AI-overview answer, Gemini-style.
    const fragWords=q.split(/\s+/).filter(Boolean);
    if(fragWords.length>=2 && fragWords.length<=9 && q.length<=90 &&
      !/\b(i|my|mine|me|we|our|us|you|your|this|that|here|home|computer|account|phone|address|name|email)\b/i.test(q) &&
      !/\b(build|create|fix|write|open|run|remind|delete|debug|implement)\b/i.test(q) &&
      !/^(hi|hello|hey|thanks|thank)\b/i.test(q))
      return make('overview',q);
    if(!/\b(my|mine|me|our|us|you|your|this chat|this file|here|home|computer|account|phone|address|name|email)\b/i.test(q) &&
      /^(who|which|where|how much|when|is|are|has|does|did|will|what|find|compare)\b/i.test(q) &&
      /\b(launch|release|available|leader|version|date|still|won|cost|price|support|president|minister|ceo|rain|snow|temperature|forecast|open|closed|documentation|published|faster|best|newest|recently|evidence|sources?|studies|update|changed)\b/i.test(q))
      return make('auto',q);
    return null;
  }
  if(typeof module!=='undefined' && module.exports){module.exports={route,tools};return;}
  window.assistantRoute=route;
  window.assistantActivity=text=>{
    const key=route(text)?.key;
    if(!key||key==='local')return '';
    if(key==='auto')return 'Choosing a tool with the local model…';
    if(key==='test')return 'Generating and running JavaScript tests…';
    if(key==='chrome')return 'Driving your Chrome…';
    if(key==='deep')return 'Planning searches and comparing pages…';
    if(key==='debate'||key==='panel')return 'Running the debate and checking counterarguments…';
    if(['json','time','convert','calc','tools'].includes(key))return 'Working locally…';
    return 'Checking public sources…';
  };
  const field = document.querySelector('#chat-prompt, #ai-input, #chat-input');
  if (!field) return;
  const owner = field.id === 'chat-input', desktop = field.id === 'ai-input';
  const row = document.querySelector(owner ? '#chat-composer' : desktop ? '#ai-form .composer-actions' : '#chat-form .chat-composer-left');
  if (!row) return;
  const choices = {
    local: ['Local', 'Skip automatic online tools for this turn'],
    deep: ['Deep', 'a topic to investigate in depth'],
    browse: ['Browse', 'a public HTTPS page and a question'],
    test: ['Test JS', 'Describe a function or paste JavaScript. Runs isolated tests'],
    panel: ['Panel', 'Private agent discussion. No Discord posts'],
    debate: ['Debate', 'Owner debates post the topic and arguments to Discord. Member debates stay private'],
    convert: ['Convert', 'Try 10 km to mi or 25 C to F'],
    time: ['Time', 'Try Toronto, London or Asia/Tokyo'],
    json: ['JSON', 'Validate and format JSON locally'],
    release: ['Release', 'a public GitHub owner/repository'],
    research: ['Research', 'a short topic'],
    news: ['News', 'a news topic'],
    docs: ['Docs', 'a coding topic'],
    papers: ['Papers', 'an academic topic'],
    weather: ['Weather', 'a city, region and country'],
    calc: ['Calc', 'an expression, e.g. (12 + 3) × 4'],
    chrome: ['Chrome', 'open/snapshot/click/fill in your real Chrome (owner only)']
  };
  const command = tools;
  const menu = document.createElement('select');
  menu.id = 'assistant-tools';
  menu.setAttribute('aria-label','Choose a tool for this message');
  menu.title = 'Auto chooses a tool for the current message. Select Local to skip online lookups.';
  menu.add(new Option('Auto', ''));
  for (const [key,[label,description]] of Object.entries(choices)) {
    const option = new Option(label,key);
    option.title = 'Enter '+description;
    menu.add(option);
  }
  const note = document.createElement('div');
  note.className = 'tool-privacy';
  note.id = 'tool-privacy';
  note.setAttribute('role','status');
  note.hidden = true;
  field.setAttribute('aria-describedby', [field.getAttribute('aria-describedby'),note.id].filter(Boolean).join(' '));
  if (owner) { row.insertBefore(menu,field); row.before(note); }
  else {
    const target = desktop ? row.querySelector('label') : row.querySelector('.chat-mode-switch');
    row.insertBefore(menu,target);
    field.before(note);
  }
  function sync() {
    const selection=route(field.value);
    const key=selection?.key;
    menu.value = selection?.manual ? key : '';
    const choice=key==='auto'?['Choose sources']:choices[key];
    note.hidden = !choice;
    if(!choice){note.textContent='';return;}
    if(key==='auto'){note.textContent='Auto · The local model may search public sources. Choose Local to skip lookups.';return;}
    const online=['research','news','docs','papers','weather','deep','browse','release'].includes(key);
    const intro=(selection.manual?'':'Auto · ')+choice[0]+' · ';
    note.textContent=intro+(online ? (selection.manual?'Enter '+choice[1]+'. ':'')+'Public lookup. Choose Local to keep this offline.' :
      key==='calc'?'Local calculation. Try (12 + 3) × 4.':choice[1]+'.');
  }
  menu.addEventListener('change', () => {
    if (field.readOnly || field.disabled) { sync(); return; }
    const prefix = menu.value ? '/'+menu.value+' ' : '';
    const draft = field.value.trimStart().replace(command,'');
    if (prefix && draft.startsWith('/')) { sync(); field.focus(); return; }
    field.value = prefix + draft;
    field.dispatchEvent(new Event('input',{bubbles:true}));
    field.focus();
    field.setSelectionRange(field.value.length,field.value.length);
  });
  for (const event of ['input','focus']) field.addEventListener(event,sync);
  // The three chat clients can change drafts programmatically on send or navigation.
  document.addEventListener('click',()=>queueMicrotask(sync));
  field.addEventListener('keydown',event=>{if(event.key==='Enter')queueMicrotask(sync);});
  window.syncAssistantTools = sync;
  sync();
})();
