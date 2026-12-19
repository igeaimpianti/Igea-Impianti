/* Copie per dispositivo e account. Le registrazioni richiedono sempre conferma online. */
(()=>{
"use strict";
const specs={
 clients:["Cliente","clientName clientPhone clientEmail clientAddress clientCity clientNotes"],
 appointments:["Appuntamento","appointmentClient appointmentClientId appointmentDate appointmentTime opDuration opTravel appointmentNotes jobValue jobAdvance"],
 expenses:["Movimento","expenseClient expenseAppointment expenseDescription expenseAmount expenseDate expenseCategory expenseNotes"],
 quotes:["Preventivo","quoteClient quoteDate quoteValidity quoteSubject quoteNotes offerKind offerOff offerVat offerAdvance offerPhone"]
};
const root=k=>$(k==="quotes"?"quoteCreateArea":k+"Composer");
const fields=k=>specs[k][1].split(" ");
const active={},notes={},busy=new Set();
const uid=()=>currentUser?.id;
const prefix=()=>"igea.draft.v1."+uid()+".";
const list=document.createElement("details");
list.id="resumeWork";
list.hidden=true;
$("dashboard").querySelector(".page-heading").after(list);
function snapshot(k){
 const fieldsNow=Object.fromEntries(fields(k).map(id=>[id,$(id).value]));
 const extra=k==="quotes"?window.quoteRecovery.read():k==="expenses"?{type:movementType}:k==="appointments"?{task:pendingWorkTaskId}:{};
 return {k,fields:fieldsNow,...extra};
}
function label(d){
 const f=d.fields;
 return f.clientName||f.appointmentClient||f.expenseDescription||f.quoteSubject||findClient(f.quoteClient)?.name||specs[d.k][0];
}
function read(key){
 if(!key.startsWith(prefix()))return;
 const d=JSON.parse(localStorage.getItem(key)||"null");
 if(!d||!Object.hasOwn(specs,d.k)||!d.fields)return;
 if(Date.now()-d.at>30*86400000){localStorage.removeItem(key);return}
 return d;
}
function status(k,msg){
 notes[k].textContent=msg;notes[k].hidden=!msg;
}
function save(k){
 if(!uid()||document.body.dataset.auth!=="ready"||busy.has(k))return;
 try{
  const d=snapshot(k);
  let link=active[k];
  if(!link||!link.key.startsWith(prefix())||read(link.key)?.revision!==link.revision)
   link={key:prefix()+crypto.randomUUID()};
  if(k==="appointments")d.requestId=read(link.key)?.requestId||null;
  d.at=Date.now();d.revision=crypto.randomUUID();
  localStorage.setItem(link.key,JSON.stringify(d));
  active[k]={key:link.key,revision:d.revision};
  status(k,"Bozza su questo dispositivo · "+new Date(d.at).toLocaleTimeString("it-IT",{hour:"2-digit",minute:"2-digit"}));
  schedule();
 }catch{status(k,"Copia locale non riuscita. Non chiudere prima di salvare.");}
}
function detach(k){
 delete active[k];status(k,"");
}
function done(k){
 const link=active[k];
 try{if(link&&read(link.key)?.revision===link.revision)localStorage.removeItem(link.key);}
 catch{toast("Verifica le copie locali prima di riprovare.");}
 detach(k);draw();
}
function resume(key){
 const d=read(key);
 if(!d)return draw();
 const k=d.k,f=d.fields;
 if(busy.has(k)||root(k).inert)return toast("Attendi la fine del salvataggio.");
 if(active[k]&&active[k].key!==key&&!confirm("Aprire questa copia? L’altra bozza resterà nella panoramica."))return;
 if(k==="quotes"&&!window.quoteRecovery.available(d))return;
 showPage(k);
 if(k==="quotes")showQuoteArea("create");else root(k).open=true;
 if(k==="appointments")pendingWorkTaskId=workTasks.find(t=>String(t.id)===String(d.task))?.id||null;
 if(k==="expenses")selectMovementType(d.type==="income"?"income":"expense");
 const missing=[];
 for(const id of fields(k)){
  if(id==="expenseAppointment")refreshExpenseJobs();
  const el=$(id);el.value=f[id]??(id==="opDuration"?60:id==="opTravel"?0:"");
  if(f[id]&&el.tagName==="SELECT"&&!el.value)missing.push(id);
 }
 if(k==="quotes")window.quoteRecovery.restore(d);
 active[k]={key,revision:d.revision};
 status(k,"Bozza ripresa · controlla i dati prima di salvare");
 if(missing.length)alert("Cliente o lavoro non più disponibile. Selezionalo di nuovo prima di salvare.");
 root(k).scrollIntoView({block:"start"});
}
function remove(key){
 const d=read(key);if(!d)return draw();
 if(busy.has(d.k)||root(d.k).inert)return;
 if(!confirm("Eliminare la copia locale di «"+label(d)+"»? I dati nel cloud resteranno invariati."))return;
 localStorage.removeItem(key);
 if(active[d.k]?.key===key){
  detach(d.k);
  if(d.k==="quotes")window.quoteRecovery.reset();
  else if(d.k==="appointments"){resetAppointmentForm();pendingWorkTaskId=null;}
  else{fields(d.k).forEach(id=>$(id).value="");if(d.k==="expenses"){refreshExpenseJobs();setDefaultDates();}}
 }
 draw();
}
let timer;
function schedule(){clearTimeout(timer);timer=setTimeout(draw,350);}
function draw(){
 clearTimeout(timer);
 list.hidden=true;
 if(!uid()||document.body.dataset.auth!=="ready")return;
 try{
  const rows=Object.keys(localStorage).filter(key=>key.startsWith(prefix())).map(key=>[key,read(key)]).filter(x=>x[1]).sort((a,b)=>b[1].at-a[1].at);
  if(!rows.length)return;
  list.innerHTML='<summary>Riprendi il lavoro <b>'+rows.length+'</b></summary><small>Bozze su questo dispositivo per 30 giorni. Nessun invio automatico.</small>';
  for(const [key,d] of rows){
   const row=document.createElement("div");
   row.innerHTML='<button type="button"><small></small><strong></strong></button><button type="button">Elimina</button>';
   row.querySelector("small").textContent=specs[d.k][0]+" · "+new Date(d.at).toLocaleString("it-IT",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"});
   row.querySelector("strong").textContent=label(d)+" ›";
   row.firstChild.onclick=()=>resume(key);
   row.lastChild.onclick=()=>remove(key);
   list.append(row);
  }
  list.hidden=false;
 }catch{list.hidden=true;}
}
for(const k of Object.keys(specs)){
 const host=root(k),note=document.createElement("small");
 note.className="draftStatus";note.hidden=true;notes[k]=note;
 (host.querySelector("summary")||$("quoteHeading").parentElement).after(note);
 for(const type of ["input","change"])host.addEventListener(type,e=>{
  if(fields(k).includes(e.target.id)||e.target.closest("#quoteItems"))save(k);
 });
}
for(const id of ["movementIncomeBtn","movementExpenseBtn"])$(id)?.addEventListener("click",()=>save("expenses"));
window.addEventListener("igea:loaded",draw);
window.addEventListener("storage",schedule);
window.addEventListener("igea:render",schedule);
window.addEventListener("pageshow",draw);
for(const id of ["addQuoteItemButton","addQuoteCatalogButton"])$(id).addEventListener("click",()=>save("quotes"));
$("offerTemplate").addEventListener("change",()=>save("quotes"));
document.addEventListener("click",e=>{if(e.target.closest('[data-page="dashboard"],.igea-header-home'))draw();});
const net=document.createElement("div");
net.id="networkNote";net.setAttribute("role","status");
$("dashboard").before(net);
function network(){
 const failed=/errore/i.test($("cloudStatus").textContent)||document.body.matches("[data-quotes-error],[data-articles-error]");
 net.hidden=navigator.onLine&&!failed;
 net.replaceChildren();
 if(net.hidden)return;
 net.append(navigator.onLine?"Dati non aggiornati. Controlla la rete prima di usare i totali.":"Sei offline. Le bozze restano qui. Per registrarle serve la rete.");
 if(navigator.onLine){
  const b=document.createElement("button");b.textContent="Riprova";
  b.onclick=async()=>{b.disabled=true;try{await loadDatabase();await window.quoteRecovery.reload();}finally{network();}};
  net.append(b);
 }
}
new MutationObserver(network).observe(document.body,{attributes:true,attributeFilter:["data-quotes-error","data-articles-error"]});
new MutationObserver(network).observe($("cloudStatus"),{childList:true,subtree:true,characterData:true});
for(const event of ["online","offline"])window.addEventListener(event,network);
network();draw();
window.workCopy={save,detach,done,draw,
 appointmentRequestId(){
  try{
   const link=active.appointments,d=link&&read(link.key);
   if(!d||d.revision!==link.revision)return null;
   if(!d.requestId){d.requestId=crypto.randomUUID();localStorage.setItem(link.key,JSON.stringify(d));}
   return d.requestId;
  }catch{return null;}
 },
 async submit(k,fn){
  if(busy.has(k))return;
  save(k);
  if(!navigator.onLine)return alert("Connessione assente. Controlla lo stato della bozza e riprova online.");
  busy.add(k);root(k).inert=true;
  try{await fn();}
  catch{alert("Conferma non ricevuta. Controlla l’archivio prima di riprovare.");}
  finally{busy.delete(k);root(k).inert=false;draw();}
 }
};
})();
