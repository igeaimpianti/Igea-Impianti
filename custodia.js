(()=>{
"use strict";
const esc=escapeHTML,keys=["name","phone","email","address","city","notes"];
const prefix=()=>"igea.versions.1."+currentUser.id;
const read=()=>JSON.parse(localStorage.getItem(prefix())||"[]");
const labelDate=v=>new Date(v).toLocaleString("it-IT");
function remember(kind,id,old,next){
 if(!currentUser||!old)return;
 try{
  const a=appointments.find(x=>String(x.id)===String(id));
  const fields=kind==="client"?keys:kind==="plan"?["client_id","date","time","notes"]:["hours","days","extras","base","materialsToBuy","usedMaterials","progress","service","serviceType","serviceEvery","warranty","lastService"];
  const pick=x=>Object.fromEntries(fields.map(k=>[k,x[k]??null]));
  const before=pick(old),after=pick({...old,...next});
  if(JSON.stringify(before)===JSON.stringify(after))return;
  const item={kind,id,before,at:Date.now(),label:kind==="client"?old.name:clientName(a?.client_id)+" · "+(a?formatDate(a.date):"")};
  const items=[item,...read()].slice(0,40);
  while(items.length>1&&JSON.stringify(items).length>420000)items.pop();
  localStorage.setItem(prefix(),JSON.stringify(items));
 }catch{toast("Cronologia locale non disponibile. Controlla lo spazio libero.")}
}
function versions(){
 const d=officina.panel("Modifiche precedenti",'<p class="sMuted">Ultime modifiche effettuate qui dal nuovo aggiornamento, fino a 40. Riprendi i dati nel modulo e controllali prima di salvare. I movimenti di denaro restano invariati.</p><div class="bizHistory"></div>');
 const items=read();
 d.querySelector(".bizHistory").innerHTML=items.map((v,i)=>`<button class="bizRank" data-version="${i}"><span>${esc(v.label)}<small>${({job:"Cantiere",setup:"Ore e scadenze",client:"Cliente",plan:"Appuntamento"})[v.kind]} · ${labelDate(v.at)}</small></span><b>Apri ›</b></button>`).join("")||"Nessuna versione precedente su questo dispositivo.";
 d.onclick=async e=>{
  const b=e.target.closest("[data-version]");if(!b)return;
  const {kind,id,before}=items[+b.dataset.version];
  const a=appointments.find(x=>String(x.id)===String(id));
  if(kind==="client"?!findClient(id):!a)return alert("Elemento non disponibile. Controlla il cestino.");
  if(kind==="plan"&&a.status!=="programmato")return alert("Il lavoro risulta già concluso.");
  if(!confirm("Aprire i dati precedenti? Verifica il modulo e salva solo se vuoi ripristinarli."))return;
  d.close();
  if(kind==="client"){
   await editClient(id);
   for(const k of keys)$("editClient"+k[0].toUpperCase()+k.slice(1)).value=before[k]??"";
  }else if(kind==="plan"){
   editProgrammedAppointment(id);
   for(const [k,f] of Object.entries({client_id:"Client",date:"Date",time:"Time",notes:"Notes"}))$("editAppointment"+f).value=k==="time"?before[k]?.slice(0,5)||"":before[k]||"";
  }else if(kind==="setup"){
   studioOpenJob(id);
   for(const [k,f] of Object.entries({hours:"proHours",service:"serviceDue",warranty:"warrantyDue",serviceType:"serviceType",serviceEvery:"serviceEvery"}))$(f).value=before[k]??(k==="serviceEvery"?0:k==="serviceType"?"Verifica periodica":"");
   $("proHours").dispatchEvent(new Event("input",{bubbles:true}));$("proHours").scrollIntoView({block:"center"});
  }else{
   const key="igea.site.1."+currentUser.id+"."+id;
   if(localStorage.getItem(key))return alert("C’è una bozza su questo lavoro. Salvala prima di recuperare una versione precedente.");
   officina.openSite(a,before);
  }
 };
}
function attachmentBackup(){
 const owner=currentUser.id;
 const d=officina.panel("Backup degli allegati",'<p>Scarica foto e documenti in archivi ZIP da conservare in un luogo privato. Ogni parte include un indice con i collegamenti ai lavori. I file non sono cifrati.</p><p class="sMuted">Inizia con una connessione stabile. Scarica tutte le parti prima di chiudere.</p><p role="status"></p><button class="primary">Prepara backup</button><div class="bizFiles"></div>');
 const state=d.querySelector("[role=status]"),go=d.querySelector(".primary"),list=d.querySelector(".bizFiles");
 let rows=null,cursor=0,part=0,url=null;
 const live=()=>d.open&&currentUser?.id===owner;
 d.addEventListener("close",()=>{if(url)URL.revokeObjectURL(url)});
 go.onclick=async()=>{
  if(!live()||go.disabled)return;
  go.disabled=true;
  try{
   if(!navigator.onLine)throw Error("Connessione assente. Riprova online.");
   if(!rows){
    state.textContent="Controllo dei documenti e delle foto…";
    const results=await Promise.all(["job_documents","gallery_photos","photo_albums"].map(name=>readArchive(name,"created_at",true)));
    if(results.some(r=>r.error))throw Error("Elenco incompleto. Riprova online.");
    rows=results.slice(0,2).flatMap((res,i)=>res.data.map(x=>({...x,folder:i?"Foto":"Documenti"})));
    const albums=new Map(results[2].data.map(x=>[x.id,x.title]));
    for(const x of rows)x.album=albums.get(x.album_id);
   }
   if(!live())return;
   if(!rows.length){state.textContent="Nessun allegato presente.";go.hidden=true;return}
   if(url){URL.revokeObjectURL(url);url=null;list.replaceChildren()}
   const chunks=[],index=[],begin=cursor;
   const zip=new fflate.Zip((err,part)=>{if(err)throw err;chunks.push(part)});
   function add(name,bytes){const z=new fflate.ZipPassThrough(name);zip.add(z);z.push(bytes,true)}
   let size=0;
   for(let i=begin;i<rows.length&&size<24*1024*1024&&i<begin+50;i++){
    if(!live())return;
    const r=rows[i];
    state.textContent="Preparazione · "+(i+1)+" di "+rows.length;
    const file=await supabaseClient.storage.from("job-documents").download(r.storage_path);
    if(!live())return;
    if(file.error||!file.data){
     if(index.length)break;
     throw Error("File non disponibile · "+r.name+". Riprova per completare il backup.");
    }
    const bytes=new Uint8Array(await file.data.arrayBuffer());
    if(!bytes.length)throw Error("Allegato vuoto. Controlla "+r.name);
    const name=r.folder+"/"+(i+1)+"-"+String(r.name||"file").replace(/[^a-zA-Z0-9._ -]/g,"_").slice(-130);
    add(name,bytes);size+=bytes.length;
    index.push({file:name,bytes:bytes.length,id:r.id,originale:r.name,lavoro:r.appointment_id,cliente:r.client_id,album:r.album,albumId:r.album_id});
   }
   if(!live())return;
   add("indice.json",new TextEncoder().encode(JSON.stringify(index,null,2)));zip.end();
   const blob=new Blob(chunks,{type:"application/zip"});
   url=URL.createObjectURL(blob);cursor+=index.length;part++;
   const link=document.createElement("a");link.download="IGEA-allegati-"+today()+"-"+part+".zip";link.href=url;link.className="sButton";link.textContent="Scarica parte "+part+" · "+index.length+" file";
   list.replaceChildren(link);
   go.disabled=true;go.hidden=true;
   state.textContent=cursor+" di "+rows.length+" file preparati. Salva questa parte.";
   link.onclick=()=>{state.textContent=cursor===rows.length?"Ultima parte. Verifica i file scaricati prima di chiudere.":"Controlla il download prima di continuare.";if(cursor<rows.length){go.hidden=false;go.disabled=false;go.textContent="Prepara parte successiva"}};
  }catch(err){state.textContent=err.message||"Errore di rete. Riprova.";go.disabled=false;go.textContent="Riprova"}
 };
}
function draft(form,key,fields,save){
 const id="igea.local.1."+currentUser.id+"."+key;
 const notice=document.createElement("p");notice.className="sMuted";notice.setAttribute("role","status");form.append(notice);
 try{
  const old=JSON.parse(localStorage.getItem(id)||"null");
  if(old&&Date.now()-old.at<2592000000&&confirm("Riprendere i dati della bozza su questo dispositivo?")){
   for(const [k,v] of Object.entries(old.values))if(fields.includes(k))form.querySelector(k).value=v;
  }else if(old&&Date.now()-old.at>=2592000000)localStorage.removeItem(id);
 }catch{}
 form.addEventListener("input",()=>{
  try{
   const values=Object.fromEntries(fields.map(k=>[k,form.querySelector(k).value]));
   localStorage.setItem(id,JSON.stringify({values,at:Date.now()}));notice.textContent=save;
  }catch{notice.textContent="Bozza non salvata. Controlla lo spazio libero."}
 },{signal:form._draftSignal});
 return ()=>{try{localStorage.removeItem(id)}catch{}};
}
function install(){
 const box=document.createElement("section");box.className="sPanel";
 box.innerHTML='<h2>Proteggi i tuoi dati</h2><p class="sMuted">Cronologia locale di clienti, appuntamenti e cantieri. Conserva una copia separata dei file allegati.</p><div class="bizActions"><button class="sButton">Versioni precedenti</button><button class="sButton">Backup allegati</button></div>';
 $("settings").querySelector(".page-heading").after(box);
 const [first,second]=box.querySelectorAll("button");first.onclick=versions;second.onclick=attachmentBackup;
}
window.custodia={remember,draft,versions,attachmentBackup};
document.addEventListener("DOMContentLoaded",install);
})();
(()=>{
"use strict";
let queue=Promise.resolve();
function store(key,record){
 const work=()=>new Promise((resolve,reject)=>{
  const req=indexedDB.open("igea-site-photos",1);
  req.onupgradeneeded=()=>{const s=req.result.createObjectStore("files");s.createIndex("at","at")};
  req.onerror=()=>reject(req.error);
  req.onblocked=()=>reject(Error("Memoria non disponibile"));
  req.onsuccess=()=>{
   const db=req.result;
   try{
    const tx=db.transaction("files","readwrite"),s=tx.objectStore("files");
    const q=record===undefined?s.get(key):record?s.put(record,key):s.delete(key);
    tx.oncomplete=()=>{db.close();resolve(q.result)};
    tx.onabort=()=>{db.close();reject(tx.error)};
   }catch(e){db.close();reject(e)}
  };
 });
 const result=queue.then(work);queue=result.catch(()=>{});return result;
}
function attach(key,root){
 let last=[],stamp=null,serial=0,token=null;
 const label=document.createElement("small");label.className="sMuted";label.setAttribute("role","status");root.querySelector("#sSiteNote").after(label);
 const fileInput=root.querySelector("#sImages");
 function track(days){
  const files=[Array.from(fileInput.files),...days.map(r=>r.files||[])];
  const flat=files.flat();
  if(flat.length===last.length&&flat.every((f,i)=>f===last[i])&&stamp===files.map(x=>x.length).join(","))return token;
  last=flat;stamp=files.map(x=>x.length).join(",");
  token=flat.length?crypto.randomUUID():null;const version=++serial;
  if(!flat.length&&version===1)return;
  label.textContent=flat.length?"Salvataggio locale delle foto…":"";
  store(key,flat.length?{files,at:Date.now(),token}:null).then(()=>{
   if(serial===version&&flat.length)label.textContent=flat.length+" foto in bozza su questo dispositivo. Salva il cantiere online per caricarle.";
  }).catch(()=>{if(serial===version){stamp=null;label.textContent="Foto non salvate sul dispositivo. Riprova prima di chiudere."}});
  return token;
 }
 async function restore(days,expected){
  root.inert=true;
  try{
   const data=await store(key);
   if(!data||data.token!==expected||Date.now()-data.at>=2592000000||!root.open){label.textContent="Foto locali non disponibili. Riselezionale.";return}
   const [pending,...byDay]=data.files;
   if(byDay.length!==days.length)throw Error();
   const group=new DataTransfer();pending.forEach(file=>group.items.add(file));fileInput.files=group.files;
   days.forEach((v,i)=>{v.files=byDay[i]});
   root.querySelector('[data-op="photo"]').lastChild.textContent=pending.length?pending.length+" foto scelte":"Foto";
   token=data.token;last=data.files.flat();stamp=data.files.map(x=>x.length).join(",");
   label.textContent=last.length+" foto recuperate dalla bozza.";
  }catch{label.textContent="Controlla le foto della bozza e riseleziona quelle mancanti."}
  finally{root.inert=false}
 }
 return {track,restore,clear:()=>{serial++;store(key,null).catch(()=>{})}};
}
custodia.attach=attach;
window.addEventListener("igea:loaded",()=>{
 try{
  const open=indexedDB.open("igea-site-photos",1);
  open.onupgradeneeded=()=>open.result.createObjectStore("files").createIndex("at","at");
  open.onsuccess=()=>{
   const db=open.result,t=db.transaction("files","readwrite");
   const q=t.objectStore("files").index("at").openCursor(IDBKeyRange.upperBound(Date.now()-2592000000));
   q.onsuccess=()=>{const c=q.result;if(c){c.delete();c.continue()}};
   db.close();
  };
 }catch{}
});
})();
