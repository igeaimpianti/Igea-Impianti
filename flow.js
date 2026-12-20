(()=>{
"use strict";
const esc=escapeHTML,lookup=id=>appointments.find(a=>String(a.id)===String(id));
let origin=null,editing=null,client=null;
function top(){
 $("modalContent").scrollTop=0;$("modal").scrollTop=0;
}
function release(){
 const saved=origin;origin=editing=client=null;
 if(saved)requestAnimationFrame(()=>{
  if(!saved.page?.getClientRects().length||!$("modal").classList.contains("hidden"))return;
  window.scrollTo({top:saved.y,behavior:"instant"});
  const b=saved.focus?.isConnected?saved.focus:[...saved.page.querySelectorAll("[data-job-id]")].find(x=>x.dataset.jobId===saved.id);
  b?.focus({preventScroll:true});
 });
}
function beforeJob(id){
 if(!origin)origin={id:String(id),y:scrollY,page:document.activeElement?.closest('section:not(.sPanel)')||$("mainContent"),focus:document.activeElement};
 editing=null;
}
function back(){
 if(!client)return false;
 const c=client;client=null;clientHistory(c.id);$("modalContent").scrollTop=c.scroll;return true;
}
function editFrom(b,id){editing=b.closest(".igea-detail")?String(id):null}
function afterEdit(id){if(editing===String(id))studioOpenJob(id);else closeModal()}
function amount(a){
 const f=getJobFinancials(a);
 return '<label>Importo concordato (€)<input type="number" step=".01" min="0" required id="flowAmount" value="'+esc(f.total)+'"></label><p class="sub">Già incassato '+esc(money(f.collected))+'. La modifica non registra incassi e non ricalcola le rate.</p>';
}
function check(a,field=$("flowAmount")){
 if(!field)return null;field.required=true;if(!field.reportValidity())return null;
 const n=Number(field.value),f=getJobFinancials(a);
 if(n===f.total)return {};
 const min=f.collected+f.jobPayments.filter(p=>getPaymentStatus(p)!=="pagato").reduce((v,p)=>v+Number(p.amount||0),0);
 if(n<Math.round(min*100)/100){alert("Il totale non può essere inferiore agli incassi e alle rate già previste ("+money(min)+"). Verifica prima i pagamenti.");return null}
 if(!confirm("Cambiare l’importo da "+money(f.total)+" a "+money(n)+"? Incassi e rate resteranno invariati."))return null;
 return {amount:n};
}
function frame(fn){
 let pending=0;return ()=>{if(!pending)pending=requestAnimationFrame(()=>{pending=0;fn()})}
}
function task(id){
 const t=workTasks.find(x=>String(x.id)===String(id));if(!t)return;
 const d=officina.panel("Modifica lavoro da eseguire",'<form><label>Cliente o riferimento<input name="client_name"></label><label>Lavoro<input name="title" required></label><label>Note<textarea name="notes"></textarea></label><button class="primary">Salva modifiche</button></form>');
 const form=d.querySelector("form");
 for(const k of ["client_name","title","notes"])form.elements[k].value=t[k]||"";
 form.onsubmit=async e=>{
  e.preventDefault();if(form.inert)return;
  const fields=Object.fromEntries(new FormData(form));fields.title=fields.title.trim();
  if(!fields.title)return alert("Scrivi il nome del lavoro.");
  form.inert=true;
  try{
   let req=supabaseClient.from("work_tasks").update(fields).eq("id",t.id).eq("status",t.status);
   if(t.updated_at)req=req.eq("updated_at",t.updated_at);
   const {data,error}=await req.select().single();if(error||!data)throw Error();
   Object.assign(t,data);renderWorkTasks();d.close();toast("Lavoro aggiornato");
  }catch{alert("Modifica non confermata. Controlla rete e stato del lavoro.")}finally{form.inert=false}
 };
}
function closePanels(){for(const d of document.querySelectorAll("dialog[open]"))d.close()}
function list(title,rows){
 const d=officina.panel(title,'<input type="search" placeholder="Filtra elenco" aria-label="Filtra elenco"><div class="flowRows"></div>');
 const input=d.querySelector("input"),area=d.querySelector(".flowRows");
 function draw(){
  const q=input.value.trim().toLowerCase();
  area.innerHTML=rows.map((r,i)=>[r.label,r.info,r.value].join(" ").toLowerCase().includes(q)?`<button class="ledgerRow" data-i="${i}"><span><small>${esc(r.info)}</small><strong>${esc(r.label)}</strong></span><b>${esc(r.value)} ›</b></button>`:"").join("")||'<p class="sMuted">Nessuna voce da mostrare.</p>';
 }
 input.oninput=frame(draw);draw();
 area.onclick=e=>{
  const b=e.target.closest("[data-i]");if(!b)return;
  const r=rows[b.dataset.i];
  if(r.kind==="job"){closePanels();studioOpenJob(r.id)}else officina.openRecord(r.kind,r.id,b);
 };
}
function period(key,filter,category){
 const rows=officina.entries().filter(x=>x.date.startsWith(key)&&(!category||x.category===category)&&
 (filter==="0"?x.value>0:filter==="1"?x.value<0:true));
 list((category||({0:"Incassi",1:"Spese"}[filter])||"Movimenti")+" · "+key,rows.map(x=>({...x,label:x.desc,info:[formatDate(x.date),x.client].filter(Boolean).join(" · "),value:money(x.value)})));
}
function hours(key,filter){
 const rows=[];
 for(const a of appointments){
  if(a.status==="annullato")continue;
  const db=jobStore.get(a.id),logs=db.days||[],part=logs.filter(l=>l.date?.startsWith(key)&&l.date<=today());
  const base=a.date?.startsWith(key)&&a.date<=today()?Math.max(0,Number(db.hours||0)-logs.reduce((n,r)=>n+Number(r.hours),0)):0;
  const h=base+part.reduce((n,r)=>n+Number(r.hours),0)+officina.accuracy(part),travel=part.reduce((n,r)=>n+Number(r.travel||0),0);
  if(filter==="4"?!travel:h<.00001)continue;
  rows.push({kind:"job",id:a.id,label:clientName(a.client_id),info:jobDisplayTitle(a,findClient(a.client_id)),value:filter==="4"?travel+" min":filter==="5"?money(h*officina.rate()):Number(h.toFixed(2)).toLocaleString("it-IT")+" h"});
 }
 list("Ore e trasferte · "+key,rows)
}
function summary(k){
 const jobs=appointments.filter(a=>k==="open"?a.status==="programmato":a.status==="completato"&&inDashboardRange(a.date));
 if(k==="unpaid")return list("Rate da incassare",payments.filter(p=>getPaymentStatus(p)!=="pagato").map(p=>({kind:"payment",id:p.id,label:clientName(p.client_id||lookup(p.appointment_id)?.client_id),info:p.due_date?formatDate(p.due_date):"Senza scadenza",value:money(p.amount)})));
 if(k==="moves")return list("Movimenti nel periodo",expenses.filter(x=>inDashboardRange(x.date)).map(x=>({kind:"movement",id:x.id,label:x.description||"Movimento",info:formatDate(x.date),value:money((x.type==="income"?1:-1)*Number(x.amount))})));
 if(k==="residual"){
  const ids=new Set([...$("igeaPaymentGroups").querySelectorAll(".igea-job-card")].map(x=>x.dataset.ref));
  return list("Residui della categoria",appointments.filter(a=>ids.has(String(a.id))&&getJobFinancials(a).residual>0).map(a=>jobLine(a,true)))
 }
 list(k==="open"?"Lavori aperti":"Lavori completati",jobs.map(a=>jobLine(a,false)));
}
function jobLine(a,residual){const f=getJobFinancials(a);return {kind:"job",id:a.id,label:clientName(a.client_id),info:formatDate(a.date)+" · "+jobDisplayTitle(a,findClient(a.client_id)),value:money(residual?f.residual:f.total)}}
function activate(el){
 const {tap:k,ref:id,filter}=el.dataset;
 if(["total","received","remaining","spent","net"].includes(k)){
  const a=lookup(id);if(!a)return;
  if(k==="total"){editJobTotal(id);top();return}
  const f=getJobFinancials(a),paid=k==="received";
  if(k==="remaining"){
   const pending=f.jobPayments.filter(p=>getPaymentStatus(p)!=="pagato");
   if(!pending.length)return studioOpenJob(id);
   return list("Rate da incassare",pending.map(p=>({kind:"payment",id:p.id,label:clientName(a.client_id),info:p.due_date?formatDate(p.due_date):"Senza scadenza",value:money(p.amount)})));
  }
  const lines=officina.entries().filter(x=>(x.kind==="payment"?f.jobPayments:f.jobMovements).some(m=>m.id===x.id)&&(k==="net"||(paid?x.value>0:x.value<0)));
  return list(({received:"Incassi",spent:"Spese",net:"Saldo"})[k]+" · "+clientName(a.client_id),lines.map(x=>({...x,label:x.desc,info:formatDate(x.date),value:money(x.value)})));
 }
 if(k==="job"){
  if(el.closest(".sCustomer,#modalContent")&&!el.closest(".igea-detail")){
    const owner=lookup(id);if(owner)client={id:owner.client_id,scroll:$("modalContent").scrollTop};
  }
  studioOpenJob(id);
 }else if(k==="hero")el.querySelector("[data-job-id],[data-new]")?.click();
 else if(k==="client")clientHistory(id);
 else if(k==="task")task(id);
 else if(k==="period")period(id,filter);
 else if(k==="category")period(el.dataset.year,"1",id);
 else if(k==="hours")hours(id||today().slice(0,7),filter);
 else if(k==="month")officina.month();
 else if(["in","out","credit"].includes(k))officina.ledger(k);
 else if(k==="movement"||k==="payment")officina.openRecord(k,id,el);
 else if(k==="finance")openJobFinance(id);
 else if(k==="site")officina.openSite(lookup(id));
 else if(k==="file")openStoredDocument(id);
 else if(k==="edit")$("modalContent").querySelector('[data-pay-action="edit"]')?.click();
 else summary(k);
}
document.addEventListener("click",e=>{
 const hit=e.target.closest("[data-task-edit]");if(hit)return task(hit.dataset.taskEdit);
 const link=e.target.closest(".sCustomer [data-job-id]");
 if(link){const a=lookup(link.dataset.jobId);if(a)client={id:a.client_id,scroll:$("modalContent").scrollTop}}
 const el=e.target.closest("[data-tap]");if(!el)return;
 const inner=e.target.closest("button,a,summary,label,input,textarea,select,[onclick],[data-ledger]");
 if(inner&&inner!==el&&el.contains(inner))return;
 if(window.getSelection()?.type==="Range")return;
 activate(el);
},true);
document.addEventListener("keydown",e=>{
 if((e.key==="Enter"||e.key===" ")&&e.target.matches('[data-tap][tabindex="0"]:not(button)')){e.preventDefault();activate(e.target)}
});
function attach(el,tap,id){
 if(!el)return;
 el.dataset.tap=tap;el.dataset.ref=id||"";
 if(!el.matches("button")&&!el.querySelector("button,a,input,select,textarea")){el.tabIndex=0;el.setAttribute("role","button")}
}
function enhance(){
 document.querySelectorAll("#dashExtraSummary .stat").forEach((el,i)=>attach(el,["unpaid","open","finished","moves"][i]));
 const root=$("modalContent"),id=root.querySelector(".igea-detail")?.dataset.currentJob;
 if(id){
  const del=root.querySelector("[data-pay-action=trash]");
  if(del&&!del.classList.contains("flowTrash")){del.classList.add("flowTrash");root.querySelector(".igea-detail").append(del)}
  root.querySelectorAll(".igea-job-numbers>span").forEach((el,i)=>attach(el,i?"finance":"edit",id));
  attach(root.querySelector(".sProgress"),"site",id);
  root.querySelectorAll(".profit>div").forEach((el,i)=>attach(el,i===2?"finance":"site",id));
 }
}
new MutationObserver(enhance).observe($("modalContent"),{childList:true});
new MutationObserver(enhance).observe($("dashExtraSummary"),{childList:true});
window.flow={amount,check,frame,top,beforeJob,release,back,afterEdit,editFrom,attach};
enhance();
})();
