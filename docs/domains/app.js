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
