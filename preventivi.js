(function(){
"use strict";

let quotes = [];
let articles = [];
let quoteItems = [];
let quoteSaving = false;
let editingQuoteId = null, editingVersion=null;

const q = id => document.getElementById(id);
const round2 = value => Math.round((Number(value) || 0) * 100) / 100;

// Price in cents and quantity in hundredths. Round once per line.
function lineAmount(item){
    const cents=Math.round(Math.max(0,Number(item.price)||0)*100);
    const units=Math.round(Math.max(0,Number(item.quantity)||0)*100);
    return Math.round(cents*units/100)/100;
}

function installQuoteStyles(){
    const style = document.createElement("style");
    style.textContent = `
        .quote-entry-actions{display:grid;grid-template-columns:1fr 1fr;gap:8px}
        .quote-entry-actions button{min-width:0;white-space:normal}
        @media(max-width:520px){.quote-entry-actions{grid-template-columns:1fr}}
        .quote-row{background:#fafafa;border:1px solid #ddd;border-radius:15px;padding:12px;margin-bottom:10px}
        .quote-row-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:7px}
        .quote-row .grid-quote{display:grid;grid-template-columns:1fr 88px;gap:8px}
        .quote-article-picker{position:relative}
        .quote-article-results{position:absolute;left:0;right:0;top:100%;z-index:250;background:#fff;border:1px solid #ccc;border-radius:13px;max-height:240px;overflow:auto;box-shadow:0 10px 30px rgba(0,0,0,.18)}
        .quote-article-result{padding:11px 12px;border-bottom:1px solid #eee;cursor:pointer}
        .quote-article-result:last-child{border-bottom:0}
        .quote-article-result:active{background:#f5f5f7}
        .quote-total{font-size:26px;font-weight:900;text-align:right;color:#16834b}
        .quote-count{font-size:12px;color:#777;margin-bottom:10px}
        .quote-tabs{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:14px}
        .quote-tabs button{background:#eee;border:1px solid #ddd}
        .quote-tabs button.active{background:#111;color:#fff;border-color:#111}
        .quote-status{display:inline-flex;align-items:center;justify-content:center;padding:5px 9px;border-radius:999px;font-size:11px;font-weight:800;margin-top:6px}
        .quote-status-bozza{background:#eceff1;color:#555}
        .quote-status-inviato{background:#e3f2fd;color:#1565c0}
        .quote-status-accettato{background:#e8f5e9;color:#16834b}
        .quote-status-rifiutato{background:#ffebee;color:#c62828}
        .quote-status-scaduto{background:#fff3e0;color:#e65100}
        .quote-actions{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;margin-top:10px}
        .quote-actions button{min-width:0;padding:12px 7px}
        @media(max-width:600px){
            .quote-actions{grid-template-columns:repeat(3,minmax(0,1fr))}
            .quote-actions button{padding:12px 5px;font-size:13px}
        }
        @media(max-width:410px){.nav button{font-size:9px}.nav span{font-size:19px}}
    `;
    document.head.appendChild(style);
}

function installQuotePage(){
    const main = document.querySelector("main");
    if(!main || q("quotes")) return;

    const section = document.createElement("section");
    section.id = "quotes";
    section.className = "hidden";
    section.innerHTML = `
        <div class="quote-tabs">
            <button id="quoteCreateTab" class="active" onclick="showQuoteArea('create')">Preventivo</button>
            <button id="quoteArticlesTab" onclick="showQuoteArea('articles')">Catalogo</button>
        </div>
        <div id="quoteCreateArea">
        <div class="card">
            <div class="between"><h2 id="quoteHeading">Nuovo preventivo</h2><a href="#quoteSearch">Archivio ↓</a></div>

            <label>Cliente</label>
            <select id="quoteClient"></select>

            <div class="grid2">
                <div>
                    <label>Data</label>
                    <input id="quoteDate" type="date">
                </div>

                <div>
                    <label>Validità (giorni)</label>
                    <input id="quoteValidity" type="number" min="1" max="365" value="30">
                </div>
            </div>

            <div id="quoteDue"></div><label>Oggetto del preventivo</label>
            <input id="quoteSubject" placeholder="Es. Realizzazione impianto elettrico">

            <div class="divider"></div>

            <div class="between">
                <h3>Voci del preventivo</h3>
                <span id="quoteItemCount" class="badge blue">0 / 30</span>
            </div>

            <div id="quoteItems"></div>

            <div class="quote-entry-actions">
                <button id="addQuoteItemButton" class="secondary" onclick="addQuoteItem({},'manual')">+ Voce manuale</button>
                <button id="addQuoteCatalogButton" class="secondary" onclick="addQuoteItem({},'catalog')">+ Dal catalogo</button>
            </div>
            <p class="sub" style="margin-top:8px">Puoi combinare voci manuali e articoli del catalogo. I prezzi modificati qui non cambiano quelli del database.</p>

            <div class="divider"></div>

            <div class="between">
                <b>Totale preventivo</b>
                <div id="quoteTotal" class="quote-total">€0,00</div>
            </div>

            <label>Note e condizioni</label>

            <textarea
                id="quoteNotes"
                placeholder="Condizioni di pagamento, esclusioni, altre note...">I prezzi indicati sono da intendersi IVA esclusa, salvo diversa indicazione.</textarea>

            <button
                id="previewQuote" class="secondary">Anteprima PDF</button>
            <dialog id="quoteProof" aria-label="Anteprima preventivo">
                <div class="between"><b>Anteprima</b><strong id="proofAmount"></strong></div>
                <iframe id="proofFrame" title="PDF prima del salvataggio"></iframe>
                <a id="proofLink" target="_blank" rel="noopener">Apri PDF a schermo intero ↗</a>
                <div class="quote-entry-actions"><button class="secondary" id="proofBack">Torna alle modifiche</button><button class="primary" id="proofSave">Salva e crea PDF</button></div>
            </dialog>
            <button id="emitQuoteButton"
                class="primary"
                onclick="emitQuote()">
                Emetti e crea PDF
            </button>

            <button
                id="cancelQuoteEditButton"
                class="secondary hidden"
                style="width:100%;margin-top:8px"
                onclick="resetQuoteForm()">
                Annulla modifica
            </button>
        </div>

        <div class="card">
            <h2>Archivio preventivi</h2>

            <input
                id="quoteSearch"
                placeholder="Cerca cliente o numero..."
                oninput="renderQuotes()">

            <div id="quotesList"></div>
        </div>
        </div>

        <div id="quoteArticlesArea" class="hidden">

            <div class="card">

                <h2>📦 Nuovo articolo</h2>

                <label>Articolo</label>
                <input id="articleName" placeholder="Es. Presa Schuko">

                <label>Descrizione</label>
                <textarea
                    id="articleDescription"
                    placeholder="Marca, modello, caratteristiche o lavorazione"></textarea>

                <label>Prezzo unitario</label>
                <input
                    id="articlePrice"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0,00">

                <button
                    id="saveArticleButton"
                    class="primary"
                    onclick="saveArticle()">
                    Salva articolo
                </button>

            </div>

            <div class="card">

                <h2>📚 Articoli salvati</h2>

                <input
                    id="articleSearch"
                    placeholder="Cerca articolo..."
                    oninput="window.renderArticles(this.value)">

                <div id="articlesList"></div>

            </div>

        </div>`;

    main.insertBefore(section,q("settings"));

    const nav=document.querySelector("nav.nav");

    if(q("navQuotes")) return;
    const button=document.createElement("button");

    button.id="navQuotes";

    button.onclick=()=>showPage("quotes");

    button.innerHTML=`<span><svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h8l5 5v13H6zM14 3v6h5M9 13h7M9 17h5"/></svg> </span>Preventivi`;

    nav.insertBefore(button,q("navExpenses"));
}

const originalShowPage=window.showPage;

window.showPage=function(page){

    originalShowPage(
        page==="quotes"
            ?"dashboard"
            :page
    );

    if(page!=="quotes"){

        q("quotes")?.classList.add("hidden");

        q("navQuotes")?.classList.remove("active");

        return;
    }

    [
        "dashboard",
        "clients",
        "appointments",
        "payments",
        "expenses",
        "settings"
    ].forEach(id=>
        q(id)?.classList.add("hidden")
    );

    document
        .querySelectorAll(".nav button")
        .forEach(button=>
            button.classList.remove("active")
        );

    q("quotes").classList.remove("hidden");

    q("navQuotes").classList.add("active");

    q("pageTitle").textContent="Preventivi";

    refreshQuoteClients();

    renderQuotes();

    renderArticles();
};

window.showQuoteArea=function(area){

    q("quoteCreateArea")
        .classList
        .toggle(
            "hidden",
            area!=="create"
        );

    q("quoteArticlesArea")
        .classList
        .toggle(
            "hidden",
            area!=="articles"
        );

    q("quoteCreateTab")
        .classList
        .toggle(
            "active",
            area==="create"
        );

    q("quoteArticlesTab")
        .classList
        .toggle(
            "active",
            area==="articles"
        );

    if(area==="articles"){
        renderArticles();
    }
};

function refreshQuoteClients(){

    const select=q("quoteClient");

    if(!select)return;

    const selected=select.value;

    select.innerHTML=
        '<option value="">Seleziona cliente</option>'+
        clients.map(client=>
            `<option value="${client.id}">
                ${escapeHTML(client.name)}
            </option>`
        ).join("");

    if(
        clients.some(
            client=>
                String(client.id)===
                String(selected)
        )
    ){
        select.value=selected;
    }
}

window.addQuoteItem=function(item={},mode="manual"){

    if(quoteItems.length>=30){

        alert(
            "Puoi inserire al massimo 30 articoli."
        );

        return;
    }

    quoteItems.push({

        article_id:
            String(item.article_id||""),

        article:
            String(item.article||""),

        description:
            String(item.description||""),

        text:
            String(item.text||""),

        price:
            item.price??"",

        quantity:
            item.quantity??1,
        unit:item.unit||"",
        entry_mode:
            item.entry_mode || (item.article_id ? "catalog" : mode)
    });

    renderQuoteItems();
    if(mode==="catalog"){
        const index=quoteItems.length-1;
        const input=q("quoteItems")?.querySelectorAll(".quote-article-picker input")[index];
        if(input){ input.focus(); searchQuoteArticles(index,input.value); }
    }
};

window.removeQuoteItem=function(index){

    quoteItems.splice(index,1);
    window.workCopy?.save("quotes");

    renderQuoteItems();
};

window.updateQuoteItem=function(
    index,
    field,
    value
){

    if(!quoteItems[index])return;

    quoteItems[index][field]=value;
    if(field==="article" && quoteItems[index].article_id){
        quoteItems[index].article_id="";
        quoteItems[index].entry_mode="manual";
    }
    updateQuoteTotals();
};

window.selectSavedArticle=function(
    index,
    id
){

    if(
        !id ||
        !quoteItems[index]
    )return;

    const article=
        articles.find(
            item=>
                String(item.id)===
                String(id)
        );

    if(!article)return;

    quoteItems[index]={
        ...quoteItems[index],

        article_id:article.id,
        entry_mode:"catalog",

        article:article.name,

        description:
            article.description||"",

        price:
            round2(article.unit_price)
    };

    renderQuoteItems();
    window.workCopy?.save("quotes");
};

window.searchQuoteArticles=function(
    index,
    value
){

    if(!quoteItems[index])return;

    const changed=quoteItems[index].article!==String(value||"");
    quoteItems[index].article=
        String(value||"");

    if(changed)quoteItems[index].article_id="";

    updateQuoteTotals();

    const box=
        q(`quoteArticleResults${index}`);

    if(!box)return;

    const query=
        String(value||"")
            .trim()
            .toLowerCase();

    if(!query && quoteItems[index].entry_mode!=="catalog"){
        box.innerHTML="";
        box.classList.add("hidden");
        return;
    }

    const results=
        articles.filter(item=>
            (
                (item.name||"")+
                " "+
                (item.description||"")
            )
            .toLowerCase()
            .includes(query)
        );

    box.innerHTML=
        results.length

        ?results.map(item=>`

            <div
                class="quote-article-result"
                onclick="selectSavedArticle(${index},'${item.id}')">

                <div class="between">

                    <b>
                        ${escapeHTML(item.name)}
                    </b>

                    <b>
                        ${money(item.unit_price)}
                    </b>

                </div>

                ${
                    item.description

                    ?`
                        <div class="sub">
                            ${escapeHTML(item.description)}
                        </div>
                    `

                    :""
                }

            </div>

        `).join("")

        :`
            <div class="quote-article-result sub">
                Nessun articolo trovato.
            </div>
        `;

    box.classList.remove("hidden");
};

function renderQuoteItems(){

    const box=q("quoteItems");

    if(!box)return;

    box.innerHTML=
        quoteItems.map(
            (item,index)=>`

        <div class="quote-row">

            <div class="quote-row-head">

                <b>
                    ${item.entry_mode==="catalog" || item.article_id ? "Dal catalogo" : "Voce manuale"} ${index+1}
                </b>

                <button
                    class="danger"
                    onclick="removeQuoteItem(${index})">
                    Rimuovi
                </button>

            </div>

            <label>${item.entry_mode==="catalog" || item.article_id ? "Articolo dal catalogo" : "Titolo della voce"}</label>

            <div class="quote-article-picker">

                <input
                    value="${escapeHTML(item.article)}"
                    placeholder="${item.entry_mode==="catalog" || item.article_id ? "Cerca articolo nel database..." : "Es. Realizzazione impianto elettrico"}"
                    autocomplete="off"
                    onfocus="${item.entry_mode==='catalog' ? `searchQuoteArticles(${index},this.value)` : ``}"
                    oninput="${item.entry_mode==='catalog' ? `searchQuoteArticles(${index},this.value)` : `updateQuoteItem(${index},\'article\',this.value)`}">

                <div
                    id="quoteArticleResults${index}"
                    class="quote-article-results hidden">
                </div>

            </div>

            <label>Descrizione</label>
            <textarea placeholder="Breve descrizione della lavorazione" oninput="updateQuoteItem(${index},'description',this.value)">${escapeHTML(item.description)}</textarea>
            ${item.entry_mode==="catalog" || item.article_id ? "" : `
                <label>Testo</label>
                <textarea rows="5" placeholder="Scrivi il testo completo del preventivo..." oninput="updateQuoteItem(${index},'text',this.value)">${escapeHTML(item.text||"")}</textarea>
            `}

            <div class="grid-quote">
                <div><label>Unità</label>
                <select aria-label="Unità voce ${index+1}" onchange="updateQuoteItem(${index},'unit',this.value)">
                    ${["","pz","m","m²","h","kit","a corpo"].map(u=>`<option value="${u}" ${item.unit===u?"selected":""}>${u||"—"}</option>`).join("")}
                </select></div>

                <div>

                    <label>
                        Prezzo unitario
                    </label>

                    <input
                        type="number"
                        min="0"
                        step="0.01"
                        value="${escapeHTML(item.price)}"
                        placeholder="0,00"
                        oninput="updateQuoteItem(${index},'price',this.value)">

                </div>

                <div>

                    <label>
                        Quantità
                    </label>

                    <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        value="${escapeHTML(item.quantity)}"
                        oninput="updateQuoteItem(${index},'quantity',this.value)">

                </div>

            </div>

            <div class="between">

                <span class="sub">
                    Prezzo finale
                </span>

                <b id="quoteLineTotal${index}">
                    ${money(
                        lineAmount(item)
                    )}
                </b>

            </div>

        </div>

        `
        ).join("");

    q("quoteItemCount").textContent=
        `${quoteItems.length} / 30`;

    q("addQuoteItemButton").disabled=
        quoteItems.length>=30;
    q("addQuoteCatalogButton").disabled=
        quoteItems.length>=30;

    updateQuoteTotals();
}

function updateQuoteTotals(){

    let total=0;

    quoteItems.forEach(
        (item,index)=>{

            const line=lineAmount(item);

            total=
                round2(
                    total+line
                );

            if(
                q(`quoteLineTotal${index}`)
            ){
                q(
                    `quoteLineTotal${index}`
                ).textContent=
                    money(line);
            }
        }
    );

    if(q("offerSummary")){
        const t=terms(),r=calculate(total,t);
        q("offerSummary").innerHTML=summary(r,t).map(([k,v])=>`<div class="between"><span>${k}</span><b>${money(v)}</b></div>`).join("");
        total=r.total;
    }
    if(q("quoteTotal")){
        q("quoteTotal").textContent=
            money(total);
    }

    return total;
}

document.addEventListener(
    "click",
    event=>{

        if(
            event.target.closest(
                ".quote-article-picker"
            )
        )return;

        document
            .querySelectorAll(
                ".quote-article-results"
            )
            .forEach(box=>{
                box.classList.add(
                    "hidden"
                );
            });
    }
);

async function nextQuoteNumber(){

    const year=
        new Date().getFullYear();

    const prefix=
        `PREV-${year}-`;

    const source=[];
    for(let offset=0;;offset+=500){
        const {data,error}=await supabaseClient.from("quotes").select("quote_number")
            .like("quote_number",prefix+"%").order("quote_number").range(offset,offset+499);
        if(error)throw Error("Numerazione non disponibile. Riprova con la rete attiva.");
        source.push(...data);
        if(data.length<500)break;
    }

    const max=
        source
            .filter(item=>
                String(
                    item.quote_number||""
                ).startsWith(prefix)
            )
            .reduce(
                (value,item)=>
                    Math.max(
                        value,
                        Number(
                            String(
                                item.quote_number
                            )
                            .slice(
                                prefix.length
                            )
                        )||0
                    ),
                0
            );

    return prefix+
        String(max+1)
            .padStart(3,"0");
}

async function loadQuotes(){

    const {data,error}=await readArchive("quotes","quote_date",false);
    document.body.toggleAttribute("data-quotes-error",!!error);


    if(error){

        console.error(error);

        toast(
            "Preventivi non aggiornati. Riprova quando torna la connessione."
        );

        return;
    }

    quotes=data||[];

    renderQuotes();
}

async function loadArticles(){

    const {data,error}=await readArchive("articles","name",true);
    document.body.toggleAttribute("data-articles-error",!!error);


    if(error){

        console.error(error);

        toast(
            "Catalogo non aggiornato. Controlla la rete."
        );

        return;
    }

    articles=data||[];

    renderArticles();
}

window.saveArticle=async function(){

    const name=
        q("articleName")
            .value
            .trim();

    const description=
        q("articleDescription")
            .value
            .trim();

    const unit_price=
        round2(
            q("articlePrice").value
        );

    if(!name){

        alert(
            "Inserisci il nome dell'articolo."
        );

        return;
    }

    if(unit_price<0){

        alert(
            "Inserisci un prezzo valido."
        );

        return;
    }

    const duplicate=
        articles.some(item=>
            item.name
                .trim()
                .toLowerCase()
            ===
            name.toLowerCase()
        );

    if(duplicate){

        alert(
            "Questo articolo è già stato salvato."
        );

        return;
    }

    const button=
        q("saveArticleButton");

    button.disabled=true;

    button.textContent=
        "Salvataggio...";

    try{

        const {
            data,
            error
        }=
            await supabaseClient
                .from("articles")
                .insert({
                    name,
                    description,
                    unit_price
                })
                .select()
                .single();

        if(error){

            alert(
                "Errore salvataggio articolo:\n"+
                error.message
            );

            return;
        }

        articles.push(data);

        articles.sort(
            (a,b)=>
                a.name.localeCompare(
                    b.name,
                    "it"
                )
        );

        q("articleName").value="";

        q("articleDescription").value="";

        q("articlePrice").value="";

        renderArticles();

        renderQuoteItems();

        toast(
            "Articolo salvato"
        );

    }finally{

        button.disabled=false;

        button.textContent=
            "Salva articolo";
    }
};

window.editArticle=function(id){

    const article=
        articles.find(item=>
            String(item.id)===
            String(id)
        );

    if(!article)return;

    q("modalContent").innerHTML=`

        <h2>
            ✏️ Modifica articolo
        </h2>

        <label>Articolo</label>

        <input
            id="editArticleName"
            value="${escapeHTML(article.name)}">

        <label>Descrizione</label>

        <textarea
            id="editArticleDescription">${escapeHTML(article.description||"")}</textarea>

        <label>Prezzo unitario</label>

        <input
            id="editArticlePrice"
            type="number"
            min="0"
            step="0.01"
            value="${escapeHTML(article.unit_price)}">

        <div class="actions">

            <button
                class="secondary"
                onclick="closeModal()">
                Annulla
            </button>

            <button
                id="updateArticleButton"
                class="primary"
                onclick="updateArticle('${article.id}')">
                Salva modifiche
            </button>

        </div>
    `;

    q("modal")
        .classList
        .add("modal-center");

    q("modal")
        .classList
        .remove("hidden");
};

window.updateArticle=async function(id){

    const name=
        q("editArticleName")
            .value
            .trim();

    const description=
        q("editArticleDescription")
            .value
            .trim();

    const unit_price=
        round2(
            q("editArticlePrice").value
        );

    if(!name){

        alert(
            "Inserisci il nome dell'articolo."
        );

        return;
    }

    if(unit_price<0){

        alert(
            "Inserisci un prezzo valido."
        );

        return;
    }

    const duplicate=
        articles.some(item=>
            String(item.id)!==
            String(id)
            &&
            item.name
                .trim()
                .toLowerCase()
            ===
            name.toLowerCase()
        );

    if(duplicate){

        alert(
            "Esiste già un articolo con questo nome."
        );

        return;
    }

    const button=
        q("updateArticleButton");

    button.disabled=true;

    button.textContent=
        "Salvataggio...";

    const {
        data,
        error
    }=
        await supabaseClient
            .from("articles")
            .update({
                name,
                description,
                unit_price,
                updated_at:
                    new Date()
                        .toISOString()
            })
            .eq("id",id)
            .select()
            .single();

    if(error){

        button.disabled=false;

        button.textContent=
            "Salva modifiche";

        alert(error.message);

        return;
    }

    articles=
        articles
            .map(item=>
                String(item.id)===
                String(id)
                    ?data
                    :item
            )
            .sort(
                (a,b)=>
                    a.name.localeCompare(
                        b.name,
                        "it"
                    )
            );

    closeModal();

    renderArticles();

    renderQuoteItems();

    toast(
        "Articolo aggiornato"
    );
};

window.deleteArticle=async function(id){

    if(
        !confirm(
            "Eliminare questo articolo dall'archivio?"
        )
    )return;

    const {
        error
    }=
        await supabaseClient
            .from("articles")
            .delete()
            .eq("id",id);

    if(error){

        alert(error.message);

        return;
    }

    articles=
        articles.filter(item=>
            String(item.id)!==
            String(id)
        );

    renderArticles();

    renderQuoteItems();

    toast(
        "Articolo eliminato"
    );
};

window.renderArticles=function(searchValue){

    const box=q("articlesList");

    if(!box)return;

    const query=
        String(
            searchValue ??
            q("articleSearch")?.value ??
            ""
        )
        .trim()
        .toLowerCase();

    if(query.length<2){

        box.innerHTML="";

        return;
    }

    const results=[];

    for(const item of articles){

        const text=
            (
                (item.name||"")+
                " "+
                (item.description||"")
            )
            .toLowerCase();

        if(text.includes(query)){

            results.push(item);

            if(results.length===10){
                break;
            }
        }
    }

    box.innerHTML=
        results.length

        ?results.map(item=>`

            <div class="item">

                <div class="between">

                    <div>

                        <div class="item-title">
                            ${escapeHTML(item.name)}
                        </div>

                        <div class="sub">
                            ${escapeHTML(item.description||"")}
                        </div>

                    </div>

                    <b>
                        ${money(item.unit_price)}
                    </b>

                </div>

                <div class="actions">

                    <button
                        class="secondary"
                        onclick="editArticle('${item.id}')">
                        Modifica
                    </button>

                    <button
                        class="danger"
                        onclick="deleteArticle('${item.id}')">
                        Elimina
                    </button>

                </div>

            </div>

        `).join("")

        :`
            <div class="empty">
                Nessun articolo trovato.
            </div>
        `;
};

window.emitQuote=async function(){

    if(quoteSaving)return;
    window.workCopy?.save("quotes");
    if(!navigator.onLine)return alert("Sei offline. Controlla la bozza e riprova online.");
    try{validateQuote();}catch(e){alert(e.message);return;}

    const client=
        findClient(
            q("quoteClient").value
        );

    if(!client){

        alert(
            "Seleziona il cliente."
        );

        return;
    }

    const cleanItems=
        quoteItems.map((item,index)=>({
            ...(index===0?{offer:terms()}:{}),
            unit:item.unit||"",

            article_id:
                item.article_id||null,

            article:
                String(
                    item.article||""
                ).trim(),

            description:
                String(
                    item.description||""
                ).trim(),

            text:
                String(item.text||"").trim(),

            price:
                round2(item.price),

            quantity:
                round2(item.quantity),

            total:
                lineAmount(item)
        }));

    if(!cleanItems.length){

        alert(
            "Inserisci almeno una voce."
        );

        return;
    }

    if(
        cleanItems.some(item=>
            !item.article ||
            item.price<0 ||
            item.quantity<=0
        )
    ){

        alert(
            "Controlla articolo, prezzo e quantità di tutte le righe."
        );

        return;
    }

    quoteSaving=true;
    q("quoteCreateArea").inert=true;

    const button=
        q("emitQuoteButton");

    button.disabled=true;

    button.textContent=
        "Emissione in corso...";

    try{

        const currentQuote=
            editingQuoteId
            ?quotes.find(item=>
                String(item.id)===
                String(editingQuoteId)
            )
            :null;

        if(editingQuoteId&&(!currentQuote||currentQuote.updated_at!==editingVersion)){
            alert("Questa versione è cambiata. Verifica il preventivo in archivio. La copia locale è separata.");return;
        }
        const payload={

            quote_number:
                currentQuote?.quote_number ||
                await nextQuoteNumber(),

            client_id:
                client.id,

            quote_date:
                q("quoteDate").value ||
                today(),

            subject:
                q("quoteSubject")
                    .value
                    .trim(),

            notes:offerNotes(),

            validity_days:
                Number(
                    q("quoteValidity").value
                )||30,

            items:
                cleanItems,

            total:
                updateQuoteTotals(),

            status:
                currentQuote?.status||
                "bozza",

            updated_at:
                new Date()
                    .toISOString()
        };

        const request=
            editingQuoteId

            ?supabaseClient
                .from("quotes")
                .update(payload)
                .eq(
                    "id",
                    editingQuoteId
                )

            :supabaseClient
                .from("quotes")
                .insert(payload);

        if(editingQuoteId&&editingVersion)request.eq("updated_at",editingVersion);
        const {
            data,
            error
        }=
            await request
                .select()
                .single();

        if(error){

            alert(
                (error.code==="PGRST116"?"Versione cambiata. Verifica l’archivio.":"Salvataggio non confermato. Controlla l’archivio prima di riprovare. "+error.message)
            );

            return;
        }

        if(editingQuoteId){

            quotes=
                quotes.map(item=>
                    String(item.id)===
                    String(editingQuoteId)
                        ?data
                        :item
                );

        }else{

            quotes.unshift(data);
        }

        window.workCopy?.done("quotes");
        const wasEditing=Boolean(editingQuoteId);
        resetQuoteForm();
        renderQuotes();
        try{
            await createQuotePDF(data,client);
            toast(wasEditing?"Preventivo aggiornato e PDF creato":"Preventivo emesso e PDF creato");
        }catch(error){
            alert("Preventivo salvato. Riprova a scaricare il PDF dall’archivio. "+error.message);
        }
    }catch(error){
        alert("Verifica il salvataggio in archivio prima di riprovare. "+error.message);
    }finally{
        quoteSaving=false;
        q("quoteCreateArea").inert=false;
        button.disabled=false;
        button.textContent=editingQuoteId?"Salva modifiche e crea PDF":"Emetti e crea PDF";
    }
};

window.editQuote=function(id){

    const quote=
        quotes.find(item=>
            String(item.id)===
            String(id)
        );

    if(!quote)return;

    window.workCopy?.detach("quotes");
    editingVersion=quote.updated_at;
    editingQuoteId=
        quote.id;
    q("quoteHeading").textContent="Modifica "+quote.quote_number;

    showQuoteArea("create");

    refreshQuoteClients();

    q("quoteClient").value=
        quote.client_id;

    q("quoteDate").value=
        quote.quote_date||
        today();

    q("quoteValidity").value=
        quote.validity_days||30;
    dueLabel();

    q("quoteSubject").value=
        quote.subject||"";

    q("quoteNotes").value=
        (quote.notes||"").replace(/^Il presente preventivo ha validità di 30 giorni dalla data di emissione\. (?=I prezzi indicati sono da intendersi IVA esclusa, salvo diversa indicazione\.)/,"");

    loadTerms(quote.items?.[0]?.offer);
    quoteItems=
        (quote.items||[])
        .map(item=>({
            ...item,
            article_id:
                item.article_id||"",
            entry_mode: item.article_id ? "catalog" : "manual",
            text: item.text || ""
        }));

    if(!quoteItems.length){

        addQuoteItem();

    }else{

        renderQuoteItems();
    }

    q("emitQuoteButton").textContent=
        "Salva modifiche e crea PDF";

    q("cancelQuoteEditButton")
        .classList
        .remove("hidden");

    window.scrollTo({
        top:0,
        behavior:"smooth"
    });
};

window.downloadQuotePDF=
async function(id){

    const quote=
        quotes.find(item=>
            String(item.id)===
            String(id)
        );

    if(!quote)return;

    try{await createQuotePDF(quote,findClient(quote.client_id));}
    catch(e){alert(e.message);}
};

window.shareQuoteWhatsApp=
async function(id){

    const quote=
        quotes.find(item=>
            String(item.id)===
            String(id)
        );

    if(!quote)return;

    const client=
        findClient(
            quote.client_id
        );

    if(!client){

        alert(
            "Cliente del preventivo non trovato."
        );

        return;
    }

    if(!navigator.share){

        alert(
            "La condivisione non è supportata su questo dispositivo."
        );

        return;
    }

    const message=[

        `Buongiorno ${client.name},`,

        "",

        `le invio il preventivo ${quote.quote_number} di Igea Impianti.`,

        "",

        `Importo totale: ${money(quote.total||0)}.`,

        "",

        "Resto a disposizione per qualsiasi chiarimento.",

        "",

        "Grazie,",

        "Ciro Igea",

        "Igea Impianti"

    ].join("\n");

    try{

        const pdf=
            await createQuotePDF(
                quote,
                client,
                {output:"blob"}
            );

        if(!pdf?.blob){

            throw new Error(
                "PDF non generato"
            );
        }

        const file=
            new File(
                [pdf.blob],
                pdf.fileName,
                {
                    type:"application/pdf"
                }
            );

        const shareData={

            title:
                `Preventivo ${quote.quote_number}`,

            text:
                message,

            files:
                [file]
        };

        if(
            navigator.canShare &&
            !navigator.canShare({
                files:[file]
            })
        ){

            alert(
                "Questo dispositivo non consente di condividere direttamente il PDF."
            );

            return;
        }

        await navigator.share(
            shareData
        );

        if(
            quote.status==="bozza"
        ){

            const {
                data,
                error
            }=
                await supabaseClient
                    .from("quotes")
                    .update({
                        status:"inviato",
                        updated_at:
                            new Date()
                                .toISOString()
                    })
                    .eq(
                        "id",
                        quote.id
                    )
                    .select()
                    .single();

            if(
                !error &&
                data
            ){

                quotes=
                    quotes.map(item=>
                        String(item.id)===
                        String(quote.id)
                            ?data
                            :item
                    );

                renderQuotes();
            }
        }

        toast(
            "Preventivo condiviso"
        );

    }catch(error){

        if(
            error?.name===
            "AbortError"
        )return;

        console.error(
            "Condivisione preventivo:",
            error
        );

        alert(
            "Non sono riuscito a condividere il preventivo. Riprova."
        );
    }
};

window.deleteQuote=
async function(id){

    if(
        !confirm(
            "Eliminare definitivamente questo preventivo?"
        )
    )return;

    const {
        error
    }=
        await supabaseClient
            .from("quotes")
            .delete()
            .eq("id",id);

    if(error){

        alert(
            error.message
        );

        return;
    }

    quotes=
        quotes.filter(item=>
            String(item.id)!==
            String(id)
        );

    renderQuotes();

    toast(
        "Preventivo eliminato"
    );
};

function getQuoteEffectiveStatus(
    quote
){

    const status=
        quote?.status||
        "bozza";

    if(
        status==="accettato" ||
        status==="rifiutato"
    ){
        return status;
    }

    if(!quote?.quote_date){
        return status;
    }

    const validity=
        Math.max(
            1,
            Number(
                quote.validity_days
            )||30
        );

    const expiration=
        new Date(
            `${quote.quote_date}T23:59:59`
        );

    expiration.setDate(
        expiration.getDate()+
        validity
    );

    return new Date()>expiration
        ?"scaduto"
        :status;
}

function quoteStatusLabel(
    status
){

    const labels={

        bozza:"BOZZA",

        inviato:"INVIATO",

        accettato:"ACCETTATO",

        rifiutato:"RIFIUTATO",

        scaduto:"SCADUTO"
    };

    return labels[status]||
        "BOZZA";
}

function quoteStatusHTML(
    quote
){

    const status=
        getQuoteEffectiveStatus(
            quote
        );

    return `
        <span
            class="quote-status quote-status-${status}">
            ${quoteStatusLabel(status)}
        </span>
    `;
}

window.changeQuoteStatus=
function(id){

    const quote=
        quotes.find(item=>
            String(item.id)===
            String(id)
        );

    if(!quote)return;

    q("modalContent").innerHTML=`

        <h2>
            Stato preventivo
        </h2>

        <div class="sub">
            ${escapeHTML(quote.quote_number||"")}
        </div>

        <div
            style="margin-top:8px;margin-bottom:18px">

            ${quoteStatusHTML(quote)}

        </div>

        <button
            class="secondary"
            style="width:100%;margin-bottom:8px"
            onclick="updateQuoteStatus('${quote.id}','bozza')">
            ⚪ Bozza
        </button>

        <button
            class="blue"
            style="width:100%;margin-bottom:8px"
            onclick="updateQuoteStatus('${quote.id}','inviato')">
            🔵 Inviato
        </button>

        <button
            class="primary"
            style="width:100%;margin-bottom:8px"
            onclick="updateQuoteStatus('${quote.id}','accettato')">
            ✅ Accettato
        </button>

        <button
            class="danger"
            style="width:100%;margin-bottom:8px"
            onclick="updateQuoteStatus('${quote.id}','rifiutato')">
            ❌ Rifiutato
        </button>

        <button
            class="secondary"
            style="width:100%;margin-top:10px"
            onclick="closeModal()">
            Chiudi
        </button>
    `;

    q("modal")
        .classList
        .add("modal-center");

    q("modal")
        .classList
        .remove("hidden");
};

window.updateQuoteStatus=
async function(
    id,
    status
){

    const allowed=[
        "bozza",
        "inviato",
        "accettato",
        "rifiutato"
    ];

    if(
        !allowed.includes(status)
    )return;

    const quote=
        quotes.find(item=>
            String(item.id)===
            String(id)
        );

    if(!quote)return;

    const {
        data,
        error
    }=
        await supabaseClient
            .from("quotes")
            .update({
                status,
                updated_at:
                    new Date()
                        .toISOString()
            })
            .eq("id",id)
            .select()
            .single();

    if(error){

        alert(
            "Errore aggiornamento stato:\n"+
            error.message
        );

        return;
    }

    quotes=
        quotes.map(item=>
            String(item.id)===
            String(id)
                ?data
                :item
        );

    closeModal();

    renderQuotes();

    if(
        status==="accettato"
    ){

        toast(
            "Preventivo accettato"
        );

        setTimeout(()=>{

            if(
                confirm(
                    "Preventivo accettato ✅\n\nVuoi creare un appuntamento per questo lavoro?"
                )
            ){
                createAppointmentFromQuote(
                    id
                );
            }

        },150);

        return;
    }

    if(status==="inviato"){
        toast(
            "Preventivo segnato come inviato"
        );
    }

    if(status==="rifiutato"){
        toast(
            "Preventivo segnato come rifiutato"
        );
    }

    if(status==="bozza"){
        toast(
            "Preventivo riportato in bozza"
        );
    }
};

window.createAppointmentFromQuote=
function(id){

    const quote=
        quotes.find(item=>
            String(item.id)===
            String(id)
        );

    if(!quote)return;

    const client=
        findClient(
            quote.client_id
        );

    if(!client){

        alert(
            "Cliente del preventivo non trovato."
        );

        return;
    }

    resetAppointmentForm();
    showPage(
        "appointments"
    );

    const clientInput=
        q("appointmentClient");

    const clientIdInput=
        q("appointmentClientId");

    const dateInput=
        q("appointmentDate");

    const notesInput=
        q("appointmentNotes");

    const titleInput=
        q("appointmentTitle");

    if(q("jobValue")){q("jobValue").value=quote.total;q("jobAdvance").value="";q("appointmentsComposer").open=true;}
    if(clientInput){
        clientInput.value=
            client.name;
    }

    if(clientIdInput){
        clientIdInput.value=
            client.id;
    }

    if(dateInput){
        dateInput.value=
            today();
    }

    if(
        titleInput &&
        !titleInput.value
    ){
        titleInput.value=
            quote.subject||
            `Lavoro da ${quote.quote_number||"preventivo"}`;
    }

    const itemsText=
        (quote.items||[])
        .map(item=>
            `${
                Number(item.quantity)||1
            } x ${
                item.article||""
            }`.trim()
        )
        .filter(Boolean)
        .join("\n");

    const notes=[

        `Preventivo ${quote.quote_number||""}`.trim(),

        quote.subject||"",

        itemsText,

        `Importo preventivo: ${money(quote.total||0)}`

    ]
    .filter(Boolean)
    .join("\n\n");

    if(notesInput){
        notesInput.value=notes;
        window.workCopy?.save("appointments");
    }

    window.scrollTo({
        top:0,
        behavior:"smooth"
    });

    toast(
        "Appuntamento compilato dal preventivo"
    );
};

function renderQuotes(){

    window.dispatchEvent(new Event("igea:quotes"));
    const box=
        q("quotesList");

    if(!box)return;

    const query=
        (
            q("quoteSearch")?.value||
            ""
        )
        .toLowerCase();

    const list=
        quotes.filter(item=>
            (
                `${item.quote_number} ${clientName(item.client_id)} ${item.subject||""}`
            )
            .toLowerCase()
            .includes(query)
        );

    box.innerHTML=
        list.length

        ?list.map(item=>{

            const status=
                getQuoteEffectiveStatus(
                    item
                );

            return `

                <div class="item">

                    <div class="between">

                        <div>

                            <button type="button" class="openQuote" data-due="quote" data-record="${escapeHTML(item.id)}">
                                ${escapeHTML(item.quote_number)} ›
                            </button>

                            <div class="sub">
                                ${escapeHTML(clientName(item.client_id))}
                                ·
                                ${formatDate(item.quote_date)}
                            </div>

                            ${
                                item.subject

                                ?`
                                    <div class="sub">
                                        ${escapeHTML(item.subject)}
                                    </div>
                                `

                                :""
                            }

                            ${quoteStatusHTML(item)}

                        </div>

                        <b class="green">
                            ${money(item.total)}
                        </b>

                    </div>

                    <div class="quote-actions">
                    <button class="secondary" data-copy-quote="${escapeHTML(item.id)}">Duplica</button>

                        <button
                            class="secondary"
                            onclick="if(canStartQuoteEdit())editQuote('${item.id}')">
                            Modifica
                        </button>

                        <button
                            class="blue"
                            onclick="downloadQuotePDF('${item.id}')">
                            PDF
                        </button>

                        <button
                            class="success"
                            onclick="shareQuoteWhatsApp('${item.id}')">
                            WhatsApp
                        </button>

                        <button
                            class="secondary"
                            onclick="changeQuoteStatus('${item.id}')">
                            Stato
                        </button>

                        ${
                            status==="accettato"

                            ?`
                                <button
                                    class="primary"
                                    onclick="createAppointmentFromQuote('${item.id}')">
                                    <svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18v16H3zM7 3v5m10-5v5M3 10h18m-13 5h3"/></svg> Appuntamento
                                </button>
                            `

                            :""
                        }

                        <button
                            class="danger"
                            onclick="deleteQuote('${item.id}')">
                            Elimina
                        </button>

                    </div>

                </div>
            `;
        }).join("")

        :`
            <div class="empty">
                Nessun preventivo emesso.
            </div>
        `;
}

function loadQuoteLogo(){

    return new Promise(
        resolve=>{

            const image=
                new Image();

            image.onload=
                ()=>resolve(image);

            image.onerror=
                ()=>resolve(null);

            image.src=
                `logo-preventivo.png?v=1`;
        }
    );
}


function expiry(date,days){
    const d=new Date(date+"T12:00:00");
    d.setDate(d.getDate()+Number(days||30));
    return d.toLocaleDateString("it-IT",{day:"2-digit",month:"2-digit",year:"numeric"});
}

async function createQuotePDF(quote,client,options={}){
    if(!window.jspdf)throw new Error("PDF non disponibile. Controlla la connessione.");
    const doc=new window.jspdf.jsPDF({unit:"mm",format:"a4",compress:true});
    const logo=await loadQuoteLogo();
    const ink=[16,36,64],blue=[14,91,188],muted=[70,91,115],ice=[238,245,253],white=[255,255,255];
    const clean=v=>String(v??"").replace(/[\u00a0\u202f]/g," ").replace(/\r/g,"");
    const number=clean(quote.quote_number||"ANTEPRIMA");
    const euro=n=>clean(money(n));
    const set=(size,bold,color)=>{doc.setFont("helvetica",bold?"bold":"normal");doc.setFontSize(size);doc.setTextColor(...color);};
    function txt(value,x,y,size=9,bold=false,color=ink,align="left",max=180){
        set(size,bold,color);
        const s=clean(value),w=doc.getTextWidth(s);
        if(w>max)doc.setFontSize(size*max/w);
        doc.text(s,x,y,{align});
    }
    function wrap(value,width,size=9,bold=false){
        set(size,bold,ink);
        return doc.splitTextToSize(clean(value),width);
    }
    function rule(y){doc.setDrawColor(206,219,233);doc.setLineWidth(.25);doc.line(15,y,195,y);}
    function fill(x,y,w,h,color){doc.setFillColor(...color);doc.rect(x,y,w,h,"F");}
    doc.setProperties({title:"Preventivo "+number,author:"IGEA Impianti"});
    let y=0;
    function page(first=false){
        if(!first)doc.addPage();
        fill(0,0,210,2,blue);
        if(first){
            if(logo)doc.addImage(logo,"PNG",10,4,99,33,undefined,"FAST");
            else txt("IGEA IMPIANTI",15,23,20,true);
            txt("PREVENTIVO",195,17,18,true,ink,"right");
            txt(number,195,24,11,true,blue,"right",76);
            txt("Emesso il "+formatDate(quote.quote_date)+"   /   Valido fino al "+expiry(quote.quote_date,quote.validity_days),195,31,8,false,muted,"right",84);
            y=39;
        }else{
            txt("IGEA IMPIANTI",15,14,10,true);
            txt("PREVENTIVO    /    "+number,195,14,9,true,blue,"right",120);
            rule(18);y=26;
        }
    }
    function room(h){if(y+h>275)page();}
    page(true);
    const issuer=["IGEA IMPIANTI","Titolare: Ciro Igea","Via Maria Maligran 15 - 80147 Napoli (NA)","Codice fiscale: GIECRI93S14F839O"];
    const recipient=[client?.name||"Cliente",client?.address,client?.city,client?.phone,client?.email].filter(Boolean);
    const details=arr=>arr.flatMap((s,i)=>wrap(s,79,i?8.5:10,!i).map(line=>({line,bold:i===0})));
    const columns=[details(issuer),details(recipient)];
    while(columns.some(c=>c.length)){
        const n=Math.min(40,Math.max(...columns.map(c=>c.length)));
        const h=14+n*4.6;
        room(h);
        fill(15,y,180,h,ice);
        columns.forEach((c,i)=>{
            const x=20+i*90;
            txt(i?"CLIENTE":"FORNITORE",x,y+6,7.5,true,blue);
            c.splice(0,n).forEach(({line,bold},j)=>txt(line,x,y+12+j*4.6,bold?10:8.5,bold,ink,"left",79));
        });
        y+=h+7;
    }
    if(quote.subject){
        room(19);
        txt("OGGETTO",15,y,7.5,true,blue);y+=6;
        for(const s of wrap(quote.subject,179,12,true)){room(6);txt(s,15,y,12,true);y+=5.5;}
        y+=2;
    }
    function tableHead(){
        fill(15,y,180,9,ink);
        ["VOCE","LAVORAZIONI E MATERIALI","Q.TÀ","UNITARIO","IMPORTO"].forEach((s,i)=>
            txt(s,[18,31,135,162,192][i],y+5.9,7.4,true,white,i>1?"right":"left"));
        y+=9;
    }
    room(27);tableHead();
    for(const [i,item] of (quote.items||[]).entries()){
        const lines=wrap(item.article,80,9.5,true).map(s=>[s,true]);
        for(const value of [item.description,item.text]){
            if(value)for(const s of wrap(value,80,8.5))lines.push([s,false]);
        }
        if(!lines.length)lines.push(["Lavorazione",true]);
        if(y+Math.min(190,8+lines.length*4.4)>275){page();tableHead();}
        y+=6;
        txt(String(i+1).padStart(2,"0"),18,y,8,true,blue);
        txt([Number(item.quantity).toLocaleString("it-IT"),item.unit].filter(Boolean).join(" "),135,y,8.5,false,ink,"right",22);
        txt(euro(item.price),162,y,8.5,false,ink,"right",25);
        txt(euro(item.total??lineAmount(item)),192,y,9,true,ink,"right",28);
        for(const [s,bold] of lines){
            if(y>271){page();tableHead();y+=6;txt(String(i+1).padStart(2,"0"),18,y,8,true,blue);}
            txt(s,31,y,bold?9.5:8.5,bold,bold?ink:muted,"left",80);y+=4.4;
        }
        y+=1;rule(y);
    }
    const notes=quote.notes?wrap(quote.notes,178,8.5):[];
    const t=quote.items?.[0]?.offer;
    const rows=t?summary(calculate(quote.items.reduce((n,x)=>n+Number(x.total),0),t),t):[];
    room(50+rows.length*5+(t?.phone?13:0)+(notes.length?10+Math.min(8,notes.length)*4.3:0));
    if(rows.length)y+=5;
    for(const [name,n] of rows){txt(name,111,y,8.5,false,muted);txt(euro(n),191,y,9,true,ink,"right",36);y+=5;}
    y+=4;fill(15,y,180,16,blue);
    txt("TOTALE PREVENTIVO",20,y+10,9,true,white);
    txt(euro(quote.total),190,y+10.7,16,true,white,"right",95);
    y+=25;
    if(notes.length){
        txt("NOTE E CONDIZIONI",15,y,8,true,blue);y+=5;
        for(const s of notes){room(5);txt(s,15,y,8.5,false,ink);y+=4.3;}
        y+=4;
    }
    room(t?.phone?34:21);
    if(t?.phone){
        const preview=number==="ANTEPRIMA";
        txt(preview?"Accettazione via WhatsApp disponibile sul PDF emesso":"Accetta il preventivo via WhatsApp  >",15,y+4,10,true,blue);
        if(!preview){
            const reply="Confermo di accettare il preventivo "+number+" del "+formatDate(quote.quote_date)+" per "+euro(quote.total)+", incluse le condizioni indicate nel PDF.";
            doc.link(15,y-2,85,9,{url:"https://wa.me/"+t.phone+"?text="+encodeURIComponent(reply)});
        }
        y+=13;
    }
    doc.setDrawColor(150,170,192);doc.line(15,y+13,77,y+13);doc.line(108,y+13,195,y+13);
    txt("Luogo e data",15,y+18,8,false,muted);
    txt("Firma del cliente per accettazione",108,y+18,8,false,muted);
    const count=doc.getNumberOfPages();
    for(let i=1;i<=count;i++){
        doc.setPage(i);rule(281);
        txt("IGEA IMPIANTI    /    "+number,15,288,8,true,muted,"left",140);
        txt("Pagina "+i+" di "+count,195,288,8,false,muted,"right");
    }
    const fileName=(number+"-"+(client?.name||"cliente")).replace(/[^a-z0-9-]+/gi,"-")+".pdf";
    if(options.output==="blob")return {blob:doc.output("blob"),fileName};
    doc.save(fileName);
    return {fileName};
}

function validateQuote(){
    validateTerms();
    if(!findClient(q("quoteClient").value))throw new Error("Seleziona il cliente.");
    if(!q("quoteDate").value||!q("quoteValidity").value||!q("quoteValidity").checkValidity())
        throw new Error("Controlla la data e la validità da 1 a 365 giorni.");
    if(!quoteItems.length||quoteItems.length>30)throw new Error("Inserisci da 1 a 30 voci.");
    quoteItems.forEach((v,i)=>{
        if(!String(v.article||"").trim()||v.price===""||v.price==null||!(Number(v.price)>=0)||!(Number(v.quantity)>0)||
           ![v.price,v.quantity].every(x=>Number.isFinite(Number(x))&&Number(x)===round2(x)))
            throw new Error("Voce "+(i+1)+": controlla titolo, prezzo e quantità. Usa al massimo due decimali.");
    });
}
function dueLabel(){
    const d=q("quoteDate").value,n=q("quoteValidity");
    q("quoteDue").textContent=d&&n.value&&n.checkValidity()?"Valido fino al "+expiry(d,n.value):"Verifica data e validità";
}

const models={
 "Impianto elettrico":[["Punti luce e prese","pz"],["Linee e canalizzazioni","m"],["Quadro e protezioni","a corpo"],["Installazione e verifiche","h"]],
 "Allarme":[["Centrale e tastiera","kit"],["Sensori e contatti","pz"],["Sirena","pz"],["Configurazione e collaudo","h"]],
 "Videosorveglianza":[["Telecamera IP","pz"],["Registratore e disco","kit"],["Cavo di rete","m"],["Installazione e configurazione","h"]],
 "Automazione cancello":[["Motore e centrale","kit"],["Fotocellule e accessori","kit"],["Cablaggio","m"],["Montaggio e prove","h"]]
};
function terms(){
 return {kind:q("offerKind").value,discount:Number(q("offerOff").value),vat:q("offerVat").value,advance:Number(q("offerAdvance").value),phone:q("offerPhone").value.replace(/[\s()+.-]/g,"")};
}
function loadTerms(t={}){
 q("offerKind").value=t.kind||"%";q("offerOff").value=t.discount||"";
 q("offerVat").value=t.vat??"";q("offerAdvance").value=t.advance||"";
 q("offerPhone").value=t.phone||"";
}
function calculate(base,t){
 const cents=Math.round(base*100);
 const discount=t.kind==="%"?Math.round(cents*Math.round(t.discount*100)/10000):Math.round(t.discount*100);
 const tax=Math.round((cents-discount)*Number(t.vat)/100);
 const total=(cents-discount+tax)/100;
 return {discount:discount/100,base,net:(cents-discount)/100,tax:tax/100,total,balance:round2(total-t.advance)};
}
function summary(r,t){
 return [["Subtotale",r.base],...(r.discount?[["Sconto"+(t.kind==="%"?" "+t.discount+"%":""),-r.discount]]:[]),
 ...(t.vat!==""?[["Imponibile",r.net],["IVA "+t.vat+"%",r.tax]]:[]),
 ...(t.advance?[["Acconto richiesto",t.advance],["Saldo previsto",r.balance]]:[])];
}
function setupOffers(){
 q("quoteSubject").insertAdjacentHTML("beforebegin",'<select id="offerTemplate" aria-label="Modello di preventivo"><option value="">Modello di lavorazione…</option>'+Object.keys(models).map(k=>'<option>'+k+'</option>').join("")+'</select>');
 q("offerTemplate").onchange=function(){
   const k=this.value;this.value="";if(!k)return;
   if((q("quoteSubject").value||quoteItems.some(x=>x.article||x.price!==""||x.text||x.description))&&!confirm("Sostituire oggetto e voci con il modello scelto?"))return;
   quoteItems=[];q("quoteSubject").value=k;
   models[k].forEach(([article,unit])=>addQuoteItem({article,unit}));
 };
 q("quoteTotal").parentElement.insertAdjacentHTML("beforebegin",`<div id="offerFields" class="proFields">
 <label>Sconto<select id="offerKind"><option>%</option><option>€</option></select></label>
 <label>Valore<input type="number" step=".01" min="0" placeholder="0" id="offerOff"></label>
 <label>IVA<select id="offerVat"><option value="">Esclusa</option><option value="0">0%</option><option value="4">4%</option><option value="5">5%</option><option value="10">10%</option><option value="22">22%</option></select></label>
 <label>Acconto richiesto (€)<input type="number" step=".01" min="0" placeholder="0" id="offerAdvance"></label>
 <label class="wide">Il tuo WhatsApp per accettazione (facoltativo)<input id="offerPhone" type="tel" placeholder="+39 …"><small>Con prefisso internazionale. Il cliente conferma dal PDF inviandoti un messaggio. Aggiorna lo stato dopo la risposta.</small></label>
 </div><div id="offerSummary"></div>`);
 q("offerFields").oninput=updateQuoteTotals;
}
function validateTerms(){
 const t=terms(),r=calculate(quoteItems.reduce((a,x)=>a+lineAmount(x),0),t);
 if(!q("offerOff").checkValidity()||!q("offerAdvance").checkValidity()||t.kind==="%"&&t.discount>100||r.net<0||r.balance<0)throw Error("Verifica lo sconto e l’acconto. Non possono superare l’importo disponibile.");
 if(q("offerPhone").value.trim()&&!/^[1-9]\d{7,14}$/.test(t.phone))throw Error("Inserisci il tuo numero con prefisso internazionale, ad esempio +39.");
}
function offerNotes(){
 const notes=q("quoteNotes").value.trim();
 return terms().vat!==""?notes.replace("I prezzi indicati sono da intendersi IVA esclusa, salvo diversa indicazione.","Prezzi unitari IVA esclusa. IVA riportata nel riepilogo."):notes.replace("Prezzi unitari IVA esclusa. IVA riportata nel riepilogo.","I prezzi indicati sono da intendersi IVA esclusa, salvo diversa indicazione.");
}
window.quoteBreakdown=quote=>{
 const items=quote.items||[],t=items[0]?.offer;
 return {due:expiry(quote.quote_date,quote.validity_days),
  rows:t?summary(calculate(items.reduce((n,x)=>n+Number(x.total??lineAmount(x)),0),t),t):[]};
};
window.canStartQuoteEdit=()=>{
 if(quoteSaving){alert("Attendi la fine del salvataggio.");return false;}
 const draft=editingQuoteId||q("quoteSubject").value||q("quoteClient").value||quoteItems.some(v=>v.article||v.price!==""||v.description||v.text)||q("quoteNotes").value!==q("quoteNotes").defaultValue||q("offerOff").value||q("offerAdvance").value||q("offerVat").value||q("quoteValidity").value!=="30"||q("quoteDate").value!==today();
 return !draft||confirm("Sostituire il preventivo in compilazione? Le modifiche non salvate andranno perse.");
};
window.studioQuotes=()=>quotes.map(x=>({...x,state:quoteStatusLabel(getQuoteEffectiveStatus(x))}));
window.igeaFollowUps=()=>quotes.filter(x=>x.status==="inviato").map(x=>({id:x.id,title:x.quote_number+" · "+clientName(x.client_id),due:expiry(x.quote_date,x.validity_days),expired:getQuoteEffectiveStatus(x)==="scaduto"}));


function installQuoteTools(){
    setupOffers();
    window.resetQuoteForm=()=>{
        if(quoteSaving||!confirm("Annullare le modifiche a questo preventivo?"))return;
        window.workCopy?.done("quotes");resetQuoteForm();
    };
    window.renderQuotes=renderQuotes;
    q("quoteDate").oninput=q("quoteValidity").oninput=dueLabel;
    q("previewQuote").onclick=async function(){
        this.disabled=true;
        try{
            validateQuote();
            const client=findClient(q("quoteClient").value);
            const draft=buildAIQuotePreviewData(client);
            const pdf=await createQuotePDF(draft,client,{output:"blob"});
            const url=URL.createObjectURL(pdf.blob),dialog=q("quoteProof");
            q("proofFrame").src=url;
            q("proofLink").href=url;
            q("proofAmount").textContent=money(draft.total);
            dialog.onclose=()=>{
                q("proofFrame").src="about:blank";q("proofLink").removeAttribute("href");
                URL.revokeObjectURL(url);
            };
            dialog.showModal();
        }catch(error){alert(error.message);}
        finally{this.disabled=false;}
    };
    q("proofBack").onclick=()=>q("quoteProof").close();
    q("proofSave").onclick=()=>{q("quoteProof").close();window.emitQuote();};
    q("quotesList").addEventListener("click",event=>{
        const b=event.target.closest("[data-copy-quote]");
        if(!b||quoteSaving)return;
        if((editingQuoteId||q("quoteSubject").value||q("quoteClient").value||quoteItems.some(v=>v.article||v.price!==""||v.description||v.text)||q("quoteNotes").value!==q("quoteNotes").defaultValue)
            &&!confirm("Sostituire il preventivo in compilazione con una copia? Le modifiche non salvate andranno perse."))return;
        window.editQuote(b.dataset.copyQuote);
        editingQuoteId=null;
        q("quoteDate").value=today();dueLabel();
        q("quoteHeading").textContent="Nuovo preventivo · Copia";
        q("cancelQuoteEditButton").textContent="Annulla copia";
        q("emitQuoteButton").textContent="Emetti e crea PDF";
        window.workCopy?.save("quotes");
        toast("Copia pronta. Verifica cliente, prezzi e condizioni.");
    });
    dueLabel();
}

function resetQuoteForm(){
    window.workCopy?.detach("quotes");
    loadTerms();
    q("quoteHeading").textContent="Nuovo preventivo";
    q("cancelQuoteEditButton").textContent="Annulla modifica";

    editingQuoteId=null;

    q("quoteClient").value="";

    q("quoteDate").value=
        today();

    q("quoteValidity").value=
        "30";

    q("quoteSubject").value="";

    q("quoteNotes").value=
        "I prezzi indicati sono da intendersi IVA esclusa, salvo diversa indicazione.";

    q("emitQuoteButton").textContent=
        "Emetti e crea PDF";

    q("cancelQuoteEditButton")
        .classList
        .add("hidden");

    dueLabel();
    quoteItems=[];

    addQuoteItem();
}

window.quoteRecovery={
 read:()=>({items:quoteItems,edit:editingQuoteId,version:editingQuoteId?editingVersion:null}),
 reload:()=>Promise.all([loadQuotes(),loadArticles()]),
 reset:resetQuoteForm,
 available(d){
    if(!Array.isArray(d.items)||d.items.length>30)return false;
    const saved=quotes.find(x=>x.id===d.edit);
    if(d.edit&&(!saved||saved.updated_at!==d.version)){
        if(!confirm("Originale non disponibile o modificato. Riprendere come nuovo preventivo?"))return false;
        d.edit=null;
    }
    return true;
 },
 restore(d){
    editingQuoteId=d.edit||null;editingVersion=d.version;
    quoteItems=d.items;
    const old=quotes.find(x=>x.id===editingQuoteId);
    q("quoteHeading").textContent=old?"Modifica "+old.quote_number:"Nuovo preventivo";
    q("emitQuoteButton").textContent=old?"Salva modifiche e crea PDF":"Emetti e crea PDF";
    q("cancelQuoteEditButton").classList.toggle("hidden",!old);
    dueLabel();renderQuoteItems();
 }
};
installQuoteStyles();

installQuotePage();
installQuoteTools();

refreshQuoteClients();

q("quoteDate").value=
    today();
dueLabel();

addQuoteItem();

supabaseClient
    .auth
    .getSession()
    .then(({data})=>{

        if(data?.session){

            loadQuotes();

            loadArticles();
        }
    });

supabaseClient
    .auth
    .onAuthStateChange(
        (event,session)=>{

            if(
                event==="SIGNED_IN" &&
                session
            ){

                loadQuotes();

                loadArticles();
            }
        }
    );

/* =====================================================
   ASSISTENTE IGEA - PREVENTIVO IA V27
   Anteprima PDF -> Salva / Modifica / Annulla
===================================================== */

let aiQuotePreviewUrl = null;

function revokeAIQuotePreviewUrl(){
    if(aiQuotePreviewUrl){
        try{
            URL.revokeObjectURL(aiQuotePreviewUrl);
        }catch(error){}
        aiQuotePreviewUrl = null;
    }
}

function buildAIQuotePreviewData(client){

    const cleanItems = quoteItems.map((item,index)=>({
            ...(index===0?{offer:terms()}:{}),
            unit:item.unit||"",

        article_id:
            item.article_id || null,

        article:
            String(item.article || "").trim(),

        description:
            String(item.description || "").trim(),

        text:
            String(item.text || "").trim(),

        price:
            round2(item.price),

        quantity:
            round2(item.quantity),

        total:
            lineAmount(item)

    }));


    if(!cleanItems.length){
        throw new Error(
            "Il preventivo non contiene articoli."
        );
    }


    const invalid =
        cleanItems.find(item=>
            !item.article ||
            !Number.isFinite(Number(item.price)) ||
            Number(item.price) < 0 ||
            Number(item.quantity) <= 0
        );


    if(invalid){
        throw new Error(
            "Controlla prezzo e quantità degli articoli."
        );
    }


    return {

        quote_number:"ANTEPRIMA",

        client_id:
            client.id,

        quote_date:
            q("quoteDate")?.value || today(),

        subject:q("quoteSubject")?.value?.trim()||"",

        notes:offerNotes(),

        validity_days:
            Number(
                q("quoteValidity")?.value
            ) || 30,

        items:
            cleanItems,

        total:updateQuoteTotals(),

        status:"bozza"

    };
}


async function showAIQuotePDFPreview(client){

    const previewQuote =
        buildAIQuotePreviewData(client);


    const pdf =
        await createQuotePDF(
            previewQuote,
            client,
            {
                output:"blob"
            }
        );


    if(!pdf?.blob){

        throw new Error(
            "Non sono riuscito a generare il PDF."
        );

    }


    revokeAIQuotePreviewUrl();


    aiQuotePreviewUrl =
        URL.createObjectURL(
            pdf.blob
        );


    const modal =
        q("modal");

    const modalContent =
        q("modalContent");


    modal.classList.add(
        "modal-center"
    );


    modalContent.innerHTML = `

        <h2>
            <svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h8l5 5v13H6zM14 3v6h5M9 13h7M9 17h5"/></svg> Anteprima preventivo
        </h2>


        <div
            class="sub"
            style="margin-bottom:12px">

            ${escapeHTML(client.name)}

            ·

            ${money(previewQuote.total)}

        </div>


        <iframe

            src="${aiQuotePreviewUrl}"

            title="Anteprima PDF preventivo"

            style="
                width:100%;
                height:56vh;
                border:1px solid #ddd;
                border-radius:14px;
                background:#f5f5f7;
            ">

        </iframe>


        <div
            style="
                display:grid;
                grid-template-columns:1fr 1fr;
                gap:8px;
                margin-top:12px;
            ">


            <button
                class="primary"
                onclick="saveAIQuotePreview()">

                💾 Salva

            </button>


            <button
                class="secondary"
                onclick="editAIQuotePreview()">

                ✏️ Modifica

            </button>


        </div>


        <button

            class="danger"

            style="
                width:100%;
                margin-top:8px;
            "

            onclick="cancelAIQuotePreview()">

            ❌ Annulla

        </button>

    `;


    modal.classList.remove(
        "hidden"
    );

}


/* =====================================================
   SALVA PREVENTIVO
===================================================== */

window.saveAIQuotePreview =
async function(){

    const modal =
        q("modal");


    modal.classList.add(
        "hidden"
    );


    modal.classList.remove(
        "modal-center"
    );


    revokeAIQuotePreviewUrl();


    /*
       Utilizziamo la funzione originale
       del gestionale.

       Questa:
       - assegna PREV-2026-XXX
       - salva nel database
       - crea il PDF definitivo
    */

    await window.emitQuote();

};


/* =====================================================
   MODIFICA PREVENTIVO
===================================================== */

window.editAIQuotePreview =
function(){

    q("modal")
        ?.classList
        .add("hidden");


    q("modal")
        ?.classList
        .remove("modal-center");


    revokeAIQuotePreviewUrl();


    showPage(
        "quotes"
    );


    showQuoteArea(
        "create"
    );


    window.scrollTo({
        top:0,
        behavior:"smooth"
    });


    toast(
        "Modifica il preventivo e poi premi Emetti e crea PDF"
    );

};


/* =====================================================
   ANNULLA PREVENTIVO
===================================================== */

window.cancelAIQuotePreview =
function(){

    q("modal")
        ?.classList
        .add("hidden");


    q("modal")
        ?.classList
        .remove("modal-center");


    revokeAIQuotePreviewUrl();


    resetQuoteForm();


    if(
        typeof igeaPendingAction !==
        "undefined"
    ){

        igeaPendingAction = null;

    }


    showPage(
        "dashboard"
    );


    toast(
        "Preventivo annullato"
    );

};


/* =====================================================
   CREA PREVENTIVO DALL'IA
===================================================== */

window.openAIQuoteDraft =
async function(payload = {}){

    try{


        /* =========================
           CLIENTE
        ========================= */

        const clientName =
            String(
                payload.client_name || ""
            )
            .trim();


        if(!clientName){

            throw new Error(
                "Cliente mancante nel preventivo."
            );

        }


        const normalize =
            value =>
                String(value || "")
                .trim()
                .toLowerCase()
                .normalize("NFD")
                .replace(
                    /[\u0300-\u036f]/g,
                    ""
                );


        const wanted =
            normalize(
                clientName
            );


        const client =

            clients.find(
                item =>
                    normalize(item.name)
                    ===
                    wanted
            )

            ||

            clients.find(
                item =>

                    normalize(item.name)
                    .includes(wanted)

                    ||

                    wanted.includes(
                        normalize(item.name)
                    )

            );


        if(!client){

            throw new Error(
                `Cliente non trovato: ${clientName}`
            );

        }


        /* =========================
           ARTICOLI
        ========================= */

        const incomingItems =
            Array.isArray(payload.items)
            ?
            payload.items
            :
            [];


        if(!incomingItems.length){

            throw new Error(
                "Il preventivo non contiene articoli."
            );

        }


        const preparedItems =
            incomingItems.map(
                item=>{


                    const requestedName =
                        String(

                            item.article ||

                            item.name ||

                            item.description ||

                            ""

                        )
                        .trim();


                    const search =
                        normalize(
                            requestedName
                        );


                    const savedArticle =
                        articles.find(
                            article=>{


                                const name =
                                    normalize(
                                        article.name
                                    );


                                return (

                                    name === search

                                    ||

                                    name.includes(
                                        search
                                    )

                                    ||

                                    search.includes(
                                        name
                                    )

                                );

                            }
                        );


                    /* =========================
                       PREZZO
                    ========================= */

                    const rawAIPrice =

                        item.unit_price

                        ??

                        item.price;


                    const hasAIPrice =

                        rawAIPrice !== undefined

                        &&

                        rawAIPrice !== null

                        &&

                        rawAIPrice !== ""

                        &&

                        Number.isFinite(
                            Number(rawAIPrice)
                        );


                    /*
                       Se l'IA non manda il prezzo,
                       utilizziamo quello
                       dell'articolo salvato.
                    */

                    const unitPrice =

                        hasAIPrice

                        ?

                        Number(rawAIPrice)

                        :

                        Number(
                            savedArticle
                            ?.unit_price
                        );


                    const quantity =

                        Math.max(

                            0.01,

                            Number(
                                item.quantity || 1
                            )

                        );


                    return {

                        article_id:
                            savedArticle?.id || "",


                        article:
                            savedArticle?.name ||
                            requestedName,


                        description:

                            String(
                                item.description || ""
                            )
                            .trim()

                            ||

                            savedArticle
                            ?.description

                            ||

                            requestedName,


                        price:

                            Number.isFinite(
                                unitPrice
                            )

                            ?

                            unitPrice

                            :

                            "",


                        quantity:
                            quantity

                    };

                }
            );


        /* =========================
           CONTROLLO PREZZI
        ========================= */

        const missingPrice =

            preparedItems.find(
                item =>

                    !item.article

                    ||

                    item.price === ""

                    ||

                    !Number.isFinite(
                        Number(item.price)
                    )

                    ||

                    Number(item.price) < 0

                    ||

                    Number(item.quantity) <= 0

            );


        if(missingPrice){

            throw new Error(

                `Manca un prezzo valido per "${
                    missingPrice.article ||
                    "una voce"
                }".`

            );

        }


        /* =========================
           PREPARA PAGINA PREVENTIVI
        ========================= */

        showPage(
            "quotes"
        );


        showQuoteArea(
            "create"
        );


        refreshQuoteClients();


        editingQuoteId =
            null;


        /* =========================
           CLIENTE
        ========================= */

        if(
            q("quoteClient")
        ){

            q("quoteClient")
                .value =
                client.id;

        }


        /* =========================
           DATA
        ========================= */

        if(
            q("quoteDate")
        ){

            q("quoteDate")
                .value =
                today();

        }


        /* =========================
           VALIDITÀ
        ========================= */

        if(
            q("quoteValidity")
        ){

            q("quoteValidity")
                .value =

                Number(
                    payload.validity_days ||
                    30
                );

        }


        /* =========================
           OGGETTO
        ========================= */

        if(
            q("quoteSubject")
        ){

            q("quoteSubject")
                .value =

                String(

                    payload.object

                    ||

                    payload.subject

                    ||

                    "Preventivo lavori"

                );

        }


        /* =========================
           NOTE
        ========================= */

        if(
            q("quoteNotes")
        ){

            const defaultNotes =

                "" +

                "I prezzi indicati sono da intendersi IVA esclusa, salvo diversa indicazione.";


            q("quoteNotes")
                .value =

                String(

                    payload.notes

                    ||

                    defaultNotes

                );

        }


        /* =========================
           CARICA ARTICOLI
        ========================= */

        loadTerms();
        quoteItems =
            preparedItems;
        dueLabel();


        renderQuoteItems();
        window.workCopy?.save("quotes");

        /* =========================
           PULSANTE
        ========================= */

        if(
            q("emitQuoteButton")
        ){

            q("emitQuoteButton")
                .textContent =
                "Emetti e crea PDF";

        }


        q("cancelQuoteEditButton")
            ?.classList
            .add("hidden");


        /* =========================
           AZIONE IA COMPLETATA
        ========================= */

        if(
            typeof igeaPendingAction !==
            "undefined"
        ){

            igeaPendingAction =
                null;

        }


        /* =========================
           CREA SUBITO ANTEPRIMA PDF
        ========================= */

        await showAIQuotePDFPreview(
            client
        );


        return true;


    }catch(error){


        console.error(
            "Preventivo IA:",
            error
        );


        alert(

            "Assistente Igea:\n\n"

            +

            (
                error?.message

                ||

                "Non sono riuscito a preparare il preventivo."
            )

        );


        throw error;

    }

};
    
})();
