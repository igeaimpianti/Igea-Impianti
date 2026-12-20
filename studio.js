(()=>{
"use strict";
const $=id=>document.getElementById(id),esc=escapeHTML,byId=(list,id)=>list.find(x=>String(x.id)===String(id));
const dayKey=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
const at=s=>new Date(s+"T12:00:00"),shift=(s,i)=>{const d=at(s);d.setDate(d.getDate()+i);return dayKey(d);};
const label=(s,options)=>at(s).toLocaleDateString("it-IT",options);
const monthName=s=>label(s,{month:"long",year:"numeric"});
const cash=v=>cashFormatter.format(v),round=x=>Math.round(x*100)/100;
const button=(text,cmd,id="")=>`<button type="button" class="sButton" data-studio="${cmd}" data-target="${esc(id)}">${text}</button>`;
const mini=(label,value)=>`<div><small>${esc(label)}</small><b>${esc(value)}</b></div>`;
const line=(key,val)=>`<div class="sLine"><span>${esc(key)}</span><b>${esc(val)}</b></div>`;
const empty=message=>`<p class="sMuted">${esc(message)}</p>`;
function panel(title,body){
 const d=document.createElement("dialog");d.className="studioDialog";
 d.innerHTML=`<div class="sBar"><h2>${esc(title)}</h2><button class="sButton" aria-label="Chiudi" data-exit>${igeaCards.icon("exit")}</button></div><div class="sBody">${body}</div>`;
 d.querySelector("[data-exit]").onclick=()=>d.close();
 d.onclose=()=>d.remove();d.onkeydown=e=>{if(["Tab","Escape"].includes(e.key))e.stopPropagation();};
 document.body.append(d);d.showModal();return d;
}
function notify(text){toast(text);}
function entries(){
 return expenses.map(x=>({kind:"movement",id:x.id,date:x.date,desc:x.description||"Movimento",category:x.category||"Altre",client:findClient(x.client_id)?.name||"",value:Number(x.amount)*(x.type==="income"?1:-1)}))
 .concat(payments.filter(x=>getPaymentStatus(x)==="pagato").map(x=>({kind:"payment",id:x.id,date:x.payment_date||x.due_date,desc:"Pagamento",category:x.method||"Incasso",client:findClient(x.client_id)?.name||"",value:Number(x.amount)})))
 .filter(x=>x.date).sort((a,b)=>a.date.localeCompare(b.date));
}
function summary(list){
 const inc=round(list.reduce((t,x)=>t+Math.max(0,x.value),0)),out=round(list.reduce((t,x)=>t-Math.min(0,x.value),0));
 return {inc,out,net:round(inc-out)};
}
function receivables(){
 const done=appointments.filter(a=>a.status==="completato");
 const ids=new Set(done.map(a=>String(a.id)));
 return done.map(a=>({kind:"balance",id:a.id,date:a.date,value:getJobFinancials(a).residual,
  desc:jobDisplayTitle(a,findClient(a.client_id)),client:clientName(a.client_id)}))
 .concat(payments.filter(p=>getPaymentStatus(p)!=="pagato"&&!ids.has(String(p.appointment_id)))
 .map(p=>({kind:"payment",id:p.id,date:p.due_date,value:Number(p.amount||0),desc:p.description||"Rata",client:clientName(p.client_id)})))
 .filter(x=>x.value>0);
}
function ledger(type){
 const now=today(),debt=type==="credit";
 const rows=debt?receivables():entries().filter(x=>x.date>=now.slice(0,7)+"-01"&&x.date<=now&&(type==="in"?x.value>0:x.value<0));
 rows.sort((a,b)=>(debt?1:-1)*String(a.date||"").localeCompare(String(b.date||"")));
 const d=panel(({credit:"Crediti totali",in:"Incassato",out:"Spese"})[type],
 '<p class="sMuted">'+(debt?"Lavori conclusi e altre rate aperte":"Dal primo del mese a oggi")+'</p><input type="search" aria-label="Filtra movimenti" placeholder="Cerca cliente, voce o categoria"><div class="ledgerRows"></div>');
 const box=d.querySelector(".ledgerRows"),input=d.querySelector("input");
 function filter(){
  const query=input.value.trim().toLocaleLowerCase("it");
  const visible=rows.filter(x=>[x.client,x.desc,x.category,x.date&&formatDate(x.date),cash(Math.abs(x.value))].join(" ").toLocaleLowerCase("it").includes(query));
  box.innerHTML=line(visible.length===1?"1 voce":visible.length+" voci",cash(round(visible.reduce((n,r)=>n+Math.abs(r.value),0))))+
   (visible.map((r,i)=>'<button class="ledgerRow" data-row="'+i+'"><span><small>'+esc([r.date&&formatDate(r.date),r.client].filter(Boolean).join(" · "))+'</small><strong>'+esc(r.desc||r.category||"Lavoro")+'</strong></span><b>'+esc(cash(Math.abs(r.value)))+' ›</b></button>').join("")||empty("Nessuna voce trovata."));
  box.onclick=e=>{
   const b=e.target.closest("[data-row]");if(!b)return;
   const r=visible[b.dataset.row];openRecord(r.kind,r.id,b);
  };
 }
 input.oninput=filter;filter();
}
function overview(){
 const date=today(),start=date.slice(0,7)+"-01",prev=shift(start,-1),rows=entries();
 const m=summary(rows.filter(x=>x.date>=start&&x.date<=date)),old=summary(rows.filter(x=>x.date.startsWith(prev.slice(0,7))&&x.date<=prev.slice(0,8)+String(Math.min(Number(date.slice(-2)),Number(prev.slice(-2)))).padStart(2,"0")));
 const debt=round(receivables().reduce((sum,r)=>sum+r.value,0));
 const delta=round(m.net-old.net);
 $("sOverview").innerHTML=`<div class="sBar"><span class="sLabel">CASSA · ${monthName(date).toUpperCase()}</span>${button("Report PDF","report")}</div>
 <div class="sAmount" role="button" tabindex="0" data-tap="month">${cash(m.net)}</div><p class="sMuted">${delta>0?"+":""}${cash(delta)} rispetto a ${monthName(prev)} (a parità di giorni)</p>
 <div class="sMetrics">${mini("Incassato",cash(m.inc))}${mini("Spese",cash(m.out))}${mini("Crediti totali",cash(debt))}</div>
 <small>Saldo fino a oggi. I crediti comprendono i lavori conclusi da saldare e le altre rate aperte.</small><div style="margin-top:12px"><svg class='sIcon' viewBox='0 0 24 24' aria-hidden='true'><path d='M3 7h18v13H3zM8 7V4h8v3M3 12h18m-10 0v2h2v-2'/></svg> ${button("Lavori e cantieri","jobs")}</div>`;
 $("sOverview").querySelectorAll(".sMetrics>div").forEach((el,i)=>{
  const b=document.createElement("button");b.type="button";b.className="ledgerLink";
  b.append(...el.childNodes);b.querySelector("small").append(" ›");
  b.onclick=()=>ledger(["in","out","credit"][i]);el.append(b);
 });
}
function dashboardPlan(key){
 const now=today();
 const planned=appointments.filter(a=>a.status==="programmato"&&a.date);
 const pending=payments.filter(p=>p.due_date&&getPaymentStatus(p)!=="pagato");
 const rows=(label)=>planned.filter(a=>a.date===label).sort((a,b)=>(a.time||"25").localeCompare(b.time||"25")).map(a=>({kind:"appointment",id:a.id,label:clientName(a.client_id),detail:formatDate(a.date)+(a.time?" · "+a.time.slice(0,5):"")}));
 const stock=planned.filter(a=>a.date>=now&&String(jobStore.get(a.id).materialsToBuy||"").trim()).map(a=>({kind:"materials",id:a.id,label:clientName(a.client_id),detail:jobStore.get(a.id).materialsToBuy}));
 const callbacks=deadlines().filter(x=>x.kind==="quote"&&x.date<=shift(now,3)).map(x=>({kind:"quote",id:x.record,label:x.title,detail:formatDate(x.date)}));
 const receipts=days=>pending.filter(p=>p.due_date>=now&&p.due_date<=shift(now,days-1)).sort((a,b)=>a.due_date.localeCompare(b.due_date)).map(p=>({kind:"payment",id:p.id,label:clientName(p.client_id||byId(appointments,p.appointment_id)?.client_id),detail:formatDate(p.due_date)+" · "+cash(Number(p.amount||0)),value:Number(p.amount||0)}));
 const all={today:["Oggi",rows(now)],tomorrow:["Domani",rows(shift(now,1))],stock:["Materiali da acquistare",stock],callbacks:["Clienti da richiamare",callbacks],week:["Incassi previsti · 7 giorni",receipts(7),true],month:["Incassi previsti · 30 giorni",receipts(30),true]};
 return key?all[key]:all;
}
function renderPlan(){
 const el=$("sPlan");
 if(!currentUser){el.hidden=true;return;}
 el.hidden=false;
 const plans=dashboardPlan(),keys=Object.keys(plans);
 el.innerHTML='<h2>Pianifica il tuo lavoro</h2><div class="grid2">'+keys.map(key=>{
  const [title,rows,amount]=plans[key];
  return button('<span>'+esc(title)+'</span><b>'+esc(amount?cash(rows.reduce((n,r)=>n+r.value,0)):rows.length)+' ›</b>',"planList",key);
 }).join("")+'</div>';
}
function showPlan(key){
 const config=dashboardPlan(key);if(!config)return;
 const [title,rows]=config;
 const d=panel(title,(rows.map((r,i)=>'<button type="button" class="dueRow" data-plan-row="'+i+'"><span><strong>'+esc(r.label)+'</strong><small>'+esc(r.detail)+'</small></span><i aria-hidden="true">›</i></button>').join("")||empty("Nessuna voce in questo elenco.")));
 d.onclick=e=>{const el=e.target.closest("[data-plan-row]");if(!el)return;const row=rows[Number(el.dataset.planRow)];
  if(row.kind==="materials"){const a=byId(appointments,row.id);if(!a)return;d.close();site(a);$("sMaterials")?.focus();}
  else openRecord(row.kind,row.id,el);
 };
}
function report(){
 const d=panel("Resoconto di cassa",`<div class="sPair"><label>Periodo<select id="sPeriod"><option value="month">Mese</option><option value="year">Anno</option></select></label>
 <label>Anno<select id="sYear">${[...new Set([today(),...entries().map(r=>r.date)].map(x=>x.slice(0,4)))].sort().reverse().map(y=>`<option>${esc(y)}</option>`).join("")}</select></label></div>
 <label id="sMonths">Mese<select id="sMonth">${Array.from({length:12},(_,i)=>`<option value="${String(i+1).padStart(2,"0")}">${new Date(2026,i,1).toLocaleString("it-IT",{month:"long"})}</option>`).join("")}</select></label>
 <div id="sReportTotals"></div><button id="sDownload" class="primary">Scarica PDF</button><div id="sLines"></div>`);
 $("sYear").value=today().slice(0,4);$("sMonth").value=today().slice(5,7);
 function draw(){
  const monthly=$("sPeriod").value==="month";
  $("sMonths").hidden=!monthly;
  const period=$("sYear").value+(monthly?"-"+$("sMonth").value:""),rows=entries().filter(x=>x.date.startsWith(period)),s=summary(rows);
  $("sReportTotals").innerHTML=line("Entrate",cash(s.inc))+line("Uscite",cash(s.out))+line("Saldo di cassa",cash(s.net))+empty(rows.length+" movimenti · IVA non scorporata");
  $("sLines").innerHTML=rows.map(x=>line(formatDate(x.date)+" · "+[x.client,x.desc].filter(Boolean).join(" · "),cash(x.value))).join("");
  $("sDownload").onclick=()=>{try{exportPdf(period,rows,s);}catch(e){alert("PDF non disponibile. Ricarica l’app e riprova.");}};
 }
 d.onchange=draw;draw();
}
function exportPdf(period,rows,s){
 const doc=new jspdf.jsPDF({unit:"mm",format:"a4",compress:true});
 const title=period.length===4?period:monthName(period+"-01"),navy=[14,35,63],blue=[21,88,174];
 const fmt=x=>cash(x).replace(/[\u00a0\u202f]/g," ");
 const table={margin:{top:34,left:14,right:14,bottom:22},theme:"striped",styles:{fontSize:8.5,cellPadding:2.5,textColor:navy,overflow:"linebreak"},headStyles:{fillColor:blue,textColor:255},rowPageBreak:"avoid"};
 doc.setFont("helvetica","bold");
 [s.inc,s.out,s.net].forEach((value,i)=>{
  const x=14+i*62;doc.setFillColor(232,241,253);doc.roundedRect(x,33,58,22,2,2,"F");doc.setTextColor(...navy);
  doc.setFontSize(8);doc.text(["ENTRATE","USCITE","SALDO DI CASSA"][i],x+4,40);
  doc.setFontSize(13);doc.text(fmt(value),x+4,49,{maxWidth:51});
 });
 doc.setFontSize(9);doc.text("Movimenti registrati e pagamenti incassati. IVA non scorporata. Saldo prima di imposte e costi non registrati.",14,63,{maxWidth:180});
 let y=73;
 if(period.length===4){
  const months=Array.from({length:12},(_,i)=>period+"-"+String(i+1).padStart(2,"0"));
  doc.autoTable({...table,startY:y,head:[["Mese","Entrate","Uscite","Saldo"]],body:months.map(m=>{
   const t=summary(rows.filter(r=>r.date.startsWith(m)));return [monthName(m+"-01"),fmt(t.inc),fmt(t.out),fmt(t.net)];
  }),columnStyles:{1:{halign:"right"},2:{halign:"right"},3:{halign:"right"}}});
  y=doc.lastAutoTable.finalY+10;
 }
 doc.autoTable({...table,startY:y,head:[["Data","Cliente / causale","Categoria","Entrate","Uscite"]],body:rows.map(r=>[formatDate(r.date),[r.client,r.desc].filter(Boolean).join("\n"),r.category,r.value>=0?fmt(r.value):"",r.value<0?fmt(-r.value):""]),
 columnStyles:{0:{cellWidth:25},1:{cellWidth:65},2:{cellWidth:34},3:{cellWidth:29,halign:"right"},4:{cellWidth:29,halign:"right"}}});
 const n=doc.getNumberOfPages();
 for(let i=1;i<=n;i++){
  doc.setPage(i);doc.setFillColor(...navy);doc.rect(0,0,210,24,"F");doc.setFont("helvetica","bold");doc.setTextColor(255);doc.setFontSize(14);doc.text("IGEA IMPIANTI",14,15);doc.setFontSize(10);doc.text("RESOCONTO   /   "+title.toUpperCase(),196,15,{align:"right"});
  doc.setTextColor(71,98,125);doc.setFontSize(8);doc.text("Uso interno    /    "+formatDate(today()),14,287);doc.text(i+" di "+n,196,287,{align:"right"});
 }
 doc.save("IGEA-Cassa-"+period+".pdf");
}
let selected=today(),view="month";
function calendar(){
 const d=at(selected),start=selected.slice(0,7)+"-01";
 const first=view==="month"?shift(start,-((at(start).getDay()+6)%7)):view==="week"?shift(selected,-((d.getDay()+6)%7)):selected;
 const days=view==="month"?Math.ceil(((at(start).getDay()+6)%7+new Date(d.getFullYear(),d.getMonth()+1,0).getDate())/7)*7:view==="week"?7:1;
 const dates=Array.from({length:days},(_,i)=>shift(first,i));
 const jobs=appointments.filter(a=>a.status!=="annullato").sort((a,b)=>(a.date+(a.time||"24")).localeCompare(b.date+(b.time||"24")));
 const sequence=view==="week"?dates:[selected];
 const names={day:"Giorno",week:"Settimana",month:"Mese"};
 const cell=date=>{
  const list=jobs.filter(a=>a.date===date);
  return `<button data-date="${date}" aria-pressed="${date===selected}" aria-label="${formatDate(date)}, ${list.length} appuntamenti" class="${date===today()?"isToday":""} ${date.slice(0,7)!==selected.slice(0,7)?"dim":""}">${Number(date.slice(-2))}<i>${list.length||""}</i></button>`;
 };
 $("sCalendar").innerHTML=`<div class="sBar"><div class="sViews">${Object.entries(names).map(([v,n])=>`<button data-view="${v}" aria-pressed="${view===v}">${n}</button>`).join("")}</div>${button("Oggi","today")}</div>
 <div class="sBar sDateNav"><button aria-label="Precedente" data-step="-1">‹</button><b>${view==="day"?label(selected,{weekday:"short",day:"numeric",month:"long"}):monthName(selected)}</b><button aria-label="Successivo" data-step="1">›</button></div>
 ${view==="day"?"":`<div class="sDays">${["L","M","M","G","V","S","D"].map(x=>"<small>"+x+"</small>").join("")}${dates.map(cell).join("")}</div>`}
 <div class="sBar"><b>${view==="week"?"Impegni della settimana":formatDate(selected)}</b>${button("+ Appuntamento","plan",selected)}</div>
 ${sequence.map(date=>jobs.filter(a=>a.date===date).map(a=>`<button class="sSlot" data-job-id="${esc(a.id)}"><b>${view==="week"?label(date,{weekday:"short",day:"numeric"})+" · ":""}${esc(a.time?.slice(0,5)||"—")}</b><span>${esc(clientName(a.client_id))}<small>${esc(a.notes||a.title||"Intervento")}</small>${officina.slot(a)}</span><i>${a.status==="completato"?"✓":"›"}</i></button>`).join("")).join("")||empty("Nessun impegno in questo periodo.")}`;
}
function changeDate(b){
 if(b.dataset.date)selected=b.dataset.date;
 if(b.dataset.view)view=b.dataset.view;
 if(b.dataset.step){
  const step=Number(b.dataset.step),d=at(selected);
  if(view==="month"){
   const day=d.getDate();d.setDate(1);d.setMonth(d.getMonth()+step);
   d.setDate(Math.min(day,new Date(d.getFullYear(),d.getMonth()+1,0).getDate()));selected=dayKey(d);
  }else selected=shift(selected,step*(view==="week"?7:1));
 }
 calendar();
}


const DEFAULT_LABOR_RATE=15;
function laborRate(){
 const saved=jobStore.get("settings-labor-v1").hourly;
 return typeof saved==="number"&&Number.isFinite(saved)&&saved>=0?saved:DEFAULT_LABOR_RATE;
}
function site(a,prior=null){
 const db=jobStore.get(a.id),f=getJobFinancials(a),done=a.status==="completato";
 const source=prior||db;
 let extras=structuredClone(source.extras||[]),days=structuredClone(source.days||[]);
 const base=round(f.total-extras.reduce((n,x)=>n+x.value,0));
 if($("sSiteMoney"))return;
 const d=panel("Cantiere",`${officina.tools(a)}<div class="sHero"><small>${esc(formatDate(a.date))} · ${done?"Completato":"In corso"}</small><h3>${esc(clientName(a.client_id))}</h3><p>${esc(a.notes||a.title)}</p><div id="sSiteMoney"></div></div>
 <div class="sPair"><label>Importo iniziale (€)<input type="number" step=".01" required min="0" id="sBase" value="${base}" ${done?"disabled":""}></label>
 <label>Avanzamento <b id="sPct"></b><input type="range" min="0" max="100" step="1" id="sProgress" value="${done?100:Number(source.progress||0)}" ${done?"disabled":""}></label></div>
 <h3>Extra concordati</h3><div id="sExtras"></div>
 ${done?empty("Per i lavori conclusi gli importi sono consultabili dalla scheda pagamenti."):'<div class="sPair"><label>Lavorazione<input id="sExtraName"></label><label>Importo (€)<input type="number" step=".01" min=".01" id="sExtraValue"></label></div>'+button("+ Aggiungi extra","extra")}
 <h3>Materiali e altre spese</h3><div id="opCosts">${f.jobMovements.filter(x=>x.type!=="income").map(x=>line(formatDate(x.date)+" · "+x.description,cash(x.amount))).join("")||empty("Nessuna spesa collegata.")}</div>
 <label>Materiali da acquistare<textarea id="sMaterials" maxlength="1600" placeholder="Indica solo quello che manca per questo cantiere">${esc(source.materialsToBuy||"")}</textarea></label>
 <label>Materiali utilizzati<textarea id="bizUsed" maxlength="4000" placeholder="Quantità, prodotti e modelli">${esc(source.usedMaterials||"")}</textarea></label>
 <h3>Diario fotografico</h3><div id="sDiary"></div>
 <div class="sPair"><label>Giornata<input id="sDay" type="date" value="${today()}"></label><label>Ore sul posto<input id="sHours" type="number" max="24" min="0" step=".01"></label></div>
 <label>Viaggio effettivo (min, andata e ritorno)<input id="opTrip" type="number" step="1" min="0" max="1440" placeholder="0"></label><small>Alle ore sul posto si aggiunge il viaggio. Registra carburante e pedaggi in Spesa una sola volta.</small>
 <label>Attività svolte<textarea id="sNote" placeholder="Descrivi l’intervento"></textarea></label>
 <label>Foto della giornata<input id="sImages" type="file" accept="image/*" multiple></label>
 ${button("+ Aggiungi giornata","dayadd")}
 <p class="sMuted" id="sSiteNote">Ore mostrate al centesimo. Non reinserire il tempo già cronometrato. Le foto vengono caricate nell’album quando salvi.</p>
 <div class="sSave"><button id="sCommit" class="primary">Salva cantiere</button><small data-sync-status>${esc(jobStore.status())}</small></div>`);
 const original=Number(source.hours||0)-(source.days||[]).reduce((n,x)=>n+x.hours,0);
 const total=()=>round(Number($("sBase").value)+extras.reduce((s,x)=>s+x.value,0));
 const hours=()=>round(Math.max(0,original)+days.reduce((s,x)=>s+x.hours,0));
 function draw(){
  const price=total(),rate=laborRate(),exact=hours()+officina.accuracy(days),labor=round(exact*rate),margin=round(price-f.expenses-labor);
  $("sPct").textContent=$("sProgress").value+"%";
  $("sSiteMoney").innerHTML=`<div class="sMetrics">${mini("Concordato",cash(price))}${mini("Incassato",cash(f.collected))}${mini("Residuo",cash(Math.max(0,price-f.collected)))}</div>
  ${line("Spese registrate",cash(f.expenses))}
  ${line("Viaggio incluso",days.reduce((n,x)=>n+Number(x.travel||0),0)+" min")}
  ${line("Resa oraria prima della manodopera",hours()&&price?cash((price-f.expenses)/exact):"—")}
  ${line("Margine per ora",hours()&&price?cash(margin/exact):"—")}
  ${line("Manodopera · "+hours()+" h × "+cash(rate),cash(labor))}
  ${line(price?"Margine stimato · "+(100*margin/price).toLocaleString("it-IT",{maximumFractionDigits:1})+"%":"Margine stimato",cash(margin))}
  ${!hours()?empty("Aggiungi le ore al diario per includere la manodopera."):""}
  ${price<f.collected?line("Eccedenza incassata",cash(f.collected-price)):""}<small>Importi registrati, prima di imposte e costi generali. IVA non scorporata.</small>`;
  $("sExtras").innerHTML=extras.map((x,i)=>line(x.name,cash(x.value))+(done?"":button("Rimuovi","removeExtra",i))).join("")||empty("Nessun extra.");
  $("sDiary").innerHTML=days.map((x,i)=>`<div class="sEntry">${line(formatDate(x.date),x.hours+" h"+(x.travel?" · viaggio "+Number(x.travel)+" min":""))}<p>${esc(x.note)}</p>${x.paths?.length?button("Vedi "+x.paths.length+" foto","dailyPhotos",i):""}${x.files?.length?empty(x.files.length+" foto da caricare"):""}${button("Rimuovi voce","removeDay",i)}</div>`).join("")||empty("Aggiungi la prima giornata.");
 }
 draw();$("sBase").oninput=$("sProgress").oninput=draw;
 let saving=false,dirty=false;
 const localKey="igea.site.1."+currentUser.id+"."+a.id;
 const inputs=()=>Array.from(d.querySelectorAll("textarea[id],input[id]:not([type=file])"));
 const msg=$("sSiteNote"),tip=msg.textContent,photos=custodia.attach(localKey,d);
 function stash(){
  dirty=true;
  const record={photoToken:photos.track(days),at:Date.now(),version:db.change,price:f.total,extras,
   days:days.map(({files,...v})=>v),fields:Object.fromEntries(inputs().map(x=>[x.id,x.value]))};
  try{localStorage.setItem(localKey,JSON.stringify(record));msg.textContent="Bozza su questo dispositivo. "+tip;return true;}
  catch{msg.textContent="Copia locale non riuscita. Salva il cantiere prima di uscire.";}
 }
 try{
  const prev=JSON.parse(localStorage.getItem(localKey)||"null");
  if(prev&&Date.now()-prev.at<2592000000){
   if(prev.version===db.change&&prev.price===f.total){
    if(confirm("Riprendere la bozza del cantiere? Controlla le foto prima di salvare.")){
     extras=prev.extras;days=prev.days;
     for(const el of inputs())if(Object.hasOwn(prev.fields,el.id))el.value=prev.fields[el.id];
     dirty=true;draw();if(prev.photoToken)photos.restore(days,prev.photoToken).then(draw);
    }
   }else msg.textContent="Il cantiere è cambiato dopo l’ultima bozza. Sono visibili i dati salvati.";
  }else if(prev)localStorage.removeItem(localKey);
 }catch{}
 if(prior){dirty=true;msg.textContent="Versione precedente in anteprima. È mantenuto il totale economico attuale.";d.querySelector("h2").textContent="Ripristina cantiere";}
 d.oninput=stash;
 $("sImages").onchange=()=>{
  const count=$("sImages").files.length;
  d.querySelector('[data-op="photo"]').lastChild.textContent=count?count+" foto scelte":"Foto";
  if(count)$("sImages").scrollIntoView({block:"center"});
 };
 officina.tick();
 d.addEventListener("click",e=>{
  const cmd=e.target.closest("[data-op]")?.dataset.op;if(!cmd||saving)return;
  try{
   if(cmd==="photo"){$("sImages").click();return;}
   if(cmd==="cost")return officina.expense(a,panel,()=>{
    Object.assign(f,getJobFinancials(a));
    $("opCosts").innerHTML=f.jobMovements.filter(x=>x.type!=="income").map(x=>line(formatDate(x.date)+" · "+x.description,cash(x.amount))).join("");
    draw();renderAll();if($("modalContent").querySelector(".igea-detail"))window.studioOpenJob(a.id);
   });
   if(cmd==="material"||cmd==="hours"){
    const input=$(cmd==="material"?"sMaterials":"sHours");input.focus();input.scrollIntoView({block:"center"});return;
   }
   officina.timer(cmd,(rows,token)=>{
    if(days.some(x=>x.session===token))return stash();
    if(rows.some(r=>days.filter(x=>x.date===r.date).reduce((s,x)=>s+x.hours,0)+r.hours>24))throw Error("Oltre 24 ore nel diario. Controlla le voci della giornata.");
    days.unshift(...rows);draw();const ok=stash();
    if(ok)notify("Tempo nel diario. Premi Salva cantiere.");return ok;
   });
  }catch(err){alert(err.message)}
 });
 d.oncancel=e=>{if(saving||(dirty&&!confirm("Uscire senza salvare il cantiere?")))e.preventDefault();};
 d.querySelector("[data-exit]").onclick=()=>{if(!saving&&(!dirty||confirm("Uscire senza salvare il cantiere?")))d.close();};
 function addExtra(){
  const name=$("sExtraName"),v=$("sExtraValue");
  if(!name.value.trim()||!v.value||!v.reportValidity()){alert("Inserisci nome e importo dell’extra.");return false;}
  extras.push({name:name.value.trim(),value:Number(v.value)});name.value=v.value="";return true;
 }
 function addDay(){
  const h=$("sHours"),note=$("sNote"),date=$("sDay"),files=Array.from($("sImages").files);
  const trip=$("opTrip"),travel=Number(trip.value),duration=round(Number(h.value)+travel/60);
  if(!date.value||!h.reportValidity()||!trip.reportValidity()||(!note.value.trim()&&!files.length&&!duration)){alert("Indica la data e almeno un’attività, le ore o una foto.");return false;}
  if(days.filter(x=>x.date===date.value).reduce((s,x)=>s+x.hours,0)+duration>24){alert("Controlla le ore della giornata.");return false;}
  days.unshift({date:date.value,hours:duration,travel,note:note.value.trim(),files,paths:[]});trip.value=note.value=h.value=$("sImages").value="";$("sImages").onchange();return true;
 }
 d.addEventListener("click",async e=>{
  const b=e.target.closest("[data-studio]");if(!b)return;
  const i=Number(b.dataset.target);
  switch(b.dataset.studio){
   case "extra":if(!addExtra())return;break;
   case "dayadd":if(!addDay())return;break;
   case "removeExtra":extras.splice(i,1);break;
   case "removeDay":if(!confirm("Rimuovere la voce dal diario? Le foto caricate resteranno nella galleria."))return;days.splice(i,1);break;
   case "dailyPhotos":{
    const paths=days[i].paths,urls=await gallerySign(paths,()=>d.open);
    const photos=paths.filter(p=>urls.has(p)).map(path=>`<img loading="lazy" src="${esc(urls.get(path))}" alt="Foto della giornata">`).join("");
    panel("Foto del "+formatDate(days[i].date),'<div class="sPictures">'+(photos||empty("Foto non disponibili."))+'</div>');return;
   }
   default:return;
  }
  dirty=true;draw();stash();
 });
 $("sCommit").onclick=async()=>{
  if(saving||!$("sBase").reportValidity())return;
  if(!done&&($("sExtraName").value||$("sExtraValue").value)&&!addExtra())return;
  if(($("opTrip").value||$("sHours").value||$("sNote").value||$("sImages").files.length)&&!addDay())return;
  draw();
  const price=total();
  if(!done&&price!==f.total&&!confirm("Aggiornare l’importo concordato del lavoro a "+cash(price)+"? I pagamenti registrati resteranno invariati."))return;
  stash();saving=true;d.inert=true;
  try{
   if(jobStore.get(a.id).change!==db.change)throw Error("La scheda è stata aggiornata. Riaprila per vedere le modifiche.");
   for(const day of days.filter(x=>x.files?.length)){
    const album=await galleryEnsureJobAlbum(a);
    const result=await galleryUpload(day.files,album,a.id);
    day.paths.push(...result.uploaded.map(x=>x.path));
    day.files=day.files.filter(file=>!result.uploaded.some(u=>u.file===file));
    stash();if(result.errors.length)throw Error(result.errors.join(" · "));
   }
   if(!done&&price!==f.total&&Number(a.amount)!==price){
    const req=supabaseClient.from("appointments").update({amount:price}).eq("id",a.id).eq("status","programmato");
    const result=await (a.amount==null?req.is("amount",null):req.eq("amount",a.amount)).select("id,amount,updated_at").single();
    if(result.error||!result.data)throw Error("Importo non aggiornato. Controlla la rete o eventuali modifiche da un altro dispositivo.");
    a.amount=result.data.amount;a.updated_at=result.data.updated_at;
   }
   jobStore.write(a.id,{base:Number($("sBase").value),progress:Number($("sProgress").value),extras,usedMaterials:$("bizUsed").value.trim(),materialsToBuy:$("sMaterials").value.trim(),hours:hours(),days:days.map(({files,...v})=>v)});
   photos.clear();try{localStorage.removeItem(localKey)}catch{}
   d.close();renderAll();window.studioOpenJob(a.id);notify("Cantiere salvato sul dispositivo.");
  }catch(err){alert(err.message);draw();}finally{d.inert=false;saving=false;}
 };
}


window.studioGallery=(album,items,grid)=>{
 const bar=document.createElement("div");bar.className="sPhotoTools";
 grid.before(bar);
 const selected=new Set();
 let picking=false;
 function draw(){
  bar.innerHTML=picking?`<div class="sBar"><b>${selected.size} selezionate</b>${button("Fine","endPick")}</div>
  <div class="sPair">${button("Copertina","cover") }${button("Sposta","move") }${button("Prima / dopo","compare") }${button("Scarica ZIP","selectedZip")}</div>`:button("Seleziona foto","pick");
  for(const [cmd,disabled] of [["cover",selected.size!==1],["move",!selected.size],["compare",selected.size!==2],["selectedZip",!selected.size]]){
   const b=bar.querySelector('[data-studio="'+cmd+'"]');if(b)b.disabled=disabled;
  }
  grid.classList.toggle("sPicking",picking);
  [...grid.children].forEach((box,i)=>{
   box.classList.toggle("sChosen",selected.has(i));
   const img=box.querySelector("img");
   if(img){if(picking)img.setAttribute("aria-pressed",selected.has(i));else img.removeAttribute("aria-pressed");}
   box.dataset.num=selected.has(i)?String([...selected].indexOf(i)+1):"";
  });
 }
 function choose(e){
  if(!picking||e.type==="keydown"&&!["Enter"," "].includes(e.key))return;
  const tile=e.target.closest(".gallery-tile");if(!tile)return;
  e.stopPropagation();e.preventDefault();
  const i=[...grid.children].indexOf(tile);
  if(selected.has(i))selected.delete(i);else selected.add(i);
  draw();
 }
 grid.addEventListener("click",choose,true);grid.addEventListener("keydown",choose,true);
 bar.onclick=async e=>{
  const b=e.target.closest("button");if(!b)return;
  const group=[...selected].map(i=>items[i]);
  try{
   switch(b.dataset.studio){
    case "pick":picking=true;break;
    case "endPick":picking=false;selected.clear();break;
    case "cover":
     if(group[0].raw)throw Error("Scegli una foto visualizzabile.");
     jobStore.write("cover-"+album.id,{path:group[0].storagePath});
     notify("Copertina aggiornata");selected.clear();picking=false;break;
    case "compare":{
     if(group.some(x=>x.raw))throw Error("Scegli due foto visualizzabili.");
     const d=panel("Prima / dopo",`<div class="sCompare"><img src="${esc(group[1].url)}" alt="Dopo"><img src="${esc(group[0].url)}" alt="Prima"><i></i></div><input aria-label="Confronta le foto" type="range" min="0" max="100" value="50"><div class="sBar"><b>Prima</b>${button("Inverti","invert")}<b>Dopo</b></div>`);
     d.querySelector("input").oninput=e=>d.style.setProperty("--split",e.target.value+"%");
     d.querySelector("[data-studio]").onclick=()=>{const [a,b]=d.querySelectorAll("img");[a.src,b.src]=[b.src,a.src];};return;
    }
    case "move":{
     b.disabled=true;
     const res=await supabaseClient.from("photo_albums").select("id,title").order("created_at",{ascending:false});
     if(res.error)throw res.error;
     const choices=res.data.filter(x=>x.id!==album.id);
     if(!choices.length)throw Error("Crea un altro album per spostare le foto.");
     const d=panel("Sposta "+group.length+" foto",`<label>Album di destinazione<select>${choices.map((x,i)=>`<option value="${i}">${esc(galleryAlbumDisplayTitle(x.title))}</option>`).join("")}</select></label><p>Le foto usciranno dall’album attuale e seguiranno l’associazione al lavoro della destinazione.</p><button class="primary">Conferma spostamento</button>`);
     d.querySelector(".primary").onclick=async()=>{
      const dest=choices[Number(d.querySelector("select").value)];
      d.inert=true;
      try{
       const linked=galleryLinkedWork(dest);
       const result=await supabaseClient.from("gallery_photos").update({album_id:dest.id,appointment_id:linked?.id||null}).eq("album_id",album.id).in("id",group.map(x=>x.id)).select("id");
       if(result.error)throw result.error;
       if(group.some(x=>x.storagePath===jobStore.get("cover-"+album.id).path))jobStore.write("cover-"+album.id,{path:null});
       d.close();
       if(result.data.length!==group.length)alert("Spostate "+result.data.length+" foto su "+group.length+". Verifica la galleria.");
       else notify("Foto spostate");
       await galleryRender();
      }catch(err){alert(err.message);}finally{d.inert=false;}
     };break;
    }
    case "selectedZip":
     bar.inert=true;
     await galleryArchive(album,group.map(x=>({storage_path:x.storagePath,name:x.name})),()=>grid.isConnected,t=>b.textContent=t);
     break;
   }
  }catch(err){alert(err.message);}
  finally{bar.inert=false;draw();}
 };
 draw();
};
function clientExtras(c){
 const id=String(c.id),jobs=appointments.filter(x=>String(x.client_id)===id).sort((a,b)=>String(b.date).localeCompare(String(a.date))),jobIds=new Set(jobs.map(x=>String(x.id)));
 const belongs=x=>String(x.client_id)===id||jobIds.has(String(x.appointment_id));
 const quotes=window.studioQuotes().filter(belongs),docs=jobDocuments.filter(belongs);
 const income=payments.filter(p=>belongs(p)&&getPaymentStatus(p)==="pagato").reduce((v,p)=>v+Number(p.amount),0)+expenses.filter(x=>belongs(x)&&x.type==="income").reduce((v,x)=>v+Number(x.amount),0);
 const completed=jobs.filter(a=>a.status==="completato"),completedIds=new Set(completed.map(a=>String(a.id)));
 const credit=completed.reduce((sum,a)=>sum+getJobFinancials(a).residual,0)+payments.filter(p=>belongs(p)&&!completedIds.has(String(p.appointment_id))&&getPaymentStatus(p)!=="pagato").reduce((sum,p)=>sum+Number(p.amount||0),0);
 const tel=String(c.phone||"").replace(/[^0-9+]/g,""),validTel=/^\+?\d{7,15}$/.test(tel);
 const wa=tel.startsWith("+")?tel.slice(1):tel.startsWith("00")?tel.slice(2):"39"+tel;
 const service=deadlines().filter(x=>jobIds.has(String(x.record))&&["service","warranty"].includes(x.kind));
 const box=document.createElement("div");
 box.className="sCustomer";
 box.innerHTML=`<div class="sMetrics">${mini("Lavori conclusi",completed.length)}${mini("Incassato",cash(income))}${mini("Da incassare",cash(credit))}</div>
 ${line("Valore lavori conclusi",cash(completed.reduce((n,a)=>n+getJobFinancials(a).total,0)))}
 <div class="sBar">${validTel?'<a class="sButton" href="tel:'+esc(tel)+'">Chiama</a><a class="sButton" href="https://wa.me/'+esc(wa)+'" rel="noopener noreferrer" target="_blank">WhatsApp</a>':""}</div>
 ${azienda.customer(jobs,belongs)}
 <details><summary>Garanzie e manutenzioni · ${service.length}</summary>${service.map(x=>'<button type="button" class="dueRow" data-due="'+x.kind+'" data-record="'+esc(x.record)+'"><span><strong>'+esc(x.title.split(" · ")[0])+'</strong><small>'+esc(formatDate(x.date))+'</small></span><i aria-hidden="true">›</i></button>').join("")||empty("Nessuna scadenza registrata.")}</details>
 <details><summary>Lavori e cantieri · ${jobs.length}</summary>${jobs.map(a=>`<button class="sSlot" data-job-id="${esc(a.id)}"><b>${formatDate(a.date)}</b><span>${esc(jobDisplayTitle(a,c))}</span><i>›</i></button>`).join("")}</details>
 <details><summary>Preventivi · ${quotes.length}</summary>${quotes.map(x=>button(esc(x.quote_number)+" · "+cash(x.total)+" · "+esc(x.state)+" ›","quote",x.id)).join("")}</details>
 <details><summary>Documenti · ${docs.length}</summary>${docs.map(x=>button(esc(x.name),"doc",x.id)).join("")}</details>
 <details><summary>Foto e album</summary><div class="sAlbums">Caricamento…</div></details>`;
 $("modalContent").querySelector(".divider").before(box);
 box.querySelector("details:last-child").ontoggle=async e=>{
  if(!e.target.open)return;
  const target=box.querySelector(".sAlbums");
  try{
   const res=await supabaseClient.from("photo_albums").select("id,title,client_id").order("created_at",{ascending:false});
   if(res.error)throw res.error;
   const albums=res.data.filter(x=>String(x.client_id)===id||jobIds.has(String(galleryLinkedWork(x)?.id)));
   target.innerHTML=albums.map(x=>button(esc(galleryAlbumDisplayTitle(x.title)),"album",x.id)).join("")||empty("Nessun album collegato.");
  }catch{target.textContent="Album non disponibili. Riprova.";}
 };
}
const history=window.clientHistory;
window.clientHistory=id=>{history(id);const c=findClient(id);if(c)clientExtras(c);};


function deadlines(){
 const items=[],now=today();
 for(const a of appointments){
  if(a.status==="programmato"&&a.date>=now)items.push({kind:"appointment",record:a.id,id:"a"+a.id,date:a.date,title:"Appuntamento · "+clientName(a.client_id),time:a.time,days:1});
  const m=jobStore.get(a.id);
  for(const [k,title] of [["service","Manutenzione"],["warranty","Garanzia"]])if(m[k]&&a.status!=="annullato")items.push({kind:k,record:a.id,id:k+a.id,date:m[k],title:(k==="service"&&m.serviceType?title+" · "+m.serviceType:title)+" · "+clientName(a.client_id),days:7});
 }
 for(const p of payments)if(p.due_date&&getPaymentStatus(p)!=="pagato")items.push({kind:"payment",record:p.id,id:"p"+p.id,date:p.due_date,title:"Incasso · "+clientName(p.client_id)+" · "+cash(p.amount),days:0});
 for(const x of window.igeaFollowUps())items.push({kind:"quote",record:x.id,id:"q"+x.id,date:x.due.split("/").reverse().join("-"),title:"Preventivo · "+x.title,days:3});
 return items.sort((a,b)=>a.date.localeCompare(b.date)||(a.time||"").localeCompare(b.time||""));
}
function alerts(){
 if(!currentUser||document.hidden||$("deviceLock"))return;
 const due=deadlines().filter(x=>x.date<=shift(today(),x.days));
 const banner=$("sUrgent");
 banner.hidden=!due.length;
 if(!due.length)return;
 banner.textContent=(due.length===1?"1 scadenza":due.length+" scadenze")+" da controllare · Vedi elenco";
 const key="igea.alerts."+currentUser.id;
 if(localStorage.getItem(key)!=="on")return;
 const sent=key+"."+today(),ids=JSON.parse(localStorage.getItem(sent)||"[]");
 const fresh=due.filter(x=>!ids.includes(x.id+x.date));
 if(!fresh.length)return;
 localStorage.setItem(sent,JSON.stringify(ids.concat(fresh.map(x=>x.id+x.date))));
 if(window.Notification?.permission==="granted"&&navigator.serviceWorker){
  navigator.serviceWorker.getRegistration().then(r=>r?.showNotification("IGEA Impianti",{body:fresh.length+" scadenze da controllare in Panoramica",tag:"igea-scadenze",icon:"./assets/igea-ii-192.png"})).catch(()=>{});
 }
}
function agendaExport(maintenance=false){
 const list=deadlines().filter(x=>!maintenance||x.kind==="service"),safe=x=>String(x).replace(/[\r\n,;\\]/g," ");
 if(!list.length){notify("Nessuna scadenza.");return;}
 const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//IGEA//IT"];
 for(const item of list){
  const date=item.date.replaceAll("-",""),time=item.time?.slice(0,5).replace(":","");
  lines.push("BEGIN:VEVENT","UID:"+safe(item.id)+"@app.igeaimpianti.com","DTSTAMP:"+new Date().toISOString().replace(/[-:]|\.\d{3}/g,""),"DTSTART:"+date+"T"+(time||"0900")+"00","SUMMARY:"+safe(item.title),"BEGIN:VALARM","TRIGGER:"+(item.days?"-P"+item.days+"D":"PT0S"),"ACTION:DISPLAY","DESCRIPTION:"+safe(item.title),"END:VALARM","END:VEVENT");
 }
 lines.push("END:VCALENDAR","");
 const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([lines.join("\r\n")],{type:"text/calendar;charset=utf-8"}));a.download="IGEA-Promemoria.ics";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
function options(){
 if(!currentUser)return;
 const field=$("sLaborRate");
 if(field&&document.activeElement!==field)field.value=laborRate();
 const on=igeaDevice.has(currentUser.id);
 $("sLock").innerHTML=button(on?"Disattiva blocco":"Attiva blocco dispositivo","device")+(on?button("Blocca ora","lock"):"");
 $("sAlertSwitch").innerHTML=button(localStorage.getItem("igea.alerts."+currentUser.id)==="on"?"Disattiva avvisi scadenze":"Attiva avvisi scadenze","notify");
}
function refresh(){overview();renderPlan();calendar();options();alerts();}
function openOfficeSearch(){
 const d=panel("Cerca in IGEA",'<label>Cliente, lavoro, importo o numero preventivo<input type="search" inputmode="search" aria-label="Cerca in IGEA" placeholder="Es. Rossi, 250, PR-2026"></label><div role="status" class="sMuted"></div><div class="sOfficeResults"></div>');
 const input=d.querySelector("input"),message=d.querySelector("[role=status]"),results=d.querySelector(".sOfficeResults");
 const norm=v=>String(v??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
 const cashSearch=v=>v==null?"":[cash(v),Number(v).toFixed(2),Number(v)].join(" ");
 let limit=30;
 function draw(){
  const q=norm(input.value),tokens=q.split(/\s+/);
  results.replaceChildren();
  if(q.length<2){message.textContent="Scrivi almeno due caratteri.";return;}
  const rows=[];
  const match=(kind,label,details,open)=>{
   if(tokens.every(word=>norm([kind,label,details].join(" ")).includes(word)))rows.push({kind,label,open});
  };
  clients.forEach(c=>match("Cliente",c.name,[c.city,c.email,c.phone,c.address].join(" "),()=>window.clientHistory(c.id)));
  appointments.forEach(a=>match("Lavoro",clientName(a.client_id)+" · "+formatDate(a.date)+" · "+jobDisplayTitle(a,findClient(a.client_id)),[a.date,a.time,a.notes,a.description,a.status,cashSearch(a.amount)].join(" "),()=>window.studioOpenJob(a.id)));
  expenses.forEach(x=>match(x.type==="income"?"Entrata":"Spesa",x.description||"Movimento",clientName(x.client_id)+" "+cashSearch(x.amount)+" "+(x.category||""),b=>openRecord("movement",x.id,b)));
  payments.forEach(x=>match("Pagamento",clientName(x.client_id||byId(appointments,x.appointment_id)?.client_id),cashSearch(x.amount)+" "+(x.due_date||""),b=>openRecord("payment",x.id,b)));
  window.studioQuotes().forEach(x=>match("Preventivo",x.quote_number+" · "+clientName(x.client_id),(x.subject||"")+" "+cashSearch(x.total),b=>openRecord("quote",x.id,b)));
  message.textContent=rows.length?(rows.length>limit?"Prime "+limit+" voci su "+rows.length:rows.length+" risultati"):"Nessun risultato.";
  for(const item of rows.slice(0,limit)){
   const b=document.createElement("button");b.type="button";b.className="sButton";b.textContent=item.kind+" · "+item.label+" ›";
   b.onclick=()=>{d.close();item.open(b);};results.append(b);
  }
  if(rows.length>limit){const more=document.createElement("button");more.className="sButton";more.textContent="Mostra altri risultati";more.onclick=()=>{const n=limit;limit+=30;draw();results.children[n]?.focus()};results.append(more)}
 }
 input.addEventListener("input",()=>{limit=30;draw()});draw();input.focus();
}
const officeSearch=document.createElement("button");
officeSearch.type="button";officeSearch.className="sButton sOfficeSearch";officeSearch.innerHTML=$("finder").querySelector("svg").outerHTML+"<span>Cerca clienti, lavori, importi e preventivi</span>";
officeSearch.onclick=openOfficeSearch;
$("dashboard").querySelector(".page-heading").after(officeSearch);
$("appointmentsComposer").insertAdjacentHTML("beforebegin",'<section id="sCalendar" class="sPanel"></section>');
$("sCalendar").onclick=e=>{const b=e.target.closest("[data-view],[data-step],[data-date]");if(b)changeDate(b);};
$("dashboard").querySelector(".dashboard-filter").insertAdjacentHTML("beforebegin",'<section id="sOverview" class="sPanel"></section><section id="sPlan" class="sPanel" hidden></section>');
$("alerts").insertAdjacentHTML("beforebegin",'<button class="sButton" id="sUrgent" hidden></button>');
function showDeadlines(){
 const due=deadlines().filter(x=>x.date<=shift(today(),x.days));
 const rows=due.map(x=>`<button type="button" class="dueRow" data-due="${x.kind}" data-record="${esc(x.record)}">
 <span><small>${esc(x.title.split(" · ")[0])} · ${esc(formatDate(x.date))}${x.time?" · "+esc(x.time.slice(0,5)):""}</small>
 <strong>${esc(x.title.split(" · ").slice(1).join(" · "))}</strong></span><i aria-hidden="true">›</i></button>`).join("");
 const d=panel("Scadenze da controllare",(rows||empty("Nessuna scadenza da controllare."))+button("Esporta calendario","ics"));
 d.classList.add("dueList");
}
function openRecord(kind,id,source){
 const job=byId(appointments,id),p=byId(payments,id);
 const quote=kind==="quote"?byId(window.studioQuotes(),id):null;
 const parent=source.closest("dialog");
 const actions={},action=(label,key,fn)=>{
  actions[key]=fn;
  return `<button type="button" class="sButton" data-detail="${key}">${label}</button>`;
 };
 function leave(){
  d.close();
  if(parent?.open)parent.close();
  if(!$("modal").classList.contains("hidden"))closeModal();
 }
 const missing=()=>alert("Questa voce non è più disponibile. Aggiorna l’elenco.");
 let title,body;
 if(kind==="quote"){
  if(!quote)return missing();
  const {rows,due}=window.quoteBreakdown(quote);
  title=quote.quote_number;
  const items=(quote.items||[]).map(x=>`<div class="sEntry"><b>${esc(x.article||"Lavorazione")}</b>
  ${[x.description,x.text].filter(Boolean).map(s=>`<p>${esc(s)}</p>`).join("")}
  ${line([Number(x.quantity).toLocaleString("it-IT"),x.unit].filter(Boolean).join(" ")+" × "+cash(x.price),cash(x.total??round(x.price*x.quantity)))}</div>`).join("");
  body=`<div class="sHero"><small>${esc(quote.state)}</small><h3>${esc(clientName(quote.client_id))}</h3>
   <p>${esc(quote.subject||"")}</p>${line("Emesso il",formatDate(quote.quote_date))}${line("Scadenza",due)}${line("Totale",cash(quote.total))}</div>
   <div class="sPair">${action("Apri PDF","pdf",()=>downloadQuotePDF(id))}
   ${action("Modifica","edit",()=>{
    if(!window.canStartQuoteEdit())return;
    leave();showPage("quotes");editQuote(id);$("quoteHeading").scrollIntoView({block:"start"});
   })}
   ${action("Cambia stato","status",()=>{leave();changeQuoteStatus(id);})}
   ${action("WhatsApp","share",()=>shareQuoteWhatsApp(id))}</div>
   <h3>Voci del preventivo</h3>${items||empty("Nessuna voce registrata.")}
   ${rows.map(([k,v])=>line(k,cash(v))).join("")}${line("Totale preventivo",cash(quote.total))}
   ${quote.notes?"<h3>Note e condizioni</h3><p>"+esc(quote.notes)+"</p>":""}`;
 }else if(kind==="movement"){
  const row=byId(expenses,id);
  if(!row)return missing();
  const a=byId(appointments,row.appointment_id);
  title=row.type==="income"?"Entrata":"Spesa";
  body='<div class="sHero"><h3>'+esc(row.description)+'</h3>'+line("Importo",cash(row.amount))+line("Data",formatDate(row.date))+
   (row.category?line("Categoria",row.category):"")+(row.client_id?line("Cliente",clientName(row.client_id)):"")+
   (row.notes?"<p>"+esc(row.notes)+"</p>":"")+"</div>"+
   (a?action("Apri pagamenti del lavoro","finance",()=>{leave();openJobFinance(a.id);}):"");
 }else if(kind==="balance"){
  if(!job)return missing();
  const f=getJobFinancials(job);
  title="Saldo da incassare";
  body='<div class="sHero"><h3>'+esc(clientName(job.client_id))+'</h3><p>'+esc(jobDisplayTitle(job,findClient(job.client_id)))+'</p>'+
   line("Importo lavoro",cash(f.total))+line("Incassato",cash(f.collected))+line("Residuo",cash(f.residual))+"</div>"+
   action("Apri pagamenti del lavoro","finance",()=>{leave();openJobFinance(job.id);});
 }else if(kind==="payment"){
  if(!p)return missing();
  const a=byId(appointments,p.appointment_id);
  title="Incasso";
  body=`<div class="sHero"><small>${esc(paymentStatusLabel(p))}</small><h3>${esc(clientName(p.client_id||a?.client_id))}</h3>
  <p>${esc(a?jobDisplayTitle(a,findClient(a.client_id)):p.description||"")}</p>
  ${line("Scadenza",p.due_date?formatDate(p.due_date):"—")}${line("Importo",cash(p.amount))}</div>
  ${getPaymentStatus(p)==="pagato"?"":action("Registra incasso","paid",async()=>{
    const live=byId(payments,id);
    if(!live||getPaymentStatus(live)==="pagato"||Number(live.amount)!==Number(p.amount))return missing();
    if(!confirm("Confermi di aver incassato "+cash(p.amount)+" oggi?"))return;
    await markPaymentPaid(live.id);
    if(getPaymentStatus(byId(payments,id))==="pagato"){leave();if(parent?.classList.contains("dueList"))showDeadlines();}
  })}
  ${a?action("Pagamenti del lavoro","finance",()=>{leave();openJobFinance(a.id);}):""}`;
 }else{
  if(!job)return missing();
  const dateField={service:"serviceDue",warranty:"warrantyDue"}[kind];
  title=dateField?(kind==="service"?"Manutenzione":"Fine garanzia"):"Appuntamento";
  const c=findClient(job.client_id);
  body=`<div class="sHero"><h3>${esc(clientName(job.client_id))}</h3><p>${esc(jobDisplayTitle(job,c))}</p>
  ${line(title,formatDate(dateField?jobStore.get(job.id)[kind]:job.date)+(!dateField&&job.time?" · "+job.time.slice(0,5):""))}
  ${c?.address?line("Indirizzo",[c.address,c.city].filter(Boolean).join(", ")):""}</div>
  ${kind==="service"?action("Gestisci manutenzioni","cycles",()=>{leave();azienda.cycles()}):""}
  ${action(dateField?"Gestisci scadenza":"Scheda lavoro","job",()=>{
    leave();window.studioOpenJob(id);
    if(dateField){const field=$(dateField);field.closest("details")?.setAttribute("open","");field.focus();field.scrollIntoView({block:"center"});}
  })}
  ${!dateField&&job.status==="programmato"?action("Modifica appuntamento","change",()=>{leave();editProgrammedAppointment(id);}):""}`;
 }
 const d=panel(title,body);
 const related=kind==="movement"?byId(expenses,id)?.appointment_id:kind==="payment"?p?.appointment_id:kind==="balance"?id:null;
 if(related&&byId(appointments,related)){
  const go=document.createElement("button");go.className="sButton";go.textContent="Apri scheda lavoro ›";go.onclick=()=>{leave();studioOpenJob(related)};d.querySelector(".sBody").append(go);
 }
 d.classList.add("dueDetail");
 d.setAttribute("aria-label",title);
 if(parent?.classList.contains("dueList")){
  const back=d.querySelector("[data-exit]");
  back.textContent="‹ Scadenze";back.setAttribute("aria-label","Torna alle scadenze");
 }
 d.onclick=async e=>{
  const b=e.target.closest("[data-detail]");if(!b)return;
  b.disabled=true;
  try{await actions[b.dataset.detail]();}catch(err){alert(err.message);}finally{b.disabled=false;}
 };
}
document.addEventListener("click",e=>{
 const b=e.target.closest("[data-due]");
 if(b)openRecord(b.dataset.due,b.dataset.record,b);
});
$("sUrgent").onclick=showDeadlines;
$("settings").querySelector(".page-heading").insertAdjacentHTML("afterend",`<section class="sPanel"><h2>Protezione e sincronizzazione</h2><p class="sMuted">Blocco locale all’apertura e dopo un minuto in secondo piano. Il dispositivo può richiedere biometria o codice.</p>
 <div id="sLock"></div><h3>Manodopera</h3><div class="sPair"><label>Costo orario (€)<input id="sLaborRate" type="number" min="0" max="9999" step=".01"></label><button id="sLaborSave" class="sButton" type="button">Salva tariffa</button></div><p class="sMuted">Usata per il margine del cantiere, non modifica incassi, spese o preventivi.</p><h3>Cantieri</h3><p class="sMuted" data-sync-status>${esc(jobStore.status())}</p>${button("Sincronizza ora","sync")}
 <h3>Promemoria</h3><p class="sMuted">Avvisi di incasso alla scadenza, preventivi tre giorni prima, manutenzioni e garanzie sette giorni prima. Il controllo avviene con l’app aperta. Per gli avvisi a app chiusa importa le scadenze nel tuo calendario. Ripeti l’esportazione dopo le modifiche.</p>
 <div id="sAlertSwitch"></div>${button("Esporta calendario","ics")}${button("Notifiche appuntamenti","push")}</section>`);
$("sLaborSave").onclick=()=>{
 const field=$("sLaborRate");
 if(!field.value||!field.reportValidity())return;
 try{jobStore.write("settings-labor-v1",{hourly:round(Number(field.value))});toast("Costo orario salvato");}
 catch{alert("Non è stato possibile salvare la tariffa.");}
};
document.addEventListener("click",async e=>{
 const b=e.target.closest("[data-studio]");if(!b)return;
 const id=b.dataset.target;
 try{
  switch(b.dataset.studio){
   case "report":report();break;
   case "planList":showPlan(id);break;
   case "jobs":showPage("jobs");break;
   case "site":site(byId(appointments,id));break;
   case "today":selected=today();calendar();break;
   case "plan":
    if($("appointmentClient").value||$("appointmentNotes").value||$("jobValue").value||$("jobAdvance").value){
     if(!confirm("Sostituire la bozza dell’appuntamento?"))return;
    }
    resetAppointmentForm();pendingWorkTaskId=null;$("appointmentDate").value=id;$("appointmentsComposer").open=true;$("appointmentClient").focus();$("appointmentsComposer").scrollIntoView();break;
   case "quote":openRecord("quote",id,b);break;
   case "doc":await openStoredDocument(id);break;
   case "album":closeModal();galleryAlbum=id;showPage("gallery");$("galleryPanel").classList.remove("hidden");await galleryRender();break;
   case "sync":b.disabled=true;await jobStore.sync();break;
   case "device":if(!currentUser)return;b.disabled=true;await igeaDevice.configure(currentUser);options();break;
   case "lock":await igeaDevice.lock(currentUser.id);break;
   case "ics":agendaExport();break;
   case "push":await requestAppointmentNotifications();break;
   case "notify":{
    const key="igea.alerts."+currentUser.id;
    if(localStorage.getItem(key)==="on")localStorage.removeItem(key);
    else{
     localStorage.setItem(key,"on");
     if(window.Notification&&navigator.serviceWorker){
      if(await Notification.requestPermission()==="granted")await navigator.serviceWorker.register("./sw.js?v=ii-20261220-19");
      else notify("Permesso negato. Consulta gli avvisi nella Panoramica.");
     }else notify("Notifiche non disponibili qui. Usa il calendario.");
    }
    options();alerts();break;
   }
  }
 }catch(err){alert(err.name==="NotAllowedError"?"Verifica annullata o non disponibile.":err.message);}finally{if(!b.closest(".sPhotoTools"))b.disabled=false;}
});
Object.assign(officina,{panel,openRecord,ledger,entries,credits:receivables,calendar:agendaExport,rate:laborRate,openSite:site,month:()=>officina.monthly(panel,entries,laborRate())});
window.addEventListener("igea:render",refresh);window.addEventListener("igea:quotes",()=>{renderPlan();alerts();});
document.addEventListener("visibilitychange",()=>{if(!document.hidden)refresh();});
setInterval(alerts,60000);
refresh();
})();
