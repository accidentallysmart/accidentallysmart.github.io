'use strict';
const screens={home:'Windows file browser with folders, local drives and pinned locations',desktop:'Desktop mode with a folder grid and a dock',network:'SFTP connection settings with an empty password field'};
for(const button of document.querySelectorAll('button[data-picture]')){
  button.addEventListener('click',()=>{
    const id=button.dataset.picture;
    if(!Object.hasOwn(screens,id))return;
    for(const sibling of button.parentNode.children)sibling.setAttribute('aria-pressed',String(sibling===button));
    const shot=document.getElementById('fs-shot');
    shot.alt=screens[id];
    shot.src='/files/'+id+'.png';
    document.getElementById('fs-zoom').href=shot.src;
  });
}
