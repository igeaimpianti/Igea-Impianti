(()=>{
"use strict";
const $=id=>document.getElementById(id),esc=escapeHTML,fmt=n=>cashFormatter.format(n),round=n=>Math.round(n*100)/100;
const lookup=id=>appointments.find(a=>String(a.id)===String(id));
const dateKey=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
const minutes=n=>Math.floor(n/60)+" h "+String(n%60).padStart(2,"0")+" min";
const icons={
 photo:"M3 7H7L9 4H15L17 7H21V20H3ZM16 13A4 4 0 1 1 8 13A4 4 0 1 1 16 13",
 material:"M3 7L12 3L21 7V17L12 21L3 17ZM3 7L12 11L21 7M12 11V21M8 5L17 9V13",
 cost:"M5 3L8 5L12 3L16 5L19 3V21L16 19L12 21L8 19L5 21ZM9 9H15M9 13H15",
 hours:"M21 12A9 9 0 1 1 3 12A9 9 0 1 1 21 12M12 7V12L16 14"
};
const icon=k=>icons[k]?'<svg aria-hidden="true" width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="#e8d4af" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"><path d="'+icons[k]+'"/></svg>':"";
const act=(k,s)=>'<button type="button" class="sButton" data-op="'+k+'">'+icon(k)+s+'</button>';
const planKey=id=>"durata-"+id;
function schedule(id){const p=id?jobStore.snapshot()[planKey(id)]||{}:{};return {duration:p.duration||60,travel:p.travel||0}}
function fields(id){
 const p=schedule(id);
 return '<div class="sPair opPlan"><label>Durata (min)<input type="number" id="opDuration" min="1" max="1440" step="1" required value="'+p.duration+'"></label><label>Viaggio prima (min)<input type="number" id="opTravel" min="0" max="1440" step="1" required value="'+p.travel+'"></label></div><small class="opHelp">Tempo previsto per arrivare. Senza orario non si controllano gli incastri.</small><div class="opWarn" role="status" id="opWarn"></div>';
}
function start(a){
 const [h,m]=a.time.split(':').map(Number);
 return Date.parse(a.date+"T00:00:00Z")/60000+h*60+m
}
function conflicts(item,p){
 if(!item.time||!item.date||item.status==="completato")return [];
 const s=start(item),out=[];
 for(const a of appointments){
  if(!a.time||a.status!=="programmato"||String(a.id)===String(item.id)||Math.abs(start(a)-s)>2880)continue;
  const q=schedule(a.id),t=start(a);
  const gap=t<s?s-t-q.duration:t-s-p.duration;
  const need=t<s?p.travel:q.travel;
  if(gap<need)out.push((gap<0?"Sovrapposizione":"Viaggio troppo breve · mancano "+(need-gap)+" min")+" con "+clientName(a.client_id)+" · "+formatDate(a.date)+" "+a.time.slice(0,5));
 }
 return out;
}
function review(date,time,id,submit=true){
 const prefix=id?"edit":"";
 const find=k=>$(prefix+"op"+k);
 const d=find("Duration"),t=find("Travel");
 if(submit&&(!d.reportValidity()||!t.reportValidity()))return null;
 const p={duration:+d.value,travel:+t.value};
 const notes=conflicts({date,time,id},p);
 find("Warn").textContent=notes.join(" • ");
 if(submit&&notes.length&&!confirm(notes.join("\n")+"\nSalvare comunque?"))return null;
 return p;
}
function storePlan(id,p){try{jobStore.write(planKey(id),p)}catch{alert("Appuntamento salvato. Durata e viaggio da reinserire.")}}
function slot(a){
 if(!a.time||a.status!=="programmato")return "";
 const p=schedule(a.id),warnings=conflicts(a,p);
 return '<small>'+p.duration+' min'+(p.travel?' · viaggio '+p.travel+' min':'')+'</small>'+(warnings.length?'<small class="opWarn">'+esc(warnings.join(" • "))+'</small>':"");
}
document.addEventListener("input",e=>{
 const id=e.target.id;
 if(/^(appointment(Date|Time)|op(Duration|Travel))$/.test(id))review($("appointmentDate").value,$("appointmentTime").value,null,false);
 if(/^(editAppointment(Date|Time)|editop(Duration|Travel))$/.test(id))review($("editAppointmentDate").value,$("editAppointmentTime").value,$("editopDuration").dataset.job,false);
});
const timerKey=()=>"igea.timer.1."+currentUser.id;
const read=()=>currentUser?JSON.parse(localStorage.getItem(timerKey())||"null"):null;
function intervals(t,now){return t.segments.concat(t.start?[[t.start,now]]:[])}
const elapsed=t=>intervals(t,Date.now()).reduce((s,[x,y])=>s+Math.max(0,y-x),0);
function split(t,now){
 const parts={};
 for(let [x,y] of intervals(t,now)){
  if(y<x||y-x>7*86400000)throw Error("Durata anomala. Controlla l’orologio o registra le ore a mano.");
  while(x<y){
   const d=new Date(x),key=dateKey(d);
   d.setHours(24,0,0,0);const end=Math.min(+d,y);
   parts[key]=(parts[key]||0)+end-x;x=end;
  }
 }
 return Object.entries(parts).map(([date,ms])=>({date,hours:round(ms/3600000),elapsedMs:ms,note:"Cronometro",paths:[],session:t.token})).filter(x=>x.hours>0);
}
function tick(){
 if(!currentUser)return;
 const t=read(),box=$("opClock"),home=$("opLive");
 const seconds=t?Math.floor(elapsed(t)/1000):0;
 const time=[Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(n=>String(n).padStart(2,"0")).join(":");
 if(home){
  home.hidden=!t;
  if(t){
   const a=lookup(t.id);const label=(t.start?"In corso":"In pausa")+" · "+time+" · "+(a?clientName(a.client_id):"Lavoro non disponibile")+" ›";
   if(home.textContent!==label)home.textContent=label;
   home.onclick=()=>{if(a)window.officina.openSite(a);else if(confirm("Lavoro non disponibile. Eliminare il conteggio locale?"))set(null)};
  }
 }
 if(!box)return;
 const other=t&&String(t.id)!==box.dataset.id;
 box.querySelector("output").textContent=other?"Altro cantiere attivo":time;
 box.querySelector("small").textContent=t&&!other?fmt(round(elapsed(t)/3600000*window.officina.rate()))+" · "+(t.start?"In corso":"In pausa"):"Cronometro su questo dispositivo";
 const state=other?"other":!t?"idle":t.start?"running":"paused";
 if(box.dataset.state===state)return;
 box.dataset.state=state;
 box.querySelector(".opBtns").innerHTML=other?"":!t?act("start","Inizia lavoro"):act(t.start?"pause":"resume",t.start?"Pausa":"Riprendi")+act("finish","Fine lavoro")+act("cancel","Annulla timer");
}
function set(t){if(t)localStorage.setItem(timerKey(),JSON.stringify(t));else localStorage.removeItem(timerKey());tick()}
function timer(a,append){
 const t=read(),now=Date.now();
 if(a==="start"&&!t)set({id:$("opClock").dataset.id,token:crypto.randomUUID(),start:now,segments:[]});
 else if(t&&String(t.id)===$("opClock").dataset.id){
  if(a==="pause"&&t.start)set({...t,segments:intervals(t,now),start:null});
  if(a==="resume"&&!t.start)set({...t,start:now});
  if(a==="cancel"&&confirm("Eliminare il tempo non ancora aggiunto al diario?"))set(null);
  if(a==="finish"){
   const rows=split(t,now);
   if(!rows.length)return alert("Attendi almeno 18 secondi oppure inserisci le ore a mano.");
   if(!confirm("Aggiungere "+round(rows.reduce((s,r)=>s+r.hours,0)).toLocaleString("it-IT")+" h al diario? Salva poi il cantiere per confermare."))return;
   if(append(rows,t.token))set(null);
  }
 }
}
function tools(a){
 return '<div class="opTools">'+(a.status==="programmato"?'<div id="opClock" data-id="'+esc(a.id)+'"><output></output><small></small><div class="opBtns"></div></div>':"")+
 '<div class="opGrid">'+act("photo","Foto")+act("material","Materiali")+act("cost","Spesa")+act("hours","Ore e viaggio")+'</div></div>';
}
function accuracy(days){
 return days.reduce((n,r)=>{
  if(r.elapsedMs)return n+r.elapsedMs/3600000-r.hours;
  if(r.travel)return n+r.travel/60-round(r.travel/60);
  return n;
 },0);
}
function monthly(panel,entries,rate){
 const d=panel("Riepilogo mensile",'<label>Mese<input type="month" id="opMonth" max="'+today().slice(0,7)+'" value="'+today().slice(0,7)+'"></label><div id="opResult"></div>');
 const rows=entries(),days=[];
 for(const a of appointments.filter(x=>x.status!=="annullato")){
  const data=jobStore.get(a.id),logs=data.days||[];
  days.push(...logs);
  const extra=round(Number(data.hours||0)-logs.reduce((s,r)=>s+Number(r.hours),0));
  if(extra>0)days.push({date:a.date,hours:extra});
 }
 const calc=(key,max)=>{
  const match=x=>x.date?.startsWith(key)&&+x.date.slice(-2)<=max;
  let inc=0,out=0,h=0,travel=0;
  for(const x of rows.filter(match))if(x.value>=0)inc+=x.value;else out-=x.value;
  for(const x of days.filter(match)){h+=Number(x.hours)+accuracy([x]);travel+=Number(x.travel||0)}
  return [round(inc),round(out),round(inc-out),round(h),travel,round(h*rate),round(inc-out-round(h*rate))];
 };
 function draw(){
  const k=$("opMonth").value;if(!k||!$("opMonth").checkValidity())return;
  const limit=k===today().slice(0,7)?Number(today().slice(-2)):31;
  const cursor=new Date(k+"-01T12:00:00");
  const values=Array.from({length:3},()=>{const key=dateKey(cursor).slice(0,7),v=calc(key,limit);cursor.setMonth(cursor.getMonth()-1);return {v,key}});
  const labels=["Incassi","Spese","Saldo di cassa","Ore totali","Di cui viaggio","Manodopera","Utile stimato"];
  $("opResult").innerHTML='<div class="opMonth"><span>Utile stimato</span><strong>'+esc(fmt(values[0].v[6]))+'</strong><span>Variazione sul mese scorso · '+esc(fmt(values[0].v[6]-values[1].v[6]))+'</span></div><div class="opTable"><b>Mese</b>'+values.map(o=>'<b data-tap="period" tabindex="0" role="button" data-ref="'+o.key+'">'+o.key.slice(5)+'/'+o.key.slice(2,4)+'</b>').join("")+labels.map((l,i)=>'<span>'+l+'</span>'+values.map(o=>'<b data-tap="'+([3,4,5].includes(i)?"hours":"period")+'" data-filter="'+i+'" tabindex="0" role="button" data-ref="'+o.key+'">'+esc(i===3?o.v[i].toLocaleString("it-IT")+" h":i===4?minutes(o.v[i]):fmt(o.v[i]))+'</b>').join("")).join("")+'</div><p class="sMuted">'+(limit<31?"Confronto fino al giorno "+limit+". ":"Mesi interi. ")+'Incassi meno spese e ore valorizzate alla tariffa attuale di '+esc(fmt(rate))+'/h. Ore senza diario attribuite alla data del lavoro. Stima di cassa prima delle imposte, IVA inclusa se registrata.</p>';
 }
 $("opMonth").onchange=draw;draw();
}
const groups=[
 ["next","Prossimo intervento",".ii-work > .field"],
 ["quick","Azioni rapide",".ii-tools"],
 ["alerts","Promemoria","#alerts"],
 ["cash","Cassa mensile","#sOverview"],
 ["plan","Pianificazione","#sPlan"],
 ["numbers","Attività e grafici",".dashboard-filter,#customRange,.financial-cards,#dashExtraSummary,.dashboard-columns"]
];
let nodes;
function pref(){
 const all=groups.map(g=>g[0]),p=jobStore.get("home-layout-1");
 return {order:[...new Set([...(p.order||[]),...all])].filter(k=>all.includes(k)),hide:p.hide||[]};
}
function layout(){
 if(!nodes)return;
 const p=pref(),area=$("opCards");
 const signature=JSON.stringify(p);if(area.dataset.layout===signature)return;area.dataset.layout=signature;
 for(const k of p.order){
  const n=nodes[k];
  n.hidden=p.hide.includes(k);area.append(n);
 }
 const first=p.order.filter(k=>!p.hide.includes(k));
 area.classList.toggle("opPair",["next","quick"].every(k=>first.slice(0,2).includes(k)));
}
function customize(){
 const d=window.officina.panel("Organizza la Home",'<p class="sMuted">Scegli le schede e spostale con le frecce. Gli avvisi urgenti e le bozze restano visibili.</p><div id="opList"></div><div class="opBtns">'+act("reset","Ripristina")+act("save","Salva Home")+'</div>');
 let {order,hide}=pref();
 function draw(){
  $("opList").innerHTML=order.map((k,i)=>'<div class="opRow"><label><input type="checkbox" data-index="'+i+'" '+(hide.includes(k)?"":"checked")+'>'+groups.find(g=>g[0]===k)[1]+'</label><button aria-label="Sposta su" data-move="-1" data-index="'+i+'" '+(!i?"disabled":"")+'>↑</button><button aria-label="Sposta giù" data-move="1" data-index="'+i+'" '+(i===order.length-1?"disabled":"")+'>↓</button></div>').join("");
 }
 draw();
 d.onchange=e=>{const k=order[+e.target.dataset.index];hide=e.target.checked?hide.filter(x=>x!==k):[...hide,k]};
 d.onclick=e=>{
  const b=e.target.closest("button");if(!b)return;
  if(b.dataset.move){const i=+b.dataset.index,j=i+Number(b.dataset.move);[order[i],order[j]]=[order[j],order[i]];draw()}
  if(b.dataset.op==="reset"){order=groups.map(g=>g[0]);hide=[];draw()}
  if(b.dataset.op==="save"){
   if(order.every(k=>hide.includes(k)))return alert("Scegli almeno una scheda.");
   try{jobStore.write("home-layout-1",{order,hide});layout();d.close()}catch(err){alert(err.message)}
  }
 };
}
function install(){
 const dash=$("dashboard"),bar=document.createElement("div");
 bar.className="opNav";
 bar.innerHTML=act("month","Riepilogo mensile")+act("layout","Personalizza")+'<button type="button" class="sButton" id="opLive" hidden></button>';
 dash.querySelector(".sOfficeSearch").after(bar);
 bar.querySelector('[data-op="month"]').onclick=()=>window.officina.month();
 bar.querySelector('[data-op="layout"]').onclick=customize;
 const area=document.createElement("div");area.id="opCards";area.className="ii-work";
 nodes={};
 for(const [k,,selector] of groups){
  const wrap=document.createElement("div");wrap.className="opBlock op-"+k;wrap.append(...dash.querySelectorAll(selector));nodes[k]=wrap;
 }
 dash.querySelector(".ii-work").remove();dash.append(area);
 layout();tick();
 window.addEventListener("igea:render",()=>{layout();tick()});
 window.addEventListener("storage",tick);
 setInterval(()=>{if(!document.hidden)tick()},1000);
}
window.officina={accuracy,fields,slot,review,storePlan,tick,timer,tools,monthly,
 editFields:id=>fields(id).replaceAll('id="op','id="editop').replace('id="editopDuration"','id="editopDuration" data-job="'+esc(id)+'"'),
 reset(){if($("opTravel")){$("opTravel").value=0;$("opDuration").value=60;$("opWarn").textContent=""}},
 active:id=>String(read()?.id)===String(id)};
$("appointmentTime").insertAdjacentHTML("afterend",fields());
document.addEventListener("DOMContentLoaded",install);
})();
officina.expense=(a,panel,onSave)=>{
 const d=panel("Spesa di cantiere",'<p>'+escapeHTML(clientName(a.client_id))+' · '+escapeHTML(a.notes||a.title||"Intervento")+'</p><form><label>Categoria<select name="category"><option>Materiali</option><option>Trasferta</option><option>Altre spese</option></select></label><label>Descrizione<input name="description" maxlength="240" required placeholder="Es. cavo, pedaggio"></label><label>Importo (€)<input name="amount" type="number" step=".01" min=".01" required></label><label>Data<input name="date" type="date" required value="'+today()+'"></label><p class="sMuted">La spesa viene registrata subito nei movimenti, anche se esci dal diario.</p><button class="primary" type="submit">Registra spesa</button></form>');
 const form=d.querySelector("form"),owner=currentUser.id;
 const cleanup=custodia.draft(form,"expense."+a.id,["[name=category]","[name=description]","[name=amount]","[name=date]"],"Bozza salvata qui. Registrazione da confermare online.");
 let busy=false;
 form.onsubmit=async e=>{
  e.preventDefault();if(busy||currentUser?.id!==owner)return;
  if(!navigator.onLine)return alert("Connessione assente. Riprova quando torni online.");
  const data=Object.fromEntries(new FormData(form));data.description=data.description.trim();
  if(!data.description)return alert("Indica la descrizione.");
  busy=true;d.inert=true;d.oncancel=e=>e.preventDefault();
  try{
   const r=await supabaseClient.from("expenses").insert({...data,amount:Number(data.amount),type:"expense",notes:"",client_id:a.client_id,appointment_id:a.id}).select().single();
   if(r.error||!r.data)throw Error();
   if(currentUser?.id!==owner){d.close();return}
   if(!expenses.some(x=>x.id===r.data.id))expenses.unshift(r.data);
   cleanup();d.close();onSave();
  }catch{alert("Verifica i movimenti prima di riprovare. Registrazione non confermata.")}
  finally{busy=false;d.inert=false;d.oncancel=null}
 };
};
