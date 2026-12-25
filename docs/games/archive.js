// IndexedDB holds the long-term local library. Keep compact metadata separate
// so a history search doesn't decode years of screenshots or route data.
export function archive(practice){
  let ready;
  const prefix=practice?'practice':'county';
  function open(){
    if(ready)return ready;
    ready=new Promise((resolve,reject)=>{
      const req=indexedDB.open('twisters-field-'+prefix,1);
      req.onupgradeneeded=()=>{for(const key of ['reports','index','pictures'])req.result.createObjectStore(key);};
      req.onerror=()=>reject(req.error);req.onsuccess=()=>resolve(req.result);
    });
    return ready;
  }
  async function access(names,mode,fn){
    const db=await open();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(names,mode);
      const op=fn(name=>tx.objectStore(name));
      tx.oncomplete=()=>resolve(op?.result);
      tx.onabort=tx.onerror=()=>reject(tx.error);
    });
  }
  return {
    save(r){
      const {frames,events,images,marks,paths,damage,...meta}=r;
      return access(['index','reports'],'readwrite',get=>{
        get('index').put(meta,r.at);get('reports').put(r,r.at);
      });
    },
    index:()=>access(['index'],'readonly',get=>get('index').getAll()),
    load:key=>access(['reports'],'readonly',get=>get('reports').get(key)),
    photo:p=>access(['pictures'],'readwrite',get=>get('pictures').put(p,p.id)),
    remove:id=>access(['pictures'],'readwrite',get=>get('pictures').delete(id)),
    async photos(before){
      const db=await open();
      return new Promise((resolve,reject)=>{
        const op=db.transaction('pictures').objectStore('pictures').openCursor(before?IDBKeyRange.upperBound(before,true):null,'prev');
        const page=[];op.onerror=()=>reject(op.error);
        op.onsuccess=()=>{const cursor=op.result;if(!cursor||page.length===12)return resolve(page);
          page.push(cursor.value);cursor.continue();};
      });
    }
  };
}

export function gallery(vault){
  const $=id=>document.getElementById(id),box=$('gallery'),grid=$('pictures');
  let before,busy=false;
  async function more(){
    if(busy)return;
    busy=true;
    try{
      const photos=await vault.photos(before);
      $('gallery-more').hidden=photos.length<12;
      for(const p of photos){
        before=p.id;
        const card=document.createElement('article'),img=document.createElement('img');img.draggable=false;
        img.src=p.src;img.alt=p.label;
        const caption=document.createElement('strong');caption.textContent=p.label+' · $'+p.n.toLocaleString();
        const save=document.createElement('a');save.download='Twisters-'+p.id+'.jpg';save.href=p.src;
        save.textContent='Save JPEG';
        const remove=document.createElement('button');remove.textContent='Remove';
        remove.onclick=async()=>{
          if(!confirm('Remove this gallery photo? Saved replay highlights will stay.'))return;
          try{await vault.remove(p.id);card.remove();}catch{$('gallery-status').textContent='Could not remove that photo.';}
        };
        const date=document.createElement('span');date.textContent=new Date(p.id).toLocaleString();
        card.append(img,caption,date,save,remove);grid.append(card);
      }
      $('gallery-status').textContent=grid.childElementCount?'On this device · Select Save JPEG to keep a copy.':'Take a picture in Photo mode to start your gallery.';
    }catch{$('gallery-status').textContent='Photo storage unavailable in this browser.';}
    finally{busy=false;}
  }
  $('gallery-more').onclick=more;
  $('gallery-close').onclick=()=>box.close();
  $('open-gallery').onclick=()=>{grid.replaceChildren();before=undefined;box.showModal();more();};
  return box;
}
