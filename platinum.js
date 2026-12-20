(()=>{
 "use strict";
 const dash=document.getElementById("dashboard");
 const paths=[
 "M12 5v14M5 12h14",
 "M4 19V5h16v14H4M8 3v4m8-4v4M4 10h16",
 "M4 7h16M4 17h16m-4-4 4 4-4 4M8 3 4 7l4 4",
 "M4 12h16M9 5l-5 7 5 7M15 5l5 7-5 7",
 "M12 3a3 3 0 0 0-3 3v6a3 3 0 1 0 6 0V6a3 3 0 0 0-3-3M5 11v1a7 7 0 0 0 14 0v-1M12 19v3",
 "M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5M4 12h16"
 ];
 const svg=i=>'<svg width="20" height="20" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[i]+'"/></svg>';
 dash.querySelectorAll(".quick-grid + .proBar button").forEach((b,i)=>b.insertAdjacentHTML("afterbegin",svg(i+4)));
 const buttons=[...dash.querySelectorAll(".quick-grid button,.quick-grid + .proBar button")];
 const add=document.createElement("button");
 add.className="ii-add";add.type="button";add.setAttribute("aria-label","Registrazione rapida");add.innerHTML=svg(0);
 document.querySelector(".header-tools").prepend(add);
 add.onclick=()=>{
  const dialog=document.createElement("dialog");dialog.className="studioDialog ii-actions";
  dialog.innerHTML='<div class="sBar"><h2>Nuova registrazione</h2><button class="sButton iiExit" aria-label="Chiudi">'+igeaCards.icon("exit")+'</button></div><div class="sBody"></div>';
  dialog.querySelector("button").onclick=()=>dialog.close();
  dialog.onclose=()=>dialog.remove();
  for(const src of [dash.querySelector(".new-appointment"),...buttons]){
   const b=document.createElement("button");b.type="button";b.className="sButton";
   b.innerHTML=(src.querySelector("svg")?.outerHTML||"")+"<span></span>";
   b.querySelector("span").textContent=src.textContent.trim();
   b.onclick=()=>{dialog.close();src.click()};
   dialog.querySelector(".sBody").append(b);
  }
  document.body.append(dialog);dialog.showModal();
 };
 // Keep existing actions and keyboard focus order together.
 const region=document.createElement('div');region.className='ii-work';
 const bar=dash.querySelector(".quick-grid"),tools=bar.nextElementSibling;
 const field=dash.querySelector(".field");
 field.before(region);region.append(field);
 const quick=document.createElement('div');quick.className='ii-tools';
 quick.innerHTML='<h2>Azioni rapide</h2>';quick.append(bar,tools);region.append(quick);
 const label=document.getElementById('todayLabel');
 const date=new Intl.DateTimeFormat("it-IT",{weekday:"long",day:"numeric",month:"long",year:"numeric"});
 function tick(){label.textContent=date.format(new Date());}
 tick();document.addEventListener("visibilitychange",()=>{if(!document.hidden)tick()});
})();
