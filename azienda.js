(()=>{
"use strict";
const esc=escapeHTML, euro=n=>cashFormatter.format(n), round=n=>Math.round((n+Number.EPSILON)*100)/100;
const total=(xs,f)=>xs.reduce((s,x)=>s+Number(f(x)||0),0);
const btn=(k,s,id="")=>`<button type="button" class="sButton" data-biz="${k}" data-ref="${esc(id)}">${esc(s)}</button>`;
const panel=(title,body)=>{const d=officina.panel(title,body);d.classList.add("biz");return d};
const row=(k,v)=>`<div class="sLine"><span>${esc(k)}</span><b>${esc(v)}</b></div>`;
const pct=v=>Math.min(100,Math.max(0,Number(v)||0));
const job=id=>appointments.find(a=>String(a.id)===String(id));
const goalKey="azienda-goal-v1";
const monthKey=()=>today().slice(0,7);
const options=()=>({target:0,week:[1,2,3,4,5],daily:8,...jobStore.get(goalKey)});
function ledger(){
 const rate=officina.rate(),rows=officina.entries(),work=[],closed=[];
 for(const a of appointments){
  if(a.status==="annullato")continue;
  const detail=jobStore.get(a.id),logs=detail.days||[],base=Math.max(0,round(Number(detail.hours||0)-total(logs,l=>l.hours)));
  for(const l of logs)work.push({date:l.date,h:Number(l.hours||0)+officina.accuracy([l])});
  if(base)work.push({date:a.date,h:base});
  if(a.status!=="completato")continue;
  const f=getJobFinancials(a),h=base+total(logs,l=>l.hours)+officina.accuracy(logs);
  closed.push({a,h,margin:round(f.total-f.expenses-round(h*rate)),defined:f.total>0});
 }
 function period(k){
  const cash=rows.filter(x=>x.date.startsWith(k)&&x.date<=today()),inc=round(total(cash,x=>Math.max(0,x.value))),out=round(total(cash,x=>Math.max(0,-x.value)));
  const hours=total(work,x=>x.date?.startsWith(k)&&x.date<=today()?x.h:0),labor=round(hours*rate);
  return {inc,out,hours,labor,profit:round(inc-out-labor),cash};
 }
 return {period,closed,rate};
}
function remaining(p){
 const now=new Date(today()+"T12:00:00"),m=now.getMonth();let n=0;
 while(now.getMonth()===m){if(p.week.includes(now.getDay()))n++;now.setDate(now.getDate()+1)}
 return n;
}
function company(){
 const {period,rate}=ledger(),m=period(monthKey()),o=options(),n=remaining(o),left=Math.max(0,round(o.target-m.profit));
 const d=panel("La mia azienda",`
 <div class="bizHero"><small>${esc(new Date(today()+"T12:00:00").toLocaleDateString("it-IT",{month:"long",year:"numeric"}))} · Utile stimato di cassa</small><strong>${euro(m.profit)}</strong>
 ${o.target?`<progress value="${pct(m.profit*100/o.target)}" max="100"></progress><p>${left?euro(left)+" da raggiungere":"Obiettivo raggiunto"} · obiettivo ${euro(o.target)}</p>`:'<p>Imposta un obiettivo mensile per calcolare il ritmo giornaliero.</p>'}
 ${btn("goal",o.target?"Modifica obiettivo":"Imposta obiettivo")}</div>
 <div class="bizActions">${btn("annual","Statistiche annuali")}${btn("estimate","Valuta un lavoro")}${btn("cycles","Manutenzioni")}${btn("month","Confronta mesi")}</div>
 ${o.target?row("Giorni di lavoro rimasti, oggi incluso",n)+row("Utile necessario al giorno",left?(n?euro(left/n):"Nessun giorno rimasto"):euro(0)):""}
 <div class="bizTiles">${[["Incassato",m.inc],["Spese",m.out],["Manodopera",m.labor],["Crediti totali",total(officina.credits(),x=>x.value)]].map(([l,v],i)=>'<div data-tap="'+["in","out","hours","credit"][i]+'" role="button" tabindex="0"><small>'+l+'</small><b>'+euro(v)+'</b></div>').join("")}</div>
 ${row("Ore registrate",round(m.hours).toLocaleString("it-IT")+" h")}
 ${row("Resa oraria di cassa",m.hours?euro((m.inc-m.out)/m.hours):"—")}
 ${row("Costo orario medio con spese",m.hours?euro((m.out+m.labor)/m.hours):"—")}
 <p class="sMuted">Incassi meno spese e ore a ${euro(rate)}. Prima delle imposte, IVA non scorporata. I crediti coprono tutti i periodi. Ore senza diario attribuite alla data del lavoro.</p>
`);
 d.onclick=e=>{
  const k=e.target.closest("[data-biz]")?.dataset.biz;
  if(k==="goal")goal(d);
  if(k==="estimate")estimate(o,n,left,rate);
  if(k==="annual")annual();
  if(k==="cycles")cycles();
  if(k==="month")officina.month();
 };
}
function goal(parent){
 const o=options(),d=panel("Obiettivo mensile",`<form><label>Utile desiderato dopo la manodopera (€)<input type="number" name="target" min="0" max="9999999" step=".01" required value="${o.target||""}"></label>
 <label>Ore di lavoro al giorno<input name="daily" type="number" required min=".5" max="24" step=".5" value="${o.daily}"></label>
 <p>Giorni lavorativi</p><div class="bizWeek">${["Lun","Mar","Mer","Gio","Ven","Sab","Dom"].map((s,i)=>`<label><input type="checkbox" name="dow" value="${(i+1)%7}" ${o.week.includes((i+1)%7)?"checked":""}><span>${s}</span></label>`).join("")}</div>
 <p class="sMuted">Vale per ogni mese. Il calcolo include oggi se selezionato e non esclude le festività. Inserisci 0 per disattivarlo.</p>
 <button class="primary">Salva obiettivo</button></form>`);
 d.querySelector("form").onsubmit=e=>{
  e.preventDefault();const f=new FormData(e.target),week=f.getAll("dow").map(Number);
  if(!week.length)return alert("Scegli almeno un giorno.");
  try{jobStore.write(goalKey,{week,target:+f.get("target"),daily:+f.get("daily")});d.close();parent.close();company()}catch(err){alert(err.message)}
 };
}
function estimate(o,n,left,rate){
 const d=panel("Valuta un lavoro",`<form>${[["h","Ore totali, viaggio incluso"],["cost","Materiali, viaggio e altri costi (€)"],["price","Prezzo che vuoi proporre (€)"]].map(([key,title])=>`<label>${title}<input type="number" min="0" step=".01" name="${key}"></label>`).join("")}</form><div class="bizCalc"></div><p class="sMuted">Simulazione privata. La soglia copre i costi indicati e la manodopera. L’obiettivo ripartisce l’utile mancante sulle ore disponibili nel mese. Usa importi omogenei per l’IVA.</p>`);
 const form=d.querySelector("form");
 form.oninput=()=>{
  const f=new FormData(form),h=+f.get("h"),cost=+f.get("cost"),price=+f.get("price"),min=cost+h*rate;
  d.querySelector(".bizCalc").innerHTML=!h||!form.checkValidity()?"":row("Soglia di copertura",euro(min))+(o.target&&n?row("Prezzo in linea con l’obiettivo",euro(min+left*h/(n*o.daily))):"")+(f.get("price")?row("Resa prima della manodopera",euro((price-cost)/h)+"/h")+row("Margine stimato",euro(price-min)):"");
 };form.onsubmit=e=>e.preventDefault();
}
function annual(){
 const {period,closed}=ledger(),year=Number(today().slice(0,4));
 const d=panel("Statistiche annuali",'<label>Anno<input type="number" min="1900" max="'+year+'" value="'+year+'"></label><div class="bizStats"></div>');
 const field=d.querySelector("input"),area=d.querySelector(".bizStats");
 function draw(){
  if(!field.checkValidity()||field.value.length!==4)return;
  const y=field.value,v=period(y),months=Array.from({length:12},(_,i)=>y+"-"+String(i+1).padStart(2,"0")).filter(k=>k<=monthKey()).map(k=>[k,period(k).profit]);
  const max=Math.max(1,...months.map(x=>Math.abs(x[1]))),byClient=new Map(),cats=new Map();
  const jobs=closed.filter(x=>x.a.date?.startsWith(y)&&x.a.date<=today()&&x.defined).sort((a,b)=>b.margin-a.margin);
  for(const {a,margin} of jobs)byClient.set(a.client_id,(byClient.get(a.client_id)||0)+margin);
  for(const x of v.cash.filter(x=>x.value<0))cats.set(x.category,(cats.get(x.category)||0)-x.value);
  const rank=(arr,type)=>arr.map(([id,value,label])=>`<button type="button" class="bizRank" data-ref="${esc(id)}" data-kind="${type}"><span>${esc(label)}</span><b>${euro(value)} ›</b></button>`).join("")||"<p>Nessun lavoro valorizzato.</p>";
  const sort=m=>Array.from(m).sort((a,b)=>b[1]-a[1]);
  area.innerHTML=`<div class="bizHero"><small>Utile stimato di cassa · ${y}</small><strong>${euro(v.profit)}</strong></div>
  ${row("Incassi",euro(v.inc))}${row("Uscite",euro(v.out))}${row("Ore",round(v.hours).toLocaleString("it-IT"))}${row("Manodopera",euro(v.labor))}
  <h3>Andamento mensile</h3>${months.map(([k,x])=>`<div class="bizBar" data-tap="period" role="button" tabindex="0" data-ref="${k}"><span>${new Date(k+"-01T12:00").toLocaleDateString("it-IT",{month:"short"})}</span><div><i style="width:${pct(Math.abs(x)*100/max)}%;background:${x<0?"#faac9d":"#dfc99e"}"></i></div><b>${euro(x)}</b></div>`).join("")}
  <h3>Spese per categoria</h3>${sort(cats).map(([k,x])=>'<div role="button" tabindex="0" data-tap="category" data-year="'+y+'" data-ref="'+esc(k)+'">'+row(k,euro(x))+"</div>").join("")||"Nessuna spesa."}
  <h3>Margine per cliente</h3><p class="sMuted">Lavori conclusi con prezzo, per data dell’intervento. Importo concordato meno spese collegate e ore valorizzate alla tariffa attuale. Le ore mancanti possono sovrastimare il margine.</p>
  ${rank(sort(byClient).map(([id,x])=>[id,x,clientName(id)]),"client")}
  <h3>Margine per lavoro</h3>${rank(jobs.map(({a,h,margin})=>[a.id,margin,clientName(a.client_id)+" · "+formatDate(a.date)+" · "+(h?euro(margin/h)+"/h":"ore mancanti")]),"job")}`;
 }
 field.onchange=draw;draw();
 area.onclick=e=>{const b=e.target.closest("[data-kind]");if(!b)return;d.close();document.querySelectorAll("dialog.biz[open]").forEach(x=>x.close());if(b.dataset.kind==="job")studioOpenJob(b.dataset.ref);else clientHistory(b.dataset.ref)};
}
function customer(list,belongs){
 const finished=list.filter(a=>a.status==="completato"&&getJobFinancials(a).total>0);
 let costs=0,value=0,h=0,missing=0;
 const materials=[];
 for(const a of list){
  const m=jobStore.get(a.id),f=getJobFinancials(a),hours=Number(m.hours||0)+officina.accuracy(m.days||[]);
  if(finished.includes(a)){costs+=f.expenses;value+=f.total;h+=hours;if(!hours)missing++}
  if(m.usedMaterials)materials.push(row(formatDate(a.date),m.usedMaterials));
  for(const x of f.jobMovements.filter(x=>x.type!=="income"&&/material/i.test(x.category)))materials.push(row(formatDate(x.date)+" · "+x.description,euro(x.amount)));
 }
 const paid=payments.filter(belongs).map(p=>[p.payment_date||p.due_date||"",paymentStatusLabel(p),euro(p.amount)]).concat(expenses.filter(belongs).map(x=>[x.date,x.description||"Movimento",euro((x.type==="income"?1:-1)*x.amount)])).sort((a,b)=>String(b[0]).localeCompare(String(a[0])));
 return `<div class="bizClient">${row("Margine lavori conclusi",euro(value-costs-round(h*officina.rate())))}${row("Spese collegate",euro(costs))}${row("Ore valorizzate",round(h).toLocaleString("it-IT")+" h")}<small>Solo lavori con prezzo, prima delle imposte. ${missing?missing+" senza ore registrate.":""}</small></div>
 <details><summary>Materiali utilizzati e acquisti</summary>${materials.join("")||"Nessun materiale registrato."}</details>
 <details><summary>Movimenti e rate · ${paid.length}</summary>${paid.map(([date,l,v])=>row((date?formatDate(date)+" · ":"")+l,v)).join("")||"Nessun movimento."}</details>`;
}
const types=["Verifica periodica","Allarme","Cancello automatico","Videosorveglianza","Impianto elettrico"];
function serviceFields(m){
 return `<div class="proFields"><label>Impianto<select id="serviceType">${types.map(x=>'<option '+(x===m.serviceType?'selected':'')+'>'+x+'</option>').join("")}</select></label><label>Ripeti<select id="serviceEvery">${[0,1,3,6,12,24].map(n=>'<option value="'+n+'" '+(+m.serviceEvery===n?'selected':'')+'>'+(n?n+" mesi":"Una volta")+'</option>').join("")}</select></label></div><small>La prima data di manutenzione attiva gli avvisi sette giorni prima. Conferma l’intervento per passare alla scadenza successiva.</small>`;
}
function cycles(){
 const d=panel("Manutenzioni",'<div class="bizCycles"></div><p class="sMuted">Configura data, impianto e frequenza nella scheda del lavoro. Gli avvisi compaiono in app da sette giorni prima. Per gli avvisi a app chiusa importa il file nel calendario. Riesporta dopo le modifiche.</p>'+btn("ics","Esporta manutenzioni"));
 const list=d.querySelector(".bizCycles");
 function draw(){
  const rows=appointments.filter(a=>a.status!=="annullato").map(a=>[a,jobStore.get(a.id)]).filter(([,m])=>m.service).sort((a,b)=>a[1].service.localeCompare(b[1].service));
  list.innerHTML=rows.map(([a,m])=>`<div class="sEntry"><small>${m.service<today()?"Scaduta · ":""}${formatDate(m.service)} · ${m.serviceEvery?"Ogni "+Number(m.serviceEvery)+" mesi":"Una volta"}</small><h3>${esc(clientName(a.client_id))}</h3><p>${esc(m.serviceType||types[0])}</p><div class="bizActions">${btn("job","Apri lavoro",a.id)}${btn("done","Eseguita",a.id)}</div></div>`).join("")||"Nessuna manutenzione programmata.";
 }
 draw();
 d.onclick=e=>{
  const b=e.target.closest("[data-biz]");if(!b)return;
  if(b.dataset.biz==="ics")return officina.calendar(true);
  const a=job(b.dataset.ref);if(!a)return;
  if(b.dataset.biz==="job"){d.close();document.querySelectorAll("dialog.biz[open]").forEach(x=>x.close());return studioOpenJob(a.id)}
  const m=jobStore.get(a.id);
  if(!m.service)return;
  let next="";
  if(m.serviceEvery){
   const date=new Date(today()+"T12:00"),day=date.getDate();
   date.setDate(1);date.setMonth(date.getMonth()+Number(m.serviceEvery));date.setDate(Math.min(day,new Date(date.getFullYear(),date.getMonth()+1,0).getDate()));
   next=[date.getFullYear(),String(date.getMonth()+1).padStart(2,"0"),String(date.getDate()).padStart(2,"0")].join("-");
  }
  if(!confirm("Confermi la manutenzione eseguita oggi? "+(next?"Prossima data "+formatDate(next):"L’avviso verrà chiuso.")))return;
  try{jobStore.write(a.id,{service:next,lastService:today()});renderAll();draw()}catch(err){alert(err.message)}
 };
}
function install(){
 const bar=document.querySelector(".opNav"),b=document.createElement("button");
 b.className="bizLaunch";b.type="button";b.onclick=company;
 b.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M3 21h18M5 18v-6h3v6m3 0V7h3v11m3 0V3h3v15"/></svg><span>La mia azienda</span><i>›</i>';
 bar.prepend(b);
}
window.azienda={customer,serviceFields,cycles,company};
document.addEventListener("DOMContentLoaded",install);
})();
