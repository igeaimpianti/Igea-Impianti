(()=>{
"use strict";
const el=id=>document.getElementById(id),esc=escapeHTML,job=id=>appointments.find(a=>String(a.id)===String(id));
const key=()=> "igea.pro.3."+(currentUser?.id||"local");
function saved(){try{return window.jobStore?.snapshot?.()||JSON.parse(localStorage.getItem(key()))||{};}catch{return {};}}
function put(id,v){
 try{jobStore.write(id,v);return true;}
 catch(e){alert(e.message);return false;}
}
const info=a=>saved()[a.id]||{};
function hourlyLabor(){const h=window.jobStore?.get("settings-labor-v1")?.hourly;return typeof h==="number"&&Number.isFinite(h)&&h>=0?h:15;}
function laborCost(h){return Math.round(Math.max(0,Number(h)||0)*hourlyLabor()*100)/100;}
function stats(a,f,h){
 h=Number(h||0)+(window.officina?.accuracy(info(a).days||[])||0);
 const cost=laborCost(h),margin=f.total-f.expenses-cost;
 return `<div class="proLine">Resa oraria prima della manodopera<b>${h>0&&f.total?money((f.total-f.expenses)/h):"—"}</b></div><div class="profit"><div>Margine previsto<b class="${margin<0?"loss":""}">${f.total?money(margin):"Da definire"}</b></div><div>Margine/h<b>${h>0&&f.total?money(margin/h):"—"}</b></div><div>Cassa<b>${money(f.net)}</b></div></div><div class="proLine">Manodopera · ${money(hourlyLabor())}/ora<b>${money(cost)}</b></div>`;
}
window.igeaMargin=(a,f,mini=false)=>{
 const data=info(a),id=esc(a.id);
 const pct=a.status==="completato"?100:Number(data.progress||0);
 const project=`<div class="sProgress"><div class="sBar"><b>${pct}% completato</b><button class="sButton" data-studio="site" data-target="${id}">Apri cantiere ›</button></div><progress max="100" value="${pct}"></progress></div>`;
 if(mini)return `${project}<div class="proLine">Margine previsto <b>${f.total?money(f.total-f.expenses-laborCost(Number(data.hours||0)+(window.officina?.accuracy(data.days||[])||0))):"—"}</b></div>`;
 const groups=new Map();
 for(const x of f.jobMovements.filter(x=>x.type!=="income")){
  const label=x.category||"Altre spese";groups.set(label,(groups.get(label)||0)+Number(x.amount));
 }
 return `<section class="proPanel">${project}<h3>Risultato del lavoro</h3>
 ${Array.from(groups,([k,v])=>`<div class="proLine">${esc(k)}<b>${money(v)}</b></div>`).join("")}
 <div id="marginStats">${stats(a,f,data.hours)}</div>
 <small>Margine = importo concordato meno spese e manodopera. Cassa = incassato meno spese. IVA non scorporata, prima di imposte e costi generali.</small>
 <label>Ore totali, viaggio incluso<input id="proHours" type="number" step=".01" min="0" value="${esc(data.hours||"")}" data-hours="${id}"></label>
 <div class="proFields"><label>Manutenzione<input type="date" id="serviceDue" value="${esc(data.service||"")}"></label><label>Fine garanzia<input type="date" id="warrantyDue" value="${esc(data.warranty||"")}"></label></div>
 ${window.azienda?.serviceFields(data)||""}
 <small><span data-sync-status>${esc(jobStore.status())}</span></small>
 <div class="proBar"><button class="secondary" data-hours-save="${id}">Salva dati</button><button class="secondary" data-cost="${id}">Aggiungi spesa</button></div>
 <button class="secondary" data-ics="${id}">Esporta date in Calendario</button> <button class="primary" data-report="${id}">Rapportino e firma</button></section>`;
};
function reminders(){
 const list=el("alertList");if(!list)return;
 const items=[],db=saved();
 for(const p of payments){
   if(getPaymentStatus(p)==="pagato")continue;
   const a=job(p.appointment_id);
   items.push([p.due_date||"9999",getPaymentStatus(p)==="scaduto"?"Scaduto":"Da incassare",clientName(p.client_id||a?.client_id)+" · "+money(p.amount),'data-due="payment" data-record="'+esc(p.id)+'"']);
 }
 for(const a of appointments){
  const m=db[a.id]||{},name=clientName(a.client_id);
  for(const [k,label] of [["service","Manutenzione"],["warranty","Fine garanzia"]]){
   if(m[k])items.push([m[k],label,name,'data-job-id="'+esc(a.id)+'"']);
  }
  const f=getJobFinancials(a);
  if(a.status==="completato"&&f.residual>0&&!f.jobPayments.some(p=>getPaymentStatus(p)!=="pagato"))
   items.push(["9999","Saldo senza rata",name+" · "+money(f.residual),'data-job-finance="'+esc(a.id)+'"']);
 }
 for(const v of window.igeaFollowUps?.()||[]){
  items.push([v.due.split("/").reverse().join("-"),v.expired?"Preventivo scaduto":"In attesa di risposta",v.title,'data-due="quote" data-record="'+esc(v.id)+'"']);
 }
 el("alertCount").textContent=items.length;
 list.innerHTML=items.sort((a,b)=>a[0].localeCompare(b[0])).map(([d,title,text,attr])=>`<button class="proReminder" ${attr}><small class="${d<=today()?"loss":""}">${esc(title)} ${d==="9999"?"":" · "+esc(formatDate(d))}</small>${esc(text)}</button>`).join("")||"<p>Nessuna scadenza registrata.</p>";
}
for(const name of ["igea:render","igea:quotes"])window.addEventListener(name,reminders);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)reminders()});
reminders();
function linkCost(a){
 el("expenseClient").value=a?.client_id||"";refreshExpenseJobs();el("expenseAppointment").value=a?.id||"";
}
function cost(a){
 closeModal();showPage("expenses");el("expensesComposer").open=true;selectMovementType("expense");linkCost(a);
 el("expenseDescription").focus();
}

function exportDates(a){
 if(!saveDetails(a))return;
 const m=info(a),events=[],stamp=new Date().toISOString().replace(/[-:]|\.\d{3}/g,"");
 for(const [k,title] of [["service","Manutenzione"],["warranty","Fine garanzia"]]){
  if(!m[k])continue;
  const name=(title+" - "+clientName(a.client_id)).replace(/[\r\n,;\\]/g," ");
  events.push("BEGIN:VEVENT","UID:igea-"+a.id+"-"+k+"@app.igeaimpianti.com","DTSTAMP:"+stamp,"DTSTART;VALUE=DATE:"+m[k].replaceAll("-",""),"SUMMARY:"+name,"BEGIN:VALARM","TRIGGER:-P7D","ACTION:DISPLAY","DESCRIPTION:"+name,"END:VALARM","END:VEVENT");
 }
 if(!events.length){toast("Inserisci almeno una data.");return;}
 const body=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//IGEA//Pro//IT",...events,"END:VCALENDAR",""].join("\r\n");
 const link=document.createElement("a");link.download="Scadenze-IGEA.ics";link.href=URL.createObjectURL(new Blob([body],{type:"text/calendar;charset=utf-8"}));link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
function monthChart(){
 const svg=el("cashflowChart")?.querySelector("svg");if(!svg||svg.querySelector("[data-month]"))return;
 const now=new Date();
 for(let i=0;i<6;i++){
  const d=new Date(now.getFullYear(),now.getMonth()-5+i,1);
  const title=d.toLocaleDateString("it-IT",{month:"long",year:"numeric"});
  const month=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0");
  const area=document.createElementNS(svg.namespaceURI,"rect");
  for(const [attr,v] of Object.entries({x:53+i*475/6,y:0,width:475/6,height:190,fill:"transparent",tabindex:0,role:"button","aria-label":title,"data-month":month}))area.setAttribute(attr,v);
  area.onclick=()=>{
   const entries=expenses.map(x=>[x.date,x.description,x.type==="income"?Number(x.amount):-Number(x.amount)])
    .concat(payments.filter(x=>getPaymentStatus(x)==="pagato").map(p=>[p.payment_date||p.due_date,clientName(p.client_id),Number(p.amount)]))
    .filter(([date])=>String(date).startsWith(month)).sort((a,b)=>a[0].localeCompare(b[0]));
   const inc=entries.reduce((n,x)=>n+Math.max(0,x[2]),0),out=entries.reduce((n,x)=>n-Math.min(0,x[2]),0);
   open(title,`<div class="profit"><div>Entrate<b>${money(inc)}</b></div><div>Uscite<b>${money(out)}</b></div><div>Saldo<b>${money(inc-out)}</b></div></div>`+entries.map(([date,name,value])=>`<div class="proLine"><span>${esc(formatDate(date))} · ${esc(name)}</span><b>${money(value)}</b></div>`).join(""));
  };
  area.onkeydown=e=>{if(["Enter"," "].includes(e.key)){e.preventDefault();area.onclick();}};
  svg.append(area);
 }
}
window.addEventListener("igea:render",monthChart);monthChart();


function saveDetails(a){
 if(!el("proHours").reportValidity())return false;
 if(el("serviceEvery")?.value>0&&!el("serviceDue").value){alert("Scegli la prima data di manutenzione.");return false;}
 const data={serviceType:el("serviceType")?.value||"",serviceEvery:Number(el("serviceEvery")?.value||0),hours:el("proHours").value,service:el("serviceDue").value,warranty:el("warrantyDue").value};
 const logged=(jobStore.get(a.id).days||[]).reduce((n,x)=>n+x.hours,0);
 if(Number(data.hours)+.001<logged){alert("Le ore non possono essere inferiori a quelle già registrate nel diario.");return false;}
 if(!put(a.id,data))return false;
 window.dispatchEvent(new Event("igea:render"));return true;
}
document.addEventListener("input",e=>{
 if(e.target.dataset.hours){
  const a=job(e.target.dataset.hours);el("marginStats").innerHTML=stats(a,getJobFinancials(a),Number(e.target.value));
 }
});
function speak(id,b){
 const R=window.SpeechRecognition||window.webkitSpeechRecognition;
 const field=el(id);field.focus();
 if(!R){toast("Usa il microfono della tastiera per dettare.");return;}
 if(b.rec){b.rec.stop();return;}
 const r=new R();r.lang="it-IT";b.rec=r;b.textContent="Termina";
 r.onresult=e=>{field.value=(field.value+" "+e.results[0][0].transcript).trim();};
 r.onerror=()=>toast("Dettatura non disponibile. Usa il microfono della tastiera.");
 r.onend=()=>{b.rec=null;b.textContent="Detta";};
 try{r.start();}catch{r.onend();toast("Usa la dettatura della tastiera.");}
}
function plan(){
 const text=el("aiPrompt").value.trim();
 if(!text){toast("Scrivi o detta l’intervento.");return;}
 if((el("appointmentNotes").value||el("appointmentClient").value||el("jobValue").value)&&!confirm("Sostituire la bozza dell’appuntamento?"))return;
 const norm=s=>s.toLowerCase().replace(/[^\p{L}\d]+/gu," ").trim();
 const matches=clients.filter(c=>c.name&&(" "+norm(text)+" ").includes(" "+norm(c.name)+" "));
 const date=new Date(),when=text.match(/\b(oggi|domani|dopodomani)\b/i)?.[1].toLowerCase();
 const time=text.match(/(?:alle|ore)\s*(\d{1,2})(?:[:.](\d\d))?\b/i);
 const amount=m=>m?Number(m[1].replace(/\.(?=\d{3}\b)/g,"").replace(",",".")):"";
 const total=amount(text.match(/(?:preventivo|importo|totale)\s*(?:di |da )?€?\s*([\d.,]*\d)/i));
 const advance=amount(text.match(/acconto (?:ricevuto|incassato)\s*(?:di )?€?\s*([\d.,]*\d)/i));
 closeModal();pendingWorkTaskId=null;showPage("appointments");resetAppointmentForm();el("appointmentsComposer").open=true;
 if(matches.length===1){el("appointmentClientId").value=matches[0].id;el("appointmentClient").value=matches[0].name;}
 date.setDate(date.getDate()+({oggi:0,domani:1,dopodomani:2}[when]||0));
 el("appointmentDate").value=when?[date.getFullYear(),String(date.getMonth()+1).padStart(2,"0"),String(date.getDate()).padStart(2,"0")].join("-"):"";
 el("appointmentTime").value=time?time[1].padStart(2,"0")+":"+(time[2]||"00"):"";
 el("jobValue").value=total;el("jobAdvance").value=advance;el("appointmentNotes").value=text;
 window.workCopy?.save("appointments");el("appointmentsComposer").scrollIntoView();toast("Verifica cliente, data, importi e note prima di salvare.");
}
el("expenseCategory").insertAdjacentHTML("afterend",'<datalist id="proCosts"><option>Materiali</option><option>Collaboratori</option><option>Trasporti</option><option>Noleggio</option><option>Altre spese</option></datalist>');
el("expenseCategory").setAttribute("list","proCosts");
const dlg=document.createElement("dialog");dlg.addEventListener("cancel",e=>{if(dlg.inert)e.preventDefault();});dlg.id="proDialog";document.body.append(dlg);
const open=(title,body)=>{
 dlg.innerHTML=`<div class="proLine"><h2>${title}</h2><button class="secondary" id="proClose" aria-label="Chiudi">${igeaCards.icon("exit")}</button></div>${body}<p id="proStatus" role="status"></p>`;
 el("proClose").onclick=()=>dlg.close();dlg.showModal();
};
const status=t=>{if(el("proStatus"))el("proStatus").textContent=t;};
function parseReceipt(raw){
 const lines=raw.split(/\n/).map(x=>x.trim()).filter(Boolean);
 const pick=lines.filter(x=>/totale|importo pagato|da pagare/i.test(x)&&!/sub\s*totale|imponibile|totale iva|resto/i.test(x));
 const values=pick.map(x=>x.match(/(?:\d{1,3}(?:\.\d{3})+|\d+)[,.]\d{2}\b/g)?.at(-1)).filter(Boolean);
 const n=values.at(-1)||"";
 const date=raw.match(/\b(\d\d)[/.-](\d\d)[/.-](\d{4}|\d\d)\b/);
 el("scanAmount").value=n.includes(",")?n.replaceAll(".","").replace(",","."):n;
 el("scanVendor").value=lines.find(x=>/[a-z]{3}/i.test(x)&&!/fattura|documento commerciale|scontrino/i.test(x))||"";
 el("scanDate").value=date?[date[3].padStart(4,"20"),date[2],date[1]].join("-"):"";
 const targets=appointments.filter(a=>{
  const c=findClient(a.client_id);return [c?.name,c?.address].some(x=>x?.length>4&&raw.toLowerCase().includes(x.toLowerCase()));
 });
 el("scanJob").value=targets.length===1?targets[0].id:"";
 status("Controlla i valori proposti prima di proseguire.");
}
function scan(){
 open("Leggi una spesa",`<p>Fotografa o scegli un’immagine. Il riconoscimento avviene sul dispositivo. Puoi anche incollare il testo.</p>
 <input id="scanFile" type="file" accept="image/*">
 <label>Testo rilevato<textarea id="scanText"></textarea></label><button class="secondary" id="parse">Estrai dati</button>
 <label>Fornitore<input id="scanVendor"></label><div class="proFields"><label>Totale (€)<input type="number" min=".01" step=".01" id="scanAmount"></label><label>Data<input type="date" id="scanDate"></label></div>
 <label>Lavoro<select id="scanJob"><option value="">Nessun lavoro</option>${appointments.map(a=>`<option value="${esc(a.id)}">${esc(clientName(a.client_id)+" · "+formatDate(a.date)+" · "+jobDisplayTitle(a,findClient(a.client_id)).slice(0,55))}</option>`).join("")}</select></label>
 <button class="primary" id="useReceipt">Prepara movimento</button>`);
 el("parse").onclick=()=>parseReceipt(el("scanText").value);
 el("scanFile").onchange=async e=>{
  const file=e.target.files[0],target=el("scanText");if(!file)return;
  status("Lettura in corso…");let worker;
  try{
   if(!window.Tesseract)await new Promise((ok,fail)=>{
    const s=document.createElement("script");s.crossOrigin="anonymous";s.integrity="sha384-GJqSu7vueQ9qN0E9yLPb3Wtpd7OrgK8KmYzC8T1IysG1bcvxvIO4qtYR/D3A991F";s.src="https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";s.onload=ok;s.onerror=fail;document.head.append(s);
   });
   worker=await Tesseract.createWorker("ita",1,{logger:m=>{if(target.isConnected&&m.status==="recognizing text")status("Lettura "+Math.round(m.progress*100)+"%");}});
   const {data}=await worker.recognize(file);
   if(target.isConnected&&dlg.open){target.value=data.text;parseReceipt(data.text);}
  }catch{if(target.isConnected)status("Lettura non riuscita. Incolla il testo o completa i campi a mano.");}
  finally{await worker?.terminate();}
 };
 el("useReceipt").onclick=()=>{
  if(!el("scanAmount").reportValidity()||!(Number(el("scanAmount").value)>0)||!el("scanVendor").value.trim()||!el("scanDate").value){status("Completa fornitore, importo e data.");return;}
  if((el("expenseAmount").value||el("expenseDescription").value)&&!confirm("Sostituire il movimento in compilazione?"))return;
  const a=job(el("scanJob").value);dlg.close();cost(a);
  el("expenseDescription").value=el("scanVendor").value;el("expenseAmount").value=el("scanAmount").value;el("expenseDate").value=el("scanDate").value;
  el("expenseCategory").value="";el("expenseNotes").value="";window.workCopy?.save("expenses");toast("Verifica la spesa e salva.");
 };
}


async function jpeg(file){
 const img=new Image(),url=URL.createObjectURL(file);
 try{
  img.src=url;await img.decode();
  const c=document.createElement("canvas"),ratio=Math.min(1,1400/Math.max(img.width,img.height));
  c.width=img.width*ratio;c.height=img.height*ratio;
  c.getContext("2d").drawImage(img,0,0,c.width,c.height);
  return {src:c.toDataURL("image/jpeg",.82),w:c.width,h:c.height};
 }finally{URL.revokeObjectURL(url);}
}
function report(a){
 const c=findClient(a.client_id);
 const detail=info(a);
 const hasWarranty=/^\d{4}-\d{2}-\d{2}$/.test(detail.warranty||"");
 const docTitle=hasWarranty?"Garanzia d’intervento":"Rapportino di intervento";
 const docFilePrefix=hasWarranty?"Garanzia-d-intervento-IGEA-":"Rapportino-IGEA-";
 open(docTitle,`<p>${esc(c?.name)} · ${esc(formatDate(a.date))}</p>
 <label>Data intervento<input type="date" id="rDate" value="${esc(a.date||today())}"></label>
 <label>Lavorazioni eseguite<textarea id="rWork" rows="4" placeholder="Descrivi le attività eseguite"></textarea></label>
 <label>Materiali utilizzati<textarea id="rMaterials"></textarea></label>
 <label>Foto prima<input id="rBefore" type="file" accept="image/*" multiple></label>
 <label>Foto dopo<input id="rAfter" type="file" accept="image/*" multiple></label>
 <label>Nome del firmatario<input id="rPerson" value="${esc(c?.name||"")}"></label>
 <p>Firma per presa visione</p><canvas id="rSign" width="840" height="280"></canvas>
 <button class="secondary" id="rClear">Cancella firma</button>
 <div class="proBar"><button class="primary" id="rDownload">Scarica PDF</button><button class="secondary" id="rShare">Prepara per WhatsApp</button></div>
 <button class="secondary" id="rStore">Archivia nei documenti del lavoro</button>`);
 el("rMaterials").value=detail.usedMaterials||"";
 el("rWork").value=(detail.days||[]).filter(x=>x.note&&x.note!=="Cronometro").map(x=>formatDate(x.date)+" · "+x.note).join("\n");
 const control=new AbortController();dlg._draftSignal=control.signal;
 const cleanup=custodia.draft(dlg,"report."+a.id,["#rDate","#rWork","#rMaterials","#rPerson"],"Testo salvato sul dispositivo per 30 giorni. Firma e foto sono da inserire di nuovo.");
 let prepared;
 function invalidate(){prepared=null;el("rShare").textContent="Prepara per WhatsApp";el("rStore").disabled=false;}
 const pad=el("rSign"),ctx=pad.getContext("2d");let active=false,signed=false;
 ctx.lineWidth=4;ctx.lineCap="round";ctx.strokeStyle="#232222";
 const clear=()=>{invalidate();signed=false;ctx.clearRect(0,0,pad.width,pad.height);};
 el("rClear").onclick=clear;
 dlg.oninput=()=>{invalidate();if(signed){clear();status("Dati modificati. Raccogli nuovamente la firma.");}el("rStore").disabled=false;};
 dlg.onclose=()=>{control.abort();prepared=null;dlg.oninput=null;dlg.onclose=null;};
 const point=e=>{const r=pad.getBoundingClientRect();return [(e.clientX-r.left)*pad.width/r.width,(e.clientY-r.top)*pad.height/r.height];};
 pad.onpointerdown=e=>{invalidate();pad.setPointerCapture(e.pointerId);active=true;ctx.beginPath();ctx.moveTo(...point(e));};
 pad.onpointermove=e=>{if(active){ctx.lineTo(...point(e));ctx.stroke();signed=true;el("rStore").disabled=false;}};
 pad.onlostpointercapture=()=>active=false;
 async function make(){
  if(!el("rWork").value.trim()||!el("rDate").value)throw Error("Inserisci data e lavorazioni.");
  if(signed&&!el("rPerson").value.trim())throw Error("Indica il nome del firmatario.");
  const d=new window.jspdf.jsPDF({unit:"mm",format:"a4",compress:true});
  const date=el("rDate").value;
  const logoImg=new Image();logoImg.src="assets/igea-logo-bianco.svg?v=1";await logoImg.decode();
  const logo=document.createElement("canvas");logo.width=1008;logo.height=273;
  logo.getContext("2d").drawImage(logoImg,0,0,logo.width,logo.height);
  let y=0;
  const ink=[23,25,28], muted=[82,86,92], gold=[158,124,65], border=[221,224,227];
  d.setProperties({title:docTitle+" | IGEA Impianti",author:"IGEA Impianti"});
  function type(size=10,weight="normal",color=ink){
   d.setFont("helvetica",weight);d.setFontSize(size);d.setTextColor(...color);
  }
  function header(){
   d.setFillColor(...ink);d.rect(0,0,210,46,"F");
   d.addImage(logo,"PNG",15,14,66,17.875,"igea-logo");
   type(9,"bold",[218,186,128]);d.text("DOCUMENTI DI LAVORO",195,17,{align:"right"});
   type(19,"bold",[255,255,255]);d.text(docTitle,195,28,{align:"right"});
   type(9,"normal",[223,225,228]);
   d.text(formatDate(date)+"  |  Rif. "+String(a.id).slice(0,8).toUpperCase(),195,36,{align:"right"});
   d.setDrawColor(...gold);d.setLineWidth(.5);d.line(0,46,210,46);y=54;
  }
  function fit(h){if(y+h>275){d.addPage();header();}}
  function section(title){
   type(8.5,"bold",gold);d.text(title,15,y+3);
   d.setDrawColor(...border);d.setLineWidth(.25);d.line(15,y+5.5,195,y+5.5);y+=11;
  }
  function block(title,text){
   if(!text)return;
   type(10);
   const lines=String(text).split(/\r?\n/).flatMap(s=>s?d.splitTextToSize(s,180):[""]);
   fit(18);section(title);
   for(const line of lines){
    fit(5.5);type(10);d.text(line,15,y);y+=5.5;
   }
   y+=6;
  }
  header();
  block("CLIENTE E SEDE", [c?.name,[c?.address,c?.city].filter(Boolean).join(" · ")].filter(Boolean).join("\n"));
  block("LAVORAZIONI ESEGUITE",el("rWork").value);
  block("MATERIALI UTILIZZATI",el("rMaterials").value);
  if(detail.hours)block("ORE COMPLESSIVE DEL LAVORO",String(detail.hours).replace(".",","));
  if(hasWarranty){
   fit(26);d.setFillColor(247,245,240);d.roundedRect(15,y,180,20,2,2,"F");
   d.setFillColor(...gold);d.rect(15,y,1,20,"F");
   type(8.5,"bold",gold);d.text("GARANZIA",21,y+7);
   type(10);d.text("Scadenza registrata",21,y+15);
   type(11,"bold");d.text(formatDate(detail.warranty),189,y+15,{align:"right"});y+=27;
  }
  for(const [id,title] of [["rBefore","FOTO PRIMA"],["rAfter","FOTO DOPO"]]){
   const files=Array.from(el(id).files);
   for(let i=0;i<files.length;i+=2){
    fit(66);section(title);
    for(const [j,file] of files.slice(i,i+2).entries()){
     const img=await jpeg(file),k=Math.min(86/img.w,46/img.h);
     d.addImage(img.src,"JPEG",15+j*92,y,img.w*k,img.h*k);
    }
    y+=51;
   }
  }
  fit(signed?49:20);section("FIRMA PER PRESA VISIONE");
  type(10,signed?"bold":"normal");d.text(el("rPerson").value.trim()||"Firma non acquisita",15,y);y+=4;
  if(signed)d.addImage(pad.toDataURL(),"PNG",15,y,84,28);
  else if(el("rPerson").value.trim()){type(9,"normal",muted);d.text("Firma non acquisita",15,y+2);}
  const pages=d.getNumberOfPages();
  for(let i=1;i<=pages;i++){
   d.setPage(i);d.setDrawColor(...border);d.line(15,282,195,282);
   type(8,"bold",muted);d.text("IGEA IMPIANTI",15,288);
   type(8,"normal",muted);d.text(i+" / "+pages,195,288,{align:"right"});
  }
  return new File([d.output("blob")],docFilePrefix+date+".pdf",{type:"application/pdf"});
 }
 for(const id of ["rDownload","rShare","rStore"])el(id).onclick=async()=>{
  dlg.inert=true;status("Preparazione PDF…");
  try{
   const file=prepared||await make();
   if(id==="rShare"&&!prepared&&navigator.canShare?.({files:[file]})){
    prepared=file;el("rShare").textContent="Condividi PDF";status("PDF pronto. Tocca Condividi PDF e scegli WhatsApp.");return;
   }
   if(id==="rStore"){
    const path=currentUser.id+"/"+a.client_id+"/"+a.id+"/"+Date.now()+"-"+file.name;
    const bucket=supabaseClient.storage.from("job-documents");
    const up=await bucket.upload(path,file,{contentType:file.type,upsert:false});
    if(up.error)throw up.error;
    const row={appointment_id:a.id,client_id:a.client_id,name:file.name,storage_path:path,mime_type:file.type,user_id:currentUser.id};
    const ins=await supabaseClient.from("job_documents").insert(row).select().single();
    if(ins.error){await bucket.remove([path]);throw ins.error;}
    jobDocuments.unshift(ins.data);cleanup();el(id).disabled=true;
    try{if(jobStore.get(a.id).change===detail.change)jobStore.write(a.id,{usedMaterials:el("rMaterials").value.trim()});}catch{status("PDF archiviato. Salva i materiali nel cantiere.");return;}status("Archiviato nei documenti del lavoro.");
   }else if(id==="rShare"&&navigator.canShare?.({files:[file]})){
    await navigator.share({files:[file],title:docTitle});status("Condivisione completata.");
   }else{
    const link=document.createElement("a");link.href=URL.createObjectURL(file);link.download=file.name;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),60000);status(id==="rShare"?"Condivisione diretta non disponibile. Allega il PDF scaricato su WhatsApp.":"Scaricamento avviato.");
   }
  }catch(e){status(e.name==="AbortError"?"Operazione annullata":e.message||"Errore nella creazione del PDF.");}
  finally{dlg.inert=false;}
 };
}
document.addEventListener("click",e=>{
 const b=e.target.closest("button");if(!b)return;
 const t=b.dataset;
 if(t.hoursSave&&saveDetails(job(t.hoursSave)))toast("Dati salvati. Verifica lo stato della sincronizzazione.");
 if(t.report&&saveDetails(job(t.report)))report(job(t.report));
 if(t.ics)exportDates(job(t.ics));
 if(t.cost)cost(job(t.cost));
 if(t.dictate)speak(t.dictate,b);
 if("plan" in t)plan();
 if("scan" in t)scan();
 if("bills" in t)showPage("payments");

});
})();

/* Dettaglio di cassa. La scheda lavoro e la panoramica hanno perimetri distinti. */
(()=>{
"use strict";
const by=id=>document.getElementById(id),esc=escapeHTML;
const dialog=document.createElement("dialog");
dialog.id="cashBook";
dialog.setAttribute("aria-labelledby","cashTitle");
document.body.append(dialog);
const types={all:"Tutti",income:"Entrate",expense:"Uscite"};
const amount=n=>cashFormatter.format(n/100);
const signed=n=>(n<0?"−":n>0?"+":"")+amount(Math.abs(n));
const label=d=>d?new Date(d+"T12:00:00").toLocaleDateString("it-IT",{weekday:"short",day:"numeric",month:"long",year:"numeric"}):"Senza data";
const fold=v=>String(v||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const chevron='<svg aria-hidden="true" viewBox="0 0 16 16"><path d="M6 3l5 5-5 5"/></svg>';
let mode,rows=[],visible=[],workId;
function buildRows(id){
 const scoped=id!=null;
 const source=scoped?jobMovementTotals(id).list:expenses.filter(x=>inDashboardRange(x.date));
 const list=source.map(x=>({
   ref:x.id,kind:"movement",date:x.date||"",type:x.type||"expense",cents:Math.round(Number(x.amount||0)*100),
   title:x.description||(x.type==="income"?"Entrata":"Uscita"),category:x.category||"",
   note:x.notes||"",client:findClient(x.client_id)?.name||"",jobId:x.appointment_id
 }));
 if(!scoped){
  for(const p of payments){
   const date=p.payment_date||p.due_date;
   if(getPaymentStatus(p)!=="pagato"||!inDashboardRange(date))continue;
   list.push({ref:p.id,kind:"payment",date,type:"income",cents:Math.round(Number(p.amount||0)*100),title:"Pagamento incassato",
    client:findClient(p.client_id)?.name||"",jobId:p.appointment_id,category:p.method||"Pagamento",
    note:[!p.payment_date?"Data di incasso assente. È indicata la scadenza.":"",p.notes].filter(Boolean).join(" ")});
  }
 }
 const jobs=new Map(appointments.map(a=>[String(a.id),a]));
 for(const r of list){
  const a=jobs.get(String(r.jobId));
  r.work=a?jobDisplayTitle(a,findClient(a.client_id)):"";
  r.client=r.client||findClient(a?.client_id)?.name||"";
  r.value=r.type==="income"?r.cents:-r.cents;
  r.search=fold([r.title,r.category,r.client,r.work,r.note,r.date,formatDate(r.date),amount(r.cents),amount(r.cents).replaceAll(".",""),r.cents/100].join(" "));
 }
 return list.sort((a,b)=>b.date.localeCompare(a.date));
}
function draw(){
 const query=fold(by("cashSearch").value.trim()),date=by("cashDate").value;
 const matches=rows.filter(r=>(!date||r.date===date)&&(!query||r.search.includes(query)));
 visible=matches.filter(r=>mode==="all"||r.type===mode);
 for(const b of dialog.querySelectorAll("[data-scope]")){
   b.setAttribute("aria-pressed",String(mode===b.dataset.scope));
 }
 const total=visible.reduce((n,r)=>n+r.value,0);
 by("cashAmount").textContent=mode==="expense"?signed(total):amount(total);
 by("cashAmount").className=total<0?"cash-expense":total>0?"cash-income":"";
 by("cashCount").textContent=(mode==="all"?"Saldo":types[mode])+" · "+visible.length+(visible.length===1?" movimento":" movimenti");
 by("cashClear").hidden=!(query||date);
 by("cashExport").disabled=!visible.length;
 const groups=new Map();
 for(const r of visible){
   if(!groups.has(r.date))groups.set(r.date,[]);
   groups.get(r.date).push(r);
 }
 by("cashRows").innerHTML=Array.from(groups,([day,entries])=>{
   const net=entries.reduce((n,r)=>n+r.value,0);
   return `<section><div class="cashDay"><span>${esc(label(day))}</span><b>${signed(net)}</b></div>${entries.map(r=>{
    const sub=[!workId&&r.client,r.category!==r.title&&r.category].filter(Boolean).join(" · ");
    return `<details><summary class="cash-${r.type}">
      <i aria-hidden="true">${r.type==="income"?"↙":"↗"}</i>
      <span>${esc(r.title)}<small>${esc(sub||types[r.type])}</small></span><b>${signed(r.value)}</b>${chevron}</summary>
      <div class="cashMore">${[["Data movimento",formatDate(r.date)],["Cliente",r.client],["Lavoro",r.work],["Categoria",r.category],["Note",r.note]].filter(x=>x[1]).map(([k,v])=>`<div><small>${k}</small>${esc(v)}</div>`).join("")}<button class="sButton" data-tap="${r.kind}" data-ref="${esc(r.ref)}">Apri dettaglio ›</button></div></details>`;
   }).join("")}</section>`;
 }).join("")||`<div class="cashBlank">${query||date?"Nessun movimento corrisponde ai filtri.":mode==="income"?"Nessuna entrata registrata.":mode==="expense"?"Nessuna uscita registrata.":"Nessun movimento registrato."}</div>`;
 by("cashRows").scrollTop=0;
}
function download(){
 const cell=v=>{
  let s=String(v??"");
  if(/^\s*[=+@-]/.test(s))s="'"+s;
  return '"'+s.replaceAll('"','""')+'"';
 };
 const lines=visible.map(r=>[formatDate(r.date),r.client,r.work,r.title,r.category,r.note].map(cell).concat(["income","expense"].map(t=>t===r.type?(r.cents/100).toFixed(2).replace(".",","):"")).join(";"));
 const content="\uFEFFData;Cliente;Lavoro;Descrizione;Categoria;Note;Entrate EUR;Uscite EUR\r\n"+lines.join("\r\n");
 const link=document.createElement("a");
 link.href=URL.createObjectURL(new Blob([content],{type:"text/csv;charset=utf-8"}));
 link.download="IGEA-"+(mode==="all"?"Movimenti":types[mode])+"-"+(by("cashDate").value||today())+".csv";
 link.click();setTimeout(()=>URL.revokeObjectURL(link.href),60000);
}
function show(b){
 workId=b.dataset.work;mode=b.dataset.ledger;
 const a=workId!=null?appointments.find(x=>String(x.id)===workId):null;
 if(workId!=null&&!a){toast("Lavoro non trovato.");return;}
 rows=buildRows(workId);
 const from=by("dashDateFrom").value,to=by("dashDateTo").value;
 const title=a?findClient(a.client_id)?.name||"Lavoro":"Movimenti di cassa";
 const subtitle=a?[a.date?"Lavoro del "+formatDate(a.date):"",a.notes||a.title].filter(Boolean).join(" · "):from&&to?formatDate(from)+" – "+formatDate(to):by("dashboardPeriod").selectedOptions[0].textContent;
 dialog.innerHTML=`<div class="cashHead"><div><h2 id="cashTitle">${esc(title)}</h2><p>${esc(subtitle)}</p></div><button id="cashClose" autofocus aria-label="Chiudi dettaglio">${igeaCards.icon("exit")}</button></div>
 <div class="cashTop"><div role="status"><small id="cashCount"></small><strong id="cashAmount"></strong></div><button id="cashExport" aria-label="Esporta i movimenti visualizzati in CSV">↓ CSV</button></div>
 <div class="cashModes">${Object.entries(types).map(([v,t])=>`<button data-scope="${v}">${t}</button>`).join("")}</div>
 <div class="cashTools"><input id="cashSearch" type="search" aria-label="Cerca nei movimenti" placeholder="Voce o importo"><label>Giorno<input type="date" lang="it-IT" id="cashDate" aria-label="Filtra per giorno"></label></div>
 <button id="cashClear" hidden>Azzera filtri</button><div id="cashRows"></div>`;
 by("cashClose").onclick=()=>dialog.close();
 for(const tab of dialog.querySelectorAll("[data-scope]"))tab.onclick=()=>{mode=tab.dataset.scope;draw();};
 by("cashDate").onchange=by("cashSearch").oninput=draw;
 by("cashClear").onclick=()=>{by("cashSearch").value=by("cashDate").value="";draw();};
 by("cashExport").onclick=download;
 draw();dialog.showModal();
}
dialog.addEventListener("keydown",e=>{if(e.key==="Escape"||e.key==="Tab")e.stopPropagation();});
dialog.onclose=()=>{dialog.replaceChildren();rows=[];visible=[];};
for(const [id,kind] of [["dashIncome","income"],["dashExpenses","expense"],["dashNet","all"]]){
 const card=by(id).closest("article");
 card.setAttribute("role","button");card.setAttribute("aria-haspopup","dialog");card.tabIndex=0;
 card.dataset.ledger=kind;
 card.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();card.click();}};
}
document.addEventListener("click",e=>{const b=e.target.closest("[data-ledger]");if(b)show(b);});
})();
