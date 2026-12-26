'use strict';
const findings={
  "HEAP": "Stop other programs. Check free RAM before changing the server memory limit. If the same world keeps growing, review recent mods and view distance.",
  "JAVA": "Check which Java runtime starts this server. Match it to the game and loader version, then retry on a backup copy.",
  "PORT": "Check for another running copy of the server. Stop your duplicate instance or assign the second server its own port. Leave server-ip blank unless needed.",
  "MODS": "Compare loader, game and mod versions. On a copy, undo your latest mod change and install the matching dependency from its publisher.",
  "SPACE": "Stop writes and check free space on the world and temporary drives. Move older verified backups to another disk before retrying.",
  "ACCESS": "Confirm that the server account can write its own world folder. Check the folder location and locks. Avoid granting broad administrator access.",
  "LOCK": "Close the other server or game using this world. Confirm it has exited before restarting. Keep lock files intact.",
  "TICK": "Check CPU load and the latest world or mod changes. Test lower simulation distance on a copy. A single startup warning may be temporary.",
  "WORLD": "Stop the server, copy the entire world and preserve the original. Test a known good backup in a separate folder before considering a restore.",
  "AUTH": "Check the service status, clock and game sign-in. Keep online account verification enabled.",
  "EULA": "Review the publisher terms in server setup. Only accept them if you agree.",
  "CONFIG": "Compare recent configuration edits with a known good copy. Check indentation, missing quotes and the file format before restarting."
};
const symptom=document.getElementById('symptom');
function show(){
  document.getElementById('code').textContent=symptom.value+' · First steps';
  document.getElementById('advice').textContent=findings[symptom.value];
}
symptom.addEventListener('change',show);
show();

const sample={core:'2.2',lamp:'1.3',mill:'Fabric'};
const actions=[...document.querySelectorAll('[data-fix]')];
const panel=document.querySelector('#doctor');
const tip=document.querySelector('#pack-tip'),initialTip=tip.textContent;
const originals=actions.map(b=>({name:b.textContent,value:document.querySelector('#'+b.dataset.fix+'-file').textContent}));
function updateDemo(){
  const fixed=actions.filter(b=>b.disabled).length, left=actions.length-fixed;
  document.querySelector('#pack-progress').style.width=(fixed*100/actions.length)+'%';
  document.querySelector('#pack-status').textContent=left?left+' issue'+(left===1?'':'s')+' remaining · '+fixed+' of 3 resolved':'All three sample checks passed';
  panel.classList.toggle('solved',!left);
  tip.textContent=left?initialTip:'Next, test a copy of your world. A clean scan cannot guarantee a successful launch.';
}
actions.forEach(b=>b.addEventListener('click',()=>{
  const cell=document.querySelector('#'+b.dataset.fix+'-file');
  cell.textContent=sample[b.dataset.fix];
  cell.classList.add('resolved');
  b.disabled=true;b.textContent='✓ Resolved';updateDemo();
}));
document.querySelector('#reset-pack').addEventListener('click',()=>{
  actions.forEach((b,i)=>{
    const cell=document.querySelector('#'+b.dataset.fix+'-file');
    cell.textContent=originals[i].value;cell.classList.remove('resolved');
    b.disabled=false;b.textContent=originals[i].name;
  });
  updateDemo();
});
updateDemo();
