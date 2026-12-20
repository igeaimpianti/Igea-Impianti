/* Per-user job details. Each cloud revision is immutable to detect concurrent saves. */
(()=>{
"use strict";
const uid=()=>currentUser?.id, key=id=>"igea.pro.3."+id;
const read=id=>JSON.parse(localStorage.getItem(key(id))||"{}");
let cachedId=null,cached=null;
function resetCache(){cached=null;cachedId=null}
function snapshot(){
 const id=uid();if(!id)return {};
 if(!cached||id!==cachedId){cached=read(id);cachedId=id;queueMicrotask(resetCache)}
 return cached;
}
let queue=Promise.resolve(),timer,last="";
const setStatus=text=>{
 last=text;
 document.querySelectorAll("[data-sync-status]").forEach(n=>n.textContent=text);
};
function write(id,value){
 if(!uid())throw Error("Accedi per registrare il lavoro.");
 const db=read(uid());
 const prev=db[id];
 db[id]={...db[id],...value,stamp:Date.now(),change:Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-")};
 localStorage.setItem(key(uid()),JSON.stringify(db));resetCache();
 if(prev&&appointments.some(a=>String(a.id)===String(id)))window.custodia?.remember(Object.hasOwn(value,"days")?"job":"setup",id,prev,value);
 setStatus("Salvato sul dispositivo · sincronizzazione in attesa");
 clearTimeout(timer);timer=setTimeout(sync,550);
}
async function run(id){
 if(!id||uid()!==id)return;
 setStatus("Sincronizzazione cantieri…");
 const folder=id+"/cantieri-v1",bucket=supabaseClient.storage.from("job-documents");
 const list=await bucket.list(folder,{limit:1,sortBy:{column:"name",order:"desc"}});
 if(list.error||!list.data)throw Error("Elenco cloud non disponibile");
 const file=list.data[0]?.name;
 let cloud={},rev=0;
 if(file){
  if(!/^\d{12}\.json$/.test(file))throw Error("Revisione non valida");
  const download=await bucket.download(folder+"/"+file);
  if(download.error)throw download.error;
  const snapshot=JSON.parse(await download.data.text());
  if(snapshot.owner!==id||!snapshot.records)throw Error("Dati non validi");
  cloud=snapshot.records;rev=Number(file.slice(0,12));
 }
 if(uid()!==id)return;
 const local=read(id),merged={...cloud};
 let dirty=false,changed=false;
 for(const [k,v] of Object.entries(local)){
  if(!Object.hasOwn(cloud,k)||Number(v.stamp||0)>Number(cloud[k].stamp||0)){
   merged[k]=v;dirty=true;
  }else if(JSON.stringify(v)!==JSON.stringify(cloud[k])){
   if(!v.stamp||v.stamp===cloud[k].stamp){
    localStorage.setItem(key(id)+".backup."+k,JSON.stringify(v));
   }
   changed=true;
  }
 }
 if(changed||Object.keys(merged).length!==Object.keys(local).length){
  localStorage.setItem(key(id),JSON.stringify(merged));resetCache();
  window.dispatchEvent(new Event("igea:render"));
 }
 if(dirty){
  const payload=new Blob([JSON.stringify({owner:id,records:merged})],{type:"application/json"});
  const result=await bucket.upload(folder+"/"+String(rev+1).padStart(12,"0")+".json",payload,{upsert:false,cacheControl:"0",contentType:"application/json"});
  if(result.error)throw result.error;
 }
 if(uid()===id)setStatus("Cantieri sincronizzati · "+new Date().toLocaleTimeString("it-IT",{hour:"2-digit",minute:"2-digit"}));
}
function sync(){
 const id=uid();
 queue=queue.then(()=>run(id)).catch(()=>{if(id===uid())setStatus("Cloud cantieri non disponibile · dati locali conservati. Riprova.");});
 return queue;
}
window.jobStore={snapshot,get:id=>structuredClone(snapshot()[id]||{}),write,sync,status:()=>last||"In attesa della connessione"};
window.addEventListener("online",sync);
window.addEventListener("igea:loaded",sync);
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&uid())sync();});
if(uid()&&document.body.dataset.auth==="ready")sync();
})();
