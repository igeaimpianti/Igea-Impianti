(()=>{
"use strict";
const esc=v=>escapeHTML(v);
const paths={
 back:"M15 5l-7 7 7 7",next:"M9 6l6 6-6 6",exit:"M6 6l12 12M18 6 6 18",
 edit:"M14 5l5 5M4 20l5-1 12-12-5-5L4 14z",
 enter:"M18 6 6 18M6 8v10h10",out:"M6 18 18 6M8 6h10v10",
 calendar:"M4 5h16v16H4zM8 3v4m8-4v4M4 10h16",
 wallet:"M20 9V6H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h14V9H4m16 4h-5v4h5M6 6l11-3v3",
 job:"M3 7h18v13H3zM8 7V4h8v3M3 12l9 2 9-2M12 12v4",
 rate:"M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM3 10h18M7 15h4",
 moves:"M3 8h17l-4-4M21 16H4l4 4",confirm:"M4 12l5 5L20 6",
 trash:"M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7",
 plus:"M12 5v14M5 12h14",doc:"M6 3h8l5 5v13H6zM14 3v6h5M9 13h7M9 17h5"
};
const icon=k=>'<svg class="iiGlyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[k]+'"/></svg>';
function bar(type,id){
 const job=type==="job",finance=type==="finance";
 const label=job?"Indietro":finance?"Pagamenti":"Scheda lavoro";
 const attr=job?'data-job-back':finance?'data-fin-return="'+esc(id)+'"':'data-job-id="'+esc(id)+'"';
 return '<div class="iiBar"><button type="button" class="iiReturn" '+attr+'>'+icon("back")+label+'</button><button type="button" class="iiExit" aria-label="Chiudi" onclick="closeModal()">'+icon("exit")+'</button></div>';
}
function heading(a,c,title){
 return `<div class="iiIdentity"><div class="iiMedal">${icon("job")}</div><div><div class="iiOverline">${title}</div><h2>${esc(c?.name||"Cliente")}</h2><p>${esc(jobDisplayTitle(a,c))}</p><div class="iiDate">${icon("calendar")}${esc(formatDate(a.date))}${a.time?" · "+esc(a.time.slice(0,5)):""}</div></div></div>`;
}
function finance(a,c,f){
 const id=esc(a.id),ratio=f.total>0?Math.min(100,Math.max(0,100*f.collected/f.total)):0;
 const share=f.total>0?(ratio<100?Math.floor(ratio):100)+"%":"—";
 const amount=(k,label,v)=>`<button type="button" class="flowStat iiAmount" ${v<0?"data-loss":""} data-tap="${k}" data-ref="${id}"><span>${label}${icon("next")}</span><strong>${esc(money(v))}</strong></button>`;
 return `<section class="iiFinance">
 ${bar("detail",a.id)}${heading(a,c,"Pagamenti")}
 <div class="iiSummary">
 <div class="iiBalance">
 ${amount("remaining","Da incassare",f.residual)}
 <button type="button" class="iiGauge" data-tap="received" data-ref="${id}" aria-label="Incassato ${share}, apri incassi"><svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="35"/><circle cx="40" cy="40" r="35" pathLength="100" stroke-dasharray="${ratio} 100" style="opacity:${ratio?1:0}"/></svg><b>${share}</b><span>incassato</span></button>
 </div>
 <div class="iiPair">${amount("total","Totale lavoro",f.total)}${amount("received","Incassato",f.collected)}</div>
 </div>
 <div class="iiPair iiTotals">${amount("spent","Spese",f.expenses)}${amount("net","Netto incassato",f.net)}</div>
 <div class="iiControls">
 <button type="button" data-fin-action="income" data-ref="${id}">${icon("enter")}Entrata</button>
 <button type="button" data-fin-action="expense" data-ref="${id}">${icon("out")}Spesa</button>
 <button type="button" data-fin-action="edit" data-ref="${id}">${icon("edit")}Modifica totale</button>
 </div></section>`;
}
const section=(type,label,n)=>'<h3 class="iiSection">'+icon(type)+label+'<span>'+Number(n)+'</span></h3>';
document.addEventListener("click",e=>{
 const b=e.target.closest("[data-fin-action],[data-fin-return]");if(!b)return;
 if(b.dataset.finReturn)openJobFinance(b.dataset.finReturn);
 else if(b.dataset.finAction==="edit")editJobTotal(b.dataset.ref);
 else addJobMovement(b.dataset.ref,b.dataset.finAction);
 flow.top();
});
window.igeaCards={bar,heading,finance,section,icon};
})();
