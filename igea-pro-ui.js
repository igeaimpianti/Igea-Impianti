/* IGEA PRO: application shell, navigation and read-only dashboard views. */
(function(){
'use strict';
const byId=id=>document.getElementById(id);
const icon=name=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+({arrow:'<path d="M7 17 17 7M7 7h10v10"/>',chevron:'<path d="m9 5 7 7-7 7"/>',calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M16 3v4M8 3v4M3 11h18"/>',plus:'<path d="M12 5v14M5 12h14"/>'}[name]||'')+'</svg>';
let activePage='dashboard';
let previousFocus=null;
const originalPage=window.showPage;
const titles={dashboard:'Panoramica',appointments:'Agenda',clients:'Clienti',quotes:'Preventivi',payments:'Pagamenti',gallery:'Galleria','articoli-sito':'Inserisci articoli al sito web','gestione-articoli':'Gestione articoli',expenses:'Movimenti',settings:'Impostazioni'};
function closeMore(){
 byId('moreMenu').classList.add('hidden');byId('menuBackdrop').classList.add('hidden');byId('moreButton').setAttribute('aria-expanded','false');
}
window.showPage=function(page){
 if(!titles[page])return;
 if(page==='gallery'||page==='articoli-sito'||page==='gestione-articoli'){
  document.querySelectorAll('main > section[id]').forEach(el=>el.classList.toggle('hidden',el.id!==page));
 }else{
  originalPage(page);
  byId('gallery')?.classList.add('hidden');
  byId('articoli-sito')?.classList.add('hidden');
  byId('gestione-articoli')?.classList.add('hidden');
 }
 activePage=page;
 byId('pageTitle').textContent=titles[page];
 document.querySelectorAll('[data-page]').forEach(b=>{const active=b.dataset.page===page;b.classList.toggle('active',active);if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
 byId('moreButton').classList.toggle('active',['clients','expenses','settings','articoli-sito','gestione-articoli'].includes(page));
 if(page==='gestione-articoli') loadCatalogManager();
 if(page==='articoli-sito') loadSiteCategories().catch(error=>{byId('site-product-form').querySelector('[role=status]').textContent=error.message;});
 closeMore();window.scrollTo({top:0,behavior:'instant'});
};
const siteOrigin='https://igeaimpianti.com';
const productForm=byId('site-product-form');
const categoryForm=byId('site-category-form');



let catalogCategories=[],catalogSubcategories=[];
const subcategoryForm=byId('site-subcategory-form');
const catalogStatus=(form,message)=>{form.querySelector('[role=status]').textContent=message;};
const catalogSlug=name=>name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
async function catalogRows(table){
 const {data,error}=await supabaseClient.from(table).select('*').order('sort_order',{ascending:true}).order('name',{ascending:true});
 if(error)throw error;return data||[];
}
function refreshProductSubcategories(){
 const main=byId('site-product-main-category').value,sub=byId('site-product-category'),previous=sub.value;
 sub.replaceChildren(new Option(main?'Seleziona sottocategoria':'Seleziona prima la categoria',''));
 for(const item of catalogSubcategories.filter(x=>x.category_id===main))sub.add(new Option(item.name,item.id));
 sub.disabled=!main||sub.options.length===1;
 if([...sub.options].some(x=>x.value===previous))sub.value=previous;
}
byId('site-product-main-category').addEventListener('change',refreshProductSubcategories);
async function loadSiteCategories(){
 [catalogCategories,catalogSubcategories]=await Promise.all([catalogRows('catalog_categories'),catalogRows('catalog_subcategories')]);
 const parent=byId('site-parent-category'),main=byId('site-product-main-category');
 const oldParent=parent.value,oldMain=main.value;
 parent.replaceChildren(new Option('Seleziona categoria',''));
 main.replaceChildren(new Option('Seleziona categoria',''));
 for(const group of catalogCategories){parent.add(new Option(group.name,group.id));main.add(new Option(group.name,group.id));}
 if([...parent.options].some(x=>x.value===oldParent))parent.value=oldParent;
 if([...main.options].some(x=>x.value===oldMain))main.value=oldMain;
 refreshProductSubcategories();
 const list=byId('site-catalog-list');list.replaceChildren();
 for(const group of catalogCategories){
  const line=document.createElement('div');line.style.cssText='padding:12px 0;border-bottom:1px solid #ffffff20';
  const title=document.createElement('strong');title.textContent=group.name;line.append(title);
  const detail=document.createElement('div');detail.className='sub';
  const children=catalogSubcategories.filter(x=>x.category_id===group.id);
  detail.textContent=children.length?children.map(x=>x.name).join(' · '):'Nessuna sottocategoria';
  line.append(detail);list.append(line);
 }
}
async function saveCatalogForm(form,table,payload,success){
 const button=form.querySelector('button');button.disabled=true;
 try{
  const {error}=await supabaseClient.from(table).insert(payload);
  if(error)throw error;
  form.reset();await loadSiteCategories();catalogStatus(form,success);
 }catch(error){catalogStatus(form,'Errore: '+error.message);}
 finally{button.disabled=false;}
}
categoryForm.addEventListener('submit',event=>{
 event.preventDefault();const name=byId('site-category-name').value.trim();
 if(!name)return;
 saveCatalogForm(categoryForm,'catalog_categories',{name,slug:catalogSlug(name)+'-'+Date.now().toString(36),is_published:true},'Categoria creata.');
});
subcategoryForm.addEventListener('submit',event=>{
 event.preventDefault();const name=byId('site-subcategory-name').value.trim(),category_id=byId('site-parent-category').value;
 if(!name||!category_id){catalogStatus(subcategoryForm,'Seleziona la categoria principale.');return;}
 saveCatalogForm(subcategoryForm,'catalog_subcategories',{name,category_id,is_published:true},'Sottocategoria creata.');
});
async function convertCatalogImage(file){
 if(['image/jpeg','image/png','image/webp'].includes(file.type)&&file.size<=8*1024*1024)return file;
 let bitmap;
 try{bitmap=await createImageBitmap(file);}catch{throw new Error('Foto non leggibile. Seleziona una foto JPEG, PNG o HEIC.');}
 const canvas=document.createElement('canvas'),scale=Math.min(1,2200/Math.max(bitmap.width,bitmap.height));
 canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);
 canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.92));
 if(!blob)throw new Error('Conversione foto non riuscita.');return blob;
}
productForm.addEventListener('submit',async event=>{
 event.preventDefault();const button=productForm.querySelector('button');button.disabled=true;
 let uploaded=[];
 try{
  const main=byId('site-product-main-category').value,subcategory_id=byId('site-product-category').value;
  if(!main||!subcategory_id||!catalogSubcategories.some(x=>x.id===subcategory_id&&x.category_id===main))throw new Error('Seleziona categoria e sottocategoria.');
  const photos=[...byId('site-photos').files];
  if(!photos.length||photos.length>6)throw new Error('Seleziona da 1 a 6 foto.');
  const name=byId('site-title').value.trim(),description=byId('site-description').value.trim(),sku=byId('site-article').value.trim();
  catalogStatus(productForm,'Caricamento foto in corso…');
  for(let i=0;i<photos.length;i++){
   const blob=await convertCatalogImage(photos[i]),ext=blob.type==='image/png'?'png':blob.type==='image/webp'?'webp':'jpg';
   const path=crypto.randomUUID()+'/'+i+'.'+ext;
   const {error}=await supabaseClient.storage.from('igea-catalog').upload(path,blob,{contentType:blob.type||'image/jpeg',upsert:false});
   if(error)throw error;uploaded.push(path);
  }
  const image_url=supabaseClient.storage.from('igea-catalog').getPublicUrl(uploaded[0]).data.publicUrl;
  const {error}=await supabaseClient.from('catalog_products').insert({name,description,brand:sku,subcategory_id,image_url,is_published:true});
  if(error)throw error;
  productForm.reset();refreshProductSubcategories();catalogStatus(productForm,'Prodotto pubblicato. Foto copertina caricata.');
 }catch(error){
  catalogStatus(productForm,'Errore: '+error.message);
  for(const path of uploaded)await supabaseClient.storage.from('igea-catalog').remove([path]).catch(()=>{});
 }finally{button.disabled=false;}
});

/* Catalog management: edits preserve existing product/category relationships. */
const manager=byId('gestione-articoli');
const mg=(id)=>byId('mg-'+id);
const safeText=(value)=>String(value??'');
let managedProducts=[];
function managerOption(select,items,placeholder,selected){
 select.replaceChildren(new Option(placeholder,''));
 items.forEach(x=>select.add(new Option(x.name,x.id)));
 select.value=selected||'';
}
function managerSubcategories(categoryId,selected){
 managerOption(mg('subcategory'),catalogSubcategories.filter(x=>x.category_id===categoryId),'Seleziona sottocategoria',selected);
}
function managerNotice(message){mg('status').textContent=message;}
async function managerWrite(table,id,values){
 const {error}=await supabaseClient.from(table).update(values).eq('id',id);
 if(error)throw error;
}
async function loadCatalogManager(){
 try{
  managerNotice('Caricamento catalogo…');
  await loadSiteCategories();
  const {data,error}=await supabaseClient.from('catalog_products').select('*').order('name',{ascending:true});
  if(error)throw error;
  managedProducts=data||[];
  managerOption(mg('filter-category'),catalogCategories,'Tutte le categorie',mg('filter-category').value);
  renderCatalogManager();
  managerNotice(managedProducts.length+' articoli caricati.');
 }catch(e){managerNotice('Errore caricamento: '+e.message);}
}
function managerButton(text,fn,kind){
 const b=document.createElement('button');b.type='button';b.textContent=text;
 b.className=kind==='danger'?'':'blue';
 b.style.cssText='margin:4px 6px 4px 0;padding:9px 13px;width:auto';
 b.addEventListener('click',fn);return b;
}
function managerLine(title,detail,actions){
 const line=document.createElement('div');line.style.cssText='padding:13px 0;border-bottom:1px solid #ffffff24';
 const heading=document.createElement('strong');heading.textContent=title;line.append(heading);
 if(detail){const d=document.createElement('p');d.className='sub';d.textContent=detail;line.append(d);}
 const controls=document.createElement('div');actions.forEach(x=>controls.append(x));line.append(controls);return line;
}
function renderCatalogManager(){
 const categories=mg('categories'),products=mg('products');categories.replaceChildren();products.replaceChildren();
 for(const cat of catalogCategories){
  categories.append(managerLine(cat.name,'Categoria',[
   managerButton('Modifica',()=>editManagerCategory(cat)),
   managerButton('Elimina',()=>deleteManagerCategory(cat),'danger')
  ]));
  for(const sub of catalogSubcategories.filter(x=>x.category_id===cat.id)){
   categories.append(managerLine('↳ '+sub.name,'Sottocategoria',[
    managerButton('Modifica',()=>editManagerSubcategory(sub)),
    managerButton('Elimina',()=>deleteManagerSubcategory(sub),'danger')
   ]));
  }
 }
 const term=mg('search').value.trim().toLocaleLowerCase('it');
 const filter=mg('filter-category').value;
 const shown=managedProducts.filter(p=>{
  const sub=catalogSubcategories.find(x=>x.id===p.subcategory_id);
  return (!filter||sub?.category_id===filter)&&(!term||[p.name,p.brand,p.description].some(v=>safeText(v).toLocaleLowerCase('it').includes(term)));
 });
 for(const p of shown){
  const sub=catalogSubcategories.find(x=>x.id===p.subcategory_id);
  const cat=catalogCategories.find(x=>x.id===sub?.category_id);
  products.append(managerLine(p.name,safeText(p.brand)+' · '+safeText(cat?.name)+' / '+safeText(sub?.name)+' · '+(p.is_published?'Visibile':'Nascosto'),[
   managerButton('Modifica',()=>editManagerProduct(p)),
   managerButton(p.is_published?'Nascondi':'Pubblica',async()=>{try{await managerWrite('catalog_products',p.id,{is_published:!p.is_published});await loadCatalogManager();}catch(e){managerNotice(e.message);}}),
   managerButton('Elimina',()=>deleteManagerProduct(p),'danger')
  ]));
 }
 if(!shown.length)products.textContent='Nessun articolo trovato.';
}
function editManagerCategory(cat){
 const name=prompt('Nome categoria',cat.name);
 if(name===null||!name.trim())return;
 (async()=>{try{await managerWrite('catalog_categories',cat.id,{name:name.trim()});await loadCatalogManager();}catch(e){managerNotice(e.message);}})();
}
function editManagerSubcategory(sub){
 mg('sub-edit').hidden=false;mg('sub-id').value=sub.id;mg('sub-name').value=sub.name;
 managerOption(mg('sub-parent'),catalogCategories,'Seleziona categoria',sub.category_id);
 mg('sub-edit').scrollIntoView({behavior:'smooth',block:'center'});
}
async function deleteManagerCategory(cat){
 if(catalogSubcategories.some(x=>x.category_id===cat.id))return managerNotice('Sposta o elimina prima le sottocategorie di questa categoria.');
 if(!confirm('Eliminare la categoria "'+cat.name+'"?'))return;
 await managerDelete('catalog_categories',cat.id);
}
async function deleteManagerSubcategory(sub){
 if(managedProducts.some(x=>x.subcategory_id===sub.id))return managerNotice('Sposta o elimina prima gli articoli associati a questa sottocategoria.');
 if(!confirm('Eliminare la sottocategoria "'+sub.name+'"?'))return;
 await managerDelete('catalog_subcategories',sub.id);
}
async function deleteManagerProduct(p){
 if(!confirm('Eliminare definitivamente l’articolo "'+p.name+'"?'))return;
 await managerDelete('catalog_products',p.id);
}
async function managerDelete(table,id){
 try{const {error}=await supabaseClient.from(table).delete().eq('id',id);if(error)throw error;await loadCatalogManager();}catch(e){managerNotice('Eliminazione non riuscita: '+e.message);}
}
function editManagerProduct(p){
 mg('product-edit').hidden=false;mg('product-id').value=p.id;mg('name').value=p.name||'';
 mg('code').value=p.brand||'';mg('description').value=p.description||'';
 mg('published').checked=!!p.is_published;
 const sub=catalogSubcategories.find(x=>x.id===p.subcategory_id);
 managerOption(mg('category'),catalogCategories,'Seleziona categoria',sub?.category_id);
 managerSubcategories(sub?.category_id,p.subcategory_id);
 mg('product-edit').scrollIntoView({behavior:'smooth',block:'start'});
}
mg('category').addEventListener('change',()=>managerSubcategories(mg('category').value,''));
mg('search').addEventListener('input',renderCatalogManager);
mg('filter-category').addEventListener('change',renderCatalogManager);
mg('cancel-product').addEventListener('click',()=>{mg('product-edit').hidden=true;});
mg('cancel-sub').addEventListener('click',()=>{mg('sub-edit').hidden=true;});
mg('sub-edit').addEventListener('submit',async e=>{
 e.preventDefault();try{
  await managerWrite('catalog_subcategories',mg('sub-id').value,{name:mg('sub-name').value.trim(),category_id:mg('sub-parent').value});
  mg('sub-edit').hidden=true;await loadCatalogManager();
 }catch(error){managerNotice(error.message);}
});
mg('product-edit').addEventListener('submit',async e=>{
 e.preventDefault();try{
  const sub=mg('subcategory').value;
  if(!catalogSubcategories.some(x=>x.id===sub&&x.category_id===mg('category').value))throw new Error('Seleziona una sottocategoria valida.');
  await managerWrite('catalog_products',mg('product-id').value,{name:mg('name').value.trim(),brand:mg('code').value.trim(),description:mg('description').value.trim(),subcategory_id:sub,is_published:mg('published').checked});
  mg('product-edit').hidden=true;await loadCatalogManager();
 }catch(error){managerNotice(error.message);}
});

function openCatalogDeepLink(){
 if(location.hash==='#articoli-sito'&&byId('loginScreen').classList.contains('hidden')){
  history.replaceState(null,'',location.pathname+location.search);
  window.showPage('articoli-sito');
 }
}
new MutationObserver(openCatalogDeepLink).observe(byId('loginScreen'),{attributes:true,attributeFilter:['class']});
window.addEventListener('hashchange',openCatalogDeepLink);
openCatalogDeepLink();
function newRecord(page){
 window.showPage(page);
 if(page==='quotes'){
  window.showQuoteArea('create');
  if(!byId('cancelQuoteEditButton')?.classList.contains('hidden')&&!byId('quoteCreateArea').inert)window.quoteRecovery.reset();
  byId('quoteSubject')?.focus();return;
 }
 const composer=byId(page+'Composer');if(composer)composer.open=true;
 const focus={clients:'clientName',appointments:'appointmentClient',expenses:'expenseDescription'}[page];
 byId(focus)?.focus({preventScroll:true});composer?.scrollIntoView({behavior:'smooth',block:'start'});
}
document.querySelectorAll('[data-new]').forEach(b=>b.addEventListener('click',()=>newRecord(b.dataset.new)));
byId('moreButton').addEventListener('click',()=>{
 const open=byId('moreMenu').classList.contains('hidden');byId('moreMenu').classList.toggle('hidden',!open);byId('menuBackdrop').classList.toggle('hidden',!open);byId('moreButton').setAttribute('aria-expanded',String(open));if(open)byId('closeMore').focus();
});
byId('closeMore').addEventListener('click',()=>{closeMore();byId('moreButton').focus();});
byId('menuBackdrop').addEventListener('click',closeMore);
byId('togglePassword').addEventListener('click',()=>{
 const field=byId('loginPassword'),show=field.type==='password';field.type=show?'text':'password';byId('togglePassword').textContent=show?'Nascondi':'Mostra';byId('togglePassword').setAttribute('aria-label',show?'Nascondi password':'Mostra password');
});
byId('customRangeToggle').addEventListener('click',()=>{
 const open=byId('customRange').classList.contains('hidden');byId('customRange').classList.toggle('hidden',!open);byId('customRangeToggle').setAttribute('aria-expanded',String(open));
});
byId('clearRange').addEventListener('click',()=>{byId('dashDateFrom').value='';byId('dashDateTo').value='';window.renderDashboard();});
byId('dashboardPeriod').addEventListener('change',()=>{byId('dashDateFrom').value='';byId('dashDateTo').value='';},true);
byId('todayLabel').textContent=new Intl.DateTimeFormat('it-IT',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(new Date()).toUpperCase();
byId('yearLabel').textContent=new Date().getFullYear();
function updateConnection(){
 const raw=byId('cloudStatus').textContent;
 const state=/Errore|non riuscita/i.test(raw)?'error':/connesso/i.test(raw)?'ready':'loading';
 const target=byId('connectionState');target.dataset.state=state;target.querySelector('span').textContent=!navigator.onLine?'Sei offline':state==='ready'?'Cloud connesso':state==='error'?'Errore connessione':'Caricamento…';target.title=raw;
}
new MutationObserver(updateConnection).observe(byId('cloudStatus'),{childList:true,subtree:true,characterData:true});
window.addEventListener('online',updateConnection);window.addEventListener('offline',updateConnection);updateConnection();
if(typeof window.login==='function'){
 const originalLogin=window.login;
 window.login=async function(){
  const b=byId('loginButton');if(b.disabled)return;b.disabled=true;b.setAttribute('aria-busy','true');
  try{await originalLogin();if(byId('loginScreen').classList.contains('hidden'))document.body.dataset.auth='ready';}
  catch(error){byId('loginMessage').textContent='Accesso non riuscito. Controlla la connessione e riprova.';console.error(error);}
  finally{b.disabled=false;b.removeAttribute('aria-busy');}
 };
}else{
 byId('loginMessage').textContent='Impossibile caricare il servizio di accesso. Controlla la rete e ricarica la pagina.';
 byId('loginButton').disabled=true;
}
// Keyboard access and focus restoration for every existing workflow modal.
const modal=byId('modal');
new MutationObserver(()=>{
 if(document.querySelector('dialog[open]'))return;
 if(!modal.classList.contains('hidden')){
  previousFocus=document.activeElement;
  const focusable=modal.querySelector('input:not([type=hidden]),select,textarea,button');focusable?.focus({preventScroll:true});
 }else if(previousFocus?.isConnected){previousFocus.focus({preventScroll:true});previousFocus=null;}
}).observe(modal,{attributes:true,attributeFilter:['class']});
document.addEventListener('keydown',event=>{
 if(document.querySelector('dialog[open]'))return;
 if(event.key==='Escape'){
  if(!byId('moreMenu').classList.contains('hidden')){closeMore();byId('moreButton').focus();}
  else if(!modal.classList.contains('hidden'))window.closeModal();
 }
 if(event.key==='Tab'&&!modal.classList.contains('hidden')){
  const els=[...modal.querySelectorAll('button,input,select,textarea,a[href],[tabindex="0"]')].filter(e=>!e.disabled&&e.getClientRects().length);
  const first=els[0],last=els[els.length-1];
  if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}
  else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
 }
});
// Existing data operations remain in app.js; these views only read loaded records.
function safeDate(value){return /^\d{4}-\d{2}-\d{2}$/.test(String(value||''))?new Date(value+'T12:00:00'):null;}
function dateParts(value){const d=safeDate(value);return d?{day:d.getDate(),month:d.toLocaleDateString('it-IT',{month:'short'}).replace('.',''),weekday:d.toLocaleDateString('it-IT',{weekday:'long'})}:{day:'—',month:'',weekday:''};}
function appointmentNotes(a){const c=findClient(a.client_id);return a.notes||[c?.address,c?.city].filter(Boolean).join(', ')||'Tutti i dettagli nell’agenda';}
window.renderDashboardAppointments=function(){
 const upcoming=future().slice(0,5);
 byId('dashboardAppointments').innerHTML=upcoming.length?upcoming.map(a=>{
  const c=findClient(a.client_id),d=dateParts(a.date);
  return '<div class="agenda-entry" data-tap="job" data-ref="'+escapeHTML(a.id)+'"><div class="agenda-date"><b>'+d.day+'</b><span>'+escapeHTML(d.month)+'</span></div><div><div class="item-title">'+escapeHTML(c?.name||'Cliente')+'</div><div class="sub">'+escapeHTML((a.time||'').slice(0,5))+(a.time?' · ':'')+escapeHTML(appointmentNotes(a))+'</div></div><button class="agenda-open" data-appointment="'+escapeHTML(a.id)+'" aria-label="Apri appuntamento di '+escapeHTML(c?.name||'cliente')+'">'+icon('chevron')+'</button></div>';
 }).join(''):'<div class="empty">La tua agenda è libera.<br>Aggiungi un appuntamento per iniziare.</div>';
};
const desk=byId('desk'), query=byId('deskSearch'), results=byId('deskResults');
const esc=escapeHTML;
const address=c=>[c?.address,c?.city].filter(Boolean).join(', ');
const when=a=>a.date+'T'+(a.time||'23:59').slice(0,5);
const stamp=()=>today()+'T'+new Date().toTimeString().slice(0,5);
const planned=()=>appointments.filter(a=>a.status==='programmato'&&a.date).sort((a,b)=>when(a).localeCompare(when(b)));
const future=()=>{const now=stamp();return planned().filter(a=>when(a)>=now);};
const overdue=()=>payments.filter(p=>getPaymentStatus(p)==='scaduto').sort((a,b)=>String(a.due_date).localeCompare(String(b.due_date)));
const label=a=>(a.date===today()?'Oggi':formatDate(a.date))+' · '+(a.time?.slice(0,5)||'Orario da definire');
const jobName=a=>a.notes||a.description||a.title||'Intervento';
function contact(c){
 const tel=String(c?.phone||'').replace(/[^+0-9]/g,'');
 return (tel?'<a href="tel:'+tel+'">Chiama</a>':'')+(c?.address?'<button data-map="'+esc(c.id)+'">Indicazioni</button>':'');
}
function priority(key,name,value){
 return '<button data-list="'+key+'"><span>'+name+'</span><b>'+esc(value)+'</b>'+icon('chevron')+'</button>';
}
window.renderNextAppointment=function(){
 const a=future()[0],c=a&&findClient(a.client_id);
 byId('nextAppointmentCard').dataset.tap='hero';
 byId('nextAppointmentCard').innerHTML=a?
 '<div class="dispatchHint">PROSSIMO INTERVENTO</div><strong>'+esc(label(a))+'</strong><h2>'+esc(c?.name||'Cliente')+'</h2><p>'+esc(jobName(a))+'</p><small>'+esc(address(c))+'</small><div class="fieldActions"><button data-job-id="'+esc(a.id)+'">Apri lavoro</button>'+contact(c)+'</div>':
 '<div class="dispatchHint">AGENDA</div><h2>Agenda libera</h2><div class="fieldActions"><button data-new="appointments">Pianifica intervento</button></div>';
 const day=today(),all=planned();
 byId('priorities').innerHTML=priority('day','Oggi',all.filter(x=>x.date===day).length)+priority('old','Da chiudere',all.filter(x=>x.date<day).length)+priority('late','Rate scadute',money(overdue().reduce((n,p)=>n+Number(p.amount||0),0)));
};
function result(attr,id,name,desc){
 return '<button data-'+attr+'="'+esc(id)+'"><span><b>'+esc(name)+'</b><small>'+esc(desc)+'</small></span>'+icon('chevron')+'</button>';
}
function workRow(a){
 return result('job-id',a.id,findClient(a.client_id)?.name||'Cliente',label(a)+' · '+jobName(a));
}
const normalize=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[\s().+\/-]/g,'');
let mode='';
function refreshDesk(){
 const day=today();
 let rows=[];
 if(mode==='find'){
  const q=normalize(query.value);
  const fields=c=>[c?.name,c?.phone,c?.email,address(c)];
  const matches=values=>values.some(v=>v&&normalize(v).includes(q));
  const people=clients.filter(c=>matches(fields(c))).map(c=>result('history-id',c.id,c.name,['Cliente',c.phone,address(c)].filter(Boolean).join(' · ')));
  const work=appointments.filter(a=>matches([...fields(findClient(a.client_id)),a.notes,a.title,a.description,a.date,formatDate(a.date)])).sort((a,b)=>when(b).localeCompare(when(a))).map(workRow);
  rows=people.concat(work);
 }else if(mode==='late'){
  rows=overdue().map(p=>{
   const a=appointments.find(x=>String(x.id)===String(p.appointment_id));
   const name=(findClient(p.client_id||a?.client_id)?.name||'Cliente')+' · '+money(p.amount);
   const detail=(p.due_date?formatDate(p.due_date):'Senza data')+' · '+(a?jobName(a):'Rata senza lavoro');
   return a?result('job-finance',a.id,name,detail):result('due', 'payment',name,detail).replace('data-due=', 'data-record="'+esc(p.id)+'" data-due=');
  });
 }else rows=planned().filter(a=>mode==='day'?a.date===day:a.date<day).map(workRow);
 results.innerHTML=rows.join('')||'<p>'+({find:'Nessun risultato. Prova con un altro nome o numero.',day:'Agenda libera per oggi.',old:'Nessun appuntamento passato ancora aperto.',late:'Nessuna rata scaduta.'})[mode]+'</p>';
 results.scrollTop=0;
}
function showDesk(key){
 mode=key;
 byId('deskTitle').textContent={day:'Agenda di oggi',old:'Appuntamenti passati ancora aperti',late:'Rate scadute',find:'Clienti e lavori'}[key];
 query.value='';
 query.classList.toggle('hidden',key!=='find');
 refreshDesk();desk.showModal();
 if(key==='find')query.focus();
}
byId('finder').onclick=()=>showDesk('find');
byId('deskClose').onclick=()=>desk.close();
query.oninput=refreshDesk;
byId('priorities').onclick=e=>{const b=e.target.closest('[data-list]');if(b)showDesk(b.dataset.list);};
byId('nextAppointmentCard').onclick=e=>{const b=e.target.closest('[data-map]');if(b)openClientMaps(b.dataset.map);};
results.onclick=e=>{
 const b=e.target.closest('button');if(!b)return;
 desk.close();
 if(b.dataset.historyId)clientHistory(b.dataset.historyId);
};
function tick(){
 if(document.hidden||document.body.dataset.auth!=='ready')return;
 byId('todayLabel').textContent=new Intl.DateTimeFormat('it-IT',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(new Date()).toUpperCase();
 renderNextAppointment();renderDashboardAppointments();
}
setInterval(tick,60000);
document.addEventListener('visibilitychange',tick);
function renderCashflow(){
 const now=new Date(),months=[];
 for(let offset=5;offset>=0;offset--){
  const date=new Date(now.getFullYear(),now.getMonth()-offset,1),key=date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0');
  const incoming=expenses.filter(x=>x.type==='income'&&String(x.date).startsWith(key)).reduce((s,x)=>s+Number(x.amount||0),0)+payments.filter(x=>getPaymentStatus(x)==='pagato'&&String(x.payment_date||x.due_date).startsWith(key)).reduce((s,x)=>s+Number(x.amount||0),0);
  const outgoing=expenses.filter(x=>x.type!=='income'&&String(x.date).startsWith(key)).reduce((s,x)=>s+Number(x.amount||0),0);
  months.push({key,label:date.toLocaleDateString('it-IT',{month:'short'}).replace('.',''),incoming,outgoing});
 }
 const maximum=Math.max(...months.flatMap(x=>[x.incoming,x.outgoing]),1),scale=Math.ceil(maximum/4)*4;
 const w=540,h=190,left=53,right=12,top=12,plotH=143,groupW=(w-left-right)/6;
 let svg='<svg viewBox="0 0 '+w+' '+h+'" role="img" aria-labelledby="cashflowTitle cashflowDesc"><title id="cashflowTitle">Entrate e uscite degli ultimi sei mesi</title><desc id="cashflowDesc">'+months.map(x=>escapeHTML(x.label+': entrate '+money(x.incoming)+', uscite '+money(x.outgoing))).join('; ')+'</desc>';
 for(let i=0;i<4;i++){const y=top+plotH*i/3,value=scale*(1-i/3);const label=new Intl.NumberFormat('it-IT',{notation:maximum>=10000?'compact':'standard',maximumFractionDigits:0}).format(value);svg+='<line x1="'+left+'" y1="'+y+'" x2="'+(w-right)+'" y2="'+y+'" stroke="#262628" stroke-dasharray="3 5"/><text x="'+(left-9)+'" y="'+(y+3)+'" text-anchor="end" fill="#b5b2ae" font-size="9" font-family="sans-serif">'+escapeHTML(label)+' €</text>';}
 months.forEach((m,i)=>{
  const cx=left+groupW*(i+.5),base=top+plotH,barW=14;
  for(const [idx,value,color] of [[0,m.incoming,'#63efba'],[1,m.outgoing,'#ff916a']]){const bh=value/scale*plotH;svg+='<rect x="'+(cx+(idx===0?-17:3))+'" y="'+(base-bh)+'" width="'+barW+'" height="'+Math.max(value>0?2:0,bh)+'" rx="3" fill="'+color+'"><title>'+escapeHTML(m.label+' · '+(idx===0?'Entrate: ':'Uscite: ')+money(value))+'</title></rect>';}
  svg+='<text x="'+cx+'" y="181" text-anchor="middle" fill="#b5b2ae" font-size="10" font-family="sans-serif">'+escapeHTML(m.label.toUpperCase())+'</text>';
  svg+='<rect tabindex="0" role="button" aria-label="Movimenti '+m.key+'" data-tap="period" data-ref="'+m.key+'" fill="transparent" x="'+(cx-groupW/2)+'" y="0" width="'+groupW+'" height="190"/>';
 });
 svg+='</svg>';byId('cashflowChart').innerHTML=svg;
 if(!months.some(m=>m.incoming||m.outgoing))byId('cashflowChart').innerHTML='<div class="chart-empty">Il grafico si popolerà con i tuoi incassi e le tue spese.</div>';
}
function renderRecent(){
 const records=expenses.map(x=>({kind:'movement',id:x.id,date:x.date,description:x.description||'Movimento',amount:Number(x.amount||0),income:x.type==='income',page:'expenses'})).concat(payments.filter(x=>getPaymentStatus(x)==='pagato').map(x=>({kind:'payment',id:x.id,date:x.payment_date||x.due_date,description:'Pagamento · '+(findClient(x.client_id)?.name||'Cliente'),amount:Number(x.amount||0),income:true,page:'payments'}))).sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0,5);
 byId('recentMovements').innerHTML=records.length?records.map(r=>'<div class="movement-row" role="button" tabindex="0" data-tap="'+r.kind+'" data-ref="'+escapeHTML(r.id)+'"><span class="movement-icon '+(r.income?'':'expense')+'">'+icon('arrow')+'</span><div class="movement-info"><b>'+escapeHTML(r.description)+'</b><small>'+escapeHTML(formatDate(r.date))+' · '+(r.income?'Entrata':'Uscita')+'</small></div><strong class="'+(r.income?'green':'')+'">'+(r.income?'+':'−')+escapeHTML(money(r.amount))+'</strong></div>').join(''):'<div class="empty">Nessun movimento registrato.<br>Qui ritroverai le ultime entrate e uscite.</div>';
}
window.addEventListener('igea:render',()=>{
 renderCashflow();renderRecent();
 const from=byId('dashDateFrom').value,to=byId('dashDateTo').value;
 byId('rangeMessage').textContent=from&&to?(from>to?'La data iniziale deve precedere quella finale.':'Periodo personalizzato attivo.'):'Seleziona entrambe le date.';
});
// Delegate generated card actions without interpolating IDs into JavaScript.
document.addEventListener('click',event=>{
 const add=event.target.closest('[data-new]');if(add&&!add.closest('.page-heading,.quick-grid')){newRecord(add.dataset.new);return;}
 const appointment=event.target.closest('[data-appointment]');if(appointment){window.studioOpenJob(appointment.dataset.appointment);return;}
 const docs=event.target.closest('[data-documents]');if(docs)openJobDocuments(docs.dataset.documents);
});
// Tasks transferred from the existing workflow must reveal their destination form.
if(typeof window.taskToAppointment==='function'){
 const originalTransfer=window.taskToAppointment;
 window.taskToAppointment=function(id){originalTransfer(id);byId('appointmentsComposer').open=true;};
}
// Associate visible labels with dynamically generated inputs and simplify control copy.
function enhanceForms(root){
 root.querySelectorAll('label:not([for])').forEach(label=>{
  const nested=label.querySelector('input,select,textarea');
  if(nested){if(nested.id)label.htmlFor=nested.id;return;}
  const next=label.nextElementSibling;
  const field=next?.matches('input,select,textarea')?next:next?.querySelector('input:not([type=hidden]),select,textarea');
  if(field?.id)label.htmlFor=field.id;
 });
 root.querySelectorAll('input[placeholder],textarea[placeholder]').forEach(field=>{
  if(!field.getAttribute('aria-label')&&(!field.id||!document.querySelector('label[for="'+field.id+'"]')))field.setAttribute('aria-label',field.placeholder.replace(/^[^\p{L}\p{N}]+/u,''));
 });
 root.querySelectorAll('h2,h3,button').forEach(control=>{
  for(const node of control.childNodes)if(node.nodeType===Node.TEXT_NODE){
   const clean=node.textContent.replace(/^[\s\p{Extended_Pictographic}\uFE0F\u200D]+(?=\p{L})/u,'');
   if(clean!==node.textContent)node.textContent=clean;
  }
 });
}
enhanceForms(document);
const formsObserver=new MutationObserver(records=>{
 const roots=new Set();for(const record of records)for(const node of record.addedNodes)if(node.nodeType===Node.ELEMENT_NODE)roots.add(node);
 for(const root of roots){enhanceForms(root);if(root.matches('label,input,textarea'))enhanceForms(root.parentElement);}
});
formsObserver.observe(byId('mainContent'),{childList:true,subtree:true});formsObserver.observe(byId('modalContent'),{childList:true,subtree:true});
const desktopForms=window.matchMedia('(min-width:1050px)');
function revealDesktopForms(){if(desktopForms.matches)for(const name of ['clients','appointments','expenses'])byId(name+'Composer').open=true;}
revealDesktopForms();desktopForms.addEventListener('change',revealDesktopForms);
const quoteSection=byId('quotes');
if(quoteSection){
 const heading=document.createElement('div');heading.className='page-heading';heading.innerHTML='<div><span class="eyebrow">IGEA IMPIANTI PRO / PREVENTIVI</span><h1>Preventivi</h1><p>Prepara le voci e controlla il PDF prima dell’emissione.</p></div>';quoteSection.prepend(heading);
}
if(typeof window.renderDashboard==='function'){
 const originalDashboard=window.renderDashboard;
 window.renderDashboard=function(){
  const from=byId('dashDateFrom').value,to=byId('dashDateTo').value;
  byId('dashDateTo').min=from;byId('dashDateFrom').max=to;
  if(from&&to&&from>to){byId('rangeMessage').textContent='La data iniziale deve precedere quella finale.';return;}
  originalDashboard();
 };
 window.renderDashboard();
}
// Load scanning only when needed; the SDK and PDF dependencies retain their existing versions.
let scannerRequested=false;
for(const name of ['openJobDocuments','openAllDocuments','startDocumentScan','startDocumentScanAndUpload','startExpenseDocumentScan'])if(typeof window[name]==='function'){
 const original=window[name];window[name]=function(...args){
  if(!scannerRequested){scannerRequested=true;const script=document.createElement('script');script.src='https://docs.opencv.org/4.x/opencv.js';script.async=true;document.head.appendChild(script);}
  return original.apply(this,args);
 };
}

// Reflect the visible page immediately on both navigation surfaces.
document.querySelectorAll('[data-page="dashboard"]').forEach(b=>b.setAttribute('aria-current','page'));
})();
