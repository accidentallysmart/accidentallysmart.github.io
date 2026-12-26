'use strict';
const label=document.querySelector('#label');
const years=document.querySelector('#years');
const hint=document.querySelector('#hint');
const help=hint.textContent;
function update(){
  const name=label.value.trim().toLowerCase();
  const valid=!name||/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(name);
  label.setAttribute('aria-invalid',String(!valid));
  hint.textContent=valid?help:'Enter just the name, without dots or spaces. Start and end with a letter or digit.';
  hint.classList.toggle('warn',!valid);
  document.querySelector('#term').textContent=years.selectedOptions[0].textContent;
  for(const row of document.querySelectorAll('tr[data-cents]')){
    row.querySelector('span').textContent=valid?name:'';
    row.cells[3].textContent='$'+((Number(row.dataset.cents)+Number(row.dataset.renew)*(Number(years.value)-1))/100).toFixed(2);
  }
}
label.addEventListener('input',update);
years.addEventListener('change',update);
label.disabled=years.disabled=false;
update();

const suggestions=document.getElementById('suggestions');
document.getElementById('suggest').onclick=()=>{
  suggestions.replaceChildren();
  const seed=label.value.trim().toLowerCase();
  if(seed && label.getAttribute('aria-invalid')==='true'){label.focus();return;}
  const pick=list=>list[Math.floor(Math.random()*list.length)];
  const stem=seed.slice(0,51)||pick(['cedar','sunset','frost','moss','orbit','river']);
  const ideas=[stem+pick(['forge','club','valley','craft']),pick(['join','play','try','hello'])+stem,stem+pick(['lab','node','base','cloud'])];
  for(const name of ideas){
    const button=document.createElement('button');
    button.className='button';button.type='button';button.textContent=name;
    button.onclick=()=>{label.value=name;update();};
    suggestions.append(button);
  }
  hint.textContent='Try an idea to compare prices. Availability has not been checked.';
};
label.addEventListener('input',()=>suggestions.replaceChildren());
