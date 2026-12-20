/* IGEA PRO · unified job workspace. Existing appointments remain source of truth. */
(function(){
'use strict';
const $=id=>document.getElementById(id);
const safe=v=>escapeHTML(v==null?'':String(v));
let filter='all',payFilter='open';
const financial=a=>getJobFinancials(a);
const state=a=>a.status==='completato'?'finished':'open';
const category=(a,f=financial(a))=>{return state(a)==='open'?'open':f.residual>0?'pending':'paid';};
function jobs(){return appointments.slice().sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));}
function row(a,inPayments=false){const c=findClient(a.client_id),f=financial(a),cat=category(a,f);return '<article class="igea-job-card" data-tap="job" data-ref="'+safe(a.id)+'"><div class="igea-job-top"><div><small>'+safe(formatDate(a.date))+' · '+(state(a)==='finished'?'Lavoro terminato':'Lavoro aperto')+'</small><h3>'+safe(c?.name||'Cliente')+'</h3><p>'+safe(jobDisplayTitle(a,c))+'</p></div><span class="igea-state '+cat+'">'+({open:'Aperto',pending:'Da saldare',paid:'Saldato'}[cat])+'</span></div><div class="igea-job-numbers"><span>Totale <b>'+money(f.total)+'</b></span><span>Incassato <b>'+money(f.collected)+'</b></span><span>Residuo <b>'+money(f.residual)+'</b></span></div>'+window.igeaMargin(a,f,true)+(inPayments?paymentActions(a,f):'')+'<button class="secondary igea-open-job" data-job-id="'+safe(a.id)+'">Apri scheda lavoro</button></article>';}
function paymentActions(a,f){
 const action=(key,label,klass='secondary')=>'<button type="button" class="'+klass+'" data-pay-job="'+safe(a.id)+'" data-pay-action="'+key+'">'+label+'</button>';
 return '<div class="igea-detail-actions" style="flex-wrap:wrap;margin:12px 0">'+
 (state(a)==='open'?action('close','Chiudi lavoro','primary'):f.residual>0?action('receipt','Registra incasso','primary'):'')+
 action('edit','Modifica')+action('trash','Sposta nel Cestino','danger')+'</div>';
}
let busy=false;
async function payAction(id,cmd,b){
 const a=appointments.find(x=>String(x.id)===id);if(!a||busy)return;
 if(cmd==='close'){if(state(a)==='open')completeAppointment(a.id);return;}
 if(cmd==='edit'){flow.editFrom(b,id);if(state(a)==='open')editProgrammedAppointment(a.id);else editFinishedFromPayments(a);flow.top();return;}
 if(cmd==='receipt'){openPaymentReceipt(a);return;}
 if(cmd==='trash'){
  if(officina.active(id))return alert('Ferma prima il cronometro del cantiere.');
  if(!confirm('Spostare il lavoro e i pagamenti, movimenti e documenti collegati nel Cestino? Non compariranno più nei riepiloghi. Puoi ripristinarli entro 30 giorni.'))return;
  busy=true;b.disabled=true;
  try{
   const {error}=await igeaTrash('appointments',a.id);
   if(error)throw error;
   const linked=x=>String(x.appointment_id)===id;
   appointments=appointments.filter(x=>String(x.id)!==id);
   payments=payments.filter(x=>!linked(x));expenses=expenses.filter(x=>!linked(x));jobDocuments=jobDocuments.filter(x=>!linked(x));
   if(b.closest('#modal'))closeModal();renderAll();toast('Lavoro spostato nel Cestino');
  }catch(err){alert(err.message);}finally{busy=false;b.disabled=false;}
 }
}
function editFinishedFromPayments(a){
 const box=$('modalContent');
 box.innerHTML='<h2>Modifica lavoro terminato</h2><p class="sub">Incassi e rate già registrati non cambiano.</p>'+
 '<form data-finished-edit><label>Data<input name="date" type="date" required value="'+safe(a.date)+'"></label><label>Ora<input name="time" type="time" value="'+safe((a.time||'').slice(0,5))+'"></label>'+flow.amount(a)+'<label>Note<textarea name="notes">'+safe(a.notes||'')+'</textarea></label><div class="igea-detail-actions"><button type="button" class="secondary" onclick="closeModal()">Annulla</button><button type="submit" class="primary">Salva modifiche</button></div></form>';
 const form=box.querySelector('form');
 form.onsubmit=async e=>{
  e.preventDefault();if(busy)return;
  const btn=form.querySelector('[type=submit]');busy=true;btn.disabled=true;
  try{
   const amount=flow.check(a);if(amount===null)return;
   const changes={...amount,date:form.elements.date.value,time:form.elements.time.value||null,notes:form.elements.notes.value.trim()||null};
   let req=supabaseClient.from('appointments').update(changes).eq('id',a.id).eq('status','completato');
   if(a.updated_at)req=req.eq('updated_at',a.updated_at);
   const {data,error}=await req.select().single();
   if(error||!data)throw Error('Modifica non confermata. Riapri la scheda e riprova.');
   appointments=appointments.map(x=>String(x.id)===String(a.id)?data:x);
   renderAll();if(form.isConnected)flow.afterEdit(a.id);toast('Lavoro aggiornato');
  }catch(err){alert(err.message);}finally{busy=false;btn.disabled=false;}
 };
 $('modal').classList.add('modal-center');$('modal').classList.remove('hidden');
}
function openPaymentReceipt(a){
 const f=financial(a);if(f.residual<=0)return;
 const existing=f.jobPayments.filter(p=>getPaymentStatus(p)!=='pagato');
 if(existing.length){
  // Use the existing scheduled-payment controls rather than recording unallocated income.
  openJobFinance(a.id);return;
 }
 $('modal').classList.add('modal-center');$('modal').classList.remove('hidden');
 addJobMovement(a.id,'income');
 const field=$('jobMovementAmount');field.dataset.residualReceipt='true';field.max=String(f.residual);field.value=String(f.residual);
}
function renderJobs(){const q=($('igeaJobSearch')?.value||'').toLowerCase();const list=jobs().filter(a=>(filter==='all'||category(a)===filter)&&((findClient(a.client_id)?.name||'')+' '+a.date+' '+formatDate(a.date)+' '+(a.time||'')+' '+(a.amount||'')+' '+jobDisplayTitle(a,findClient(a.client_id))).toLowerCase().includes(q));$('igeaJobsList').innerHTML=list.map(a=>row(a)).join('')||'<div class="empty">Nessun lavoro in questa categoria.</div>';document.querySelectorAll('[data-job-filter]').forEach(b=>b.classList.toggle('selected',b.dataset.jobFilter===filter));}
function renderPaymentGroups(){const root=$('igeaPaymentGroups');if(!root)return;const groups={open:[],pending:[],paid:[]};for(const a of jobs())groups[category(a)].push(a);const list=groups[payFilter];root.innerHTML='<div class="igea-tabs" role="group" aria-label="Stato pagamenti">'+[['paid','Saldati'],['pending','Finiti da saldare'],['open','Lavori aperti']].map(([v,t])=>'<button data-pay-filter="'+v+'" class="'+(payFilter===v?'selected':'')+'">'+t+' <small>'+groups[v].length+'</small></button>').join('')+'</div><div class="igea-payment-summary" data-tap="residual" tabindex="0" role="button">'+list.reduce((s,a)=>s+financial(a).residual,0).toLocaleString('it-IT',{style:'currency',currency:'EUR'})+' <small>residuo della categoria</small></div>'+list.map(a=>row(a,true)).join('')+(list.length?'':'<div class="empty">Nessun lavoro in questa categoria.</div>');}
function openJob(id){const previousFocus=document.activeElement;const a=appointments.find(x=>String(x.id)===String(id));if(!a)return;flow.beforeJob(id);const c=findClient(a.client_id),f=financial(a);const pays=f.jobPayments||[],mov=f.jobMovements||[];const docs=(typeof jobDocuments!=='undefined'?jobDocuments:[]).filter(x=>String(x.appointment_id)===String(id));$('modalContent').innerHTML='<div class="igea-detail" data-current-job="'+safe(id)+'"><div class="igea-job-backbar"><button type="button" class="secondary igea-job-back" data-job-back>‹ Indietro</button></div><small>Scheda lavoro · '+safe(formatDate(a.date))+' · '+safe(a.time?.slice(0,5)||'Orario libero')+'</small><h2>'+safe(c?.name||'Cliente')+'</h2><p>'+safe(jobDisplayTitle(a,c))+'</p><span class="igea-state '+category(a)+'">'+(state(a)==='finished'?'Terminato':'Aperto')+' · '+(f.residual>0?'Da incassare':'Saldato')+'</span>'+paymentActions(a,f)+'<div class="igea-job-numbers"><span>Totale<b>'+money(f.total)+'</b></span><span>Incassato<b>'+money(f.collected)+'</b></span><span>Residuo<b>'+money(f.residual)+'</b></span><span>Spese<b>'+money(f.expenses)+'</b></span></div>'+window.igeaMargin(a,f)+'<h3>Pagamenti e rate</h3>'+(pays.map(p=>'<div class="igea-detail-line" data-tap="payment" tabindex="0" data-ref="'+safe(p.id)+'">'+safe(formatDate(p.due_date))+' · '+safe(paymentStatusLabel(p))+' <b>'+money(p.amount)+'</b></div>').join('')||'<p>Nessuna rata registrata</p>')+'<h3>Movimenti collegati</h3>'+(mov.map(m=>'<div class="igea-detail-line" data-tap="movement" tabindex="0" data-ref="'+safe(m.id)+'">'+safe(m.description||'Movimento')+' <b>'+money(m.amount)+'</b></div>').join('')||'<p>Nessun movimento</p>')+'<h3>Documenti e foto</h3><p>'+docs.length+' file collegati</p><div class="igea-detail-actions"><button class="primary" data-job-finance="'+safe(id)+'">Gestisci pagamenti</button><button class="secondary" data-job-docs="'+safe(id)+'">Apri documenti</button><button class="secondary" data-job-appointment="'+safe(id)+'">Apri appuntamento</button></div></div>';$('modal').classList.add('modal-center');$('modal').classList.remove('hidden');const back=$('modalContent').querySelector('[data-job-back]');$('modalContent').scrollTop=0;flow.top();back.onclick=()=>{if(flow.back())return;closeModal();if(previousFocus?.isConnected&&!$('modal').contains(previousFocus))previousFocus.focus({preventScroll:true});};back.focus({preventScroll:true});}
window.studioOpenJob=openJob;
function install(){const main=$('mainContent');if(!main||$('igeaJobs'))return;const section=document.createElement('section');section.id='igeaJobs';section.className='hidden';section.innerHTML='<div class="page-heading"><div><div class="eyebrow">IGEA IMPIANTI PRO</div><h1>Lavori e <span>cantieri</span></h1><p>Avanzamento, diario, costi e incassi per ogni intervento.</p></div><button class="primary" data-new="appointments">+ Nuovo lavoro</button></div><div class="igea-job-toolbar"><input id="igeaJobSearch" placeholder="Cerca cliente o lavoro" aria-label="Cerca lavori"><div class="igea-tabs">'+[['all','Tutti'],['open','Aperti'],['pending','Da saldare'],['paid','Saldati']].map(([v,t])=>'<button data-job-filter="'+v+'">'+t+'</button>').join('')+'</div></div><div id="igeaJobsList" class="igea-jobs-grid"></div>';main.appendChild(section);
const nav=$('navAppointments');if(nav){const b=nav.cloneNode(true);b.id='navJobs';b.dataset.page='jobs';b.removeAttribute('onclick');b.querySelector('span').textContent='Lavori';b.addEventListener('click',()=>window.showPage('jobs'));nav.parentNode.insertBefore(b,nav);}
const paymentList=$('paymentsList');if(paymentList){const wrap=document.createElement('div');wrap.id='igeaPaymentGroups';paymentList.parentNode.insertBefore(wrap,paymentList);paymentList.classList.add('hidden');}
const original=window.showPage;window.showPage=function(page){if(page==='jobs'){original('appointments');$('appointments').classList.add('hidden');$('igeaJobs').classList.remove('hidden');$('pageTitle').textContent='Lavori';document.querySelectorAll('[data-page]').forEach(b=>{const current=b.dataset.page==='jobs';b.classList.toggle('active',current);if(current)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});renderJobs();return;}section.classList.add('hidden');original(page);if(page==='payments')renderPaymentGroups();};

$('igeaJobSearch').addEventListener('input',flow.frame(renderJobs));
document.addEventListener('click',e=>{const b=e.target.closest('[data-pay-job],[data-job-filter],[data-pay-filter],[data-job-id],[data-job-finance],[data-job-docs],[data-job-appointment]');if(!b)return;if(b.dataset.payJob){void payAction(b.dataset.payJob,b.dataset.payAction,b);}else if(b.dataset.jobFilter){filter=b.dataset.jobFilter;renderJobs();}else if(b.dataset.payFilter){payFilter=b.dataset.payFilter;renderPaymentGroups();}else if(b.dataset.jobId){openJob(b.dataset.jobId);}else if(b.dataset.jobFinance){$('modal').classList.add('hidden');openJobFinance(b.dataset.jobFinance);}else if(b.dataset.jobDocs){$('modal').classList.add('hidden');openJobDocuments(b.dataset.jobDocs);}else if(b.dataset.jobAppointment){$('modal').classList.add('hidden');const a=appointments.find(x=>String(x.id)===b.dataset.jobAppointment);if(a?.status==='completato')openCompletedAppointmentDetail(a.id);else {flow.editFrom(b,a.id);editProgrammedAppointment(a.id);flow.top();}}});
window.addEventListener('igea:render',()=>{if(!section.classList.contains('hidden'))renderJobs();if(!$('payments').classList.contains('hidden'))renderPaymentGroups();});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install);else install();
})();
