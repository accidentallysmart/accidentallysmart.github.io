'use strict';
const $=id=>document.getElementById(id);
function estimate(){
  for(const [id,ram,disk] of [['world',3,5],['dns',1,4],['kuma',1,5]]){
    const issue=!$('ram').validity.valid||!$('disk').validity.valid?'Enter valid sizes':
      $('ram').valueAsNumber<ram?'Need more RAM':$('disk').valueAsNumber<disk?'Need more disk space':'';
    $(id).textContent=issue||'Within budget';
    $(id).className=issue?'warn':'good';
  }
}
for(const id of ['ram','disk']) $(id).oninput=estimate;
estimate();
let running=false, count=0, reduced=false;
function showDistances(){
  $('distances').classList.toggle('reduced',reduced);
  $('reduce').disabled=running||reduced;
  $('undo-load').disabled=running||!reduced;
  $('view-count').textContent=reduced?'12 → 6 chunks':'12 chunks';
  $('sim-count').textContent=reduced?'8 → 4 chunks':'8 chunks';
  $('repair-status').textContent=running?'Stop Maple Valley above to change its settings.':
    reduced?'Sample backup saved. The new limits apply when you next start the server.':
    'Original settings. The Windows app makes a backup before a repair.';
}
$('reduce').onclick=()=>{reduced=true;count++;render('Saved a safety copy and reduced world load');};
$('undo-load').onclick=()=>{reduced=false;count++;render('Saved a safety copy and restored the original settings');};
showDistances();
function render(text){
  showDistances();
  $('power').textContent=running?'Online':'Stopped';
  $('power').className=running?'good':'';
  $('toggle').textContent=running?'Stop':'Start';
  $('sample').classList.toggle('running',running);
  $('load').textContent=running?'2.3 of 4 GiB RAM · 2 players':'0 of 4 GiB RAM · 0 players';
  $('backup').disabled=running;
  $('restore').disabled=running||!count;
  $('history').textContent=text+' · Backups saved in demo: '+count;
}
$('toggle').onclick=()=>{running=!running;render(running?'Stop before backing up':'World saved and stopped');};
$('backup').onclick=()=>{count++;render('Backup '+count+' saved');};
$('restore').onclick=()=>{const last=count++;render('Saved a safety copy and restored backup '+last);};
function note(){
  $('note').value='I’m interested in future Minecraft hosting. '+$('players').value+' players, '+$('kind').value+', '+$('region').value+'. Monthly budget (USD) '+$('budget').value+'. Please follow up here on Discord.';
  $('copied').textContent='Nothing is sent automatically. Ask staff in the same ticket if you want to opt out.';
}
for(const el of document.querySelectorAll('#interest select'))el.onchange=note;
note();
$('copy').onclick=async()=>{
  try{await navigator.clipboard.writeText($('note').value);$('copied').textContent='Copied. Paste into a private support ticket to share it.';}
  catch{$('note').select();$('copied').textContent='Copy the selected note, then paste it into a private support ticket.';}
};

const mine=['ram','disk','up'],friend=mine.map(id=>'friend-'+id);
const costs=['watts','hours','kwh','quote'];
const valid=ids=>ids.every(id=>$(id).validity.valid && Number.isFinite($(id).valueAsNumber));
const values=ids=>ids.map(id=>$(id).valueAsNumber);
function comparePCs(){
  $('share-pc').disabled=!valid(mine);
  $('share-url').hidden=true;
  $('share-status').textContent='';
  $('my-specs').textContent=valid(mine.slice(0,2))?$('ram').value+' GiB RAM · '+$('disk').value+' GiB free · edit above':'Enter valid sizes above.';
  const ready=([ram,disk,up])=>ram>=3&&disk>=5&&up>0;
  const a=values(mine),b=values(friend);
  $('winner').textContent=!valid([...mine,...friend])?'Fill in both PCs to compare.':
    !ready(a)&&!ready(b)?'Neither PC meets the starting budget with an upload connection.':
    ready(a)&&!ready(b)?'Start with your PC. It meets the starting budget.':
    ready(b)&&!ready(a)?'Start with your friend’s PC. It meets the starting budget.':
    a[2]===b[2]?'Both PCs fit and upload speeds match. Try the one with better latency.':
    (a[2]>b[2]?'Your PC':'Your friend’s PC')+' has the faster upload. Both fit the starting budget.';
}
function loadFriend(){
  const match=/^#compare=([0-9.,]{5,72})$/.exec(location.hash);
  if(!match)return;
  const parts=match[1].split(',');
  if(parts.length!==3||parts.some((v,i)=>!/^\d+(\.\d+)?$/.test(v)||+v>+$(friend[i]).max))return;
  friend.forEach((id,i)=>$(id).value=parts[i]);
  $('compare').scrollIntoView();
  comparePCs();
}
$('share-pc').onclick=async()=>{
  if(!valid(mine))return;
  const link=location.origin+'/lab/#compare='+values(mine).map(n=>+n.toFixed(3)).join(',');
  try{await navigator.clipboard.writeText(link);$('share-status').textContent='Link copied. Send it to a friend.';}
  catch{$('share-url').value=link;$('share-url').hidden=false;$('share-url').select();}
};
function annual(){
  if(!valid(costs)){
    $('yearly').textContent='Check the numbers';
    $('delta').textContent='Use non-negative values and up to 24 hours per day.';
    return;
  }
  const [watts,hours,kwh,quote]=values(costs);
  const energy=watts*hours*365/1000,price=energy*kwh,difference=+(quote*12-price).toFixed(2);
  $('yearly').textContent=price.toFixed(2)+' per year';
  $('delta').textContent=energy.toFixed(1)+' kWh · '+(difference===0?'Same cost as the quote.':Math.abs(difference).toFixed(2)+(difference>0?' less':' more')+' than the yearly quote.');
}
for(const id of [...mine,...friend])$(id).addEventListener('input',comparePCs);
for(const id of costs)$(id).addEventListener('input',annual);
window.addEventListener('hashchange',loadFriend);
loadFriend();comparePCs();annual();
