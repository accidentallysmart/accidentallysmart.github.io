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
let running=false, count=0;
function render(text){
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
