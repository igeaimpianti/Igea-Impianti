/* Private data recovery; never upload or share exports automatically. */
async function igeaVault(action,id=null,table=null,selection=null){
    if(!currentUser?.id||!navigator.onLine)throw Error("Accedi online per usare Cestino e copie di sicurezza.");
    const {data,error}=await supabaseClient.rpc("igea_vault",{p_action:action,p_id:id,p_table:table,p_selection:selection});
    if(error)throw error;
    return data;
}
async function igeaTrash(table,id,selection=null){
    try{
        await igeaVault("remove",id,table,selection);
        return {error:null};
    }catch(error){return {error};}
}
(()=>{
 const settings=$("settings");
 const block=document.createElement("section");
 block.className="sPanel";
 block.innerHTML='<h2>Cestino e copie di sicurezza</h2><p class="sMuted">Ripristina gli elementi dal cestino entro 30 giorni. Le copie verificabili riguardano i dati gestionali, non sono un archivio dei file allegati.</p><button class="secondary" type="button">Apri archivio protetto</button>';
 settings.querySelector(".page-heading").after(block);
 block.querySelector("button").onclick=()=>open();
 async function open(){
  const modal=$("modalContent");
  modal.innerHTML='<h2>Archivio protetto</h2><p role="status">Caricamento…</p><div data-vault-list></div><div class="actions"><button type="button" class="secondary" data-vault-backup>Crea copia ora</button><button type="button" class="secondary" onclick="closeModal()">Chiudi</button></div>';
  $("modal").classList.add("modal-center");$("modal").classList.remove("hidden");
  const list=modal.querySelector("[data-vault-list]"),message=modal.querySelector("[role=status]"),backup=modal.querySelector("[data-vault-backup]");
  const title=name=>{const el=document.createElement("h3");el.textContent=name;list.append(el);};
  const date=d=>new Date(d).toLocaleString("it-IT");
  function row(label,actions){
   const el=document.createElement("div");el.className="item";const text=document.createElement("p");text.textContent=label;el.append(text);
   for(const [name,fn] of actions){
    const button=document.createElement("button");button.className="secondary";button.type="button";button.textContent=name;
    button.onclick=()=>run(fn);el.append(button);
   }
   list.append(el);
  }
  let busy=false;
  async function run(fn){
   if(busy||!list.isConnected)return;
   busy=true;
   try{await fn();}catch(e){if(list.isConnected)message.textContent=e.message||"Operazione non riuscita. Riprova.";}
   finally{busy=false;}
  }
  function draw(data){
   if(!list.isConnected)return;
   list.replaceChildren();title("Cestino");
   for(const item of data?.bin||[])row(item.label+" · "+date(item.created),[["Ripristina",async()=>{
    if(!confirm("Ripristinare questo elemento e i dati collegati?"))return;
    await igeaVault("restore",item.id);
    await loadDatabase();
    message.textContent="Elemento ripristinato.";draw(await igeaVault("list"));
   }]]);
   if(!data?.bin?.length)row("Il cestino è vuoto.",[]);
   title("Copie di sicurezza");
   for(const item of data?.copies||[])row(date(item.created),[["Verifica",async()=>{
    const counts=await igeaVault("verify",item.id);
    message.textContent="Integrità verificata · "+Object.values(counts||{}).reduce((a,b)=>a+Number(b||0),0)+" registrazioni.";
   }]]);
   if(!data?.copies?.length)row("Nessuna copia disponibile.",[]);
  }
  backup.onclick=()=>run(async()=>{draw(await igeaVault("backup"));message.textContent="Copia disponibile. Puoi verificarne l’integrità.";});
  await run(async()=>{draw(await igeaVault("list"));message.textContent="";});
 }
})();
