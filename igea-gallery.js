"use strict";
let galleryAlbum=null;
let galleryViewerItems=[];
let galleryViewerIndex=0;
let gallerySearchTerm='';
const ge=(id)=>document.getElementById(id);
async function galleryOpen(){
 showPage("gallery");
 ge("galleryPanel").classList.remove("hidden");
 galleryAlbum=null;
 await galleryRender();

}
async function galleryRender(){
 if(galleryOwner!==currentUser?.id){
  if(galleryOwner!==null)galleryReset();
  galleryOwner=currentUser?.id;
 }
 galleryStop();
 const generation=++galleryGeneration,owner=galleryOwner;
 const live=()=>generation===galleryGeneration&&currentUser?.id===owner&&!ge("gallery").classList.contains("hidden");
 const root=ge("galleryContent");root.textContent="Caricamento...";
 const {data:albums,error}=galleryAlbum==null?await galleryAlbums():
   await supabaseClient.from("photo_albums").select("*").eq("id",galleryAlbum);
 if(!live())return;
 if(error){root.textContent="Errore: "+error.message;return;}
 if(!galleryAlbum){
 ge("galleryBackSlot")?.replaceChildren();
 root.innerHTML='<div class="field" style="margin-bottom:16px"><label for="gallerySearch">Cerca cliente, lavoro o data</label><input id="gallerySearch" type="search" placeholder="Cerca album..." value="'+escapeHTML(gallerySearchTerm)+'"></div>'+'<div class="gallery-album-list">'+albums.map(album=>
  '<div class="album-cell"><button type="button" class="gallery-album" data-album="'+escapeHTML(String(album.id))+'">'+
  '<span class="gallery-cover" aria-hidden="true"><svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="9" cy="9" r="1.5"/><path d="m3 17 5-4 4 3 4-5 5 5"/></svg></span>'+
  '<span class="gallery-card-caption"><strong>'+escapeHTML(galleryAlbumDisplayTitle(album.title))+'</strong><small>Creato il '+escapeHTML(new Date(album.created_at).toLocaleDateString('it-IT'))+'</small><small data-gallery-count></small></span></button><button type="button" class="album-more" aria-haspopup="dialog" aria-label="Opzioni album '+escapeHTML(galleryAlbumDisplayTitle(album.title))+'">⋯</button></div>'
 ).join("")+'</div><div class="gallery-empty"><strong>Nessun album trovato</strong><p>Usa + per creare un album.</p></div>';
 galleryWatchCovers(root,albums,live);
 return;
 }
 const album=albums.find(a=>a.id===galleryAlbum);if(!album){galleryAlbum=null;return galleryRender();}
 const {data:photos,error:err}=await supabaseClient.from("gallery_photos").select("*").eq("album_id",galleryAlbum).order("created_at",{ascending:false});
 if(!live())return;
 if(err){root.textContent=err.message;return;}
 root.innerHTML='<div class="gallery-album-toolbar"><button id="galleryBack" class="secondary">← Album</button><h3>'+escapeHTML(galleryAlbumDisplayTitle(album.title))+'</h3><p class="sub">Creato il '+escapeHTML(new Date(album.created_at).toLocaleDateString('it-IT'))+'</p></div><label class="gallery-upload-label" for="galleryFiles">＋ Carica foto</label><input id="galleryFiles" type="file" accept="image/*" multiple><div id="galleryStatus" class="sub"></div><div class="gallery-grid" id="galleryGrid"></div>';
 ge("galleryBack").onclick=()=>{galleryAlbum=null;galleryRender();};
 ge("galleryBackSlot")?.append(ge("galleryBack"));
 const menuButton=document.createElement("button");
 menuButton.className="secondary";menuButton.type="button";menuButton.textContent="⋯ Opzioni album";
 menuButton.onclick=()=>galleryOptions(album);
 root.querySelector(".gallery-album-toolbar").append(menuButton);
 const linkedWork=galleryLinkedWork(album);
 if(linkedWork){
  const button=document.createElement("button");button.className="secondary";button.type="button";button.textContent="🔗 Apri lavoro associato";
  button.onclick=()=>{showPage("appointments");if(linkedWork.status==="completato")openCompletedAppointmentDetail(linkedWork.id)};
  root.querySelector(".gallery-album-toolbar")?.append(button);
 }
 ge("galleryFiles").onchange=async(e)=>{
  const input=e.target, files=Array.from(input.files||[]), status=ge("galleryStatus");
  if(!files.length)return;
  input.disabled=true;
  status.textContent="Ottimizzazione delle foto compatibili e caricamento di "+files.length+" file...";
  try{
    const result=await galleryUpload(files,galleryAlbum,linkedWork?.id||null,(done,total,name)=>{const el=ge("galleryStatus");if(el)el.textContent="Elaborazione foto: "+done+"/"+total+" · "+name;});
    if(result.done){await galleryRender();const updated=ge("galleryStatus");if(updated)updated.textContent=result.done+" foto caricate correttamente"+(result.errors.length?" · "+result.errors.join(" | "):"");}
    else status.textContent="Caricamento non riuscito: "+(result.errors.join(" | ")||"errore sconosciuto");
  }catch(error){status.textContent="Errore caricamento: "+(error.message||String(error));}
  finally{if(input.isConnected){input.disabled=false;input.value="";}}
 };
 const grid=ge("galleryGrid");
 const viewable=[];
 if(!photos.length){grid.innerHTML='<p class="gallery-empty">Carica le prime foto di questo album.</p>';return;}
 const links=await gallerySign(photos.map(p=>p.storage_path),live);
 if(!live())return;
 for(const p of photos){
 const data={signedUrl:links.get(p.storage_path)};
 if(!data.signedUrl)continue;
 const box=document.createElement("div");box.className="gallery-photo gallery-tile";
 const img=document.createElement("img");const raw=galleryIsRaw(p.name);if(raw){img.alt="Originale RAW";img.style.display="none";const label=document.createElement("div");label.className="gallery-raw-label";label.textContent="📷 RAW · "+p.name;box.append(label);}else{img.src=data.signedUrl;img.alt=p.name;img.loading="lazy";img.decoding="async";img.fetchPriority="low";}const photoIndex=viewable.push({url:data.signedUrl,name:p.name,raw,id:p.id,storagePath:p.storage_path})-1;
 img.onclick=()=>galleryShowViewer(viewable,photoIndex);img.tabIndex=0;img.setAttribute("role","button");img.setAttribute("aria-label","Apri "+(p.name||"foto"));img.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();galleryShowViewer(viewable,photoIndex);}};if(raw)box.querySelector(".gallery-raw-label").onclick=()=>galleryShowViewer(viewable,photoIndex);
 box.append(img);grid.append(box);
 }
 if(live()&&viewable.length)window.studioGallery(album,viewable,grid);
}
// Private previews live only in this tab. Keys are immutable object paths.
const galleryThumbs=new Map(),galleryLinks=new Map();
let galleryGeneration=0,galleryOwner=null,galleryStop=()=>{};
let galleryNested=true,galleryResize=null;
function galleryReset(){
 ge("albumOptions")?.close();
 galleryStop();galleryGeneration++;galleryThumbs.clear();galleryLinks.clear();
 galleryOwner=null;gallerySearchTerm="";galleryAlbum=null;galleryViewerItems=[];
 ge("galleryContent")?.replaceChildren();
}
supabaseClient.auth.onAuthStateChange(event=>{if(event==="SIGNED_OUT")galleryReset();});
function galleryRemember(map,key,value,max){
 map.delete(key);map.set(key,value);
 if(map.size>max)map.delete(map.keys().next().value);
}
async function galleryAlbums(){
 // Both aliases use the album FK. Limit only the cover candidates, never the count.
 if(galleryNested){
  const result=await supabaseClient.from("photo_albums")
   .select("id,title,created_at,covers:gallery_photos(storage_path,name),stats:gallery_photos(count)")
   .order("created_at",{ascending:false})
   .order("created_at",{referencedTable:"covers",ascending:false})
   .limit(8,{referencedTable:"covers"});
  if(!result.error)return result;
  if(/^PGRST|^42/.test(result.error.code||""))galleryNested=false;
 }
 return supabaseClient.from("photo_albums").select("id,title,created_at").order("created_at",{ascending:false});
}
async function gallerySign(paths,live){
 const bucket=supabaseClient.storage.from("job-documents"),urls=new Map();
 const missing=[...new Set(paths)].filter(path=>{
  const hit=galleryLinks.get(path);
  if(hit?.expires>Date.now()){urls.set(path,hit.url);return false;}
  return true;
 });
 const keep=(path,url)=>{
  if(!url||!live())return;
  urls.set(path,url);
  galleryRemember(galleryLinks,path,{url,expires:Date.now()+3000000},400);
 };
 for(let i=0;i<missing.length&&live();i+=60){
  const group=missing.slice(i,i+60);
  if(group.length>1){
   try{
    const {data,error}=await bucket.createSignedUrls(group,3600);
    if(!error&&data)for(const row of data)if(group.includes(row.path))keep(row.path,row.signedUrl);
   }catch{/* Older storage APIs may only accept a single path. */}
  }
  const rest=group.filter(path=>!urls.has(path));
  for(let j=0;j<rest.length&&live();j+=4){
   await Promise.all(rest.slice(j,j+4).map(async path=>{
    const {data}=await bucket.createSignedUrl(path,3600);
    keep(path,data?.signedUrl);
   }));
  }
 }
 return urls;
}
function galleryPaint(card,src){
 if(!card.isConnected||card.querySelector(".gallery-cover img"))return;
 const image=new Image();image.alt="";image.decoding="async";image.src=src;
 image.onerror=()=>image.remove();
 card.querySelector(".gallery-cover").append(image);
}
async function galleryPreview(url,signal){
 if(signal.aborted)return;
 const request=new AbortController(),cancel=()=>request.abort();
 signal.addEventListener("abort",cancel,{once:true});
 const timeout=setTimeout(cancel,12000);
 let blob;
 try{
  const res=await fetch(url,{signal:request.signal,credentials:"omit",cache:"no-store"});
  if(!res.ok)throw Error("HTTP "+res.status);
  blob=await res.blob();
 }finally{clearTimeout(timeout);signal.removeEventListener("abort",cancel);}
 const objectURL=URL.createObjectURL(blob);
 try{
  const img=new Image();img.src=objectURL;await img.decode();
  if(signal.aborted)return;
  const canvas=document.createElement("canvas");
  canvas.width=480;canvas.height=360;
  const scale=Math.max(480/img.naturalWidth,360/img.naturalHeight);
  const w=img.naturalWidth*scale,h=img.naturalHeight*scale;
  canvas.getContext("2d").drawImage(img,(480-w)/2,(360-h)/2,w,h);
  const thumb=canvas.toDataURL("image/jpeg",.8);
  canvas.width=canvas.height=1;
  return thumb;
 }finally{URL.revokeObjectURL(objectURL);}
}
function galleryWatchCovers(root,albums,live){
 function cover(a){
  const path=jobStore.get("cover-"+a.id).path;
  return path&&path.startsWith(currentUser?.id+"/gallery/")?{storage_path:path,name:"cover.jpg"}:a.covers?.find(p=>!galleryIsRaw(p.name));
 }
 const index=new Map(albums.map(a=>[String(a.id),a]));
 const controller=new AbortController(),pending=new Set();
 const signal=controller.signal;
 let timer,busy=false;
 const active=()=>live()&&!signal.aborted;
 const visible=card=>active()&&card.isConnected&&card.style.display!=="none";
 const setCount=(card,n)=>{if(n!=null)card.querySelector("[data-gallery-count]").textContent=n+" foto";};
 function cached(card,photo){
  const thumb=galleryThumbs.get(photo?.storage_path);
  if(!thumb)return false;
  galleryPaint(card,thumb);return true;
 }
 async function prepare(card){
  const album=index.get(card.dataset.album);
  let photos=album.covers;
  if(!Array.isArray(photos)){
   const result=await supabaseClient.from("gallery_photos").select("storage_path,name",{count:"exact"})
    .eq("album_id",album.id).order("created_at",{ascending:false}).limit(8);
   if(result.error||!visible(card))return;
   photos=album.covers=result.data||[];setCount(card,result.count);
  }
  const photo=cover(album);
  if(!photo||cached(card,photo)){observer?.unobserve(card);return;}
  const path=photo.storage_path;
  if(galleryResize!==false&&visible(card)){
   try{
    const {data,error}=await supabaseClient.storage.from("job-documents")
     .createSignedUrl(path,3600,{transform:{width:480,height:360,resize:"cover",quality:75}});
    if(error||!data?.signedUrl)throw Error("Anteprima non disponibile");
    if(!visible(card))return;
    if(data.signedUrl.includes("/render/image/")){
     const thumb=await galleryPreview(data.signedUrl,signal);
     if(!active()||!thumb)return;
     galleryResize=true;galleryRemember(galleryThumbs,path,thumb,100);galleryPaint(card,thumb);return;
    }
    galleryRemember(galleryLinks,path,{url:data.signedUrl,expires:Date.now()+3000000},400);
    galleryResize=false;
   }catch{if(active()&&galleryResize===null)galleryResize=false;}
  }
  if(visible(card))return {card,path};
 }
 async function drain(){
  if(!active()||busy||!pending.size)return;
  busy=true;
  const distance=card=>{const r=card.getBoundingClientRect();return Math.max(0,-r.bottom,r.top-innerHeight);};
  const cards=[...pending].sort((a,b)=>distance(a)-distance(b)).slice(0,4);
  cards.forEach(c=>pending.delete(c));
  try{
   const tasks=await Promise.all(cards.filter(visible).map(card=>prepare(card).catch(()=>null)));
   const fallback=tasks.filter(t=>t&&visible(t.card));
   if(!fallback.length)return;
   const urls=await gallerySign(fallback.map(t=>t.path),active);
   await Promise.all(fallback.map(async({card,path})=>{
    if(!visible(card)||!urls.has(path))return;
    const url=urls.get(path);
    try{
     const thumb=await galleryPreview(url,signal);
     if(!active()||!thumb)return;
     galleryRemember(galleryThumbs,path,thumb,100);galleryPaint(card,thumb);
    }catch{if(visible(card)){galleryLinks.delete(path);galleryPaint(card,url);}}
   }));
  }finally{
   for(const card of cards)if(card.querySelector(".gallery-cover img")){observer?.unobserve(card);pending.delete(card);}
   busy=false;if(active()&&pending.size)schedule();
  }
 }
 function schedule(){clearTimeout(timer);timer=setTimeout(()=>drain().catch(()=>{}),0);}
 const observer=typeof IntersectionObserver==="function"?new IntersectionObserver(entries=>{
  for(const entry of entries){
   if(entry.isIntersecting&&!entry.target.querySelector(".gallery-cover img"))pending.add(entry.target);else pending.delete(entry.target);
  }
  schedule();
 },{rootMargin:"160px 0px"}):null;
 const page=ge("gallery");
 const leave=new MutationObserver(()=>{if(page.classList.contains("hidden"))galleryStop();});
 leave.observe(page,{attributes:true,attributeFilter:["class"]});
 galleryStop=()=>{leave.disconnect();controller.abort();observer?.disconnect();pending.clear();clearTimeout(timer);};
 const cards=[...root.querySelectorAll("[data-album]")];
 for(const card of cards){
  const album=index.get(card.dataset.album);
  const photo=cover(album);
  setCount(card,album.stats?.[0]?.count);
  galleryBindAlbum(card,album);
  if(cached(card,photo)||Array.isArray(album.covers)&&!photo)continue;
  if(observer)observer.observe(card);else pending.add(card);
 }
 const input=ge("gallerySearch"),empty=root.querySelector(".gallery-empty");
 function filter(){
  gallerySearchTerm=input.value;
  const term=gallerySearchTerm.trim().toLocaleLowerCase("it");
  let found=0;
  for(const card of cards){
   const album=index.get(card.dataset.album);
   const match=!term||[album.title,galleryAlbumDisplayTitle(album.title),new Date(album.created_at).toLocaleDateString("it-IT")].join(" ").toLocaleLowerCase("it").includes(term);
   if(match){card.parentElement.style.removeProperty("display");card.style.removeProperty("display");found++;}
   else {card.parentElement.style.display="none";card.style.setProperty("display","none","important");}
  }
  if(!observer){for(const card of cards)if(visible(card)&&!card.querySelector(".gallery-cover img"))pending.add(card);schedule();}
  empty.style.setProperty("display",found?"none":"block","important");
 }
 input.oninput=filter;filter();
 if(!observer)schedule();
}


function galleryBindAlbum(card,album){
 let timer,origin,suppress=false;
 const cancel=()=>{clearTimeout(timer);origin=null;};
 const menu=()=>{
  cancel();suppress=true;
  if(card.isConnected&&!ge("albumOptions"))galleryOptions(album);
 };
 card.setAttribute("aria-haspopup","dialog");
 card.addEventListener("pointerdown",e=>{
  cancel();suppress=false;
  if(!e.isPrimary||e.button!==0)return;
  origin={x:e.clientX,y:e.clientY};
  timer=setTimeout(menu,520);
 });
 card.addEventListener("pointermove",e=>{
  if(origin&&Math.hypot(e.clientX-origin.x,e.clientY-origin.y)>10){cancel();suppress=true;}
 });
 for(const type of ["pointerup","pointercancel","pointerleave"])card.addEventListener(type,cancel);
 card.oncontextmenu=e=>{e.preventDefault();menu();};
 card.onkeydown=e=>{
  if(e.key==="ContextMenu"||(e.shiftKey&&e.key==="F10")){e.preventDefault();menu();}
 };
 card.onclick=e=>{
  cancel();
  if(suppress&&e.detail){suppress=false;return;}
  galleryAlbum=album.id;galleryRender();
 };
 card.nextElementSibling.onclick=menu;
}
async function galleryAllPhotos(album){
 const rows=[];
 for(;;){
  const res=await supabaseClient.from("gallery_photos").select("id,storage_path,name",{count:"exact"})
   .eq("album_id",album.id).order("id").range(rows.length,rows.length+249);
  if(res.error)throw res.error;
  rows.push(...res.data);
  if(res.count!=null&&rows.length===res.count)return rows;
  if(!res.data.length||res.count==null||rows.length>res.count)throw Error("Elenco foto incompleto. Riapri l’album e riprova.");
 }
}
async function galleryArchive(album,photos,live,progress){
 if(!window.fflate)throw Error("Libreria ZIP non caricata. Riapri l’app e riprova.");
 const parts=[];
 const zip=new fflate.Zip((error,chunk)=>{if(error)throw error;parts.push(chunk);});
 const safeName=name=>String(name||"foto").replace(/[\\/:*?"<>|\x00-\x1f]/g,"_").slice(0,200);
 for(let i=0;i<photos.length;i+=40){
  const batch=photos.slice(i,i+40);
  const links=await gallerySign(batch.map(x=>x.storage_path),live);
  for(const [j,photo] of batch.entries()){
   if(!live())return;
   progress("Preparazione ZIP · "+(i+j+1)+" di "+photos.length);
   const url=links.get(photo.storage_path);
   if(!url)throw Error("Accesso a una foto non disponibile. Riprova.");
   const response=await fetch(url,{credentials:"omit",cache:"no-store"});
   if(!response.ok)throw Error("Download interrotto. Nessun archivio parziale salvato.");
   const entry=new fflate.ZipPassThrough(String(i+j+1).padStart(3,"0")+"-"+safeName(photo.name));
   zip.add(entry);
   entry.push(new Uint8Array(await response.arrayBuffer()),true);
  }
 }
 if(!live())return;
 zip.end();
 const link=document.createElement("a");
 link.href=URL.createObjectURL(new Blob(parts,{type:"application/zip"}));
 link.download=safeName(galleryAlbumDisplayTitle(album.title))+".zip";
 document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),60000);
}
async function galleryRemoveAlbum(album,photos,owner){
 // Only the confirmed snapshot may be removed; keep other jobs and documents untouched.
 const check=await galleryAllPhotos(album);
 if(check.length!==photos.length||check.some((x,i)=>x.id!==photos[i].id||x.storage_path!==photos[i].storage_path))
  throw Error("Le foto sono cambiate. Verifica l’album e riprova.");
 const target=await supabaseClient.from("photo_albums").select("id,title,user_id").eq("id",album.id).single();
 if(!owner||currentUser?.id!==owner||target.data?.user_id!==owner||target.data.title!==album.title)
  throw Error("Album modificato o non accessibile. Aggiorna la galleria.");
 const prefix=owner+"/gallery/";
 if(photos.some(x=>!x.storage_path?.startsWith(prefix)||x.storage_path.split("/").some(part=>part===".."||part===".")))
  throw Error("Percorso di una foto non riconosciuto. Eliminazione annullata.");
 let cleanupFailed=false;
 for(let i=0;i<photos.length;i+=50){
  const batch=photos.slice(i,i+50);
  const removed=await supabaseClient.from("gallery_photos").delete().eq("album_id",album.id)
   .in("id",batch.map(p=>p.id)).select("id,storage_path");
  if(removed.error)throw removed.error;
  const paths=removed.data.filter(x=>batch.some(y=>y.id===x.id&&y.storage_path===x.storage_path)).map(x=>x.storage_path);
  for(const path of paths){galleryThumbs.delete(path);galleryLinks.delete(path);}
  if(paths.length){
   try{
    const result=await supabaseClient.storage.from("job-documents").remove(paths);
    if(result.error||result.data?.length!==paths.length)cleanupFailed=true;
   }catch{cleanupFailed=true;}
  }
  if(paths.length!==batch.length)throw Error("Eliminazione incompleta. Ricontrolla le foto rimaste.");
 }
 if((await galleryAllPhotos(album)).length)throw Error("Sono state aggiunte altre foto. Album conservato.");
 const deleted=await supabaseClient.from("photo_albums").delete().eq("id",album.id).eq("user_id",owner).eq("title",album.title).select("id").single();
 if(deleted.error||!deleted.data)throw Error("Impossibile rimuovere l’album. Aggiorna la galleria e riprova.");
 galleryAlbum=null;galleryViewerItems=[];
 await galleryRender();
 if(cleanupFailed)alert("Album rimosso dalla galleria. Non è stato possibile confermare la cancellazione di tutti i file nello spazio cloud.");
 else toast("Album eliminato");
}
function galleryOptions(album){
 const d=document.createElement("dialog"),owner=currentUser?.id;
 d.id="albumOptions";d.setAttribute("aria-labelledby","albumMenuTitle");
 const title=galleryAlbumDisplayTitle(album.title);
 d.innerHTML=`<h2 id="albumMenuTitle">${escapeHTML(title)}</h2>
 <p id="albumMessage" role="status">${escapeHTML(formatDate(album.created_at.slice(0,10)))}</p>
 <div id="albumChoices">
 <button data-act="rename">Rinomina album</button>
 <button data-act="link">${galleryLinkedWork(album)?"Cambia lavoro associato":"Associa a un lavoro"}</button>
 <button data-act="zip">Scarica tutte le foto (.zip)</button>
 <button data-act="delete">Elimina album</button></div>
 <button data-act="cancel" autofocus>Annulla</button>`;
 document.body.append(d);
 let busy=false,deleting=false;
 const live=()=>d.open&&owner===currentUser?.id;
 const progress=t=>{d.querySelector("#albumMessage").textContent=t;};
 d.onclose=()=>d.remove();
 d.oncancel=e=>{if(deleting)e.preventDefault();};
 d.onclick=async e=>{
  const action=e.target.closest("button")?.dataset.act;
  if(!live()||!action||deleting)return;
  if(action==="cancel"){d.close();return;}
  if(busy)return;
  if(action==="rename"){d.close();return galleryRenameAlbum(album);}
  if(action==="link"){d.close();return galleryAssociateWork(album);}
  busy=true;
  const choices=d.querySelector("#albumChoices");
  choices.inert=true;
  try{
   progress("Controllo delle foto…");
   const photos=await galleryAllPhotos(album);
   if(!live())return;
   if(action==="zip"){
    if(!photos.length){progress("Questo album è vuoto.");return;}
    await galleryArchive(album,photos,live,progress);
    if(live())progress("Archivio pronto. Download avviato.");
   }else if(action==="delete"){
    const detail=photos.length?" e tutte le "+photos.length+" foto":" vuoto";
    if(!confirm("Eliminare l’album «"+title+"»"+detail+"? Cliente, lavoro, documenti e pagamenti resteranno invariati.")){d.close();return;}
    if(!confirm("Confermi la cancellazione definitiva di «"+title+"»? Non potrai annullarla.")){d.close();return;}
    if(!live())return;
    deleting=true;d.querySelector('[data-act="cancel"]').disabled=true;
    progress("Eliminazione in corso…");
    await galleryRemoveAlbum(album,photos,owner);
    d.close();
   }
  }catch(error){progress(error.message||"Operazione non riuscita. Riprova.");}
  finally{busy=deleting=false;choices.inert=false;d.querySelector('[data-act="cancel"]').disabled=false;}
 };
 d.showModal();
}


function galleryAlbumDisplayTitle(title){return String(title||"").replace(/\s*·\s*#L-[0-9a-f]{8}$/i,"");}
function galleryAlbumWorkSuffix(title){return String(title||"").match(/(\s*·\s*#L-[0-9a-f]{8})$/i)?.[1]||"";}
function galleryLinkedWork(album){const marker=String(album?.title||"").match(/#L-([0-9a-f]{8})$/i)?.[1];return marker?appointments.find(a=>String(a.id).slice(0,8).toLowerCase()===marker.toLowerCase()):null;}
async function galleryRenameAlbum(album){
 const previous=galleryAlbumDisplayTitle(album.title);
 const answer=prompt("Nuovo nome dell’album",previous);
 if(answer===null)return;
 const name=answer.trim();
 if(!name){toast("Inserisci un nome per l’album");return;}
 if(name.length>140){toast("Nome troppo lungo: massimo 140 caratteri");return;}
 const suffix=galleryAlbumWorkSuffix(album.title);
 const updatedTitle=name+suffix;
 if(updatedTitle===album.title)return;
 const {data,error}=await supabaseClient.from("photo_albums").update({title:updatedTitle}).eq("id",album.id).select("id").single();
 if(error||!data){toast("Impossibile rinominare l’album: "+(error?.message||"permesso negato"));return;}
 await galleryRender();toast("Nome dell’album aggiornato");
}
async function galleryAssociateWork(album){
 const jobs=(Array.isArray(appointments)?appointments:[]).filter(a=>a.id&&a.status!=="annullato").sort((a,b)=>String(b.date||"").localeCompare(String(a.date||"")));
 if(!jobs.length){toast("Nessun lavoro disponibile");return;}
 document.getElementById("galleryWorkModal")?.remove();
 const overlay=document.createElement("div");overlay.id="galleryWorkModal";overlay.style.cssText="position:fixed;inset:0;z-index:100200;background:#000c;display:grid;place-items:center;padding:16px";
 const panel=document.createElement("section");panel.style.cssText="width:min(100%,520px);max-height:85vh;display:flex;flex-direction:column;gap:12px;background:#182335;color:white;border:1px solid #455a74;border-radius:18px;padding:18px";
 const title=document.createElement("h3");title.textContent="Associa a un lavoro";title.style.margin="0";
 const input=document.createElement("input");input.type="search";input.placeholder="Cerca cliente, lavoro o data";input.style.cssText="padding:12px;background:#0e1725;color:white;border:1px solid #455a74;border-radius:10px";
 const list=document.createElement("div");list.style.cssText="overflow-y:auto;display:grid;gap:8px";
 const cancel=document.createElement("button");cancel.type="button";cancel.className="secondary";cancel.textContent="Annulla";cancel.onclick=()=>overlay.remove();
 panel.append(title,input,list,cancel);overlay.append(panel);document.body.append(overlay);
 overlay.onclick=e=>{if(e.target===overlay)overlay.remove()};overlay.onkeydown=e=>{if(e.key==="Escape")overlay.remove()};
 const draw=()=>{
  list.replaceChildren();const q=input.value.toLocaleLowerCase("it").trim();
  const filtered=jobs.filter(a=>[findClient(a.client_id)?.name,a.title,a.description,a.notes,a.date,a.status].join(" ").toLocaleLowerCase("it").includes(q));
  if(!filtered.length){list.textContent="Nessun lavoro trovato";return;}
  for(const job of filtered){
   const b=document.createElement("button");b.type="button";b.style.cssText="padding:12px;text-align:left;border:1px solid #364c68;border-radius:12px;background:#243249;color:white;display:grid;gap:4px";
   const primary=document.createElement("strong");primary.textContent=findClient(job.client_id)?.name||"Cliente";
   const secondary=document.createElement("small");secondary.textContent=[job.date||"Senza data",job.status==="completato"?"Completato":"Da completare",job.title||job.description||job.notes||""].filter(Boolean).join(" · ");
   b.append(primary,secondary);
   b.onclick=async()=>{
    b.disabled=true;
    try{
     const title=galleryAlbumDisplayTitle(album.title)+" · #L-"+String(job.id).slice(0,8);
     const saved=await supabaseClient.from("photo_albums").update({title}).eq("id",album.id).select("id").single();
     if(saved.error||!saved.data)throw saved.error||Error("Salvataggio non consentito");
     const photos=await supabaseClient.from("gallery_photos").update({appointment_id:job.id}).eq("album_id",album.id);
     if(photos.error){await supabaseClient.from("photo_albums").update({title:album.title}).eq("id",album.id);throw photos.error;}
     overlay.remove();await galleryRender();toast("Album associato al lavoro");
    }catch(err){toast("Errore associazione: "+(err.message||err));b.disabled=false;}
   };list.append(b);
  }
 };input.oninput=draw;draw();input.focus();
}
function galleryJobAlbumTitle(appointment){
 const client=findClient(appointment.client_id);
 const when=appointment.date?new Date(appointment.date+"T12:00:00").toLocaleDateString("it-IT"):"Senza data";
 return (client?.name||"Cliente")+" · "+when+" · #L-"+String(appointment.id).slice(0,8);
}
async function galleryEnsureJobAlbum(appointment,create=true){
 if(!currentUser||!appointment?.client_id)throw Error("Cliente e accesso richiesti");
 const title=galleryJobAlbumTitle(appointment);
 let q=await supabaseClient.from("photo_albums").select("id").ilike("title","%#L-"+String(appointment.id).slice(0,8)).limit(1);
 if(q.error)throw q.error;
 if(q.data?.length)return q.data[0].id;
 if(!create)return null;
 // Nessun client_id sull'album dedicato: mantiene intatti gli album unici per cliente già esistenti.
 q=await supabaseClient.from("photo_albums").insert({title,user_id:currentUser.id}).select("id").single();
 if(q.error)throw q.error;
 return q.data.id;
}
async function gallerySaveCompletedJobPhotos(appointment,files){
 const selected=Array.from(files||[]);
 if(!selected.length)return null;
 const albumId=await galleryEnsureJobAlbum(appointment);
 if(selected.length){const result=await galleryUpload(selected,albumId,appointment.id);if(result.errors.length)throw Error(result.errors.join(" | "));}
 return albumId;
}
async function galleryOpenJobAlbum(appointmentId){
 const appointment=appointments.find(a=>String(a.id)===String(appointmentId));
 if(!appointment){toast("Lavoro non trovato");return}
 try{
  const existing=await galleryEnsureJobAlbum(appointment,false);
  if(!existing){
   if(confirm("Non ci sono album per questo lavoro. Vuoi scegliere le prime foto?"))galleryForJob(appointmentId);
   return;
  }
  closeModal();galleryAlbum=existing;showPage("gallery");ge("galleryPanel").classList.remove("hidden");await galleryRender();}
 catch(error){toast("Impossibile aprire l’album: "+error.message)}
}
function galleryIsRaw(name){
 return /\.(dng|raw|cr2|nef|arw)$/i.test(name||"");
}
function galleryGestures(viewer){
 const stage=viewer.querySelector(".gallery-viewer-stage"),img=stage.querySelector("img");
 img.draggable=false;
 const reset=document.createElement("button");
 reset.type="button";reset.className="gallery-zoom-reset";reset.hidden=true;
 reset.setAttribute("aria-label","Ripristina dimensioni della foto");
 viewer.append(reset);
 const pointers=new Map();
 let scale=1,x=0,y=0,start=null,pinch=null,lastTap=null,box=null;
 const clamp=(n,max)=>Math.max(-max,Math.min(max,n));
 const ready=()=>img.style.display!=="none"&&img.complete&&img.naturalWidth>0;
 function render(z,tx,ty){
  scale=Math.max(1,Math.min(6,z));
  const fit=Math.min(box.width/(img.naturalWidth||1),box.height/(img.naturalHeight||1));
  x=clamp(tx,Math.max(0,(img.naturalWidth*fit*scale-box.width)/2));
  y=clamp(ty,Math.max(0,(img.naturalHeight*fit*scale-box.height)/2));
  img.style.transform=scale===1?"none":`translate3d(${x}px,${y}px,0) scale(${scale})`;
  reset.hidden=scale===1;
  if(!reset.hidden)reset.textContent=scale.toLocaleString("it-IT",{maximumFractionDigits:1})+"× · Ripristina";
 }
 function clear(){
  pointers.clear();start=pinch=lastTap=null;scale=1;x=y=0;
  img.style.transform="none";reset.hidden=true;
 }
 reset.onclick=clear;
 function point(e){return {x:e.clientX-box.left-box.width/2,y:e.clientY-box.top-box.height/2};}
 function pair(){
  const [a,b]=pointers.values();
  return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
 }
 function down(e){
  if(e.button!==0||pointers.size>=2)return;
  galleryHideMenu();
  if(!pointers.size)box=stage.getBoundingClientRect();
  const p=point(e);pointers.set(e.pointerId,p);
  stage.setPointerCapture(e.pointerId);
  if(pointers.size===1){
   start={...p,tx:x,ty:y,time:e.timeStamp,moved:false,swipe:scale===1};
  }else{
   start=lastTap=null;
   pinch={...pair(),tx:x,ty:y,z:scale};
  }
 }
 function move(e){
  if(!pointers.has(e.pointerId))return;
  const p=point(e);pointers.set(e.pointerId,p);
  if(pinch&&ready()){
   const mid=pair(),z=Math.max(1,Math.min(6,pinch.z*mid.d/pinch.d));
   // Keep the original point on the photo under the moving midpoint.
   render(z,mid.x-(pinch.x-pinch.tx)*z/pinch.z,mid.y-(pinch.y-pinch.ty)*z/pinch.z);
  }else if(start){
   const dx=p.x-start.x,dy=p.y-start.y;
   if(Math.hypot(dx,dy)>9)start.moved=true;
   if(scale>1)render(scale,start.tx+dx,start.ty+dy);
  }
 }
 function end(e){
  if(!pointers.delete(e.pointerId))return;
  if(pointers.size){
   // The finger left after a pinch may pan, but must never trigger a swipe.
   pinch=null;
   start={...pointers.values().next().value,tx:x,ty:y,moved:true,swipe:false};
   return;
  }
  const first=start;start=pinch=null;
  if(!first||e.type!=="pointerup"){lastTap=null;return;}
  const p=point(e),dx=p.x-first.x,dy=p.y-first.y;
  if(first.swipe&&Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)*1.3){
   lastTap=null;galleryMoveViewer(dx<0?1:-1);return;
  }
  if(first.moved||Math.hypot(dx,dy)>10||e.timeStamp-first.time>300||!ready()){
   lastTap=null;if(scale<1.04)clear();return;
  }
  if(lastTap&&e.timeStamp-lastTap.time<330&&Math.hypot(p.x-lastTap.x,p.y-lastTap.y)<32){
   lastTap=null;
   if(scale>1)clear();else render(2.5,-1.5*p.x,-1.5*p.y);
  }else lastTap={...p,time:e.timeStamp};
 }
 stage.addEventListener("pointerdown",down);
 stage.addEventListener("pointermove",move);
 for(const type of ["pointerup","pointercancel","lostpointercapture"])stage.addEventListener(type,end);
 for(const type of ["gesturestart","gesturechange","gestureend"])stage.addEventListener(type,e=>e.preventDefault(),{passive:false});
 new ResizeObserver(()=>{
  if(!box||!viewer.offsetWidth)return;
  const r=stage.getBoundingClientRect();
  if(r.width!==box.width||r.height!==box.height)clear();
 }).observe(stage);
 return clear;
}


function galleryShowViewer(items,index){
 galleryViewerItems=items.slice();galleryViewerIndex=index;
 let viewer=ge("galleryViewer");
 if(!viewer){
  viewer=document.createElement("div");viewer.id="galleryViewer";viewer.className="gallery-viewer";
  viewer.innerHTML='<button type="button" class="gallery-viewer-close" aria-label="Chiudi">✕</button><div class="gallery-viewer-count"></div><button type="button" class="gallery-viewer-menu-button" aria-label="Opzioni foto" aria-expanded="false" title="Opzioni foto">⋮</button><div class="gallery-viewer-menu" hidden><button type="button" class="gallery-menu-download">Scarica originale</button><button type="button" class="gallery-menu-delete">Elimina foto</button></div><div class="gallery-viewer-stage"><img alt="Foto ingrandita"></div><button type="button" class="gallery-viewer-prev" aria-label="Foto precedente">‹</button><button type="button" class="gallery-viewer-next" aria-label="Foto successiva">›</button>';
  document.body.appendChild(viewer);
  viewer.querySelector(".gallery-viewer-close").onclick=galleryCloseViewer;
  viewer.querySelector(".gallery-viewer-menu-button").onclick=()=>{const menu=viewer.querySelector(".gallery-viewer-menu");menu.hidden=!menu.hidden;viewer.querySelector(".gallery-viewer-menu-button").setAttribute("aria-expanded",String(!menu.hidden));};
  viewer.querySelector(".gallery-menu-download").onclick=()=>{galleryHideMenu();galleryDownloadCurrent();};
  viewer.querySelector(".gallery-menu-delete").onclick=()=>{galleryHideMenu();galleryDeleteCurrent();};
  viewer.querySelector(".gallery-viewer-prev").onclick=()=>galleryMoveViewer(-1);
  viewer.querySelector(".gallery-viewer-next").onclick=()=>galleryMoveViewer(1);
  viewer.resetZoom=galleryGestures(viewer);
 }
 galleryHideMenu();viewer.style.display="flex";document.body.style.overflow="hidden";
 galleryUpdateViewer();
}
function galleryUpdateViewer(){
 const viewer=ge("galleryViewer");if(!viewer||!galleryViewerItems.length)return;
 viewer.resetZoom();
 const item=galleryViewerItems[galleryViewerIndex],img=viewer.querySelector("img");
 img.style.display=item.raw?"none":"block";if(!item.raw)img.src=item.url;img.alt=item.name||"Foto";let rawNote=viewer.querySelector(".gallery-raw-note");if(!rawNote){rawNote=document.createElement("div");rawNote.className="gallery-raw-note";viewer.querySelector(".gallery-viewer-stage").append(rawNote);}rawNote.style.display=item.raw?"block":"none";rawNote.textContent=item.raw?"Foto RAW. Apri il menu ⋮ per scaricare il file.":"";
 viewer.querySelector(".gallery-viewer-count").textContent=(galleryViewerIndex+1)+" / "+galleryViewerItems.length;
 viewer.querySelector(".gallery-viewer-prev").disabled=galleryViewerIndex===0;
 viewer.querySelector(".gallery-viewer-next").disabled=galleryViewerIndex===galleryViewerItems.length-1;
}
async function galleryDownloadCurrent(){
 const item=galleryViewerItems[galleryViewerIndex];if(!item)return;
 const btn=ge("galleryViewer")?.querySelector(".gallery-menu-download");
 if(btn)btn.disabled=true;
 try{
  const response=await fetch(item.url);if(!response.ok)throw Error("Download non riuscito");
  const blob=await response.blob();const url=URL.createObjectURL(blob);
  const a=document.createElement("a");a.href=url;a.download=item.name||"foto.jpg";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
 }catch(e){const a=document.createElement("a");a.href=item.url;a.download=item.name||"foto";a.target="_blank";a.rel="noopener";document.body.append(a);a.click();a.remove();}
 finally{if(btn)btn.disabled=false;}
}
function galleryMoveViewer(delta){
 const next=galleryViewerIndex+delta;
 if(next<0||next>=galleryViewerItems.length)return;
 galleryViewerIndex=next;galleryHideMenu();galleryUpdateViewer();
}
function galleryHideMenu(){const v=ge("galleryViewer");if(!v)return;const menu=v.querySelector(".gallery-viewer-menu");if(menu)menu.hidden=true;v.querySelector(".gallery-viewer-menu-button")?.setAttribute("aria-expanded","false");}
async function galleryDeleteCurrent(){
 const item=galleryViewerItems[galleryViewerIndex];if(!item?.id)return;
 if(!confirm("Vuoi eliminare definitivamente questa fotografia? Questa operazione non può essere annullata."))return;
 const result=await supabaseClient.from("gallery_photos").delete().eq("id",item.id);
 if(result.error){toast("Eliminazione non riuscita: "+result.error.message);return;}
 if(jobStore.get("cover-"+galleryAlbum).path===item.storagePath)jobStore.write("cover-"+galleryAlbum,{path:null});
 galleryThumbs.delete(item.storagePath);galleryLinks.delete(item.storagePath);
 const storage=await supabaseClient.storage.from("job-documents").remove([item.storagePath]);
 if(storage.error)toast("Foto rimossa dall’album, ma eliminazione del file non riuscita: "+storage.error.message);
 galleryCloseViewer();await galleryRender();toast("Foto eliminata");
}
function galleryCloseViewer(){
 galleryHideMenu();
 const viewer=ge("galleryViewer");if(viewer){viewer.resetZoom();viewer.style.display="none";}
 document.body.style.overflow="";
}

async function galleryCreate(){
 const title=prompt("Nome del nuovo album");if(!title?.trim())return;
 const {data,error}=await supabaseClient.from("photo_albums").insert({title:title.trim(),user_id:currentUser.id}).select().single();
 if(error){toast(error.message);return;}galleryAlbum=data.id;galleryRender();
}
async function galleryClientAlbum(clientId){
 const name=clientName(clientId);
 let q=await supabaseClient.from("photo_albums").select("id").eq("client_id",clientId).maybeSingle();
 if(q.error)throw q.error;
 if(q.data)return q.data.id;
 q=await supabaseClient.from("photo_albums").insert({title:name,client_id:clientId,user_id:currentUser.id}).select("id").single();
 if(q.error){const retry=await supabaseClient.from("photo_albums").select("id").eq("client_id",clientId).single();if(retry.error)throw q.error;return retry.data.id;}
 return q.data.id;
}
async function galleryOptimize(file){
 const raw=/\.(dng|raw|cr2|nef|arw)$/i.test(file.name);
 if(raw)throw Error("RAW/DNG: conversione non disponibile su questo dispositivo. Il file originale non è stato caricato.");
 if(file.type==="image/png"||file.type==="image/jpeg"||file.type==="image/webp")return file;
 if(!/^image\/(jpeg|webp|heic|heif)$/i.test(file.type))throw Error("Formato immagine non supportato");
 let bitmap;
 try{
  bitmap=await createImageBitmap(file,{imageOrientation:"from-image"});
  const canvas=document.createElement("canvas");
  canvas.width=bitmap.width;canvas.height=bitmap.height;
  const ctx=canvas.getContext("2d");
  if(!ctx)throw Error("Impossibile preparare la foto");
  ctx.drawImage(bitmap,0,0);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",0.98));
  if(!blob)throw Error("Conversione JPEG non riuscita");
  return new File([blob],file.name.replace(/\.[^.]+$/,"")+".jpg",{type:"image/jpeg",lastModified:file.lastModified});
 }catch(e){throw Error("Conversione non riuscita: "+e.message);}
 finally{bitmap?.close?.();}
}
async function galleryUpload(files,albumId,appointmentId,onProgress){
 if(!currentUser)throw Error("Accesso richiesto");
 let done=0;const errors=[],uploaded=[];const allFiles=Array.from(files||[]);let processed=0;
 const queue=allFiles.slice();
 const uploadOne=async(file)=>{
  if(!file.type.startsWith("image/")&&!/\.(dng|raw|cr2|nef|arw)$/i.test(file.name)){errors.push(file.name+": formato non riconosciuto");processed++;onProgress?.(processed,allFiles.length,file.name);return;}
  try{
   const prepared=await galleryOptimize(file);
   const ext=(prepared.name.split(".").pop()||"jpg").toLowerCase().replace(/[^a-z0-9]/g,"")||"jpg";
   const path=currentUser.id+"/gallery/"+albumId+"/"+crypto.randomUUID()+"."+ext;
   const up=await supabaseClient.storage.from("job-documents").upload(path,prepared,{contentType:prepared.type||"application/octet-stream",upsert:false,cacheControl:"3600"});
   if(up.error)throw Error("Storage: "+up.error.message);
   const ins=await supabaseClient.from("gallery_photos").insert({user_id:currentUser.id,album_id:albumId,appointment_id:appointmentId,name:prepared.name,storage_path:path});
   if(ins.error){await supabaseClient.storage.from("job-documents").remove([path]);throw Error("Database: "+ins.error.message);}
   uploaded.push({path,file});done++;
  }catch(error){errors.push(file.name+": "+(error.message||String(error))+" (verifica limite file del bucket Supabase)");}finally{processed++;onProgress?.(processed,allFiles.length,file.name);}
 };
 await Promise.all(Array.from({length:Math.min(2,queue.length)},async()=>{while(queue.length){await uploadOne(queue.shift());}}));
 if(errors.length)toast("Foto non caricate: "+errors.join(" | "));
 else if(done)toast(done+" foto caricate");
 return {done,errors,uploaded};
}

function galleryForJob(appointmentId){
 const a=appointments.find(x=>String(x.id)===String(appointmentId));
 if(!a?.client_id){toast("Seleziona un cliente per il lavoro");return;}
 const input=document.createElement("input");input.type="file";input.accept="image/*";input.multiple=true;
 input.onchange=async()=>{if(!input.files?.length)return;try{const id=await galleryEnsureJobAlbum(a);await galleryUpload(input.files,id,appointmentId);}catch(e){toast(e.message);}};
 input.click();
}

/* Galleria fotografica: griglia e visualizzatore in stile iPhone */
(function galleryInstallStyle(){
 if(document.getElementById("igeaGalleryModernStyle"))return;
 const style=document.createElement("style");style.id="igeaGalleryModernStyle";
 style.textContent=`#galleryContent .gallery-grid{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:5px!important;margin-top:16px}#galleryContent .gallery-tile{position:relative!important;min-width:0!important;aspect-ratio:1/1!important;overflow:hidden!important;border:0!important;border-radius:7px!important;background:#182233!important;padding:0!important;display:block!important}#galleryContent .gallery-tile>img{display:block;width:100%!important;height:100%!important;object-fit:cover!important;cursor:pointer;border:0!important;border-radius:0!important}#galleryContent .gallery-tile-delete{position:absolute!important;top:6px;right:6px;width:25px!important;height:25px!important;min-width:0!important;min-height:0!important;padding:0!important;border-radius:50%!important;background:rgba(12,18,29,.72)!important;color:white!important;border:1px solid rgba(255,255,255,.35)!important;backdrop-filter:blur(8px);font-size:15px!important;line-height:1!important;opacity:.85}#galleryContent .gallery-tile-delete:active{background:#a52a3d!important}#galleryViewer.gallery-viewer{position:fixed!important;inset:0!important;z-index:99999!important;background:rgba(5,9,17,.98)!important;align-items:center!important;justify-content:center!important;padding:0!important}#galleryViewer .gallery-viewer-stage{position:absolute!important;inset:75px 0 85px!important;display:flex!important;align-items:center!important;justify-content:center!important;overflow:hidden!important}#galleryViewer .gallery-viewer-stage img{width:100%!important;height:100%!important;object-fit:contain!important;max-width:100%!important;max-height:100%!important}#galleryViewer .gallery-viewer-close,#galleryViewer .gallery-viewer-download{position:absolute!important;top:calc(16px + env(safe-area-inset-top));width:43px!important;height:43px!important;min-width:0!important;min-height:0!important;border-radius:50%!important;background:rgba(45,56,74,.78)!important;color:#fff!important;border:1px solid #ffffff2a!important;font-size:24px!important;display:grid!important;place-items:center!important;z-index:3!important;padding:0!important}#galleryViewer .gallery-viewer-close{left:17px!important}#galleryViewer .gallery-viewer-download{right:17px!important}#galleryViewer .gallery-viewer-count{position:absolute!important;top:calc(28px + env(safe-area-inset-top));left:75px!important;right:75px!important;text-align:center!important;color:#e8edf6!important;font-size:13px!important;letter-spacing:.8px!important;z-index:2!important}#galleryViewer .gallery-viewer-prev,#galleryViewer .gallery-viewer-next{position:absolute!important;top:50%!important;transform:translateY(-50%)!important;width:38px!important;height:48px!important;min-width:0!important;padding:0!important;border-radius:12px!important;background:#15203388!important;color:white!important;font-size:32px!important;z-index:3!important}#galleryViewer .gallery-viewer-prev{left:8px!important}#galleryViewer .gallery-viewer-next{right:8px!important}#galleryViewer .gallery-viewer-prev:disabled,#galleryViewer .gallery-viewer-next:disabled{opacity:.15!important}@media(max-width:650px){#galleryViewer .gallery-viewer-prev,#galleryViewer .gallery-viewer-next{display:none!important}#galleryContent .gallery-grid{gap:3px!important}#galleryContent .gallery-tile{border-radius:4px!important}}`;
 style.textContent += "\n/* IGEA PRO | Galleria fotografica premium */\n#galleryPanel{color:#f8fafc!important}\n#galleryPanel h2{font-weight:750!important;letter-spacing:-.6px!important}\n#galleryContent .gallery-album-list{display:grid;gap:10px;margin-top:20px}\n#galleryContent .gallery-album{display:flex!important;align-items:center;gap:15px;text-align:left;background:linear-gradient(135deg,#151e2b,#0d121c)!important;border:1px solid #29374a!important;border-radius:19px!important;padding:18px!important;box-shadow:0 8px 24px #0003;color:#f8fafc!important}\n#galleryContent .gallery-album-symbol{display:grid;place-items:center;width:48px;height:48px;border-radius:14px;background:#123a64;color:#72bbff;font-size:29px}\n#galleryContent .gallery-album-name{flex:1;font-size:16px;font-weight:700;overflow:hidden;text-overflow:ellipsis}\n#galleryContent .gallery-album-arrow{font-size:28px;color:#8ca8c9}\n#galleryContent .gallery-grid{gap:2px!important;margin-top:18px!important}\n#galleryContent .gallery-tile{background:#090e17!important;border-radius:2px!important;content-visibility:auto;contain-intrinsic-size:110px}\n#galleryContent .gallery-tile-delete{opacity:0!important;transition:opacity .15s}\n#galleryContent .gallery-tile:hover .gallery-tile-delete,#galleryContent .gallery-tile:focus-within .gallery-tile-delete{opacity:1!important}\n#galleryViewer.gallery-viewer{background:#000!important}\n#galleryViewer .gallery-viewer-close,#galleryViewer .gallery-viewer-download{background:#1c1c1eaa!important;border:1px solid #ffffff20!important;backdrop-filter:blur(18px)}\n#galleryViewer .gallery-viewer-stage img{user-select:none;-webkit-user-select:none}\n@media(hover:none){#galleryContent .gallery-tile-delete{opacity:.8!important}}\n";
 style.textContent += `
#gallery #galleryPanel,
#gallery #galleryContent,
#gallery #galleryBackSlot {
 background:none!important;
 border:0!important;
 box-shadow:none!important;
}
#gallery .gallery-add-button,
#gallery #galleryBackSlot #galleryBack,
#gallery #galleryContent .gallery-upload-label {
 background:none!important;
 border:0!important;
 box-shadow:none!important;
 color:#f5f7fb!important;
 min-height:44px;
}
#gallery #galleryBackSlot #galleryBack,
#gallery #galleryContent .gallery-upload-label {padding-inline:0!important}
#galleryContent .gallery-album-list {
 display:grid;
 grid-template-columns:repeat(2,minmax(0,1fr));
 gap:14px!important;
}
#galleryContent .gallery-album {
 display:flex!important;
 flex-direction:column;
 align-items:stretch!important;
 gap:0!important;
 min-width:0;
 margin:0!important;
 padding:0!important;
 overflow:hidden;
 background:transparent!important;
 border:0!important;
 border-radius:0!important;
 box-shadow:none!important;
 text-align:left;
}
#galleryContent .album-cell{position:relative;min-width:0}
#galleryContent .gallery-album{width:100%;touch-action:pan-y pinch-zoom;-webkit-touch-callout:none;user-select:none;-webkit-user-select:none}
#galleryContent .gallery-cover img{pointer-events:none}
#galleryContent .album-more{position:absolute;right:4px;top:4px;z-index:2;display:grid;place-items:center;color:#fff;width:44px;height:44px;border:0;border-radius:50%;background:#081528bb;font-size:23px;padding:0;line-height:1}
#albumOptions{margin:auto;position:fixed;inset:0;box-sizing:border-box;width:min(94vw,430px);max-height:88dvh;background:#102039;color:white;border:1px solid #375174;padding:18px;border-radius:22px;overscroll-behavior:contain}
#albumOptions::backdrop{background:#030b19be;backdrop-filter:blur(5px)}
#albumOptions h2{margin:0;font-size:20px;overflow-wrap:anywhere}
#albumMessage{margin:7px 0 15px;color:#b1cae8;font-size:14px}
#albumOptions button{width:100%;min-height:50px;text-align:left;background:#1a3355;border:none;color:white;padding:13px 15px;border-radius:12px;margin:3px 0;font-size:15px}
#albumOptions button[data-act=delete]{color:#ffabb2;background:#472331}
#albumOptions button[data-act=cancel]{margin-top:12px;text-align:center;background:transparent;color:#bbdbff}
#albumChoices[inert]{opacity:.55}
@media(max-width:550px){#albumOptions{margin:auto auto max(10px,env(safe-area-inset-bottom))}}
.gallery-cover {
 position:relative;
 display:grid;
 place-items:center;
 aspect-ratio:4/3;
 overflow:hidden;
 border-radius:12px;
 background:#202126;
 color:#8097b4;
}
.gallery-cover img {
 position:absolute;
 inset:0;
 width:100%;
 height:100%;
 object-fit:cover;
}
.gallery-card-caption {display:grid;gap:4px;padding:9px 0 12px;color:#f5f7fb}
.gallery-card-caption strong {font-size:14px;line-height:1.3;overflow-wrap:anywhere}
.gallery-card-caption small {color:#a7b5c9;font-size:12px}
.gallery-card-caption small:empty {display:none}
#galleryContent .gallery-empty {
 grid-column:1/-1;
 padding:22px 16px;
 border:1px dashed #34445c;
 border-radius:16px;
 color:#a7b5c9;
 text-align:center;
}
.gallery-empty strong {color:#f5f7fb}
.gallery-empty p {margin:6px 0 0}
#galleryViewer .gallery-viewer-close,
#galleryViewer .gallery-viewer-menu-button {top:calc(env(safe-area-inset-top) + 12px)!important}
#galleryViewer .gallery-viewer-close {left:12px!important;right:auto!important}
#galleryViewer .gallery-viewer-count {
 top:calc(env(safe-area-inset-top) + 18px)!important;
 left:50%!important;
 transform:translateX(-50%);
 background:transparent!important;
}
#galleryViewer .gallery-viewer-stage{inset:0!important;height:auto!important;width:auto!important;touch-action:none;overscroll-behavior:contain}
#galleryViewer .gallery-viewer-stage img{touch-action:none!important;transform-origin:center center;pointer-events:none;-webkit-touch-callout:none}
#galleryViewer .gallery-viewer-count{pointer-events:none}
#galleryViewer .gallery-zoom-reset{position:absolute;bottom:calc(env(safe-area-inset-bottom) + 18px);left:50%;transform:translateX(-50%);z-index:5;min-height:44px;background:#0b1528dd;color:white;border:1px solid #ffffff44;border-radius:24px;padding:10px 18px;font-size:14px;white-space:nowrap}
#galleryViewer .gallery-zoom-reset[hidden]{display:none!important}
#galleryViewer .gallery-viewer-menu {top:calc(env(safe-area-inset-top) + 60px)!important}
@media(min-width:760px) {
 #galleryContent .gallery-album-list {grid-template-columns:repeat(3,minmax(0,1fr))}
}
`;
 document.head.append(style);
})();
