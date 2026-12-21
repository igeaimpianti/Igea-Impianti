"use strict";


/* =====================================================
   SUPABASE
===================================================== */

const SUPABASE_URL =
    "https://wcvocgdsgzovaaxrvyau.supabase.co";

const SUPABASE_KEY =
    "sb_publishable_UmT3uKWb57H_3ni9wpG5EA_32hgtLX-";

const supabaseClient =
    window.supabase.createClient(
        SUPABASE_URL,
        SUPABASE_KEY
    );

/* =====================================================
   NOTIFICHE APPUNTAMENTI
===================================================== */

const VAPID_PUBLIC_KEY =
    "BJ3EfNk_tC6_kJ3o7Mdz1sp2qyxKvcl0lNoVzCN0AGU4cAHAK3BmBxDl92xqvVzTmPig0IAD3CsF7Wd57WucdEM";

let notificationRegistration = null;

function urlBase64ToUint8Array(value){
    const padding = "=".repeat((4 - value.length % 4) % 4);
    const base64 = (value + padding).replace(/-/g,"+").replace(/_/g,"/");
    const raw = atob(base64);
    return Uint8Array.from([...raw].map(character=>character.charCodeAt(0)));
}

async function registerNotificationDevice(){
    if(!("serviceWorker" in navigator) || !("PushManager" in window) ||
       Notification.permission !== "granted" || !currentUser) return false;

    notificationRegistration =
        await navigator.serviceWorker.register("./sw.js?v=ii-20261220-19");
    await navigator.serviceWorker.ready;

    let subscription =
        await notificationRegistration.pushManager.getSubscription();

    if(!subscription){
        subscription = await notificationRegistration.pushManager.subscribe({
            userVisibleOnly:true,
            applicationServerKey:urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
        });
    }

    const json = subscription.toJSON();
    const {error} = await supabaseClient.from("push_subscriptions").upsert({
        user_id:currentUser.id,
        endpoint:subscription.endpoint,
        p256dh:json.keys?.p256dh,
        auth:json.keys?.auth,
        updated_at:new Date().toISOString()
    },{onConflict:"endpoint"});

    if(error){
        console.error("Registrazione notifiche:",error);
        return false;
    }

    localStorage.setItem("igeaNotificationsConfigured","1");
    return true;
}

async function requestAppointmentNotifications(){
    try{
        const permission = await Notification.requestPermission();
        if(permission !== "granted"){
            closeModal();
            toast("Notifiche non autorizzate");
            return;
        }

        const saved = await registerNotificationDevice();
        closeModal();
        toast(saved
            ? "Notifiche appuntamenti attivate"
            : "Impossibile attivare le notifiche");
    }catch(error){
        console.error(error);
        closeModal();
        toast("Impossibile attivare le notifiche");
    }
}

function offerAppointmentNotifications(){
    if(!("Notification" in window) || !("serviceWorker" in navigator) ||
       !("PushManager" in window)) return;

    if(Notification.permission === "granted"){
        registerNotificationDevice();
        return;
    }

    if(Notification.permission === "denied") return;

    $("modalContent").innerHTML = `
        <h2><svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 17h16l-2-4V9a6 6 0 1 0-12 0v4zM10 20q2 3 4 0"/></svg> Notifiche appuntamenti</h2>
        <p>Ricevi automaticamente un avviso un giorno prima e un'ora prima di ogni appuntamento.</p>
        <button class="primary" onclick="requestAppointmentNotifications()">Consenti notifiche</button>
        <button onclick="closeModal()">Non ora</button>
    `;
    $("modal").classList.remove("hidden");
    $("modal").classList.add("modal-center");
}

async function notifyAppointmentDeleted(appointment,client){
    if(Notification.permission !== "granted") return;

    try{
        const registration =
            notificationRegistration || await navigator.serviceWorker.ready;
        const appointmentTime = appointment.time
            ? ` alle ${appointment.time.slice(0,5)}`
            : "";

        await registration.showNotification(
            "Igea Impianti – Appuntamento eliminato",
            {
                body:`${client?.name || "Cliente"} – ${formatDate(appointment.date)}${appointmentTime}`,
                icon:"./icon.png?v=15",
                badge:"./icon.png?v=15",
                tag:`appointment-deleted-${appointment.id}`,
                data:{url:"./"}
            }
        );
    }catch(error){
        console.error("Notifica eliminazione:",error);
    }
}


/* =====================================================
   DATI
===================================================== */

let currentUser = null;

let clients = [];
let appointments = [];
let payments = [];
let expenses = [];

let movementType = "income";

let completionPaymentType = "single";

// Protezione contro doppi/tripli tap durante il completamento
let completionSaving = false;


/* =====================================================
   UTILITY
===================================================== */

function $(id){
    return document.getElementById(id);
}


function money(value){

    return Number(value || 0).toLocaleString(
        "it-IT",
        {
            style:"currency",
            currency:"EUR"
        }
    );

}


function escapeHTML(value){

    return String(value ?? "")
        .replace(/&/g,"&amp;")
        .replace(/</g,"&lt;")
        .replace(/>/g,"&gt;")
        .replace(/"/g,"&quot;")
        .replace(/'/g,"&#039;");

}


function today(){

    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth()+1).padStart(2,"0");
    const day = String(now.getDate()).padStart(2,"0");

    return `${year}-${month}-${day}`;

}


function formatDate(date){

    if(!date) return "";

    return new Date(date+"T00:00:00")
        .toLocaleDateString("it-IT");

}


function toast(message){

    $("toast").textContent = message;

    $("toast").classList.remove("hidden");

    setTimeout(()=>{
        $("toast").classList.add("hidden");
    },2300);

}


function setCloudStatus(message,success=true){

    $("cloudStatus").textContent = message;

    $("cloudStatus").style.color =
        success ? "#16834b" : "#c62845";

}


/* =====================================================
   STATO PAGAMENTO
===================================================== */

function getPaymentStatus(payment){

    if(!payment) return "da_pagare";

    if(payment.status === "pagato")
        return "pagato";

    if(payment.status === "scaduto")
        return "scaduto";

    if(
        payment.status === "da_pagare" &&
        payment.due_date &&
        payment.due_date < today()
    ){

        return "scaduto";

    }

    return "da_pagare";

}


function paymentStatusLabel(payment){

    const status =
        getPaymentStatus(payment);

    if(status === "pagato")
        return "Pagato";

    if(status === "scaduto")
        return "Scaduto";

    return "Da pagare";

}


function paymentStatusClass(payment){

    const status =
        getPaymentStatus(payment);

    if(status === "pagato")
        return "green";

    if(status === "scaduto")
        return "red";

    return "orange";

}


/* =====================================================
   AUTENTICAZIONE
===================================================== */

async function init(){

    const {
        data:{
            session
        }
    } =
    await supabaseClient.auth.getSession();


    if(!session){

        $("loginScreen")
            .classList
            .remove("hidden");

        return;

    }


    currentUser =
        session.user;
    await igeaDevice.lock(currentUser.id);

    $("loginScreen").classList.add("hidden");
    document.body.dataset.auth = "ready";
    await loadDatabase();

}


async function login(){

    const email =
        $("loginEmail")
        .value
        .trim();

    const password =
        $("loginPassword")
        .value;


    $("loginMessage")
        .textContent =
        "Accesso in corso...";


    const {
        data,
        error
    } =
    await supabaseClient.auth
        .signInWithPassword({
            email,
            password
        });


    if(error){

        $("loginMessage")
            .textContent =
            error.message;

        return;

    }


    currentUser =
        data.user;


    $("loginScreen")
        .classList
        .add("hidden");


    document.body.dataset.auth = "ready";
    await loadDatabase();

}


async function logout(){

    await supabaseClient.auth.signOut();

    location.reload();

}


supabaseClient.auth
.onAuthStateChange(
    (event,session)=>{

        if(event === "SIGNED_OUT"){

            currentUser = null;
            document.body.dataset.auth="pending";
            window.workCopy?.draw();
            if(window.workCopy)window.setTimeout(()=>location.reload(),0);

            $("loginScreen")
                .classList
                .remove("hidden");

        }

    }
);


/* =====================================================
   DATABASE
===================================================== */

// Recupera tutte le pagine in ordine stabile prima di sostituire i totali.
async function readArchive(table,column,ascending){
    const data=[],size=500;
    try{
        for(let offset=0;;offset+=size){
            const page=await supabaseClient.from(table).select("*")
                .order(column,{ascending}).order("id",{ascending:true})
                .range(offset,offset+size-1);
            if(page.error)throw page.error;
            data.push(...page.data);
            if(page.data.length<size)return {data};
        }
    }catch(error){return {error};}
}
async function loadDatabase(){

    setCloudStatus(
        "☁️ Caricamento dati..."
    );


    const [
        clientsResult,
        appointmentsResult,
        paymentsResult,
        expensesResult
    ] =
    await Promise.all([

        readArchive("clients","name",true),
        readArchive("appointments","date",true),
        readArchive("payments","due_date",true),
        readArchive("expenses","date",false)
    ]);


    const results = [
        clientsResult,
        appointmentsResult,
        paymentsResult,
        expensesResult
    ];


    const failed =
        results.find(
            result => result.error
        );


    if(failed){

        console.error(
            failed.error
        );

        setCloudStatus(
            "Errore: "+
            failed.error.message,
            false
        );

        toast(
            "Errore caricamento database"
        );

        return;

    }


    clients =
        clientsResult.data || [];

    appointments =
        appointmentsResult.data || [];

    payments =
        paymentsResult.data || [];

    expenses =
        expensesResult.data || [];


    setCloudStatus(
        "☁️ Database connesso"
    );


    setDefaultDates();

    await loadIgeaV15Data();

    renderAll();
    window.dispatchEvent(new Event("igea:loaded"));
    openAppointmentFromNotification();

    window.setTimeout(
        offerAppointmentNotifications,
        500
    );

}


/* =====================================================
   NAVIGAZIONE
===================================================== */

function showPage(page){

    const pages = [
        "dashboard",
        "clients",
        "appointments",
        "payments",
        "gallery",
        "expenses",
        "settings"
    ];


    pages.forEach(
        name=>{

            $(name)
                .classList
                .toggle(
                    "hidden",
                    name !== page
                );

        }
    );


    const navs = [
        "Dashboard",
        "Clients",
        "Appointments",
        "Payments",
        "Gallery",
        "Expenses"
    ];


    navs.forEach(
        name=>{

            const button =
                $("nav"+name);

            if(!button) return;

            button.classList.toggle(
                "active",
                name.toLowerCase() === page
            );

        }
    );


    const titles = {

        dashboard:"Dashboard",
        clients:"Clienti",
        appointments:"Appuntamenti",
        payments:"Pagamenti",
        gallery:"Galleria",
        expenses:"Movimenti",
        settings:"Impostazioni"

    };


    $("pageTitle").textContent =
        titles[page];


    if(page === "dashboard")
        renderDashboard();

    if(page === "clients")
        renderClients();

    if(page === "appointments")
        renderAppointments();

    if(page === "payments")
        renderPayments();

    if(page === "settings") renderWorkTasks();

    if(page === "expenses"){
        refreshExpenseClients();
        refreshExpenseJobs();
        renderExpenses();
    }

}


/* =====================================================
   CLIENTI
===================================================== */

async function createClient(){

    const name =
        $("clientName")
        .value
        .trim();


    if(!name){

        alert(
            "Inserisci il nome del cliente."
        );

        return;

    }


    const alreadyExists =
        clients.some(
            client =>
                client.name
                .trim()
                .toLowerCase()
                ===
                name.toLowerCase()
        );


    if(alreadyExists){

        alert(
            "Questo cliente esiste già."
        );

        return;

    }


    const payload = {

        name:name,

        phone:
            $("clientPhone")
            .value
            .trim(),

        email:
            $("clientEmail")
            .value
            .trim(),

        address:
            $("clientAddress")
            .value
            .trim(),

        city:
            $("clientCity")
            .value
            .trim(),

        notes:
            $("clientNotes")
            .value
            .trim()

    };


    const {
        data,
        error
    } =
    await supabaseClient
        .from("clients")
        .insert(payload)
        .select()
        .single();


    if(error){

        alert(
            "Errore salvataggio cliente:\n"+
            error.message
        );

        return;

    }


    window.workCopy?.done("clients");
    clients.push(data);


    clients.sort(
        (a,b)=>
            a.name.localeCompare(
                b.name,
                "it"
            )
    );


    [
        "clientName",
        "clientPhone",
        "clientEmail",
        "clientAddress",
        "clientCity",
        "clientNotes"
    ]
    .forEach(
        id=>$(id).value=""
    );


    renderClients();

    toast(
        "Cliente salvato nel database"
    );

}


function renderClients(){

    const query =
        (
            $("clientSearch")
            ?.value || ""
        )
        .toLowerCase();


    const list =
        clients.filter(
            client =>
                [
                    client.name,
                    client.phone,
                    client.email,
                    client.city
                ]
                .join(" ")
                .toLowerCase()
                .includes(query)
        );


    if(!list.length){

        $("clientsList").innerHTML =
            '<div class="empty">Nessun cliente trovato.</div>';

        return;

    }


    $("clientsList").innerHTML =
        list.map(
            client=>{

                const count =
                    appointments.filter(
                        appointment =>
                            String(
                                appointment.client_id
                            ) ===
                            String(client.id)
                    ).length;


                return `

                <div class="item" data-tap="client" data-ref="${escapeHTML(client.id)}">

                    <div class="between">

                        <div>

                            <div class="item-title">
                                ${escapeHTML(client.name)}
                            </div>

                            <div class="sub">
                                ${escapeHTML(client.phone || "")}
                                ${
                                    client.email
                                    ?
                                    " · "+
                                    escapeHTML(client.email)
                                    :
                                    ""
                                }
                                ${
                                    client.city
                                    ?
                                    " · "+
                                    escapeHTML(client.city)
                                    :
                                    ""
                                }
                            </div>

                        </div>

                        <button
                            class="danger"
                            onclick="deleteClient('${client.id}')">
                            Elimina
                        </button>

                    </div>

                    <div class="badge blue">
                        ${count} appuntamenti
                    </div>

                    <div class="actions">

                        <button
                            class="secondary"
                            onclick="editClient('${client.id}')">
                            Modifica
                        </button>

                        <button
                            class="blue"
                            onclick="clientHistory('${client.id}')">
                            Storico
                        </button>

                        <button
                            class="primary"
                            onclick="openClientMaps('${client.id}')">
                            <svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22S4 14 4 9a8 8 0 0 1 16 0c0 5-8 13-8 13M15 9a3 3 0 1 1-6 0 3 3 0 1 1 6 0"/></svg> Vai
                        </button>

                    </div>

                </div>

                `;

            }
        )
        .join("");

}


function findClient(id){

    return clients.find(
        client =>
            String(client.id) ===
            String(id)
    );

}


function clientName(id){

    const client =
        findClient(id);

    return client
        ? client.name
        : "Cliente";

}


async function editClient(id){

    const client =
        findClient(id);

    if(!client) return;


    $("modalContent").innerHTML = `

        <h2>Modifica cliente</h2>

        <input
            id="editClientName"
            value="${escapeHTML(client.name)}"
            placeholder="Nome e cognome">

        <input
            id="editClientPhone"
            value="${escapeHTML(client.phone || "")}"
            placeholder="Telefono">

        <input
            id="editClientEmail"
            value="${escapeHTML(client.email || "")}"
            placeholder="Email">

        <input
            id="editClientAddress"
            value="${escapeHTML(client.address || "")}"
            placeholder="Indirizzo">

        <input
            id="editClientCity"
            value="${escapeHTML(client.city || "")}"
            placeholder="Città">

        <textarea
            id="editClientNotes"
            placeholder="Note">${escapeHTML(client.notes || "")}</textarea>

        <div class="actions">

            <button
                class="secondary"
                onclick="closeModal()">
                Annulla
            </button>

            <button
                class="primary"
                onclick="updateClient('${client.id}')">
                Salva
            </button>

        </div>

    `;


    $("modal")
        .classList
        .remove("hidden");

}


async function updateClient(id){

    const name =
        $("editClientName")
        .value
        .trim();


    if(!name){

        alert(
            "Il nome è obbligatorio."
        );

        return;

    }


    const payload = {

        name,

        phone:
            $("editClientPhone")
            .value
            .trim(),

        email:
            $("editClientEmail")
            .value
            .trim(),

        address:
            $("editClientAddress")
            .value
            .trim(),

        city:
            $("editClientCity")
            .value
            .trim(),

        notes:
            $("editClientNotes")
            .value
            .trim()

    };


    const {
        data,
        error
    } =
    await supabaseClient
        .from("clients")
        .update(payload)
        .eq("id",id)
        .select()
        .single();


    if(error){

        alert(error.message);

        return;

    }


    custodia.remember("client",id,findClient(id),data);
    clients =
        clients.map(
            client =>
                String(client.id) === String(id)
                ?
                data
                :
                client
        );


    closeModal();

    renderAll();

    toast(
        "Cliente aggiornato"
    );

}


async function deleteClient(id){

    const linkedAppointments =
        appointments.some(
            appointment =>
                String(
                    appointment.client_id
                ) === String(id)
        );


    const linkedPayments =
        payments.some(
            payment =>
                String(
                    payment.client_id
                ) === String(id)
        );


    if(
        linkedAppointments ||
        linkedPayments
    ){

        alert(
            "Questo cliente ha appuntamenti o pagamenti collegati. "+
            "Non può essere eliminato prima di rimuovere i dati collegati."
        );

        return;

    }


    if(
        !confirm(
            "Spostare questo cliente nel Cestino per 30 giorni?"
        )
    ) return;


    const {
        error
    } =
    await igeaTrash("clients",id);


    if(error){

        alert(error.message);

        return;

    }


    clients =
        clients.filter(
            client =>
                String(client.id) !==
                String(id)
        );


    renderAll();

    toast(
        "Cliente eliminato"
    );

}


function clientHistory(id){

    const client =
        findClient(id);

    if(!client) return;


    const clientAppointments =
        appointments
        .filter(
            appointment =>
                String(
                    appointment.client_id
                ) === String(id)
        )
        .sort(
            (a,b)=>
                String(b.date)
                .localeCompare(
                    String(a.date)
                )
        );


    const clientPayments =
        payments.filter(
            payment =>
                String(
                    payment.client_id
                ) === String(id)
        );


    $("modalContent").innerHTML = `

        <h2><svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21v-2a8 6 0 0 1 16 0v2"/></svg> ${escapeHTML(client.name)}</h2>

        <div class="sub">
            ${escapeHTML(client.phone || "")}
            ${
                client.email
                ?
                " · "+escapeHTML(client.email)
                :
                ""
            }
        </div>

        ${
            client.address
            ?
            `
            <div class="sub" style="margin-top:8px">
                <svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22S4 14 4 9a8 8 0 0 1 16 0c0 5-8 13-8 13M15 9a3 3 0 1 1-6 0 3 3 0 1 1 6 0"/></svg> ${escapeHTML(client.address)}${client.city ? " · "+escapeHTML(client.city) : ""}
            </div>

            <button
                class="blue"
                style="width:100%;margin-top:10px"
                onclick="openClientMaps('${client.id}')">
                <svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22S4 14 4 9a8 8 0 0 1 16 0c0 5-8 13-8 13M15 9a3 3 0 1 1-6 0 3 3 0 1 1 6 0"/></svg> Apri in Mappe
            </button>
            `
            :
            ""
        }

        <div class="divider"></div>

        <h3><svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18v16H3zM7 3v5m10-5v5M3 10h18m-13 5h3"/></svg> Appuntamenti</h3>

        ${
            clientAppointments.length
            ?
            clientAppointments.map(
                appointment=>`

                <div class="item" data-tap="job" data-ref="${escapeHTML(appointment.id)}">

                    <b>
                        ${formatDate(appointment.date)}
                        ${
                            appointment.time
                            ?
                            " · "+
                            escapeHTML(
                                appointment.time.slice(0,5)
                            )
                            :
                            ""
                        }
                    </b>

                    <div class="sub">
                        ${
                            appointment.status === "completato"
                            ?
                            "Completato"
                            :
                            "Programmato"
                        }
                    </div>

                </div>

                `
            ).join("")
            :
            '<div class="empty">Nessun appuntamento.</div>'
        }


        <h3><svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18v14H3zM3 10h18M7 15h4"/></svg> Pagamenti</h3>

        ${
            clientPayments.length
            ?
            clientPayments.map(
                payment=>`

                <div class="item">

                    <div class="between">

                        <b>
                            ${money(payment.amount)}
                        </b>

                        <span class="badge ${paymentStatusClass(payment)}">
                            ${paymentStatusLabel(payment)}
                        </span>

                    </div>

                    <div class="sub">
                        Scadenza:
                        ${formatDate(payment.due_date)}
                        ${
                            payment.payment_date
                            ?
                            " · Pagato il: "+
                            formatDate(payment.payment_date)
                            :
                            ""
                        }
                    </div>

                </div>

                `
            ).join("")
            :
            '<div class="empty">Nessun pagamento.</div>'
        }


        <button
            class="secondary"
            style="width:100%"
            onclick="closeModal()">
            Chiudi
        </button>

    `;


    $("modal")
        .classList
        .remove("hidden");

}


function openClientMaps(id){

    const client = findClient(id);

    if(!client || !client.address){
        toast("Indirizzo cliente non disponibile");
        return;
    }

    const address = [
        client.address,
        client.city
    ]
    .filter(Boolean)
    .join(", ");

    window.location.href =
        "https://maps.apple.com/?q=" +
        encodeURIComponent(address);

}


/* =====================================================
   SELETTORE CLIENTE
===================================================== */

function openClientPicker(){

    const query =
        (
            $("appointmentClient")
            .value || ""
        )
        .trim()
        .toLowerCase();


    const filtered =
        clients
        .filter(
            client =>
                client.name
                .toLowerCase()
                .includes(query)
        )
        .slice(0,40);


    if(!filtered.length){

        $("clientResults").innerHTML =
            `
            <div class="client-result">
                Nessun cliente trovato.
            </div>
            `;

    }else{

        $("clientResults").innerHTML =
            filtered.map(
                client=>`

                <div
                    class="client-result"
                    onclick="selectAppointmentClient('${client.id}')">

                    <b>
                        ${escapeHTML(client.name)}
                    </b>

                    <div class="sub">
                        ${escapeHTML(client.phone || "")}
                        ${
                            client.city
                            ?
                            " · "+
                            escapeHTML(client.city)
                            :
                            ""
                        }
                    </div>

                </div>

                `
            ).join("");

    }


    $("clientResults")
        .classList
        .remove("hidden");

}


function selectAppointmentClient(id){

    const client =
        findClient(id);

    if(!client) return;


    $("appointmentClient")
        .value =
        client.name;


    $("appointmentClientId")
        .value =
        client.id;


    window.workCopy?.save("appointments");
    $("clientResults")
        .classList
        .add("hidden");

}


document.addEventListener(
    "click",
    event=>{

        if(
            !event.target
            .closest(".client-picker")
        ){

            $("clientResults")
                ?.classList
                .add("hidden");

        }

    }
);


/* =====================================================
   APPUNTAMENTI
===================================================== */

async function saveAppointment(){

    let clientId =
        $("appointmentClientId")
        .value;


    const typedName =
        $("appointmentClient")
        .value
        .trim();


    let client =
        findClient(clientId);


    if(!client && typedName){

        client =
            clients.find(
                c =>
                    c.name
                    .trim()
                    .toLowerCase()
                    ===
                    typedName
                    .toLowerCase()
            );

    }


    if(!client){

        alert(
            "Seleziona un cliente dalla lista."
        );

        return;

    }


    const date =
        $("appointmentDate")
        .value;


    if(!date){

        alert(
            "Inserisci la data."
        );

        return;

    }

    if(clientId && client.name.trim()!==typedName){alert("Seleziona di nuovo il cliente dalla lista.");return;}
    const value=Number($("jobValue").value),advance=Number($("jobAdvance").value);
    if(!$("jobValue").checkValidity()||!$("jobAdvance").checkValidity()||advance>value){
        alert("Controlla importo e acconto ricevuto. L’acconto non può superare il totale.");return;
    }
    const opPlan=officina.review(date,$("appointmentTime").value);if(!opPlan)return;
    if(advance&&!confirm("Registrare anche "+money(advance)+" come acconto già incassato oggi?"))return;
const payload = {

    client_id: client.id,

    date: date,

    time:
        $("appointmentTime")?.value || null,

    title:
        "Intervento",

    description:
        null,

    status:
        "programmato",

    amount:value,

    notes:
        $("appointmentNotes")?.value?.trim() || null

};




    if(!navigator.onLine){alert("Sei offline. Riprendi la bozza quando torna la connessione.");return;}
    const taskId=pendingWorkTaskId||null;
    const jobId=window.workCopy?.appointmentRequestId();
    if(!jobId){alert("Non riesco a conservare la richiesta su questo dispositivo. Nessun appuntamento è stato inviato.");return;}
    const {data,error}=await supabaseClient.rpc("igea_new_job",{
        p_id:jobId,p_job:payload,p_advance:advance,p_day:today(),p_task:taskId
    });
    if(error||!data?.appointment){
        const check=await supabaseClient.from("appointments").select("id").eq("id",jobId).maybeSingle();
        if(check.data){
            officina.storePlan(jobId,opPlan);
            window.workCopy?.done("appointments");
            resetAppointmentForm();
            await loadDatabase();
            showPage("dashboard");
            toast("Appuntamento già registrato. Nessun duplicato creato.");
        }else alert("Salvataggio non confermato. La bozza resta disponibile: riprova dopo aver controllato la connessione.");
        return;
    }
    window.workCopy?.done("appointments");
    officina.storePlan(data.appointment.id,opPlan);
    appointments.push(data.appointment);
    if(data.advance)expenses.unshift(data.advance);
    if(taskId)workTasks=workTasks.filter(t=>String(t.id)!==String(taskId));

    resetAppointmentForm();

    renderAll();

    showPage("dashboard");

    toast(
        "Appuntamento programmato"
    );

}


/* =====================================================
   RENDER APPUNTAMENTI
===================================================== */

function renderAppointments(){

    const query =
        (
            $("appointmentSearch")
            ?.value || ""
        )
        .toLowerCase();


    const programmed =
        appointments
        .filter(
            appointment =>
                appointment.status === "programmato"
                &&
                (
                    clientName(
                        appointment.client_id
                    )
                    +" "+
                    (appointment.notes || "")
                )
                .toLowerCase()
                .includes(query)
        )
        .sort(
            (a,b)=>
                (
                    a.date+
                    (a.time || "")
                )
                .localeCompare(
                    b.date+
                    (b.time || "")
                )
        );


    if(!programmed.length){

        $("appointmentsList").innerHTML =
            '<div class="empty">Nessun appuntamento programmato.</div>';

    }else{

        $("appointmentsList").innerHTML =
            programmed.map(
                appointment=>appointmentCard(
                    appointment,
                    true
                )
            ).join("");

    }


    const history =
        appointments
        .filter(
            appointment =>
                appointment.status === "completato"
        )
        .sort(
            (a,b)=>
                (
                    b.date+
                    (b.time || "")
                )
                .localeCompare(
                    a.date+
                    (a.time || "")
                )
        );


    if(!history.length){

        $("appointmentHistory").innerHTML =
            '<div class="empty">Nessun appuntamento completato.</div>';

    }else{

        $("appointmentHistory").innerHTML =
            history.map(
                appointment=>
                    appointmentCard(
                        appointment,
                        false
                    )
            ).join("");

    }

}


function appointmentCard(
    appointment,
    programmed
){
    const finances=programmed?null:getJobFinancials(appointment);
    const margin=programmed?0:finances.total-finances.expenses;

    const client =
        findClient(
            appointment.client_id
        );

    return `

    <div class="item" ${!programmed ? `onclick="openCompletedAppointmentDetail('${appointment.id}')" style="cursor:pointer"` : ""}>

        <div class="between">
            <div>
                <div class="item-title">${escapeHTML(client?.name || "Cliente")}</div>
                <div class="sub">
                    ${formatDate(appointment.date)}
                    ${appointment.time ? " · "+escapeHTML(appointment.time.slice(0,5)) : ""}
                </div>
            </div>

            <span class="badge ${programmed ? "orange" : "green"}">
                ${programmed ? "Programmato" : "Completato"}
            </span>
        </div>

        ${appointment.notes ? `<div class="sub" style="margin-top:8px">${escapeHTML(appointment.notes)}</div>` : ""}
        ${programmed ? jobMovementPreview(appointment.id) : ""}

        ${programmed ? `
            <div class="actions appointment-actions" style="flex-wrap:wrap">
                <button class="secondary" data-studio="site" data-target="${escapeHTML(appointment.id)}">Cantiere</button><button class="success" onclick="completeAppointment('${appointment.id}')">✓ Completa</button>
                <button class="secondary" onclick="editProgrammedAppointment('${appointment.id}')">Modifica</button>
                <button class="blue" onclick="openJobDocuments('${appointment.id}')"><svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h8l5 5v13H6zM14 3v6h5M9 13h7M9 17h5"/></svg> Documenti</button>
                <button class="secondary" onclick="openAppointmentExpense('${appointment.id}')"><svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18v14H3zM3 10h18M7 15h4"/></svg> Entrata / Uscita</button>
                <button class="danger" onclick="deleteProgrammedAppointment('${appointment.id}')"><svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M9 6V3h6v3m-9 0 1 15h10l1-15m-8 4v7m4-7v7"/></svg> Elimina</button>
            </div>
        ` : `
            <div style="margin-top:9px">
                <div class="between" style="align-items:center">
                    <div>
                        <div class="sub">Margine sulle spese registrate</div>
                        <div style="font-size:19px;font-weight:850;color:${margin < 0 ? "#d9364f" : "#16834b"}">
                            ${money(margin)}
                        </div>
                    </div>
                    <span style="font-size:24px;color:#aaa">›</span>
                </div>
            </div>
        `}

    </div>

    `;

}



/* =====================================================
   DETTAGLIO APPUNTAMENTO COMPLETATO - V29
===================================================== */

function openCompletedAppointmentDetail(id){

    const appointment = appointments.find(
        item => String(item.id) === String(id)
    );

    if(!appointment || appointment.status !== "completato"){
        toast("Appuntamento non trovato");
        return;
    }

    const client = findClient(appointment.client_id);

    const linkedExpenses = expenses.filter(
        item => String(item.appointment_id) === String(id)
            && (item.type || "expense") === "expense"
    );

    const expensesTotal = linkedExpenses.length
        ? linkedExpenses.reduce((sum,item)=>sum + Number(item.amount || 0),0)
        : Number(appointment.expense || 0);

    const gross = Number(appointment.amount || 0);
    const net = Math.round((gross - expensesTotal) * 100) / 100;

    const docs = (typeof jobDocuments !== "undefined" ? jobDocuments : [])
        .filter(doc => String(doc.appointment_id) === String(id));

    $("modalContent").innerHTML = `
        <div class="between" style="align-items:flex-start">
            <div>
                <h2 style="margin-bottom:4px"><svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h8l5 5v13H6zM14 3v6h5M9 13h7M9 17h5"/></svg> Dettaglio appuntamento</h2>
                <div class="item-title">${escapeHTML(client?.name || "Cliente")}</div>
                <div class="sub">
                    ${formatDate(appointment.date)}
                    ${appointment.time ? " · "+escapeHTML(appointment.time.slice(0,5)) : ""}
                </div>
            </div>
            <span class="badge green">Completato</span>
        </div>

        ${appointment.notes ? `
            <div class="item" style="margin-top:14px">
                <b><svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h8l5 5v13H6zM14 3v6h5M9 13h7M9 17h5"/></svg> Lavoro eseguito</b>
                <div class="sub" style="margin-top:6px">${escapeHTML(appointment.notes)}</div>
            </div>
        ` : ""}

        <h3 style="margin-top:18px"><svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18v14H3zM3 10h18M7 15h4"/></svg> Riepilogo economico</h3>
        <div class="rate-summary">
            <div>
                <span>Importo lavoro</span>
                <b class="green">${money(gross)}</b>
            </div>
            <div>
                <span>Spese</span>
                <b class="red">${money(expensesTotal)}</b>
            </div>
            <div style="border-top:1px solid #ddd;margin-top:5px;padding-top:9px">
                <span><b>Margine</b></span>
                <b style="font-size:19px;color:${net < 0 ? "#d9364f" : "#16834b"}">${money(net)}</b>
            </div>
        </div>

        <h3 style="margin-top:18px"><svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18v14H3zM3 10h18M7 15h4"/></svg> Spese del lavoro</h3>
        ${
            linkedExpenses.length
            ? linkedExpenses.map(item=>`
                <div class="item">
                    <div class="between">
                        <div>
                            <b>${escapeHTML(item.description || item.notes || "Spesa")}</b>
                            <div class="sub">
                                ${item.date ? formatDate(item.date) : ""}
                                ${item.category ? " · "+escapeHTML(item.category) : ""}
                            </div>
                        </div>
                        <b class="red">${money(item.amount)}</b>
                    </div>
                </div>
            `).join("")
            : Number(appointment.expense || 0) > 0
                ? `<div class="item"><div class="between"><b>Spesa registrata al completamento</b><b class="red">${money(appointment.expense)}</b></div></div>`
                : '<div class="empty">Nessuna spesa collegata.</div>'
        }

        <h3 style="margin-top:18px"><svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h8l5 5v13H6zM14 3v6h5M9 13h7M9 17h5"/></svg> Documenti allegati</h3>
        <button class="secondary" style="width:100%;margin-bottom:10px" onclick="galleryOpenJobAlbum('${appointment.id}')"><svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h5l2-3h4l2 3h5v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0"/></svg> Apri album fotografico del lavoro</button>
        <button class="blue" style="width:100%;margin-bottom:10px" onclick="startDocumentScanAndUpload('${appointment.id}')">
            <svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h5l2-3h4l2 3h5v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0"/></svg> Scansiona e aggiungi documento
        </button>

        ${
            docs.length
            ? docs.map(doc=>`
                <div class="item">
                    <b>${escapeHTML(doc.name || "Documento")}</b>
                    <div class="actions">
                        <button class="blue" onclick="openStoredDocument('${doc.id}')">Apri</button>
                        <button class="secondary" onclick="shareStoredDocument('${doc.id}')">Condividi</button>
                        <button class="danger" onclick="deleteStoredDocumentFromCompletedDetail('${doc.id}','${appointment.id}')">Elimina</button>
                    </div>
                </div>
            `).join("")
            : '<div class="empty">Nessun documento allegato.</div>'
        }

        <div class="divider"></div>

        <button class="danger" style="width:100%" onclick="deleteCompletedAppointmentFromDetail('${appointment.id}')">
            <svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M9 6V3h6v3m-9 0 1 15h10l1-15m-8 4v7m4-7v7"/></svg> Elimina appuntamento
        </button>

        <button class="secondary" style="width:100%;margin-top:8px" onclick="closeModal()">
            Chiudi
        </button>
    `;

    $("modal").classList.add("modal-center");
    $("modal").classList.remove("hidden");
}

async function deleteStoredDocumentFromCompletedDetail(documentId,appointmentId){
    const doc = jobDocuments.find(item=>String(item.id)===String(documentId));
    if(!doc || !confirm("Eliminare questo documento?")) return;

    const del=await igeaTrash("job_documents",documentId);

    if(del.error){
        alert(del.error.message);
        return;
    }

    jobDocuments = jobDocuments.filter(
        item=>String(item.id)!==String(documentId)
    );

    openCompletedAppointmentDetail(appointmentId);
    toast("Documento eliminato");
}

async function deleteCompletedAppointmentFromDetail(id){
    await deleteCompletedAppointment(id);

    const stillExists = appointments.some(
        item => String(item.id) === String(id)
    );

    if(!stillExists){
        closeModal();
    }
}


/* =====================================================
   DASHBOARD APPUNTAMENTI
===================================================== */

function renderDashboardAppointments(){

    const upcoming = appointments
        .filter(appointment => appointment.status === "programmato")
        .sort((a,b)=>(a.date+(a.time || "")).localeCompare(b.date+(b.time || "")))
        .slice(0,10);

    if(!upcoming.length){
        $("dashboardAppointments").innerHTML =
            '<div class="empty">Nessun appuntamento programmato.</div>';
        return;
    }

    $("dashboardAppointments").innerHTML = upcoming.map(appointment=>{
        const client = findClient(appointment.client_id);
        return `
            <div class="item">
                <div class="between">
                    <div>
                        <div class="item-title">${escapeHTML(client?.name || "Cliente")}</div>
                        <div class="sub">
                            ${formatDate(appointment.date)}
                            ${appointment.time ? " · "+escapeHTML(appointment.time.slice(0,5)) : ""}
                        </div>
                        ${appointment.notes ? `<div class="sub">${escapeHTML(appointment.notes)}</div>` : ""}
                    </div>
                    <span class="badge orange">Programmato</span>
                </div>

                ${jobMovementPreview(appointment.id)}
                <div class="actions appointment-actions" style="flex-wrap:wrap">
                    <button class="secondary" data-studio="site" data-target="${escapeHTML(appointment.id)}">Cantiere</button><button class="success" onclick="completeAppointment('${appointment.id}')">✓ Completa</button>
                    <button class="secondary" onclick="editProgrammedAppointment('${appointment.id}')">Modifica</button>
                    <button class="blue" onclick="openJobDocuments('${appointment.id}')"><svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h8l5 5v13H6zM14 3v6h5M9 13h7M9 17h5"/></svg> Documenti</button>
                    <button class="secondary" onclick="openAppointmentExpense('${appointment.id}')"><svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18v14H3zM3 10h18M7 15h4"/></svg> Entrata / Uscita</button>
                    <button class="danger" onclick="deleteProgrammedAppointment('${appointment.id}')"><svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M9 6V3h6v3m-9 0 1 15h10l1-15m-8 4v7m4-7v7"/></svg> Elimina</button>
                </div>
            </div>
        `;
    }).join("");

}


function editProgrammedAppointment(id){

    const appointment = appointments.find(
        item => String(item.id) === String(id)
    );

    if(!appointment || appointment.status !== "programmato") return;

    $("modalContent").innerHTML = `
        <h2>Modifica appuntamento</h2>

        <label>Cliente</label>
        <select id="editAppointmentClient">
            ${clients.map(client=>`
                <option value="${client.id}" ${String(client.id)===String(appointment.client_id)?"selected":""}>
                    ${escapeHTML(client.name)}
                </option>
            `).join("")}
        </select>

        <label>Data</label>
        <input id="editAppointmentDate" type="date" value="${escapeHTML(appointment.date || today())}">

        <label>Ora</label>
        <input id="editAppointmentTime" type="time" value="${escapeHTML((appointment.time || "").slice(0,5))}">

        ${officina.editFields(id)}
        ${flow.amount(appointment)}
        <label>Note</label>
        <textarea id="editAppointmentNotes" placeholder="Note appuntamento">${escapeHTML(appointment.notes || "")}</textarea>

        <div class="actions">
            <button class="secondary" onclick="closeModal()">Annulla</button>
            <button class="primary" id="flowSave" onclick="saveProgrammedAppointmentEdit('${appointment.id}')">Salva modifiche</button>
        </div>
    `;

    $("modal").classList.add("modal-center");
    $("modal").classList.remove("hidden");

}


async function saveProgrammedAppointmentEdit(id){

    const appointment = appointments.find(
        item => String(item.id) === String(id)
    );

    if(!appointment || appointment.status !== "programmato") return;

    const clientId = $("editAppointmentClient").value;
    const date = $("editAppointmentDate").value;
    const time = $("editAppointmentTime").value || null;
    const notes = $("editAppointmentNotes").value.trim() || null;

    if(!clientId){ alert("Seleziona il cliente."); return; }
    if(!date){ alert("Inserisci la data."); return; }

    const opPlan=officina.review(date,time,id);if(!opPlan)return;
    const amount=flow.check(appointment);if(amount===null)return;
    const save=$("flowSave");if(!save||save.disabled)return;
    if(clientId!==String(appointment.client_id)&&!confirm("Spostare questo appuntamento su un altro cliente? I movimenti già registrati resteranno invariati."))return;
    save.disabled=true;
    let data;
    try{
        let req=supabaseClient.from("appointments").update({client_id:clientId,date,time,notes,...amount}).eq("id",id).eq("status","programmato");
        if(appointment.updated_at)req=req.eq("updated_at",appointment.updated_at);
        const result=await req.select().single();
        if(result.error||!result.data)throw Error();
        data=result.data;
    }catch{alert("Modifica non confermata. Controlla la rete e verifica se il lavoro è cambiato.");return}
    finally{save.disabled=false}
    custodia.remember("plan",id,appointment,data);
    officina.storePlan(id,opPlan);
    appointments = appointments.map(
        item => String(item.id) === String(id) ? data : item
    );

    renderAll();
    if(save.isConnected)flow.afterEdit(id);
    toast("Appuntamento aggiornato");

}


async function deleteProgrammedAppointment(id){
    if(officina.active(id))return alert("Ferma prima il cronometro nella scheda Cantiere.");

    const appointment = appointments.find(
        item => String(item.id) === String(id)
    );

    if(!appointment || appointment.status !== "programmato") return;

    if(!confirm("Spostare questo appuntamento e i dati collegati nel Cestino?")) return;

    const client = findClient(appointment.client_id);

    const {error} = await igeaTrash("appointments",id);

    if(error){
        alert("Errore eliminazione appuntamento:\n"+error.message);
        return;
    }

    appointments = appointments.filter(
        item => String(item.id) !== String(id)
    );

    await loadDatabase();
    await notifyAppointmentDeleted(appointment,client);
    toast("Appuntamento eliminato");

}


/* =====================================================
   COMPLETAMENTO APPUNTAMENTO
===================================================== */

function priorIncome(id){
    return Math.round(expenses.filter(x=>x.type==="income"&&String(x.appointment_id)===String(id)).reduce((n,x)=>n+Number(x.amount),0)*100)/100;
}
function completionRemaining(){
    const field=$("completionAmount");
    return Math.round((Number(field?.value||0)-Number(field?.dataset.prior||0))*100)/100;
}
const completionDraftFields=["completionAmount","completionExpense","paymentReceived","paymentMethod","depositAmount","installmentCount","firstDueDate"];
function completionDraftKey(id){return currentUser?.id?"igea.completion."+currentUser.id+"."+id:null;}
function forgetCompletion(id){
    try{const key=completionDraftKey(id);if(key)localStorage.removeItem(key);}catch{}
}
function bindCompletionDraft(id){
    const key=completionDraftKey(id),field=$("completionAmount");
    if(!key||!field)return;
    const modal=$("modalContent");
    const note=document.createElement("small");
    note.className="sub";
    field.after(note);
    try{
        const draft=JSON.parse(localStorage.getItem(key)||"null");
        if(draft && Date.now()-draft.at<=30*86400000){
            if(String(draft.prior)!==field.dataset.prior||draft.version!==appointments.find(x=>x.id===id)?.updated_at){
                note.textContent="Il lavoro è cambiato: ricontrolla importi e movimenti prima di chiuderlo.";
            }else{
                for(const f of completionDraftFields)if($(f)&&typeof draft.values?.[f]==="string")$(f).value=f==="completionAmount"&&!draft.fullTotal?String(Math.round((Number(draft.values[f])+Number(draft.prior||0))*100)/100):draft.values[f];
                selectCompletionPaymentType(draft.type==="installments"?"installments":"single");
                for(let i=0;i<60;i++)if($("installmentAmount"+i)&&typeof draft.rates?.[i]==="string")$("installmentAmount"+i).value=draft.rates[i];
                updateInstallmentTotals();updateCompletionNet();
                note.textContent="Bozza ripristinata. Foto e documenti non ancora caricati vanno selezionati di nuovo.";
            }
        }
    }catch{}
    const save=()=>{
        if($("completionAmount")!==field)return;
        try{
            const values=Object.fromEntries(completionDraftFields.filter(f=>$(f)).map(f=>[f,$(f).value]));
            const rates=Array.from({length:60},(_,i)=>$("installmentAmount"+i)?.value??null);
            const version=appointments.find(x=>x.id===id)?.updated_at;
            localStorage.setItem(key,JSON.stringify({at:Date.now(),version,prior:field.dataset.prior,values,rates,type:completionPaymentType,fullTotal:true}));
            note.textContent="Bozza salvata sul dispositivo. Verrà registrata solo dopo la conferma online.";
        }catch{note.textContent="Copia locale non riuscita. Non chiudere prima di salvare.";}
    };
    modal.oninput=e=>{if(completionDraftFields.includes(e.target.id)||/^installmentAmount\d+$/.test(e.target.id))save();};
    modal.onchange=modal.oninput;
    ["singlePaymentBtn","installmentPaymentBtn"].forEach(name=>$(name)?.addEventListener("click",save));
}
function completeAppointment(id){
    if(officina.active(id))return alert("Ferma prima il cronometro nella scheda Cantiere.");

    const appointment =
        appointments.find(
            a => a.id === id
        );


    if(!appointment) return;


    // Spese già registrate prima del completamento del lavoro.
    // Devono essere conteggiate, ma non duplicate.
    const existingJobExpense =
        Math.round(
            expenses
                .filter(movement =>
                    String(movement.appointment_id) === String(appointment.id) &&
                    movement.type !== "income"
                )
                .reduce((sum,movement) => sum + Number(movement.amount || 0), 0)
            * 100
        ) / 100;


    const client =
        findClient(
            appointment.client_id
        );


    completionPaymentType =
        "single";


    $("modalContent").innerHTML = `

        <h2><svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18v14H3zM3 10h18M7 15h4"/></svg> Completa appuntamento</h2>
        ${jobMovementPreview(appointment.id)}
        <div class="sub" style="margin-bottom:12px">Le entrate già registrate rimangono nei movimenti. Non registrarle nuovamente come pagamento incassato, per evitare doppi conteggi.</div>

        <div class="item">

            <b>
                ${escapeHTML(
                    client?.name ||
                    "Cliente"
                )}
            </b>

            <div class="sub">
                ${formatDate(appointment.date)}
                ${
                    appointment.time
                    ?
                    " · "+
                    escapeHTML(
                        appointment.time.slice(0,5)
                    )
                    :
                    ""
                }
            </div>

        </div>


       <div class="item" style="margin:14px 0;border:1px solid #504331;border-radius:14px;padding:14px"><label for="completionPhotos" style="display:block;font-weight:750;margin-bottom:8px"><svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h5l2-3h4l2 3h5v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0"/></svg> Fotografie del lavoro (facoltative)</label><input id="completionPhotos" type="file" accept="image/*" multiple style="width:100%"><div class="sub" style="margin-top:8px">L’album viene creato solo se scegli delle foto. Puoi aggiungerle anche dopo dalla scheda del lavoro.</div></div>
       <label>
    Importo finale concordato
</label>

<input
    id="completionAmount" data-prior="${priorIncome(id)}" value="${Math.max(getJobFinancials(appointment).total,priorIncome(id))||""}"
    type="number"
    min="0"
    step="0.01"
    placeholder="0,00"
    oninput="updateInstallmentSummary(); updateCompletionNet()">
${priorIncome(id)?`<p class="sub">Include ${money(priorIncome(id))} già incassati. Non saranno registrati di nuovo.</p>`:""}


<label>
    Spesa del lavoro
</label>

<input
    id="completionExpense"
    type="number"
    min="0"
    step="0.01"
    value="${existingJobExpense}"
    placeholder="0,00"
    oninput="updateCompletionNet()">

<div class="sub" style="margin-top:-3px;margin-bottom:8px">
    Le spese già inserite in questo appuntamento sono comprese automaticamente.
</div>


<div class="rate-summary" style="margin-top:12px;">

    <div>
        <span>Importo lavoro</span>
        <b id="completionGain">€0,00</b>
    </div>

    <div>
        <span>Spesa</span>
        <b id="completionExpenseDisplay">€0,00</b>
    </div>

    <div>
        <span>Margine</span>
        <b id="completionNet">€0,00</b>
    </div>

</div>


<label>
    Modalità pagamento
</label>


        <div class="payment-type">

            <button
                id="singlePaymentBtn"
                class="active"
                onclick="selectCompletionPaymentType('single')">

                <svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18v14H3zM3 10h18M7 15h4"/></svg> Pagamento unico

            </button>


            <button
                id="installmentPaymentBtn"
                onclick="selectCompletionPaymentType('installments')">

                <svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18v16H3zM7 3v5m10-5v5M3 10h18m-13 5h3"/></svg> A rate

            </button>

        </div>


        <div
            id="installmentFields"
            class="hidden">

            <div class="deposit-box">

                <label style="margin-top:0;color:#16834b;font-weight:700">
                    <svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18v14H3zM3 10h18M7 15h4"/></svg> Acconto
                </label>

                <input
                    id="depositAmount"
                    type="number"
                    min="0"
                    step="0.01"
                    value="0"
                    placeholder="Acconto ricevuto"
                    oninput="updateInstallmentSummary()">

                <div
                    id="depositInfo"
                    class="sub"
                    style="color:#16834b">
                    Inserisci l'eventuale acconto ricevuto oggi.
                </div>

            </div>


            <label>
                Numero rate residue
            </label>

            <input
                id="installmentCount"
                type="number"
                min="1"
                max="60"
                value="2"
                oninput="updateInstallmentSummary(false)">

            <div id="customInstallmentAmounts"></div>


            <label>
                Prima scadenza delle rate
            </label>

            <input
                id="firstDueDate"
                type="date"
                value="${today()}"
                onchange="updateInstallmentSummary()">


            <div
                id="installmentSummary"
                class="rate-summary">

                <div>
                    <span>Totale lavoro</span>
                    <b>€0,00</b>
                </div>

                <div>
                    <span>Acconto</span>
                    <b>€0,00</b>
                </div>

                <div>
                    <span>Residuo</span>
                    <b>€0,00</b>
                </div>

                <div>
                    <span>Importo rata</span>
                    <b>€0,00</b>
                </div>

            </div>

        </div>


        <p class="sub hidden" id="completionDepositNote">L’acconto inserito sarà registrato come già incassato. Le rate successive restano da incassare.</p>
        <label id="completionReceiptLabel" for="paymentReceived">Hai già incassato il saldo?</label>

        <select
            id="paymentReceived"
            onchange="updateInstallmentSummary()">

            <option value="no">No, resta da incassare</option>
            <option value="yes">Sì, ho incassato il saldo</option>

        </select>


        <label>
            Metodo di pagamento
        </label>

        <select id="paymentMethod">

            <option value="">
                Seleziona metodo
            </option>

            <option value="Contanti">
                Contanti
            </option>

            <option value="Bonifico">
                Bonifico
            </option>

            <option value="Carta">
                Carta
            </option>

            <option value="POS">
                POS
            </option>

            <option value="Assegno">
                Assegno
            </option>

            <option value="Altro">
                Altro
            </option>

        </select>


        <div class="item" style="margin-top:14px">
            <b><svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h8l5 5v13H6zM14 3v6h5M9 13h7M9 17h5"/></svg> Documenti del lavoro</b>
            <div class="sub">Puoi fotografare scontrini, fatture o DDT. Verranno salvati in PDF nel lavoro.</div>
            <button class="blue" style="width:100%;margin-top:10px" onclick="startDocumentScan('${id}')"><svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h5l2-3h4l2 3h5v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0"/></svg> Scansiona documento</button>
            <div id="pendingDocumentList" class="sub" style="margin-top:8px"></div>
        </div>

        <div class="actions">

            <button
                class="secondary"
                onclick="closeModal()">
                Annulla
            </button>

            <button
                id="completionSaveButton"
                class="success"
                onclick="confirmCompletion('${id}')">
                Completa e salva
            </button>

        </div>

    `;


    $("modal")
        .classList
        .add("modal-center");


    $("modal")
        .classList
        .remove("hidden");


    updateInstallmentSummary(false);
    updateCompletionNet();
    bindCompletionDraft(id);
}


function installmentDate(firstDueDate, index){
    const [year,month,day]=firstDueDate.split("-").map(Number);
    const target=new Date(0);
    target.setUTCFullYear(year,month+index,0);
    const last=target.getUTCDate();
    target.setUTCDate(Math.min(day,last));
    return target.toISOString().slice(0,10);
}
function installmentDateLabel(firstDueDate,index){
    const [y,m,d]=installmentDate(firstDueDate,index).split("-");
    return [Number(d),Number(m),y].join("/");
}
function updateCompletionReceiptLabel(){
    const select=$("paymentReceived"),label=$("completionReceiptLabel");
    if(!select||!label)return;
    const rates=completionPaymentType==="installments";
    const hasDeposit=rates&&Number($("depositAmount")?.value||0)>0;
    label.textContent=rates?"Hai già incassato la prima rata?":"Hai già incassato il saldo?";
    label.classList.toggle("hidden",hasDeposit);
    select.classList.toggle("hidden",hasDeposit);
    select.options[0].textContent=rates?"No, la prima rata resta da incassare":"No, resta da incassare";
    select.options[1].textContent=rates?"Sì, ho incassato la prima rata":"Sì, ho incassato il saldo";
    $("completionDepositNote")?.classList.toggle("hidden",!hasDeposit);
}
function selectCompletionPaymentType(type){

    completionPaymentType =
        type;
    updateCompletionReceiptLabel();


    $("singlePaymentBtn")
        .classList
        .toggle(
            "active",
            type === "single"
        );


    $("installmentPaymentBtn")
        .classList
        .toggle(
            "active",
            type === "installments"
        );


    $("installmentFields")
        .classList
        .toggle(
            "hidden",
            type !== "installments"
        );


    if(type === "installments"){

        updateInstallmentSummary(false);

    }

}


function renderCustomInstallmentAmounts(count,remaining,forceRedistribute=false){

    const box =
        $("customInstallmentAmounts");

    if(!box) return;

    const oldValues = [];

    box.querySelectorAll(
        "input[data-installment-amount]"
    )
    .forEach(
        input =>
            oldValues.push(
                input.value
            )
    );

    const shouldRedistribute =
        forceRedistribute;

    let automaticAmounts = [];

    if(count > 0){

        const base =
            Math.floor(
                (
                    remaining /
                    count
                ) * 100
            ) / 100;

        for(
            let i = 0;
            i < count;
            i++
        ){

            let value = base;

            if(i === count - 1){

                value =
                    Math.round(
                        (
                            remaining -
                            base * (count - 1)
                        ) * 100
                    ) / 100;

            }

            automaticAmounts.push(
                value
            );

        }

    }


    box.innerHTML = `

        <label style="margin-top:12px">
            Importo di ogni rata
        </label>

        <div class="sub" style="margin-bottom:8px">
            Puoi modificare liberamente gli importi. La somma deve essere uguale al residuo.
        </div>

        ${
            Array.from(
                {length:count},
                (_,index) => {

                    const value =
                        shouldRedistribute
                        ?
                        automaticAmounts[index]
                        :
                        (
                            oldValues[index] !== undefined &&
                            oldValues[index] !== ""
                            ?
                            oldValues[index]
                            :
                            0
                        );

                    return `
                    <div class="grid2" style="align-items:end">
                        <div>
                            <label>Rata ${index + 1}</label>
                            <input
                                data-installment-amount
                                id="installmentAmount${index}"
                                type="number"
                                min="0"
                                step="0.01"
                                inputmode="decimal"
                                value="${value}"
                                onfocus="if(this.value==='0') this.value=''"
                                onblur="if(this.value==='') this.value='0'"
                                oninput="updateInstallmentTotals()">
                        </div>
                        <div class="stat" style="margin-bottom:8px">
                            <small>Scadenza</small>
                            <strong id="installmentDue${index}">
                                -
                            </strong>
                        </div>
                    </div>
                    `;

                }
            ).join("")
        }

        <button
            type="button"
            class="secondary"
            style="width:100%;margin-bottom:10px"
            onclick="redistributeInstallments()">
            Dividi automaticamente il residuo
        </button>

    `;

}


window.redistributeInstallments = function(){

    updateInstallmentSummary(
        true
    );

};



function updateInstallmentTotals(){
    updateCompletionReceiptLabel();

    if(completionPaymentType !== "installments") return;

    const total =
        Math.max(0,completionRemaining());

    let deposit =
        Number($("depositAmount")?.value || 0);

    if(deposit < 0) deposit = 0;
    if(deposit > total) deposit = total;

    const remaining =
        Math.max(
            0,
            Math.round((total - deposit) * 100) / 100
        );

    const inputs =
        document.querySelectorAll(
            "[data-installment-amount]"
        );

    let installmentsTotal = 0;

    inputs.forEach(input => {
        installmentsTotal += Number(input.value || 0);
    });

    installmentsTotal =
        Math.round(installmentsTotal * 100) / 100;

    const difference =
        Math.round(
            (remaining - installmentsTotal) * 100
        ) / 100;

    const summary = $("installmentSummary");

    if(summary){

        summary.innerHTML = `

            <div>
                <span>Totale lavoro</span>
                <b>${money(total)}</b>
            </div>

            <div>
                <span>Acconto</span>
                <b class="green">${money(deposit)}</b>
            </div>

            <div>
                <span>Residuo</span>
                <b class="orange">${money(remaining)}</b>
            </div>

            <div>
                <span>Totale rate inserite</span>
                <b>${money(installmentsTotal)}</b>
            </div>

            ${
                Math.abs(difference) > 0.009
                ?
                `
                <div>
                    <span>Da distribuire</span>
                    <b class="red">${money(difference)}</b>
                </div>
                `
                :
                `
                <div>
                    <span>Controllo rate</span>
                    <b class="green">✓ Corretto</b>
                </div>
                `
            }

        `;
    }

    const firstDate =
        $("firstDueDate")?.value || today();

    inputs.forEach((input,index) => {

        const dueLabel =
            $(`installmentDue${index}`);

        if(dueLabel){
            dueLabel.textContent =
                installmentDateLabel(firstDate,index);
        }
    });

    const info = $("depositInfo");

    if(info){

        if(deposit > 0){
            info.textContent =
                "Acconto di " +
                money(deposit) +
                " — residuo da rateizzare: " +
                money(remaining);
        }else{
            info.textContent =
                "Nessun acconto — verrà rateizzato tutto l'importo.";
        }
    }
}


function updateInstallmentSummary(forceRedistribute=false){
    updateCompletionReceiptLabel();

    if(
        completionPaymentType !==
        "installments"
    ) return;


    const total =
        Math.max(0,completionRemaining());


    let deposit =
        Number(
            $("depositAmount")
            ?.value || 0
        );


    let count =
        Math.floor(
            Number(
                $("installmentCount")
                ?.value || 1
            )
        );


    if(count < 1)
        count = 1;

    if(count > 60)
        count = 60;


    if(deposit < 0)
        deposit = 0;


    if(deposit > total)
        deposit = total;


    const remaining =
        Math.max(
            0,
            Math.round(
                (
                    total-
                    deposit
                )*100
            )/100
        );


    renderCustomInstallmentAmounts(
        count,
        remaining,
        forceRedistribute
    );


    const firstDate =
        $("firstDueDate")
        ?.value ||
        today();


    let installmentsTotal = 0;


    for(
        let i = 0;
        i < count;
        i++
    ){

        const input =
            $(`installmentAmount${i}`);

        const value =
            Math.max(
                0,
                Number(
                    input?.value || 0
                )
            );

        installmentsTotal =
            Math.round(
                (
                    installmentsTotal +
                    value
                ) * 100
            ) / 100;


        const dueLabel =
            $(`installmentDue${i}`);

        if(dueLabel){

            dueLabel.textContent =
                installmentDateLabel(firstDate,i);

        }

    }


    const difference =
        Math.round(
            (
                remaining -
                installmentsTotal
            ) * 100
        ) / 100;


    const summary =
        $("installmentSummary");


    if(!summary) return;


    summary.innerHTML = `

        <div>
            <span>Totale lavoro</span>
            <b>${money(total)}</b>
        </div>

        <div>
            <span>Acconto</span>
            <b class="green">${money(deposit)}</b>
        </div>

        <div>
            <span>Residuo</span>
            <b class="orange">${money(remaining)}</b>
        </div>

        <div>
            <span>Totale rate inserite</span>
            <b>${money(installmentsTotal)}</b>
        </div>

        ${
            Math.abs(difference) > 0.009
            ?
            `
            <div>
                <span>Differenza da sistemare</span>
                <b class="red">${money(difference)}</b>
            </div>
            `
            :
            `
            <div>
                <span>Controllo rate</span>
                <b class="green">✓ Corretto</b>
            </div>
            `
        }

    `;


    const info =
        $("depositInfo");


    if(info){

        if(deposit > 0){

            info.textContent =
                "Acconto di "+
                money(deposit)+
                " — residuo da rateizzare: "+
                money(remaining);

        }else{

            info.textContent =
                "Nessun acconto — verrà rateizzato tutto l'importo.";

        }

    }

}

function updateCompletionNet(){

    const amount =
        Math.max(0,completionRemaining());

    const expense =
        Number(
            $("completionExpense")
            ?.value || 0
        );

    const safeAmount =
        Number.isFinite(amount)
        ?
        amount
        :
        0;

    const safeExpense =
        Number.isFinite(expense)
        ?
        expense
        :
        0;

    const net =
        Math.round(
            (
                safeAmount + Number($("completionAmount")?.dataset.prior||0) -
                safeExpense
            ) * 100
        ) / 100;


    if($("completionGain")){

        $("completionGain")
        .textContent =
            money(safeAmount + Number($("completionAmount")?.dataset.prior||0));

    }


    if($("completionExpenseDisplay")){

        $("completionExpenseDisplay")
        .textContent =
            money(safeExpense);

    }


    if($("completionNet")){

        $("completionNet")
        .textContent =
            money(net);

    }

}


/* =====================================================
   CONFERMA PAGAMENTO
===================================================== */

async function confirmCompletion(id){

    // Protezione immediata contro doppio/triplo tap.
    if(completionSaving) return;

    completionSaving = true;

    const saveButton = $("completionSaveButton");

    if(saveButton){
        saveButton.disabled = true;
        saveButton.textContent = "Salvataggio...";
    }

    try{


    const appointment =
        appointments.find(
            a => a.id === id
        );


    if(!appointment) return;


    const client =
        findClient(
            appointment.client_id
        );


    if(!client){

        alert(
            "Cliente non trovato."
        );

        return;

    }


    if (!navigator.onLine) { alert("Sei offline. La bozza resta sul dispositivo."); return; }

    const prior=priorIncome(id);
    if(prior!==Number($("completionAmount").dataset.prior||0)){alert("Incassi cambiati. Riapri il lavoro.");return;}
    const amount = completionRemaining();


    /*
       0 € è un importo valido.
       Viene rifiutato solamente un valore
       non numerico o negativo.
    */

    if(
        !Number.isFinite(amount) ||
        amount < 0
    ){

        alert("L’importo finale deve essere valido e non inferiore agli incassi già registrati.");

        return;

    }


    /*
       SPESA DEL LAVORO
       "expense" rappresenta il TOTALE spese del lavoro.
       Le spese già presenti non devono essere inserite una seconda volta.
    */

    const existingExpenseTotal =
        Math.round(
            expenses
                .filter(movement =>
                    String(movement.appointment_id) === String(appointment.id) &&
                    movement.type !== "income"
                )
                .reduce((sum,movement) => sum + Number(movement.amount || 0), 0)
            * 100
        ) / 100;

    const expense =
        Math.round(
            Number(
                $("completionExpense")
                ?.value || 0
            )*100
        )/100;


    if(
        !Number.isFinite(expense) ||
        expense < 0
    ){

        alert(
            "Inserisci una spesa valida."
        );

        return;

    }

    if(expense + 0.009 < existingExpenseTotal){
        alert(
            "Hai già registrato " + money(existingExpenseTotal) +
            " di spese su questo lavoro. Il totale non può essere inferiore."
        );
        return;
    }

    const received =
        $("paymentReceived")
        .value === "yes";


    const method =
        $("paymentMethod")
        .value || null;


    let paymentRows = [];


    /* =================================================
       PAGAMENTO UNICO
    ================================================= */

    if(
        completionPaymentType ===
        "single"
    ){

        paymentRows = [

            {

                client_id:client.id,

                appointment_id:appointment.id,

                amount:amount,

                due_date:today(),

                payment_date:
                    received
                    ?
                    today()
                    :
                    null,

                status:
                    received
                    ?
                    "pagato"
                    :
                    "da_pagare",

                method:method

            }

        ];

    }


    /* =================================================
       PAGAMENTO A RATE
    ================================================= */

    else{

        let deposit =
            Math.round(
                Number(
                    $("depositAmount")
                    .value || 0
                )*100
            )/100;


        let count =
            Math.floor(
                Number(
                    $("installmentCount")
                    .value || 1
                )
            );


        const firstDate =
            $("firstDueDate")
            .value ||
            today();


        if(deposit < 0)
            deposit = 0;


        if(deposit > amount){

            alert(
                "L'acconto non può essere superiore al totale del lavoro."
            );

            return;

        }


        if(count < 1)
            count = 1;


        if(count > 60)
            count = 60;


        const remaining =
            Math.round(
                (
                    amount-
                    deposit
                )*100
            )/100;


        /* =============================================
           ACCONTO
        ============================================= */

        if(deposit > 0){

            paymentRows.push({

                client_id:client.id,

                appointment_id:appointment.id,

                amount:deposit,

                due_date:today(),

                payment_date:
                    today(),

                status:
                    "pagato",

                method:method

            });

        }


        /* =============================================
           RATE PERSONALIZZATE
        ============================================= */

        if(remaining > 0){

            const installmentAmounts = [];

            for(
                let i = 0;
                i < count;
                i++
            ){

                const installmentAmount =
                    Math.round(
                        Number(
                            $(`installmentAmount${i}`)
                            ?.value || 0
                        ) * 100
                    ) / 100;

                if(
                    !Number.isFinite(
                        installmentAmount
                    ) ||
                    installmentAmount <= 0
                ){

                    alert(
                        `Inserisci un importo valido per la rata ${i + 1}.`
                    );

                    return;

                }

                installmentAmounts.push(
                    installmentAmount
                );

            }


            const installmentsTotal =
                Math.round(
                    installmentAmounts.reduce(
                        (sum,value) =>
                            sum + value,
                        0
                    ) * 100
                ) / 100;


            if(
                Math.abs(
                    installmentsTotal -
                    remaining
                ) > 0.009
            ){

                alert(
                    "La somma delle rate deve essere uguale al residuo.\n\n" +
                    "Residuo: " +
                    money(remaining) +
                    "\nTotale rate: " +
                    money(installmentsTotal)
                );

                return;

            }


            for(
                let i = 0;
                i < count;
                i++
            ){

                const dueDate = installmentDate(firstDate,i);


                const firstInstallmentPaid =
                    deposit === 0 &&
                    received &&
                    i === 0;


                paymentRows.push({

                    client_id:
                        client.id,

                    appointment_id:
                        appointment.id,

                    amount:
                        installmentAmounts[i],

                    due_date:
                        dueDate,

                    payment_date:
                        firstInstallmentPaid
                        ?
                        today()
                        :
                        null,

                    status:
                        firstInstallmentPaid
                        ?
                        "pagato"
                        :
                        "da_pagare",

                    method:
                        firstInstallmentPaid
                        ?
                        method
                        :
                        null

                });

            }

        }


        /*
           Se l'acconto copre tutto il lavoro,
           non devono essere create rate.
        */

        if(
            deposit === amount &&
            deposit > 0
        ){

            paymentRows = [

                {

                    client_id:client.id,

                    appointment_id:appointment.id,

                    amount:deposit,

                    due_date:today(),

                    payment_date:today(),

                    status:"pagato",

                    method:method

                }

            ];

        }

    }


    if(!paymentRows.length){

        alert(
            "Impossibile creare il pagamento."
        );

        return;

    }


    const {data:saved,error:saveError} = await supabaseClient.rpc("igea_close_job",{
        p_id:id,p_version:appointment.updated_at||null,p_rows:paymentRows,
        p_expense:expense,p_prior:prior,p_cost:existingExpenseTotal,p_day:today()
    });
    if(saveError||!saved?.appointment){
        const verified=await supabaseClient.from("appointments").select("id,status").eq("id",id).maybeSingle();
        if(verified.data?.status==="completato"){
            forgetCompletion(id);
            await loadDatabase();
            closeModal();
            toast("Il lavoro risulta già completato. Nessun duplicato creato.");
        }else alert("Chiusura non confermata. La bozza è conservata se il salvataggio locale è riuscito. Riprova con una connessione stabile.");
        return;
    }
    const updatedAppointment=saved.appointment,createdPayments=saved.payments;
    if(saved.expense)expenses.push(saved.expense);
    forgetCompletion(id);

    payments =
        payments.concat(
            createdPayments || []
        );


    appointments =
        appointments.map(
            appointment =>
                appointment.id === id
                ?
                updatedAppointment
                :
                appointment
        );


    let scannedAtCompletion=[];
    try{
        scannedAtCompletion=await uploadPendingScans(updatedAppointment);
    }catch(documentError){
        console.error(documentError);
        alert("Lavoro completato, ma non sono riuscito a salvare uno dei documenti:\n"+documentError.message);
    }


    try{
        const selectedCompletionPhotos=Array.from($("completionPhotos")?.files||[]);
        if(selectedCompletionPhotos.length)await gallerySaveCompletedJobPhotos(updatedAppointment,selectedCompletionPhotos);
    }catch(photoError){
        console.error("Album lavoro:",photoError);
        alert("Il lavoro è completato, ma l’album o alcune fotografie non sono stati salvati: "+photoError.message+". Potrai riprovare dalla scheda del lavoro.");
    }

    closeModal();


    renderAll();


    if(
        completionPaymentType ===
        "single"
    ){

        toast(
            "Appuntamento completato e pagamento registrato"
        );

    }else{

        const deposit =
            Number(
                paymentRows
                .find(
                    p =>
                        p.status ===
                        "pagato"
                )
                ?.amount || 0
            );


        const rateCount =
            paymentRows.filter(
                p =>
                    p.status ===
                    "da_pagare"
            ).length;


        if(deposit > 0){

            toast(
                rateCount > 0
                ?
                "Acconto registrato e rate salvate"
                :
                "Pagamento completo registrato"
            );

        }else{

            toast(
                "Rate registrate correttamente"
            );

        }

    }


    if(scannedAtCompletion.length){
        const doc=scannedAtCompletion.length===1?scannedAtCompletion[0]:{name:scannedAtCompletion.length+" documenti"};
        offerScannedExpense(doc,updatedAppointment,()=>openJobDocuments(id),!!saved.expense);
    }

    }finally{

        completionSaving = false;

        if(saveButton && document.body.contains(saveButton)){
            saveButton.disabled = false;
            saveButton.textContent = "Completa e salva";
        }

    }

}

/* =====================================================
   ELIMINA APPUNTAMENTO COMPLETATO
===================================================== */

async function deleteCompletedAppointment(id){

    const deletedAppointment =
        appointments.find(
            appointment => appointment.id === id
        );

    const deletedClient =
        deletedAppointment
        ? findClient(deletedAppointment.client_id)
        : null;

    const linkedPayments =
        payments.filter(
            payment =>
                String(
                    payment.appointment_id
                ) === String(id)
        );


    if(!confirm(linkedPayments.length?"Spostare lavoro, pagamenti, movimenti e documenti collegati nel Cestino?":"Spostare questo lavoro nel Cestino?"))return;
    const {error}=await igeaTrash("appointments",id);

    if(error){

        alert(
            error.message
        );

        return;

    }


    appointments =
        appointments.filter(
            appointment =>
                appointment.id !== id
        );


    payments =
        payments.filter(
            payment =>
                String(
                    payment.appointment_id
                ) !== String(id)
        );


    expenses =
        expenses.filter(
            expense =>
                String(
                    expense.appointment_id
                ) !== String(id)
        );


    jobDocuments=jobDocuments.filter(d=>String(d.appointment_id)!==String(id));
    renderAll();

    if(deletedAppointment){
        await notifyAppointmentDeleted(
            deletedAppointment,
            deletedClient
        );
    }


    toast(
        "Appuntamento eliminato"
    );

}


/* =====================================================
   RESET APPUNTAMENTO
===================================================== */

function resetAppointmentForm(){
    window.officina?.reset();
    window.workCopy?.detach("appointments");
    pendingWorkTaskId=null;
    $("jobValue").value=$("jobAdvance").value="";

    [
        "appointmentClient",
        "appointmentClientId",
        "appointmentTime",
        "appointmentNotes"
    ]
    .forEach(
        id=>$(id).value=""
    );


    $("appointmentDate")
        .value =
        today();

}


/* =====================================================
   PAGAMENTI
===================================================== */

function getJobFinancials(appointment){

    const jobPayments =
        payments.filter(
            payment =>
                String(payment.appointment_id) ===
                String(appointment.id)
        );

    const jobMovements =
        expenses.filter(
            movement =>
                String(movement.appointment_id) ===
                String(appointment.id)
        );

    const scheduledTotal =
        jobPayments.reduce(
            (sum,payment) =>
                sum + Number(payment.amount || 0),
            0
        );

    const total =
        Number(appointment.amount || 0) > 0
        ? Number(appointment.amount || 0)
        : scheduledTotal;

    const paidPayments =
        jobPayments
        .filter(
            payment =>
                getPaymentStatus(payment) === "pagato"
        )
        .reduce(
            (sum,payment) =>
                sum + Number(payment.amount || 0),
            0
        );

    const extraIncome =
        jobMovements
        .filter(
            movement =>
                movement.type === "income"
        )
        .reduce(
            (sum,movement) =>
                sum + Number(movement.amount || 0),
            0
        );

    const jobExpenses =
        jobMovements
        .filter(
            movement =>
                movement.type !== "income"
        )
        .reduce(
            (sum,movement) =>
                sum + Number(movement.amount || 0),
            0
        );

    const collected =
        Math.max(
            0,
            Math.round(
                (paidPayments + extraIncome) * 100
            ) / 100
        );

    const residual =
        Math.max(
            0,
            Math.round(
                (total - collected) * 100
            ) / 100
        );

    const net =
        Math.round(
            (collected - jobExpenses) * 100
        ) / 100;

    return {
        total,
        collected,
        residual,
        expenses:jobExpenses,
        net,
        jobPayments,
        jobMovements
    };

}


function jobDisplayTitle(appointment,client){

    return (
        appointment.notes ||
        appointment.description ||
        appointment.title ||
        client?.name ||
        "Lavoro"
    );

}


function renderPayments(){

    const query =
        (
            $("paymentSearch")
            ?.value || ""
        )
        .trim()
        .toLowerCase();

    const jobs =
        appointments
        .filter(
            appointment => {

                const hasPayments =
                    payments.some(
                        payment =>
                            String(payment.appointment_id) ===
                            String(appointment.id)
                    );

                const hasMovements =
                    expenses.some(
                        movement =>
                            String(movement.appointment_id) ===
                            String(appointment.id)
                    );

                return (
                    hasPayments ||
                    hasMovements ||
                    (
                        appointment.status === "completato" &&
                        Number(appointment.amount || 0) > 0
                    )
                );

            }
        )
        .sort(
            (a,b) =>
                String(b.date || "")
                .localeCompare(
                    String(a.date || "")
                )
        );

    const visibleJobs =
        jobs.filter(
            appointment => {

                const client =
                    findClient(appointment.client_id);

                const text =
                    (
                        (client?.name || "") + " " +
                        jobDisplayTitle(appointment,client) + " " +
                        (appointment.notes || "") + " " +
                        (appointment.description || "")
                    )
                    .toLowerCase();

                return text.includes(query);

            }
        );

    const allFinancials =
        jobs.map(
            appointment =>
                getJobFinancials(appointment)
        );

    const received =
        allFinancials.reduce(
            (sum,item) =>
                sum + item.collected,
            0
        );

    const remaining =
        allFinancials.reduce(
            (sum,item) =>
                sum + item.residual,
            0
        );

    $("paymentsReceived").textContent =
        money(received);

    $("paymentsRemaining").textContent =
        money(remaining);

    $("paymentsClients").textContent =
        new Set(
            jobs.map(
                appointment =>
                    appointment.client_id
            )
        ).size;


    if(!visibleJobs.length){

        $("paymentsList").innerHTML =
            '<div class="empty">Nessun lavoro con movimenti economici.</div>';

        return;

    }


    $("paymentsList").innerHTML =
        visibleJobs.map(
            appointment => {

                const client =
                    findClient(
                        appointment.client_id
                    );

                const data =
                    getJobFinancials(
                        appointment
                    );

                const percentage =
                    data.total > 0
                    ?
                    Math.min(
                        100,
                        data.collected /
                        data.total * 100
                    )
                    :
                    0;

                return `

                <div
                    class="item"
                    onclick="openJobFinance('${appointment.id}')"
                    style="cursor:pointer">

                    <div class="between">

                        <div style="min-width:0">

                            <div class="item-title">
                                ${escapeHTML(client?.name || "Cliente")}
                            </div>

                            <div
                                style="font-weight:800;margin-top:4px">
                                ${escapeHTML(jobDisplayTitle(appointment,client))}
                            </div>

                            <div class="sub">
                                ${formatDate(appointment.date)}
                            </div>

                        </div>

                        <b>
                            ${money(data.total)}
                        </b>

                    </div>

                    <div
                        class="grid2"
                        style="margin-top:12px">

                        <div class="stat">
                            <small>Incassato</small>
                            <strong class="green">
                                ${money(data.collected)}
                            </strong>
                        </div>

                        <div class="stat">
                            <small>Residuo</small>
                            <strong class="orange">
                                ${money(data.residual)}
                            </strong>
                        </div>

                    </div>

                    <div class="progress">
                        <i style="width:${percentage}%"></i>
                    </div>

                    <div class="sub" style="text-align:right">
                        Tocca per aprire il lavoro ›
                    </div>

                </div>

                `;

            }
        )
        .join("");

}


window.openJobFinance = function(id){

    const appointment =
        appointments.find(
            item =>
                String(item.id) ===
                String(id)
        );

    if(!appointment) return;

    const client =
        findClient(
            appointment.client_id
        );

    const data =
        getJobFinancials(
            appointment
        );

    const paymentsHtml =
        data.jobPayments.length
        ?
        [...data.jobPayments]
        .sort(
            (a,b) =>
                String(a.due_date || "")
                .localeCompare(
                    String(b.due_date || "")
                )
        )
        .map(
            payment => {

                const status =
                    getPaymentStatus(
                        payment
                    );

                return `
                <div class="item">

                    <div class="between">

                        <b>${money(payment.amount)}</b>

                        <span class="badge ${paymentStatusClass(payment)}">
                            ${paymentStatusLabel(payment)}
                        </span>

                    </div>

                    <div class="sub">

                        Scadenza:
                        ${formatDate(payment.due_date)}

                        ${
                            payment.payment_date
                            ?
                            " · Pagato: " +
                            formatDate(payment.payment_date)
                            :
                            ""
                        }

                        ${
                            payment.method
                            ?
                            " · " +
                            escapeHTML(payment.method)
                            :
                            ""
                        }

                    </div>

                    <div class="actions">

                        ${
                            status !== "pagato"
                            ?
                            `
                            <button
                                class="success"
                                onclick="markPaymentPaid('${payment.id}');setTimeout(()=>openJobFinance('${appointment.id}'),200)">
                                Segna pagato
                            </button>
                            `
                            :
                            ""
                        }

                        <button
                            class="danger"
                            onclick="deletePaymentFromJob('${payment.id}','${appointment.id}')">
                            Elimina
                        </button>

                    </div>

                </div>
                `;

            }
        )
        .join("")
        :
        '<div class="empty">Nessuna rata programmata.</div>';


    const movementsHtml =
        data.jobMovements.length
        ?
        [...data.jobMovements]
        .sort(
            (a,b) =>
                String(b.date || "")
                .localeCompare(
                    String(a.date || "")
                )
        )
        .map(
            movement => {

                const income =
                    movement.type === "income";

                return `
                <div class="item">

                    <div class="between">

                        <div>

                            <b>
                                ${
                                    income
                                    ?
                                    "Entrata"
                                    :
                                    "Spesa"
                                }
                            </b>

                            <div class="sub">
                                ${formatDate(movement.date)}
                                ${
                                    movement.description
                                    ?
                                    " · " +
                                    escapeHTML(movement.description)
                                    :
                                    ""
                                }
                            </div>

                        </div>

                        <b class="${income ? "green" : "red"}">
                            ${income ? "+" : "-"}
                            ${money(movement.amount)}
                        </b>

                    </div>

                    ${
                        movement.notes
                        ?
                        `
                        <div class="sub">
                            ${escapeHTML(movement.notes)}
                        </div>
                        `
                        :
                        ""
                    }

                    <div class="actions">

                        <button
                            class="secondary"
                            onclick="editJobMovement('${movement.id}','${appointment.id}')">
                            Modifica
                        </button>

                        <button
                            class="danger"
                            onclick="deleteJobMovement('${movement.id}','${appointment.id}')">
                            Elimina
                        </button>

                    </div>

                </div>
                `;

            }
        )
        .join("")
        :
        '<div class="empty">Nessun movimento aggiuntivo.</div>';


    $("modalContent").innerHTML = `

        ${igeaCards.finance(appointment,client,data)}
        <section class="iiRecords">
        ${igeaCards.section("rate","Rate e pagamenti",data.jobPayments.length)}
        ${paymentsHtml}
        ${igeaCards.section("moves","Entrate e spese",data.jobMovements.length)}
        ${movementsHtml}
        </section>
    `;

    flow.top();
    $("modal")
        .classList
        .add("modal-center");

    $("modal")
        .classList
        .remove("hidden");

};


window.addJobMovement = function(appointmentId,type){

    const appointment =
        appointments.find(
            item =>
                String(item.id) ===
                String(appointmentId)
        );

    if(!appointment) return;

    const client =
        findClient(
            appointment.client_id
        );

    $("modalContent").innerHTML = `

        ${igeaCards.bar("finance",appointmentId)}
        <h2>
            ${
                type === "income"
                ?
                "Nuova entrata"
                :
                "Nuova spesa"
            }
        </h2>

        <div class="sub">
            ${escapeHTML(client?.name || "Cliente")}
            · ${escapeHTML(jobDisplayTitle(appointment,client))}
        </div>

        <label>Descrizione</label>
        <input
            id="jobMovementDescription"
            placeholder="${
                type === "income"
                ?
                "Es. Acconto aggiuntivo"
                :
                "Es. Materiale elettrico"
            }">

        <label>Importo</label>
        <input
            id="jobMovementAmount"
            type="number"
            min="0.01"
            step="0.01"
            placeholder="0,00">

        <label>Data</label>
        <input
            id="jobMovementDate"
            type="date"
            value="${today()}">

        <label>Categoria</label>
        <input
            id="jobMovementCategory"
            value="${
                type === "income"
                ?
                "Incasso lavoro"
                :
                "Spesa lavoro"
            }">

        <label>Note</label>
        <textarea
            id="jobMovementNotes"
            placeholder="Note facoltative"></textarea>

        <div class="actions">

            <button
                class="secondary"
                onclick="openJobFinance('${appointment.id}')">
                Annulla
            </button>

            <button
                class="${
                    type === "income"
                    ?
                    "success"
                    :
                    "danger"
                }"
                onclick="saveJobMovement('${appointment.id}','${type}')">
                Salva
            </button>

        </div>

    `;

};


window.saveJobMovement = async function(appointmentId,type){

    const appointment =
        appointments.find(
            item =>
                String(item.id) ===
                String(appointmentId)
        );

    if(!appointment) return;

    const amount =
        Math.round(
            Number(
                $("jobMovementAmount")
                ?.value || 0
            ) * 100
        ) / 100;

    const date =
        $("jobMovementDate")
        ?.value || today();

    if(
        !Number.isFinite(amount) ||
        amount <= 0
    ){
        alert("Inserisci un importo valido.");
        return;
    }

    const receipt=$("jobMovementAmount")?.dataset.residualReceipt==="true";
    const receiptButton=$("jobMovementAmount")?.closest("#modalContent")?.querySelector("button.success");
    if(receipt){
        if(!navigator.onLine){alert("Serve una connessione per registrare l’incasso.");return;}
        const current=getJobFinancials(appointment);
        if(appointment.status!=="completato"||current.jobPayments.some(p=>getPaymentStatus(p)!=="pagato")||amount>current.residual){
            alert("Incasso non registrato: controlla il residuo e le rate aggiornate.");return;
        }
        if(receiptButton?.disabled)return;
        if(receiptButton)receiptButton.disabled=true;
    }

    const payload = {

        description:
            $("jobMovementDescription")
            ?.value
            .trim() ||
            (
                type === "income"
                ?
                "Entrata lavoro"
                :
                "Spesa lavoro"
            ),

        amount,

        date,

        category:
            $("jobMovementCategory")
            ?.value
            .trim() || "",

        notes:
            $("jobMovementNotes")
            ?.value
            .trim() || "",

        type,

        client_id:
            appointment.client_id,

        appointment_id:
            appointment.id

    };

    const {
        data,
        error
    } =
    await supabaseClient
        .from("expenses")
        .insert(payload)
        .select()
        .single();

    if(error){
        if(receiptButton)receiptButton.disabled=false;
        alert(
            "Errore salvataggio movimento:\n" +
            error.message
        );
        return;
    }

    expenses.push(data);

    renderAll();

    if(receipt)closeModal();else openJobFinance(appointment.id);

    toast(
        type === "income"
        ?
        "Entrata aggiunta al lavoro"
        :
        "Spesa aggiunta al lavoro"
    );

};


window.editJobMovement = function(movementId,appointmentId){

    const movement =
        expenses.find(
            item =>
                String(item.id) ===
                String(movementId)
        );

    if(!movement) return;

    $("modalContent").innerHTML = `

        ${igeaCards.bar("finance",appointmentId)}
        <h2>
            Modifica ${
                movement.type === "income"
                ?
                "entrata"
                :
                "spesa"
            }
        </h2>

        <label>Descrizione</label>
        <input
            id="editJobMovementDescription"
            value="${escapeHTML(movement.description || "")}">

        <label>Importo</label>
        <input
            id="editJobMovementAmount"
            type="number"
            min="0.01"
            step="0.01"
            value="${escapeHTML(movement.amount)}">

        <label>Data</label>
        <input
            id="editJobMovementDate"
            type="date"
            value="${escapeHTML(movement.date || today())}">

        <label>Categoria</label>
        <input
            id="editJobMovementCategory"
            value="${escapeHTML(movement.category || "")}">

        <label>Note</label>
        <textarea
            id="editJobMovementNotes">${escapeHTML(movement.notes || "")}</textarea>

        <div class="actions">

            <button
                class="secondary"
                onclick="openJobFinance('${appointmentId}')">
                Annulla
            </button>

            <button
                class="primary"
                onclick="saveJobMovementEdit('${movementId}','${appointmentId}')">
                Salva modifiche
            </button>

        </div>

    `;

};


window.saveJobMovementEdit = async function(movementId,appointmentId){

    const amount =
        Math.round(
            Number(
                $("editJobMovementAmount")
                ?.value || 0
            ) * 100
        ) / 100;

    if(
        !Number.isFinite(amount) ||
        amount <= 0
    ){
        alert("Inserisci un importo valido.");
        return;
    }

    const payload = {

        description:
            $("editJobMovementDescription")
            ?.value
            .trim() || "",

        amount,

        date:
            $("editJobMovementDate")
            ?.value || today(),

        category:
            $("editJobMovementCategory")
            ?.value
            .trim() || "",

        notes:
            $("editJobMovementNotes")
            ?.value
            .trim() || ""

    };

    const {
        data,
        error
    } =
    await supabaseClient
        .from("expenses")
        .update(payload)
        .eq("id",movementId)
        .select()
        .single();

    if(error){
        alert(
            "Errore modifica movimento:\n" +
            error.message
        );
        return;
    }

    expenses =
        expenses.map(
            item =>
                String(item.id) ===
                String(movementId)
                ?
                data
                :
                item
        );

    renderAll();

    openJobFinance(
        appointmentId
    );

    toast(
        "Movimento aggiornato"
    );

};


window.deleteJobMovement = async function(movementId,appointmentId){

    if(
        !confirm(
            "Eliminare questo movimento dal lavoro?"
        )
    ) return;

    const {
        error
    } =
    await igeaTrash("expenses",movementId);

    if(error){
        alert(error.message);
        return;
    }

    expenses =
        expenses.filter(
            item =>
                String(item.id) !==
                String(movementId)
        );

    renderAll();

    openJobFinance(
        appointmentId
    );

    toast(
        "Movimento eliminato"
    );

};


window.editJobTotal = function(appointmentId){

    const appointment =
        appointments.find(
            item =>
                String(item.id) ===
                String(appointmentId)
        );

    if(!appointment) return;

    const data =
        getJobFinancials(
            appointment
        );

    $("modalContent").innerHTML = `

        ${igeaCards.bar("finance",appointmentId)}
        <h2>Modifica totale lavoro</h2>

        <label>Totale lavoro</label>

        <input
            id="editJobTotalAmount"
            type="number"
            min="0"
            step="0.01"
            value="${escapeHTML(data.total)}">

        <div class="actions">

            <button
                class="secondary"
                onclick="openJobFinance('${appointment.id}')">
                Annulla
            </button>

            <button
                class="primary"
                onclick="saveJobTotal('${appointment.id}')">
                Salva
            </button>

        </div>

    `;

};


window.saveJobTotal = async function(appointmentId){

    const amount =
        Math.round(
            Number(
                $("editJobTotalAmount")
                ?.value || 0
            ) * 100
        ) / 100;

    if(
        !Number.isFinite(amount) ||
        amount < 0
    ){
        alert("Inserisci un totale valido.");
        return;
    }

    const original=appointments.find(x=>String(x.id)===String(appointmentId));
    if(!original||flow.check(original,$("editJobTotalAmount"))===null)return;
    const { 
        data,
        error
    } =
    await supabaseClient
        .from("appointments")
        .update({
            amount
        })
        .eq("id",appointmentId)
        .select()
        .single();

    if(error){
        alert(
            "Errore modifica totale lavoro:\n" +
            error.message
        );
        return;
    }

    appointments =
        appointments.map(
            item =>
                String(item.id) ===
                String(appointmentId)
                ?
                data
                :
                item
        );

    renderAll();

    openJobFinance(
        appointmentId
    );

    toast(
        "Totale lavoro aggiornato"
    );

};


window.deletePaymentFromJob = async function(paymentId,appointmentId){

    if(
        !confirm(
            "Eliminare questo pagamento/rata?"
        )
    ) return;

    const {
        error
    } =
    await igeaTrash("payments",paymentId);

    if(error){
        alert(error.message);
        return;
    }

    payments =
        payments.filter(
            item =>
                String(item.id) !==
                String(paymentId)
        );

    renderAll();

    openJobFinance(
        appointmentId
    );

    toast(
        "Pagamento eliminato"
    );

};


async function markPaymentPaid(id){

    const {
        data,
        error
    } =
    await supabaseClient
        .from("payments")
        .update({

            status:"pagato",

            payment_date:today()

        })
        .eq("id",id)
        .select()
        .single();


    if(error){

        alert(
            "Errore aggiornamento pagamento:\n"+
            error.message
        );

        return;

    }


    payments =
        payments.map(
            payment =>
                payment.id === id
                ?
                data
                :
                payment
        );


    renderAll();

    toast(
        "Pagamento registrato"
    );

}


async function deletePayment(id){

    if(
        !confirm(
            "Eliminare questo pagamento?"
        )
    ) return;


    const {
        error
    } =
    await igeaTrash("payments",id);


    if(error){

        alert(error.message);

        return;

    }


    payments =
        payments.filter(
            payment =>
                payment.id !== id
        );


    renderAll();

    toast(
        "Pagamento eliminato"
    );

}


/* =====================================================
   MOVIMENTI ENTRATE / SPESE
===================================================== */

function refreshExpenseClients(){

    const select = $("expenseClient");

    if(!select) return;

    const selected = select.value;

    select.innerHTML =
        '<option value="">Nessun cliente / movimento generico</option>' +
        clients.map(
            client =>
                `<option value="${client.id}">${escapeHTML(client.name)}</option>`
        ).join("");

    if(
        selected &&
        clients.some(
            client =>
                String(client.id) ===
                String(selected)
        )
    ){
        select.value = selected;
    }

}


function refreshExpenseJobs(){

    const select = $("expenseAppointment");

    if(!select) return;

    const clientId =
        $("expenseClient")?.value || "";

    const selected =
        select.value;

    if(!clientId){

        select.innerHTML =
            '<option value="">Nessun lavoro specifico</option>';

        return;

    }

    const jobs =
        appointments
        .filter(
            appointment =>
                String(appointment.client_id) ===
                String(clientId)
        )
        .sort(
            (a,b) =>
                (
                    String(b.date || "") +
                    String(b.time || "")
                ).localeCompare(
                    String(a.date || "") +
                    String(a.time || "")
                )
        );

    select.innerHTML =
        '<option value="">Nessun lavoro specifico</option>' +
        jobs.map(
            appointment => {

                const status =
                    appointment.status === "completato"
                    ? "Completato"
                    : "Programmato";

                const details =
                    appointment.notes ||
                    appointment.description ||
                    appointment.title ||
                    "Intervento";

                return `
                    <option value="${appointment.id}">
                        ${escapeHTML(formatDate(appointment.date))} ·
                        ${escapeHTML(details)} ·
                        ${status}
                    </option>
                `;
            }
        ).join("");

    if(
        selected &&
        jobs.some(
            appointment =>
                String(appointment.id) ===
                String(selected)
        )
    ){
        select.value = selected;
    }

}


function selectMovementType(type){

    movementType =
        type;


    $("movementIncomeBtn")
        .classList
        .toggle(
            "active",
            type === "income"
        );


    $("movementExpenseBtn")
        .classList
        .toggle(
            "active",
            type === "expense"
        );


    $("movementSaveButton")
        .textContent =
        type === "income"
        ?
        "Salva entrata"
        :
        "Salva spesa";

}


async function createExpense(){

    const description =
        $("expenseDescription")
        .value
        .trim();


    const amount =
        Number(
            $("expenseAmount")
            .value || 0
        );


    const date =
        $("expenseDate")
        .value;


    if(
        !description ||
        !Number.isFinite(amount) || !$("expenseAmount").checkValidity() || amount <= 0 ||
        !date
    ){

        alert(
            "Inserisci descrizione, importo e data."
        );

        return;

    }


    const payload = {

        description,

        amount,

        date,

        category:
            $("expenseCategory")
            .value
            .trim(),

        notes:
            $("expenseNotes")
            .value
            .trim(),

        type:
            movementType,

        client_id:
            $("expenseClient")?.value || null,

        appointment_id:
            $("expenseAppointment")?.value || null

    };


    const {
        data,
        error
    } =
    await supabaseClient
        .from("expenses")
        .insert(payload)
        .select()
        .single();


    if(error){

        alert(
            "Errore salvataggio movimento:\n"+
            error.message
        );

        return;

    }


    window.workCopy?.done("expenses");
    expenses.push(data);


    [
        "expenseDescription",
        "expenseAmount",
        "expenseCategory",
        "expenseNotes"
    ]
    .forEach(
        id=>$(id).value=""
    );


    $("expenseDate")
        .value =
        today();

    if($("expenseClient"))
        $("expenseClient").value = "";

    refreshExpenseJobs();


    renderAll();

    toast(
        movementType === "income"
        ?
        "Entrata salvata"
        :
        "Spesa salvata"
    );

}


function renderExpenses(){

    const list =
        [...expenses]
        .sort(
            (a,b)=>
                String(b.date)
                .localeCompare(
                    String(a.date)
                )
        );


    if(!list.length){

        $("expensesList").innerHTML =
            '<div class="empty">Nessun movimento.</div>';

        return;

    }


    $("expensesList").innerHTML =
        list.map(
            movement=>{

                const isIncome =
                    movement.type === "income";

                const movementClient =
                    movement.client_id
                    ? findClient(movement.client_id)
                    : null;

                const movementAppointment =
                    movement.appointment_id
                    ? appointments.find(
                        appointment =>
                            String(appointment.id) ===
                            String(movement.appointment_id)
                    )
                    : null;


                return `

                <div class="item" data-tap="movement" tabindex="0" data-ref="${escapeHTML(movement.id)}">

                    <div class="between">

                        <div>

                            <div class="item-title">

                                ${
                                    isIncome
                                    ?
                                    "Entrata"
                                    :
                                    "Spesa"
                                }

                            </div>

                            <div
                                style="font-weight:800;margin-top:4px">

                                ${escapeHTML(
                                    movement.description
                                )}

                            </div>

                            <div class="sub">

                                ${formatDate(
                                    movement.date
                                )}

                                ${
                                    movement.category
                                    ?
                                    " · "+
                                    escapeHTML(
                                        movement.category
                                    )
                                    :
                                    ""
                                }

                            </div>

                            ${
                                movementClient
                                ?
                                `
                                <div class="sub" style="margin-top:5px">
                                    <svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21v-2a8 6 0 0 1 16 0v2"/></svg> ${escapeHTML(movementClient.name)}
                                </div>
                                `
                                :
                                ""
                            }

                            ${
                                movementAppointment
                                ?
                                `
                                <div class="sub">
                                    <svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h18v13H3zM8 7V4h8v3M3 12h18m-10 0v2h2v-2"/></svg> ${formatDate(movementAppointment.date)}
                                    · ${escapeHTML(
                                        movementAppointment.notes ||
                                        movementAppointment.description ||
                                        movementAppointment.title ||
                                        "Intervento"
                                    )}
                                </div>
                                `
                                :
                                ""
                            }

                        </div>


                        <b class="${
                            isIncome
                            ?
                            "green"
                            :
                            "red"
                        }">

                            ${
                                isIncome
                                ? "+"
                                : "-"
                            }

                            ${money(
                                movement.amount
                            )}

                        </b>

                    </div>


                    ${
                        movement.notes
                        ?
                        `
                        <div class="sub">
                            ${escapeHTML(
                                movement.notes
                            )}
                        </div>
                        `
                        :
                        ""
                    }


                    <button
                        class="danger"
                        style="margin-top:9px;width:100%"
                        onclick="deleteExpense('${movement.id}')">

                        Elimina movimento

                    </button>

                </div>

                `;

            }
        )
        .join("");

}


async function deleteExpense(id){

    if(
        !confirm(
            "Eliminare questo movimento?"
        )
    ) return;


    const {
        error
    } =
    await igeaTrash("expenses",id);


    if(error){

        alert(error.message);

        return;

    }


    expenses =
        expenses.filter(
            expense =>
                expense.id !== id
        );


    renderAll();

    toast(
        "Movimento eliminato"
    );

}


/* =====================================================
   DASHBOARD
===================================================== */

function isInPeriod(
    date,
    period
){

    if(!date) return false;


    const target =
        new Date(
            date+"T00:00:00"
        );


    const now =
        new Date();


    if(period === "today"){

        return date === today();

    }


    if(period === "year"){

        return (
            target.getFullYear()
            ===
            now.getFullYear()
        );

    }


    if(period === "month"){

        return (
            target.getFullYear()
            ===
            now.getFullYear()
            &&
            target.getMonth()
            ===
            now.getMonth()
        );

    }


    if(period === "week"){

        const current =
            new Date(now);


        const day =
            (
                current.getDay()+6
            ) % 7;


        const start =
            new Date(current);


        start.setDate(
            current.getDate()-day
        );


        start.setHours(
            0,0,0,0
        );


        const end =
            new Date(start);


        end.setDate(
            start.getDate()+6
        );


        end.setHours(
            23,59,59,999
        );


        return (
            target >= start
            &&
            target <= end
        );

    }


    return false;

}


function getIncomeForPeriod(period){

    const movementIncome =
        expenses
        .filter(
            movement =>
                movement.type === "income"
                &&
                isInPeriod(
                    movement.date,
                    period
                )
        )
        .reduce(
            (sum,movement)=>
                sum+
                Number(
                    movement.amount || 0
                ),
            0
        );


    const paidPayments =
        payments
        .filter(
            payment =>
                getPaymentStatus(payment)
                ===
                "pagato"
                &&
                isInPeriod(
                    payment.payment_date ||
                    payment.due_date,
                    period
                )
        )
        .reduce(
            (sum,payment)=>
                sum+
                Number(
                    payment.amount || 0
                ),
            0
        );


    return movementIncome + paidPayments;

}


function getExpensesForPeriod(period){

    return expenses
        .filter(
            movement =>
                movement.type !== "income"
                &&
                isInPeriod(
                    movement.date,
                    period
                )
        )
        .reduce(
            (sum,movement)=>
                sum+
                Number(
                    movement.amount || 0
                ),
            0
        );

}


function jobMovementTotals(id){
 const list=expenses.filter(x=>String(x.appointment_id)===String(id));
 const sum=type=>Math.round(list.filter(x=>(x.type||"expense")===type).reduce((n,x)=>n+Number(x.amount||0),0)*100)/100;
 return {income:sum("income"),expense:sum("expense"),list};
}
const cashFormatter=new Intl.NumberFormat("it-IT",{style:"currency",currency:"EUR",useGrouping:"always"});
function jobMovementPreview(id){
 const t=jobMovementTotals(id);
 function tile(type,title,amount){
  const count=type==="all"?t.list.length:t.list.filter(x=>(x.type||"expense")===type).length;
  return `<button type="button" class="cashTile cash-${type}" data-ledger="${type}" data-work="${escapeHTML(id)}" aria-haspopup="dialog">
   <span>${title}<svg aria-hidden="true" viewBox="0 0 16 16"><path d="M6 3l5 5-5 5"/></svg></span>
   <strong ${Math.abs(amount)>=100000?"data-long":""}>${cashFormatter.format(amount)}</strong><small>${count} ${count===1?"movimento":"movimenti"}</small></button>`;
 }
 return `<div class="cashWrap"><div class="cashTiles">${tile("income","Entrate attuali",t.income)}${tile("expense","Uscite attuali",t.expense)}${tile("all","Saldo provvisorio",t.income-t.expense)}</div></div>`;
}
function inDashboardRange(date){
 const from=$("dashDateFrom")?.value, to=$("dashDateTo")?.value;
 if(from&&to)return !!date && date>=from && date<=to;
 return isInPeriod(date,$("dashboardPeriod").value);
}
function renderDashboard(){

    const period =
        $("dashboardPeriod")
        .value;


    const income =
        getIncomeForPeriod(
            period
        );


    const expenseTotal =
        getExpensesForPeriod(
            period
        );


    const custom=!!($("dashDateFrom")?.value && $("dashDateTo")?.value);
    const rangeIncome=custom ? expenses.filter(x=>x.type==="income"&&inDashboardRange(x.date)).reduce((n,x)=>n+Number(x.amount||0),0)+payments.filter(x=>getPaymentStatus(x)==="pagato"&&inDashboardRange(x.payment_date||x.due_date)).reduce((n,x)=>n+Number(x.amount||0),0) : income;
    const rangeExpense=custom ? expenses.filter(x=>x.type!=="income"&&inDashboardRange(x.date)).reduce((n,x)=>n+Number(x.amount||0),0) : expenseTotal;
    $("dashExtraSummary").innerHTML=`<div class="grid2"><div class="stat"><small>Da incassare (rate/pagamenti)</small><strong class="orange">${money(payments.filter(x=>getPaymentStatus(x)!=="pagato").reduce((n,x)=>n+Number(x.amount||0),0))}</strong></div><div class="stat"><small>Lavori aperti</small><strong>${appointments.filter(x=>x.status==="programmato").length}</strong></div><div class="stat"><small>Lavori completati nel periodo</small><strong>${appointments.filter(x=>x.status==="completato"&&inDashboardRange(x.date)).length}</strong></div><div class="stat"><small>Movimenti nel periodo</small><strong>${expenses.filter(x=>inDashboardRange(x.date)).length}</strong></div></div><div class="sub" style="margin-top:10px">Il netto è un saldo di cassa (entrate registrate meno uscite), non l'utile fiscale.</div>`;
    $("dashIncome")
        .textContent =
        money(rangeIncome);


    $("dashExpenses")
        .textContent =
        money(rangeExpense);


    $("dashNet")
        .textContent =
        money(
            rangeIncome-
            rangeExpense
        );


    const year =
        new Date()
        .getFullYear();


    const yearIncome =
        getIncomeForPeriod(
            "year"
        );


    const yearExpense =
        getExpensesForPeriod(
            "year"
        );


    $("yearIncome")
        .textContent =
        money(yearIncome);


    $("yearExpenses")
        .textContent =
        money(yearExpense);


    $("yearNet")
        .textContent =
        money(
            yearIncome-
            yearExpense
        );


    $("completedJobs")
        .textContent =
        appointments.filter(
            appointment =>
                appointment.status ===
                "completato"
                &&
                String(
                    appointment.date
                )
                .startsWith(
                    String(year)
                )
        ).length;


    renderDashboardAppointments();
    renderNextAppointment();
    window.dispatchEvent(new Event("igea:render"));

}



/* =====================================================
   IGEA V24 - IA GEMINI + SPESE CORRETTE
===================================================== */
let workTasks = [];
let pendingWorkTaskId = null;
let jobDocuments = [];
let pendingScans = [];

async function loadIgeaV15Data(){
    try{
        const [tasksResult,docsResult] = await Promise.all([
            supabaseClient.from("work_tasks").select("*").order("created_at",{ascending:false}),
            supabaseClient.from("job_documents").select("*").order("created_at",{ascending:false})
        ]);
        if(!tasksResult.error) workTasks = tasksResult.data || [];
        if(!docsResult.error) jobDocuments = docsResult.data || [];
    }catch(error){ console.warn("V15 addon:",error); }
}

function renderNextAppointment(){
    const box=$("nextAppointmentCard"); if(!box)return;
    const now=new Date();
    const next=appointments.filter(a=>a.status==="programmato")
      .filter(a=>new Date(`${a.date}T${a.time||"23:59"}`)>=now)
      .sort((a,b)=>(a.date+(a.time||"" )).localeCompare(b.date+(b.time||"")))[0];
    if(!next){ box.innerHTML='<div class="empty">Nessun prossimo appuntamento.</div>'; return; }
    const client=findClient(next.client_id);
    box.innerHTML=`<div class="item" style="margin-bottom:0"><div class="between"><div><div class="item-title">${escapeHTML(client?.name||"Cliente")}</div><div class="sub">${formatDate(next.date)}${next.time?" · "+escapeHTML(next.time.slice(0,5)):""}</div>${next.notes?`<div class="sub">${escapeHTML(next.notes)}</div>`:""}</div><span class="badge orange">Prossimo</span></div><div class="actions" style="flex-wrap:wrap"><button class="secondary" data-studio="site" data-target="${escapeHTML(next.id)}">Cantiere</button><button class="success" onclick="completeAppointment('${next.id}')">✓ Completa</button><button class="secondary" onclick="editProgrammedAppointment('${next.id}')">Modifica</button><button class="blue" onclick="openJobDocuments('${next.id}')"><svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h8l5 5v13H6zM14 3v6h5M9 13h7M9 17h5"/></svg> Documenti</button><button class="secondary" onclick="openAppointmentExpense('${next.id}')"><svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18v14H3zM3 10h18M7 15h4"/></svg> Entrata / Uscita</button></div></div>`;
}

function renderWorkTasks(){
    const box=$("workTasksList"); if(!box)return;
    const open=workTasks.filter(t=>t.status!=="completato");
    box.innerHTML=open.length?open.map(t=>`<div class="item" data-tap="task" data-ref="${escapeHTML(t.id)}"><div class="item-title">${escapeHTML(t.title||"Lavoro")}</div><div class="sub">${escapeHTML(t.client_name||"")}${t.notes?" · "+escapeHTML(t.notes):""}</div><div class="actions"><button class="blue" onclick="taskToAppointment('${t.id}')"><svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18v16H3zM7 3v5m10-5v5M3 10h18m-13 5h3"/></svg> Appuntamento</button><button class="secondary" data-task-edit="${escapeHTML(t.id)}">Modifica</button><button class="danger" onclick="deleteWorkTask('${t.id}')">Elimina</button></div></div>`).join(""):'<div class="empty">Nessun lavoro da eseguire.</div>';
}
function openNewWorkTask(){
    $("modalContent").innerHTML=`<h2><svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h18v13H3zM8 7V4h8v3M3 12h18m-10 0v2h2v-2"/></svg> Nuovo lavoro da eseguire</h2><label>Cliente / riferimento</label><input id="taskClient" placeholder="Nome cliente"><label>Lavoro</label><input id="taskTitle" placeholder="Es. Installare allarme"><label>Note</label><textarea id="taskNotes" placeholder="Materiale, dettagli, sopralluogo..."></textarea><div class="actions"><button class="secondary" onclick="closeModal()">Annulla</button><button class="primary" onclick="saveWorkTask()">Salva</button></div>`;
    $("modal").classList.add("modal-center"); $("modal").classList.remove("hidden");
}
async function saveWorkTask(){
    const title=$("taskTitle").value.trim(); if(!title){alert("Inserisci il lavoro da eseguire.");return;}
    const payload={title,client_name:$("taskClient").value.trim(),notes:$("taskNotes").value.trim(),status:"da_fare",user_id:currentUser?.id};
    const {data,error}=await supabaseClient.from("work_tasks").insert(payload).select().single();
    if(error){alert("Prima esegui il comando SQL V15.\n\n"+error.message);return;}
    workTasks.unshift(data); closeModal(); renderWorkTasks(); toast("Lavoro aggiunto");
}
async function deleteWorkTask(id){
    if(!confirm("Eliminare questo lavoro da eseguire?"))return;
    const {error}=await igeaTrash("work_tasks",id); if(error){alert(error.message);return;}
    workTasks=workTasks.filter(t=>String(t.id)!==String(id)); renderWorkTasks();
}
function taskToAppointment(id){
    const task=workTasks.find(t=>String(t.id)===String(id)); if(!task)return;
    resetAppointmentForm();
    pendingWorkTaskId = id;
    showPage("appointments");
    const match=clients.find(c=>(c.name||"").toLowerCase()===(task.client_name||"").toLowerCase());
    if(match){$("appointmentClient").value=match.name;$("appointmentClientId").value=match.id;} else {$("appointmentClient").value=task.client_name||"";}
    $("appointmentNotes").value=[task.title,task.notes].filter(Boolean).join("\n");
    window.workCopy?.save("appointments");
    closeModal(); window.scrollTo({top:0,behavior:"smooth"}); toast("Lavoro riportato nell'appuntamento");
}

function openIgeaAI(){
    $("modalContent").innerHTML=`
        <div class="ai-v28-toolbar">
            <div>
                <h2 style="margin:0">Assistente Igea</h2>
                <div class="sub">Assistente operativo con memoria della conversazione.</div>
            </div>
            <button class="secondary" onclick="clearIgeaAIHistory()">Nuova chat</button>
        </div>

        <div class="proBar"><button class="secondary" data-dictate="aiPrompt">Detta</button><button class="secondary" data-plan>Prepara intervento</button></div><p class="sub">Es. Domani alle 9 da Mario Rossi, preventivo 1200 euro, acconto ricevuto 300 euro.</p><div id="aiChatHistory" class="ai-v28-history"></div>

        <div id="aiResult" style="margin-top:6px"></div>

        <div class="ai-v28-composer">
            <textarea id="aiPrompt" rows="2"
                placeholder="Scrivi a Igea..."
                onkeydown="if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();runIgeaAI();}"></textarea>
            <button class="primary ai-v28-send" onclick="runIgeaAI()">Invia</button>
        </div>

        <button class="secondary" style="width:100%;margin-top:12px" onclick="closeModal()">Chiudi</button>
    `;
    $("modal").classList.add("modal-center");
    $("modal").classList.remove("hidden");
    renderIgeaAIHistory();
    setTimeout(()=>$("aiPrompt")?.focus(),100);
}

function setIgeaAIExample(value){
    if($("aiPrompt")) $("aiPrompt").value=value;
    runIgeaAI();
}

function aiNormalize(value){
    return String(value||"").toLowerCase()
        .normalize("NFD").replace(/[\u0300-\u036f]/g,"");
}

function aiMonthFromPrompt(prompt){
    const p=aiNormalize(prompt);
    const now=new Date();
    const months=["gennaio","febbraio","marzo","aprile","maggio","giugno","luglio","agosto","settembre","ottobre","novembre","dicembre"];
    let month=now.getMonth(), year=now.getFullYear();

    if(p.includes("mese scorso")){
        month--;
        if(month<0){month=11;year--;}
        return {month,year,label:`${months[month]} ${year}`};
    }

    months.forEach((name,index)=>{
        if(p.includes(name)) month=index;
    });

    const yearMatch=p.match(/\b(20\d{2})\b/);
    if(yearMatch) year=Number(yearMatch[1]);

    return {month,year,label:`${months[month]} ${year}`};
}

function aiDateInMonth(date,period){
    if(!date)return false;
    const d=new Date(date+"T00:00:00");
    return d.getFullYear()===period.year && d.getMonth()===period.month;
}

function aiMoney(value){ return money(Number(value||0)); }

function aiResultCard(title,body){
    return `<div class="item"><div class="item-title">${escapeHTML(title)}</div>${body}</div>`;
}

async function aiShowMonthlyReport(prompt){
    const period=aiMonthFromPrompt(prompt);

    const monthPayments=payments.filter(p=>
        getPaymentStatus(p)==="pagato" &&
        aiDateInMonth(p.payment_date||p.due_date,period)
    );
    const paymentsIncome=monthPayments.reduce((s,p)=>s+Number(p.amount||0),0);

    const movementsIncome=expenses.filter(e=>
        e.type==="income" && aiDateInMonth(e.date,period)
    ).reduce((s,e)=>s+Number(e.amount||0),0);

    const monthExpenses=expenses.filter(e=>
        e.type!=="income" && aiDateInMonth(e.date,period)
    );
    const expenseTotal=monthExpenses.reduce((s,e)=>s+Number(e.amount||0),0);
    const income=paymentsIncome+movementsIncome;

    const completed=appointments.filter(a=>
        a.status==="completato" && aiDateInMonth(a.date,period)
    );

    const unpaid=payments.filter(p=>
        getPaymentStatus(p)!=="pagato" && aiDateInMonth(p.due_date,period)
    );
    const unpaidTotal=unpaid.reduce((s,p)=>s+Number(p.amount||0),0);

    $("aiResult").innerHTML=`
        ${aiResultCard(`📊 Resoconto ${period.label}`,`
            <div class="grid2" style="margin-top:10px">
                <div class="stat"><small>Entrate</small><strong class="green">${aiMoney(income)}</strong></div>
                <div class="stat"><small>Spese</small><strong class="red">${aiMoney(expenseTotal)}</strong></div>
                <div class="stat"><small>Netto</small><strong class="blueText">${aiMoney(income-expenseTotal)}</strong></div>
                <div class="stat"><small>Lavori completati</small><strong>${completed.length}</strong></div>
            </div>
            <div class="sub" style="margin-top:10px">Da incassare con scadenza nel mese: <b>${aiMoney(unpaidTotal)}</b> (${unpaid.length} pagamenti).</div>
        `)}
    `;
}

async function aiShowDocuments(prompt){
    const p=aiNormalize(prompt);
    let docs=[...jobDocuments];

    const wantsInvoices=p.includes("fattur");
    const wantsMaterials=p.includes("material");
    if(wantsInvoices || wantsMaterials){
        const filtered=docs.filter(d=>{
            const n=aiNormalize(d.name);
            return (!wantsInvoices || n.includes("fatt") || n.includes("invoice")) &&
                   (!wantsMaterials || n.includes("material") || n.includes("fornit") || n.includes("fatt"));
        });
        if(filtered.length) docs=filtered;
    }

    $("aiResult").innerHTML=docs.length
        ? `<div class="sub" style="margin-bottom:8px">Ho trovato ${docs.length} documenti. I documenti non ancora classificati vengono cercati anche dal nome del PDF.</div>`+
          docs.map(d=>{
              const a=appointments.find(x=>String(x.id)===String(d.appointment_id));
              const c=findClient(d.client_id || a?.client_id);
              return aiResultCard(`📄 ${d.name}`,`
                  <div class="sub">${escapeHTML(c?.name||"Cliente")}${a?.date?" · "+formatDate(a.date):""}</div>
                  <div class="actions">
                    <button class="blue" onclick="openStoredDocument('${d.id}')">Apri</button>
                    <button class="secondary" onclick="shareStoredDocument('${d.id}')">Condividi</button>
                  </div>
              `);
          }).join("")
        : '<div class="empty">Non ho trovato documenti corrispondenti.</div>';
}

async function aiShowArticles(prompt){
    const result=await supabaseClient.from("articles").select("*").order("name",{ascending:true});
    if(result.error){
        $("aiResult").innerHTML=`<div class="empty">Errore articoli: ${escapeHTML(result.error.message)}</div>`;
        return;
    }

    const stop=new Set(["mostrami","mostra","tutti","tutte","gli","le","dei","delle","articoli","articolo","cerca","cercami","trova","catalogo"]);
    const terms=aiNormalize(prompt).split(/[^a-z0-9]+/).filter(x=>x.length>2&&!stop.has(x));
    let rows=result.data||[];

    if(terms.length){
        rows=rows.filter(a=>{
            const hay=aiNormalize(`${a.name||""} ${a.description||""} ${a.category||""}`);
            return terms.some(t=>hay.includes(t));
        });
    }

    $("aiResult").innerHTML=rows.length
        ? `<div class="sub" style="margin-bottom:8px">${rows.length} articoli trovati.</div>`+
          rows.slice(0,50).map(a=>aiResultCard(a.name||"Articolo",`
              ${a.category?`<div class="sub">${escapeHTML(a.category)}</div>`:""}
              ${a.description?`<div class="sub" style="margin-top:5px">${escapeHTML(a.description)}</div>`:""}
              ${a.price!=null?`<div style="margin-top:7px"><b>${aiMoney(a.price)}</b></div>`:""}
          `)).join("")
        : '<div class="empty">Nessun articolo trovato con questa ricerca.</div>';
}

function aiShowWorkTasks(){
    const rows=workTasks.filter(t=>t.status!=="completato");
    $("aiResult").innerHTML=rows.length
        ? rows.map(t=>aiResultCard(`🧰 ${t.title||"Lavoro"}`,`
            <div class="sub">${escapeHTML(t.client_name||"")}</div>
            ${t.notes?`<div class="sub">${escapeHTML(t.notes)}</div>`:""}
            <button class="blue" style="width:100%;margin-top:8px" onclick="taskToAppointment('${t.id}')"><svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18v16H3zM7 3v5m10-5v5M3 10h18m-13 5h3"/></svg> Crea appuntamento</button>
          `)).join("")
        : '<div class="empty">Non ci sono lavori da eseguire.</div>';
}

function aiShowUnpaid(){
    const rows=payments.filter(p=>getPaymentStatus(p)!=="pagato");
    const total=rows.reduce((s,p)=>s+Number(p.amount||0),0);
    $("aiResult").innerHTML=rows.length
        ? aiResultCard(`💳 Da incassare: ${aiMoney(total)}`,`<div class="sub">${rows.length} pagamenti ancora aperti.</div>`)+
          rows.map(p=>{
              const c=findClient(p.client_id);
              return aiResultCard(c?.name||"Cliente",`
                  <div><b>${aiMoney(p.amount)}</b></div>
                  <div class="sub">Scadenza: ${formatDate(p.due_date)}</div>
              `);
          }).join("")
        : '<div class="empty">Non risultano pagamenti aperti.</div>';
}

function aiShowNextAppointment(){
    const now=new Date();
    const a=appointments.filter(x=>x.status==="programmato")
        .filter(x=>new Date(`${x.date}T${x.time||"23:59"}`)>=now)
        .sort((x,y)=>(x.date+(x.time||"")).localeCompare(y.date+(y.time||"")))[0];

    if(!a){$("aiResult").innerHTML='<div class="empty">Nessun prossimo appuntamento.</div>';return;}
    const c=findClient(a.client_id);
    $("aiResult").innerHTML=aiResultCard(`📅 ${c?.name||"Cliente"}`,`
        <div>${formatDate(a.date)}${a.time?" · "+escapeHTML(a.time.slice(0,5)):""}</div>
        ${a.notes?`<div class="sub">${escapeHTML(a.notes)}</div>`:""}
        <div class="actions">
            <button class="success" onclick="closeModal();completeAppointment('${a.id}')">✓ Completa</button>
            <button class="secondary" onclick="closeModal();editProgrammedAppointment('${a.id}')">Modifica</button>
        </div>
    `);
}

function renderIgeaAIAnswer(answer){
    const raw=String(answer||"").replace(/\r/g,"").trim();
    const lines=raw.split("\n").map(x=>x.trim()).filter(Boolean);
    const clean=x=>String(x||"")
        .replace(/^[-*•]+\s*/,"")
        .replace(/\*\*/g,"")
        .replace(/^#+\s*/,"")
        .trim();
    const isMoney=x=>/€|\beuro\b/i.test(x||"");
    const sectionExpense=x=>/spes|uscit|costo/i.test(x||"");
    let html='<div class="ai-answer"><div class="ai-answer-head">✨ <span>Assistente Igea</span></div>';
    let sectionOpen=false, listOpen=false, introDone=false;
    const closeList=()=>{ if(listOpen){html+='</ul>';listOpen=false;} };
    const closeSection=()=>{ closeList(); if(sectionOpen){html+='</div>';sectionOpen=false;} };

    for(const original of lines){
        const line=clean(original);
        if(!line) continue;

        // Titoli/sezioni restituiti normalmente dall'IA
        const looksTitle=/^(ultimo|spese|entrate|uscite|pagamenti|appuntamenti|cliente|riepilogo|resoconto|lavori|documenti|dettagli)/i.test(line)
            && (original.includes('**') || line.endsWith(':'))
            && !/^([^:]{1,28}):\s*\S+/.test(line);
        if(looksTitle){
            closeSection();
            const title=line.replace(/:$/,"");
            const expense=sectionExpense(title);
            html+=`<div class="ai-section${expense?' expense':''}"><div class="ai-section-title">${expense?'🧾':'🔧'} <span>${escapeHTML(title)}</span></div>`;
            sectionOpen=true;
            continue;
        }

        // Campo: valore (Cliente, Data, Titolo, Note, Importo...)
        const m=line.match(/^([^:]{1,32}):\s*(.+)$/);
        if(m){
            if(!sectionOpen){html+='<div class="ai-section">';sectionOpen=true;}
            closeList();
            const label=clean(m[1]);
            const value=clean(m[2]);
            let cls='ai-value';
            if(isMoney(value)) cls += sectionExpense(label)||sectionExpense(raw.slice(Math.max(0,raw.indexOf(original)-120),raw.indexOf(original)+120)) ? ' money-negative':' money-positive';
            html+=`<div class="ai-row"><div class="ai-label">${escapeHTML(label)}</div><div class="${cls}">${escapeHTML(value)}</div></div>`;
            continue;
        }

        // Elenchi
        if(/^[-*•]\s+/.test(original)){
            if(!sectionOpen){html+='<div class="ai-section">';sectionOpen=true;}
            if(!listOpen){html+='<ul class="ai-list">';listOpen=true;}
            html+=`<li>${escapeHTML(line)}</li>`;
            continue;
        }

        // Frase introduttiva: fuori dalla card, testo normale
        closeList();
        if(!introDone && !sectionOpen){
            html+=`<div class="ai-answer-intro">${escapeHTML(line)}</div>`;
            introDone=true;
        }else{
            if(!sectionOpen){html+='<div class="ai-section">';sectionOpen=true;}
            html+=`<div class="ai-paragraph">${escapeHTML(line)}</div>`;
        }
    }
    closeSection();
    return html+'</div>';
}


/* =====================================================
   IGEA AI OPERATIVO V26
   Le scritture vengono eseguite solo dopo conferma utente.
===================================================== */
let igeaPendingAction = null;

function aiActionLabel(type){
    return ({
        create_expense:"Registra spesa",
        create_income:"Registra entrata",
        create_work_task:"Aggiungi lavoro da fare",
        create_appointment:"Crea appuntamento",
        create_client:"Crea cliente",
        create_quote:"Prepara preventivo"
    })[type] || "Conferma operazione";
}

function renderIgeaAIAction(action, answer=""){
    igeaPendingAction = action || null;
    const p = action?.payload || {};
    const type = action?.type || "";
    const rows = [];

    if(p.client_name) rows.push(["Cliente",p.client_name]);
    if(p.name) rows.push(["Nome",p.name]);
    if(p.description) rows.push(["Descrizione",p.description]);
    if(p.title) rows.push(["Titolo",p.title]);
    if(p.amount!=null) rows.push(["Importo",money(p.amount)]);
    if(p.date) rows.push(["Data",formatDate(p.date)]);
    if(p.time) rows.push(["Ora",String(p.time).slice(0,5)]);
    if(p.category) rows.push(["Categoria",p.category]);
    if(p.notes) rows.push(["Note",p.notes]);

    let items="";
    if(Array.isArray(p.items) && p.items.length){
        items = `<div class="ai-section"><div class="ai-section-title"><svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h8l5 5v13H6zM14 3v6h5M9 13h7M9 17h5"/></svg> <span>Voci preventivo</span></div>`+
        p.items.map(i=>`<div class="ai-row"><div class="ai-label">${escapeHTML(i.description||i.name||"Voce")} × ${escapeHTML(i.quantity??1)}</div><div class="ai-value money-positive">${money(i.unit_price||0)}</div></div>`).join("")+
        `</div>`;
    }

    return `
      <div class="ai-answer">
        <div class="ai-answer-head">✨ <span>Assistente Igea</span></div>
        ${answer ? `<div class="ai-answer-intro">${escapeHTML(answer)}</div>` : ""}
        <div class="ai-section">
          <div class="ai-section-title">⚡ <span>${escapeHTML(aiActionLabel(type))}</span></div>
          ${rows.map(([k,v])=>`<div class="ai-row"><div class="ai-label">${escapeHTML(k)}</div><div class="ai-value">${escapeHTML(v)}</div></div>`).join("")}
        </div>
        ${items}
        <div class="actions" style="margin-top:12px">
          <button class="secondary" onclick="cancelIgeaAction()">Annulla</button>
          <button class="primary" onclick="confirmIgeaAction()">✓ Conferma</button>
        </div>
      </div>`;
}

function cancelIgeaAction(){
    igeaPendingAction=null;
    $("aiResult").innerHTML='<div class="empty">Operazione annullata.</div>';
}

function aiFindClientByName(name){
    const n=aiNormalize(name||"");
    if(!n) return null;
    return clients.find(c=>aiNormalize(c.name)===n) ||
           clients.find(c=>aiNormalize(c.name).includes(n) || n.includes(aiNormalize(c.name))) || null;
}

async function confirmIgeaAction(){
    const action=igeaPendingAction;
    if(!action) return;
    const p=action.payload||{};
    const resultBox=$("aiResult");
    resultBox.innerHTML='<div class="empty">⏳ Eseguo l’operazione…</div>';

    try{
        let result=null;

        if(action.type==="create_expense" || action.type==="create_income"){
            const client=aiFindClientByName(p.client_name);
            if(p.client_name && !client) throw new Error("Cliente non trovato: "+p.client_name);
            const payload={
                description:String(p.description|| (action.type==="create_expense"?"Spesa":"Entrata")),
                amount:Number(p.amount||0),
                date:p.date||today(),
                category:String(p.category||""),
                notes:String(p.notes||""),
                type:action.type==="create_expense"?"expense":"income",
                client_id:client?.id||null,
                appointment_id:null
            };
            if(!(payload.amount>0)) throw new Error("Importo non valido.");
            const q=await supabaseClient.from("expenses").insert(payload).select().single();
            if(q.error) throw q.error;
            expenses.unshift(q.data); result=q.data;
        }
        else if(action.type==="create_work_task"){
            const payload={title:String(p.title||"Lavoro"),client_name:String(p.client_name||""),notes:String(p.notes||""),status:"da_fare",user_id:currentUser?.id};
            const q=await supabaseClient.from("work_tasks").insert(payload).select().single();
            if(q.error) throw q.error;
            workTasks.unshift(q.data); result=q.data;
        }
        else if(action.type==="create_appointment"){
            const client=aiFindClientByName(p.client_name);
            if(!client) throw new Error("Cliente non trovato: "+(p.client_name||""));
            const payload={client_id:client.id,date:p.date||today(),time:p.time||null,title:p.title||"Intervento",notes:p.notes||"",status:"programmato"};
            const q=await supabaseClient.from("appointments").insert(payload).select().single();
            if(q.error) throw q.error;
            appointments.push(q.data); result=q.data;
        }
        else if(action.type==="create_client"){
            const payload={name:String(p.name||"").trim(),phone:String(p.phone||""),email:String(p.email||""),address:String(p.address||""),city:String(p.city||""),notes:String(p.notes||"")};
            if(!payload.name) throw new Error("Nome cliente mancante.");
            const q=await supabaseClient.from("clients").insert(payload).select().single();
            if(q.error) throw q.error;
            clients.push(q.data); result=q.data;
        }
        else if(action.type==="create_quote"){
            // Il preventivo viene passato al modulo preventivi già esistente.
            if(typeof window.openAIQuoteDraft==="function"){
                await window.openAIQuoteDraft(p);
                igeaPendingAction=null;
                return;
            }
            throw new Error("Per completare la creazione automatica del PDF preventivo serve aggiornare anche preventivi.js.");
        }
        else throw new Error("Azione non ancora supportata: "+action.type);

        igeaPendingAction=null;
        renderAll();
        resultBox.innerHTML=`<div class="ai-section"><div class="ai-section-title">✅ <span>Operazione completata</span></div><div class="ai-answer-intro">${escapeHTML(action.success_message||"Dati salvati correttamente.")}</div></div>`;
    }catch(error){
        console.error("Azione Igea:",error);
        resultBox.innerHTML=`<div class="empty">Errore: ${escapeHTML(error?.message||String(error))}</div>`;
    }
}

/* =====================================================
   ASSISTENTE IGEA V28 - MEMORIA CONVERSAZIONE
===================================================== */

let igeaAIHistory = [];

try{
    const savedAIHistory = JSON.parse(localStorage.getItem("igeaAIHistoryV28") || "[]");
    if(Array.isArray(savedAIHistory)) igeaAIHistory = savedAIHistory.slice(-10);
}catch(_){
    igeaAIHistory = [];
}

function saveIgeaAIHistory(){
    try{
        localStorage.setItem("igeaAIHistoryV28",JSON.stringify(igeaAIHistory.slice(-10)));
    }catch(_){}
}

function addIgeaAIHistory(role,content){
    const value=String(content||"").trim();
    if(!value)return;
    igeaAIHistory.push({role,content:value});
    igeaAIHistory=igeaAIHistory.slice(-10);
    saveIgeaAIHistory();
}

function renderIgeaAIHistory(){
    const box=$("aiChatHistory");
    if(!box)return;

    const visible=igeaAIHistory.filter(item=>
        item?.role &&
        item?.content &&
        !String(item.content).startsWith("AZIONE PREPARATA:")
    );

    box.innerHTML=visible.length
        ? visible.map(item=>`
            <div class="ai-v28-msg ${item.role==="user"?"user":"assistant"}">
                ${escapeHTML(item.content)}
            </div>`).join("")
        : '<div class="empty">Ciao 👋 Dimmi cosa vuoi fare nel gestionale.</div>';

    box.scrollTop=box.scrollHeight;
}

function clearIgeaAIHistory(){
    igeaAIHistory=[];
    saveIgeaAIHistory();
    igeaPendingAction=null;
    renderIgeaAIHistory();
    if($("aiResult")) $("aiResult").innerHTML="";
    if($("aiPrompt")) $("aiPrompt").value="";
    toast("Nuova conversazione");
}

async function runIgeaAI(){
    const input=$("aiPrompt");
    const resultBox=$("aiResult");
    const userText=input?.value.trim();

    if(!userText){
        toast("Scrivi cosa vuoi sapere");
        return;
    }

    const previousHistory=[...igeaAIHistory];
    addIgeaAIHistory("user",userText);
    if(input) input.value="";
    renderIgeaAIHistory();

    resultBox.innerHTML='<div class="empty">✨ Igea sta pensando…</div>';

    try{
        const {data,error}=await supabaseClient.functions.invoke("igea-ai",{
            body:{
                message:userText,
                local_date:today(),
                timezone:Intl.DateTimeFormat().resolvedOptions().timeZone||"Europe/Rome",
                history:previousHistory
            }
        });

        if(error)throw error;
        if(data?.error)throw new Error(data.error);

        const answer=String(data?.answer||"").trim();

        if(answer){
            addIgeaAIHistory("assistant",answer);
            renderIgeaAIHistory();
        }

        if(data?.action){
            addIgeaAIHistory("assistant","AZIONE PREPARATA: "+JSON.stringify(data.action));
            resultBox.innerHTML=renderIgeaAIAction(data.action,answer);
            return;
        }

        if(!answer)throw new Error("Nessuna risposta ricevuta dall’IA.");

        resultBox.innerHTML="";
    }catch(error){
        console.error("Assistente Igea:",error);
        const message=error?.context?.body?.error || error?.message || String(error);
        resultBox.innerHTML=`<div class="empty">Errore IA: ${escapeHTML(message)}</div>`;
    }
}

let scanSession=null;

function renderPendingScans(){
    const box=$("pendingDocumentList"); if(!box)return;
    box.innerHTML=pendingScans.length
        ? pendingScans.map((x,i)=>`📄 ${escapeHTML(x.name||`Documento ${i+1}`)}`).join("<br>")
        : "Nessun documento aggiunto.";
}

function waitForOpenCV(timeout=12000){
    return new Promise(resolve=>{
        if(window.cv && cv.Mat){resolve(true);return;}
        const started=Date.now();
        const timer=setInterval(()=>{
            if(window.cv && cv.Mat){clearInterval(timer);resolve(true);}
            else if(Date.now()-started>timeout){clearInterval(timer);resolve(false);}
        },200);
    });
}

function pickDocumentFiles(callback){
    const input=document.createElement("input");
    input.type="file";
    input.accept="image/*";
    input.setAttribute("capture","environment");
    input.multiple=true;
    input.onchange=()=>{if(input.files?.length)callback([...input.files]);};
    input.click();
}

function startDocumentScan(appointmentId){
    pickDocumentFiles(files=>runScannedDocument(files,appointmentId,"completion"));
}

function startExpenseDocumentScan(){
    pickDocumentFiles(files=>runScannedDocument(files,null,"expense"));
}

async function fileToCanvas(file,maxSide=2600){
    const url=URL.createObjectURL(file);
    try{
        const img=new Image();
        await new Promise((res,rej)=>{img.onload=res;img.onerror=rej;img.src=url;});
        const scale=Math.min(1,maxSide/Math.max(img.naturalWidth,img.naturalHeight));
        const c=document.createElement("canvas");
        c.width=Math.max(1,Math.round(img.naturalWidth*scale));
        c.height=Math.max(1,Math.round(img.naturalHeight*scale));
        c.getContext("2d",{alpha:false}).drawImage(img,0,0,c.width,c.height);
        return c;
    }finally{URL.revokeObjectURL(url);}
}

function defaultScanCorners(w,h){
    const mx=w*.06,my=h*.05;
    return [{x:mx,y:my},{x:w-mx,y:my},{x:w-mx,y:h-my},{x:mx,y:h-my}];
}

function orderCorners(points){
    const c=points.reduce((a,p)=>({x:a.x+p.x/4,y:a.y+p.y/4}),{x:0,y:0});
    const p=points.map(v=>({x:Number(v.x),y:Number(v.y)}))
        .sort((a,b)=>Math.atan2(a.y-c.y,a.x-c.x)-Math.atan2(b.y-c.y,b.x-c.x));
    const first=p.reduce((best,v,i)=>v.x+v.y<p[best].x+p[best].y?i:best,0);
    return p.slice(first).concat(p.slice(0,first));
}

function scanCornersValid(points) {
    return points?.length===4 && points.every((a,i)=>{
        const b=points[(i+1)%4],c=points[(i+2)%4];
        return (b.x-a.x)*(c.y-b.y)-(b.y-a.y)*(c.x-b.x)>50;
    });
}

async function autoDetectDocument(canvas){
    const ok=await waitForOpenCV();
    if(!ok)return defaultScanCorners(canvas.width,canvas.height);

    let src,gray,blur,edges,contours,hierarchy,kernel;
    try{
        src=cv.imread(canvas);
        gray=new cv.Mat(); blur=new cv.Mat(); edges=new cv.Mat();
        cv.cvtColor(src,gray,cv.COLOR_RGBA2GRAY);
        cv.GaussianBlur(gray,blur,new cv.Size(5,5),0);
        cv.Canny(blur,edges,60,180);
        kernel=cv.Mat.ones(3,3,cv.CV_8U);
        cv.dilate(edges,edges,kernel,new cv.Point(-1,-1),1);
        contours=new cv.MatVector(); hierarchy=new cv.Mat();
        cv.findContours(edges,contours,hierarchy,cv.RETR_LIST,cv.CHAIN_APPROX_SIMPLE);

        const minArea=canvas.width*canvas.height*.12;
        let best=null,bestArea=0;
        for(let i=0;i<contours.size();i++){
            const cnt=contours.get(i);
            const area=cv.contourArea(cnt);
            if(area<minArea){cnt.delete();continue;}
            const peri=cv.arcLength(cnt,true);
            const approx=new cv.Mat();
            cv.approxPolyDP(cnt,approx,.02*peri,true);
            if(approx.rows===4 && area>bestArea && cv.isContourConvex(approx)){
                const pts=[];
                for(let r=0;r<4;r++)pts.push({x:approx.intPtr(r,0)[0],y:approx.intPtr(r,0)[1]});
                best=orderCorners(pts);bestArea=area;
            }
            approx.delete();cnt.delete();
        }
        return best||defaultScanCorners(canvas.width,canvas.height);
    }catch(e){
        console.warn("Rilevamento bordi:",e);
        return defaultScanCorners(canvas.width,canvas.height);
    }finally{
        [src,gray,blur,edges,contours,hierarchy,kernel].forEach(x=>{try{x?.delete?.()}catch{}});
    }
}

function drawScanEditor(){
    const c=$("scanEditorCanvas"); if(!c||!scanSession)return;
    const source=scanSession.canvas, ctx=c.getContext("2d");
    const maxW=Math.min(680,window.innerWidth-72), maxH=Math.min(window.innerHeight*.52,680);
    const scale=Math.min(maxW/source.width,maxH/source.height,1);
    c.width=Math.round(source.width*scale); c.height=Math.round(source.height*scale);
    c.style.width=c.width+"px";c.style.height=c.height+"px";
    ctx.drawImage(source,0,0,c.width,c.height);
    const pts=scanSession.corners.map(p=>({x:p.x*scale,y:p.y*scale}));
    ctx.save();
    ctx.fillStyle="rgba(0,0,0,.38)";ctx.fillRect(0,0,c.width,c.height);
    ctx.globalCompositeOperation="destination-out";
    ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();ctx.fill();
    ctx.globalCompositeOperation="source-over";
    ctx.lineWidth=3;ctx.strokeStyle="#22c55e";
    ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();ctx.stroke();
    pts.forEach((p,i)=>{
        ctx.beginPath();ctx.arc(p.x,p.y,9,0,Math.PI*2);ctx.fillStyle="#fff";ctx.fill();
        ctx.lineWidth=3;ctx.strokeStyle="#16834b";ctx.stroke();
        ctx.fillStyle="#111";ctx.font="bold 10px -apple-system";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(String(i+1),p.x,p.y);
    });
    ctx.restore();
    scanSession.displayScale=scale;
}

function bindScanEditor(){
    const c=$("scanEditorCanvas"); if(!c)return;
    let dragging=-1;
    const pos=e=>{
        const r=c.getBoundingClientRect(),t=e.touches?.[0]||e;
        return {x:(t.clientX-r.left)*(c.width/r.width),y:(t.clientY-r.top)*(c.height/r.height)};
    };
    const drawMagnifier=(p)=>{
        drawScanEditor();
        if(dragging<0)return;
        const ctx=c.getContext("2d"), sc=scanSession.displayScale||1;
        const source=scanSession.canvas;
        const sx=Math.max(0,Math.min(source.width,p.x/sc));
        const sy=Math.max(0,Math.min(source.height,p.y/sc));
        const radius=44, zoom=2.7;
        let mx=p.x+62,my=p.y-68;
        if(mx+radius>c.width)mx=p.x-62;
        if(my-radius<0)my=p.y+68;
        ctx.save();
        ctx.beginPath();ctx.arc(mx,my,radius,0,Math.PI*2);ctx.clip();
        ctx.fillStyle="#fff";ctx.fillRect(mx-radius,my-radius,radius*2,radius*2);
        const sw=radius*2/(zoom*sc), sh=sw;
        ctx.drawImage(source,sx-sw/2,sy-sh/2,sw,sh,mx-radius,my-radius,radius*2,radius*2);
        ctx.strokeStyle="#00a85a";ctx.lineWidth=2;
        ctx.beginPath();ctx.moveTo(mx-radius,my);ctx.lineTo(mx+radius,my);
        ctx.moveTo(mx,my-radius);ctx.lineTo(mx,my+radius);ctx.stroke();
        ctx.restore();
        ctx.beginPath();ctx.arc(mx,my,radius,0,Math.PI*2);ctx.lineWidth=4;ctx.strokeStyle="#fff";ctx.stroke();
        ctx.beginPath();ctx.arc(mx,my,radius-2,0,Math.PI*2);ctx.lineWidth=2;ctx.strokeStyle="#00a85a";ctx.stroke();
    };
    const down=e=>{
        const p=pos(e),sc=scanSession.displayScale||1;
        const pts=scanSession.corners.map(q=>({x:q.x*sc,y:q.y*sc}));
        let best=Infinity;
        pts.forEach((q,i)=>{const d=Math.hypot(q.x-p.x,q.y-p.y);if(d<best){best=d;dragging=i;}});
        if(best>38)dragging=-1;
        if(dragging>=0){e.preventDefault();drawMagnifier(p);}
    };
    const move=e=>{
        if(dragging<0)return;e.preventDefault();
        const p=pos(e),sc=scanSession.displayScale||1;
        scanSession.corners[dragging]={
            x:Math.max(0,Math.min(scanSession.canvas.width,p.x/sc)),
            y:Math.max(0,Math.min(scanSession.canvas.height,p.y/sc))
        };
        drawMagnifier(p);
    };
    const up=()=>{dragging=-1;drawScanEditor();};
    c.addEventListener("pointerdown",down);c.addEventListener("pointermove",move);
    c.addEventListener("pointerup",up);c.addEventListener("pointercancel",up);
}

async function openScanEditor(file,index,total){
    const canvas=await fileToCanvas(file,3000);

    $("modalContent").innerHTML=`
        <h2>Scanner documento</h2>
        <div style="padding:30px 12px;text-align:center">
            <div style="font-size:44px"><svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h8l5 5v13H6zM14 3v6h5M9 13h7M9 17h5"/></svg> </div>
            <div style="font-weight:800;font-size:18px;margin-top:10px">Ritaglio automatico...</div>
            <div class="sub" style="margin-top:6px">Rilevo il foglio, correggo prospettiva e ombre.</div>
        </div>`;
    $("modal").classList.add("modal-center");
    $("modal").classList.remove("hidden");

    const detected=await autoDetectDocumentPro(canvas);
    return await new Promise(resolve=>{
        scanSession={canvas,corners:detected||defaultScanCorners(canvas.width,canvas.height),previewCanvas:null,resolve,index,total};
        if(!detected){scanBackToCorners();return;}
        scanAcceptPage();
    });
}

async function autoDetectDocumentPro(canvas){
    const ok=await waitForOpenCV(4500);
    if(!ok)return null;

    let src,gray,small;
    try{
        src=cv.imread(canvas);
        gray=new cv.Mat();
        cv.cvtColor(src,gray,cv.COLOR_RGBA2GRAY);

        const maxSide=1400;
        const scale=Math.min(1,maxSide/Math.max(canvas.width,canvas.height));
        small=new cv.Mat();
        cv.resize(gray,small,new cv.Size(Math.round(canvas.width*scale),Math.round(canvas.height*scale)),0,0,cv.INTER_AREA);

        const variants=[];
        const g1=new cv.Mat(); cv.GaussianBlur(small,g1,new cv.Size(5,5),0); variants.push(g1);
        const g2=new cv.Mat(); cv.bilateralFilter(small,g2,9,60,60); variants.push(g2);

        let best=null,bestScore=-1;
        for(const base of variants){
            for(const mode of [0,1,2]){
                const edge=new cv.Mat();
                if(mode===0){
                    cv.Canny(base,edge,35,120);
                }else if(mode===1){
                    cv.adaptiveThreshold(base,edge,255,cv.ADAPTIVE_THRESH_GAUSSIAN_C,cv.THRESH_BINARY,31,9);
                }else{
                    cv.threshold(base,edge,0,255,cv.THRESH_BINARY+cv.THRESH_OTSU);
                }
                const kernel=cv.Mat.ones(5,5,cv.CV_8U);
                cv.morphologyEx(edge,edge,cv.MORPH_CLOSE,kernel,new cv.Point(-1,-1),2);

                const contours=new cv.MatVector(),hierarchy=new cv.Mat();
                cv.findContours(edge,contours,hierarchy,cv.RETR_LIST,cv.CHAIN_APPROX_SIMPLE);

                const imgArea=small.cols*small.rows;
                for(let i=0;i<contours.size();i++){
                    const cnt=contours.get(i);
                    const area=Math.abs(cv.contourArea(cnt));
                    if(area<imgArea*.055||area>imgArea*.985){cnt.delete();continue;}
                    const peri=cv.arcLength(cnt,true);
                    const approx=new cv.Mat();
                    cv.approxPolyDP(cnt,approx,.018*peri,true);
                    if(approx.rows===4 && cv.isContourConvex(approx)){
                        const pts=[];
                        for(let r=0;r<4;r++)pts.push({x:approx.intPtr(r,0)[0],y:approx.intPtr(r,0)[1]});
                        const ordered=orderCorners(pts);
                        const edgePenalty=ordered.reduce((a,p)=>a+(Math.min(p.x,p.y,small.cols-p.x,small.rows-p.y)<4?1:0),0);
                        if(scanCornersValid(ordered)&&edgePenalty<3){
                            // A bright paper interior is a better candidate than a large dark
                            // object beside it. Use the median so printed lines are not penalized.
                            const levels=[];
                            for(const u of [.25,.5,.75])for(const v of [.25,.5,.75]){
                                const xx=(1-v)*((1-u)*ordered[0].x+u*ordered[1].x)+v*((1-u)*ordered[3].x+u*ordered[2].x);
                                const yy=(1-v)*((1-u)*ordered[0].y+u*ordered[1].y)+v*((1-u)*ordered[3].y+u*ordered[2].y);
                                const x=Math.max(0,Math.min(small.cols-1,Math.round(xx)));
                                const y=Math.max(0,Math.min(small.rows-1,Math.round(yy)));
                                levels.push(small.ucharPtr(y,x)[0]);
                            }
                            levels.sort((a,b)=>a-b);
                            const score=Math.sqrt(area/imgArea)*.60+(levels[4]/255)*.40-edgePenalty*.13;
                            if(score>bestScore){bestScore=score;best=ordered;}
                        }
                    }
                    approx.delete();cnt.delete();
                }
                contours.delete();hierarchy.delete();kernel.delete();edge.delete();
            }
        }
        variants.forEach(x=>x.delete());
        if(!best)return null;
        return best.map(p=>({x:p.x/scale,y:p.y/scale}));
    }catch(e){
        console.warn("Rilevamento automatico avanzato:",e);
        return null;
    }finally{
        [src,gray,small].forEach(x=>{try{x?.delete?.()}catch{}});
    }
}

async function scanResetCorners(){
    if(!scanSession)return;
    const snap=scanSession;
    const corners=await autoDetectDocumentPro(snap.canvas);
    if(scanSession!==snap)return;
    if(corners)snap.corners=corners;
    else toast("Bordi non rilevati. Regola i quattro angoli a mano.");
    drawScanEditor();
}

function scanCancelAll(){
    if(!scanSession)return;
    const r=scanSession.resolve;scanSession=null;r(null);
}

function scanAcceptPage(){
    if(!scanSession)return;
    const originalSession=scanSession;
    if(!scanCornersValid(originalSession.corners)){toast("Posiziona i quattro angoli in ordine sul foglio.");return;}
    const result=enhanceScanCanvas(warpDocument(originalSession.canvas,originalSession.corners));
    scanSession.previewCanvas=result;
    scanSession.originalCorners=originalSession.corners.map(p=>({...p}));
    showScanFinalPreview();
}

function showScanFinalPreview(){
    if(!scanSession?.previewCanvas)return;
    const p=scanSession.previewCanvas;
    const preview=document.createElement("canvas");
    const max=900,scale=Math.min(1,max/Math.max(p.width,p.height));
    preview.width=Math.round(p.width*scale);preview.height=Math.round(p.height*scale);
    preview.getContext("2d",{alpha:false}).drawImage(p,0,0,preview.width,preview.height);
    const data=preview.toDataURL("image/jpeg",.92);
    $("modalContent").innerHTML=`
        <h2>Solo il documento</h2>
        <p class="sub">Controlla che l’anteprima contenga solo il foglio. Se serve, modifica i bordi.</p>
        <div style="background:#e9eaec;padding:14px;border-radius:16px;display:flex;justify-content:center">
          <div style="max-width:min(100%,430px);box-shadow:0 5px 22px rgba(0,0,0,.16)">
            <img src="${data}" alt="Anteprima del documento ritagliato" style="display:block;max-width:100%;max-height:52vh;object-fit:contain">
          </div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px">
          <button class="secondary" onclick="scanRetakeCurrent()"><svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h5l2-3h4l2 3h5v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0"/></svg> Rifai foto</button>
          <button class="secondary" onclick="scanBackToCorners()">⌗ Modifica bordi</button>
        </div>
        <button class="success" style="width:100%;margin-top:8px" onclick="scanConfirmPreview()">✓ Conferma pagina</button>
        <button class="danger" style="width:100%;margin-top:8px" onclick="scanCancelAll()">Annulla scansione</button>`;
}

function scanBackToCorners(){
    if(!scanSession)return;
    const {index,total}=scanSession;
    $("modalContent").innerHTML=`
        <h2>Scanner documento</h2>
        <p class="sub">Pagina ${index+1} di ${total} · trascina gli angoli con la lente di precisione.</p>
        <div style="display:flex;justify-content:center;overflow:visible;border-radius:14px;background:#111;padding:10px">
            <canvas id="scanEditorCanvas" style="max-width:100%;touch-action:none"></canvas>
        </div>
        <div style="display:flex;gap:8px;margin-top:12px">
            <button class="secondary" style="flex:1" onclick="scanResetCorners()">⌗ Automatico</button>
            <button class="secondary" style="flex:1" disabled>✨ Colore pulito</button>
            <button class="success" style="flex:1" onclick="scanAcceptPage()">✓ Anteprima</button>
        </div>
        <button class="danger" style="width:100%;margin-top:8px" onclick="scanCancelAll()">Annulla scansione</button>`;
    requestAnimationFrame(()=>{drawScanEditor();bindScanEditor();});
}

function scanConfirmPreview(){
    if(!scanSession?.previewCanvas)return;
    const result=scanSession.previewCanvas, resolve=scanSession.resolve;
    scanSession=null; resolve(result);
}

function scanRetakeCurrent(){
    if(!scanSession)return;
    const old=scanSession, resolve=old.resolve, index=old.index,total=old.total;
    pickDocumentFiles(async files=>{
        if(!files?.length)return;
        try{
            const canvas=await fileToCanvas(files[0],3000);
            const detected=await autoDetectDocumentPro(canvas);
            if(scanSession!==old)return;
            scanSession={canvas,corners:detected||defaultScanCorners(canvas.width,canvas.height),previewCanvas:null,resolve,index,total};
            if(detected)scanAcceptPage();else scanBackToCorners();
        }catch(e){if(scanSession===old)toast("Non riesco ad aprire la nuova foto.");}
    });
}

function warpDocument(source,corners){
    const p=corners;
    const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
    const rawW=Math.max(dist(p[0],p[1]),dist(p[3],p[2]));
    const rawH=Math.max(dist(p[0],p[3]),dist(p[1],p[2]));
    const scale=Math.min(1,2800/Math.max(rawW,rawH));
    const w=Math.max(2,Math.round(rawW*scale)),h=Math.max(2,Math.round(rawH*scale));

    if(window.cv && cv.Mat){
        let src,dst,srcTri,dstTri,M;
        try{
            src=cv.imread(source);dst=new cv.Mat();
            srcTri=cv.matFromArray(4,1,cv.CV_32FC2,[p[0].x,p[0].y,p[1].x,p[1].y,p[2].x,p[2].y,p[3].x,p[3].y]);
            dstTri=cv.matFromArray(4,1,cv.CV_32FC2,[0,0,w,0,w,h,0,h]);
            M=cv.getPerspectiveTransform(srcTri,dstTri);
            cv.warpPerspective(src,dst,M,new cv.Size(w,h),cv.INTER_CUBIC,cv.BORDER_REPLICATE);
            const out=document.createElement("canvas");out.width=w;out.height=h;cv.imshow(out,dst);
            return out;
        }catch(e){console.warn("Prospettiva OpenCV:",e);}
        finally{[src,dst,srcTri,dstTri,M].forEach(x=>{try{x?.delete?.()}catch{}});}
    }

    return warpScanWithoutOpenCV(source,p,w,h);
}

function warpScanWithoutOpenCV(source,p,w,h){
    // Project the whole quadrilateral, not its bounding rectangle: even without
    // OpenCV, pixels outside the sheet must not reappear in the final PDF.
    const cap=Math.min(1,1800/Math.max(w,h));
    const out=document.createElement("canvas");
    out.width=Math.max(2,Math.round(w*cap));out.height=Math.max(2,Math.round(h*cap));
    const [a,b,c,d]=p;
    const dx1=b.x-c.x,dx2=d.x-c.x,dy1=b.y-c.y,dy2=d.y-c.y;
    const dx3=a.x-b.x+c.x-d.x,dy3=a.y-b.y+c.y-d.y;
    const determinant=dx1*dy2-dx2*dy1;
    const g=(dx3*dy2-dx2*dy3)/determinant,hp=(dx1*dy3-dx3*dy1)/determinant;
    const ax=b.x-a.x+g*b.x,bx=d.x-a.x+hp*d.x;
    const ay=b.y-a.y+g*b.y,by=d.y-a.y+hp*d.y;
    const src=source.getContext("2d").getImageData(0,0,source.width,source.height).data;
    const ctx=out.getContext("2d",{alpha:false}), pixels=ctx.createImageData(out.width,out.height);
    for(let y=0;y<out.height;y++){
        const v=(y+.5)/out.height;
        for(let x=0;x<out.width;x++){
            const u=(x+.5)/out.width, z=1+g*u+hp*v;
            const sx=Math.max(0,Math.min(source.width-1,Math.floor((ax*u+bx*v+a.x)/z)));
            const sy=Math.max(0,Math.min(source.height-1,Math.floor((ay*u+by*v+a.y)/z)));
            const i=(sy*source.width+sx)*4,j=(y*out.width+x)*4;
            pixels.data[j]=src[i];pixels.data[j+1]=src[i+1];pixels.data[j+2]=src[i+2];pixels.data[j+3]=255;
        }
    }
    ctx.putImageData(pixels,0,0);
    return out;
}

function enhanceScanCanvas(canvas){
    // Scanner "Colore pulito": conserva i colori e corregge l'illuminazione del foglio.
    const out=document.createElement("canvas");
    out.width=canvas.width; out.height=canvas.height;
    if(!(window.cv && cv.Mat)){
        out.getContext("2d",{alpha:false}).drawImage(canvas,0,0);
        return out;
    }
    let src,rgb,lab,planes,L,bg,clean,merged,clahe,p1,p2,channels;
    try{
        src=cv.imread(canvas);
        rgb=new cv.Mat(); cv.cvtColor(src,rgb,cv.COLOR_RGBA2RGB);
        lab=new cv.Mat(); cv.cvtColor(rgb,lab,cv.COLOR_RGB2Lab);
        planes=new cv.MatVector(); cv.split(lab,planes);
        L=planes.get(0);
        bg=new cv.Mat();
        let k=Math.max(31,Math.round(Math.min(canvas.width,canvas.height)/18));
        if(k%2===0)k++;
        cv.GaussianBlur(L,bg,new cv.Size(k,k),0,0,cv.BORDER_REPLICATE);
        clean=new cv.Mat();
        cv.divide(L,bg,clean,255);
        clahe=new cv.CLAHE(1.35,new cv.Size(8,8));
        clahe.apply(clean,clean);
        p1=planes.get(1); p2=planes.get(2);
        channels=new cv.MatVector();
        channels.push_back(clean); channels.push_back(p1); channels.push_back(p2);
        merged=new cv.Mat(); cv.merge(channels,merged);
        cv.cvtColor(merged,rgb,cv.COLOR_Lab2RGB);
        cv.imshow(out,rgb);
        return out;
    }catch(e){
        console.warn("Pulizia scanner colore:",e);
        out.getContext("2d",{alpha:false}).drawImage(canvas,0,0);
        return out;
    }finally{
        [src,rgb,lab,planes,L,bg,clean,merged,clahe,p1,p2,channels].forEach(x=>{try{x?.delete?.()}catch{}});
    }
}

function buildScannedPDF(pages){
    const {jsPDF}=window.jspdf;
    let pdf;
    pages.forEach(({width,height,data},i)=>{
        const scale=297/Math.max(width,height),w=width*scale,h=height*scale;
        const orientation=w>h?"landscape":"portrait";
        const format=[w,h];
        if(!i)pdf=new jsPDF({unit:"mm",format,orientation,compress:true});
        else pdf.addPage(format,orientation);
        pdf.addImage(data,"JPEG",0,0,w,h,undefined,"MEDIUM");
    });
    return pdf.output("blob");
}

let documentScanBusy=false;
async function runScannedDocument(files,appointmentId,mode){
    if(documentScanBusy)return;
    documentScanBusy=true;
    const modal=$("modal"),content=$("modalContent");
    const modalClass=modal.className,savedNodes=[...content.childNodes];
    let scanned=null;
    try{
        const pages=[];
        for(let i=0;i<files.length;i++){
            const page=await openScanEditor(files[i],i,files.length);
            if(!page)return;
            pages.push({width:page.width,height:page.height,data:page.toDataURL("image/jpeg",.94)});
            page.width=page.height=1;
        }
        const label=mode==="expense"?"Scontrino o fattura":"Documento";
        const answer=prompt("Nome del PDF",label);
        if(answer===null)return;
        const name=(answer.trim().replace(/\.pdf$/i,"")||label).replace(/[^a-zA-Z0-9._ -]/g,"-")+".pdf";
        scanned={appointmentId,name,blob:buildScannedPDF(pages)};
    }catch(error){
        alert("Scansione non salvata: "+error.message);
    }finally{
        scanSession=null;documentScanBusy=false;
        content.replaceChildren(...savedNodes);modal.className=modalClass;
    }
    if(!scanned)return;
    if(mode==="completion"){
        pendingScans.push(scanned);
        renderPendingScans();
        toast("Documento pronto. Sarà salvato quando chiudi il lavoro.");
    }else if(mode==="expense"){
        offerScannedExpense(scanned,null,()=>closeModal());
    }else{
        const appointment=appointments.find(x=>String(x.id)===String(appointmentId));
        if(!appointment){toast("Lavoro non trovato. Scansione non salvata.");return;}
        try{
            await uploadPendingScans(appointment,[scanned]);
            offerScannedExpense(scanned,appointment,()=>openJobDocuments(appointment.id));
        }catch(e){alert("Errore salvataggio documento:\n"+e.message);}
    }
}

function downloadScannedDocument(doc){
    const url=URL.createObjectURL(doc.blob),link=document.createElement("a");
    link.href=url;link.download=doc.name;document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),120000);
}

function offerScannedExpense(doc,appointment,onDone,alreadyRecorded=false){
    const modal=$("modal"),content=$("modalContent");
    const note=appointment
        ? "Il PDF è nei documenti del lavoro. Vuoi registrare anche una spesa?"
        : "Il PDF non viene allegato alla spesa. Per conservarlo, premi Scarica PDF.";
    content.innerHTML=`
        <h2>Documento pronto</h2><p class="sub">${escapeHTML(note)}</p>
        <p><b>${escapeHTML(doc.name)}</b></p>
        ${alreadyRecorded?'<p class="sub">Hai già indicato una spesa nella chiusura del lavoro. Aggiungine un’altra solo se è una voce diversa.</p>':''}
        ${appointment?"":'<button type="button" class="secondary" id="scanDownloadPDF">Scarica PDF</button>'}
        <form id="scanExpenseForm">
            <label for="scanExpenseAmount">Importo in euro</label>
            <input id="scanExpenseAmount" type="number" inputmode="decimal" min="0.01" step="0.01" placeholder="0,00" required>
            <label for="scanExpenseLabel">Descrizione</label>
            <input id="scanExpenseLabel" maxlength="160" placeholder="Es. materiale elettrico" required>
            <label for="scanExpenseDate">Data</label>
            <input id="scanExpenseDate" type="date" value="${today()}" required>
            <label for="scanExpenseCategory">Categoria (facoltativa)</label>
            <input id="scanExpenseCategory" maxlength="100" placeholder="Es. Materiale">
            <p id="scanExpenseError" class="sub" role="status"></p>
            <button type="submit" class="primary" id="scanExpenseSave">Conferma e salva spesa</button>
            <button type="button" class="secondary" id="scanExpenseSkip">${appointment?"Tieni solo il documento":"Chiudi senza registrare"}</button>
        </form>`;
    modal.classList.add("modal-center");modal.classList.remove("hidden");
    const form=$("scanExpenseForm"),save=$("scanExpenseSave"),skip=$("scanExpenseSkip"),errorBox=$("scanExpenseError");
    $("scanDownloadPDF")?.addEventListener("click",()=>downloadScannedDocument(doc));
    let saving=false;
    skip.addEventListener("click",()=>{if(!saving)onDone();});
    form.addEventListener("submit",async event=>{
        event.preventDefault();
        if(saving||!form.reportValidity())return;
        const amount=Number($("scanExpenseAmount").value),description=$("scanExpenseLabel").value.trim();
        if(!Number.isFinite(amount)||amount<=0||!description){errorBox.textContent="Inserisci importo e descrizione.";return;}
        const payload={type:"expense",amount,description,date:$("scanExpenseDate").value,
            category:$("scanExpenseCategory").value.trim(),notes:"",
            client_id:appointment?.client_id||null,appointment_id:appointment?.id||null};
        saving=true;save.disabled=skip.disabled=true;errorBox.textContent="";
        try{
            const {data,error}=await supabaseClient.from("expenses").insert(payload).select().single();
            if(error)throw error;
            expenses.unshift(data);
        }catch(e){
            saving=false;save.disabled=skip.disabled=false;
            errorBox.textContent="Spesa non confermata: "+(e.message||"controlla la connessione.");
            return;
        }
        try{
            renderAll();
            if(appointment){onDone();return;}
            content.innerHTML=`
                <h2>Spesa salvata</h2>
                <p class="sub">Il PDF non è allegato alla spesa. Puoi ancora scaricarlo prima di chiudere.</p>
                <p><b>${escapeHTML(doc.name)}</b></p>
                <button type="button" class="primary" id="scanDownloadSavedPDF">Scarica PDF</button>
                <button type="button" class="secondary" id="scanExpenseDone">Chiudi</button>`;
            $("scanDownloadSavedPDF").addEventListener("click",()=>downloadScannedDocument(doc));
            $("scanExpenseDone").addEventListener("click",onDone);
        }finally{toast("Spesa salvata.");}
    });
}

async function uploadPendingScans(appointment,selected=pendingScans.filter(x=>String(x.appointmentId)===String(appointment.id))){
    for(const doc of selected){
        const path=`${currentUser?.id}/${appointment.client_id}/${appointment.id}/${Date.now()}-${doc.name}`;
        const up=await supabaseClient.storage.from("job-documents").upload(path,doc.blob,{contentType:"application/pdf",upsert:false});
        if(up.error)throw up.error;
        const row={appointment_id:appointment.id,client_id:appointment.client_id,name:doc.name,storage_path:path,mime_type:"application/pdf",user_id:currentUser?.id};
        const ins=await supabaseClient.from("job_documents").insert(row).select().single();
        if(ins.error)throw ins.error;
        jobDocuments.unshift(ins.data);
        pendingScans=pendingScans.filter(x=>x!==doc);
    }
    return selected;
}


function formatDocumentDate(value){
    if(!value)return "";
    const d=new Date(value);
    if(Number.isNaN(d.getTime()))return "";
    return d.toLocaleDateString("it-IT",{
        day:"2-digit",
        month:"2-digit",
        year:"numeric"
    });
}

function documentJobLabel(appointment){
    if(!appointment)return "Lavoro non disponibile";
    const parts=[];
    if(appointment.date)parts.push(formatDate(appointment.date));
    if(appointment.time)parts.push(String(appointment.time).slice(0,5));
    if(appointment.notes)parts.push(appointment.notes);
    return parts.filter(Boolean).join(" · ") || "Lavoro";
}

function openAllDocuments(){
    const docs=[...jobDocuments].sort((a,b)=>
        String(b.created_at||"").localeCompare(String(a.created_at||""))
    );

    $("modalContent").innerHTML=`
        <h2><svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h8l5 5v13H6zM14 3v6h5M9 13h7M9 17h5"/></svg> Documenti</h2>
        <div class="sub" style="margin-bottom:14px">
            ${docs.length} ${docs.length===1?"documento caricato":"documenti caricati"}
        </div>

        <div id="allDocumentsBox">
            ${docs.length ? docs.map(doc=>{
                const client=findClient(doc.client_id);
                const appointment=appointments.find(a=>
                    String(a.id)===String(doc.appointment_id)
                );

                return `
                    <div class="item">
                        <div class="between" style="align-items:flex-start">
                            <div style="min-width:0">
                                <div class="item-title"><svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h8l5 5v13H6zM14 3v6h5M9 13h7M9 17h5"/></svg> ${escapeHTML(doc.name||"Documento")}</div>
                                <div class="sub">
                                    <svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18v16H3zM7 3v5m10-5v5M3 10h18m-13 5h3"/></svg> ${escapeHTML(formatDocumentDate(doc.created_at)||"Data non disponibile")}
                                </div>
                                <div class="sub">
                                    <svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21v-2a8 6 0 0 1 16 0v2"/></svg> ${escapeHTML(client?.name||"Cliente non disponibile")}
                                </div>
                                <div class="sub">
                                    <svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h18v13H3zM8 7V4h8v3M3 12h18m-10 0v2h2v-2"/></svg> ${escapeHTML(documentJobLabel(appointment))}
                                </div>
                            </div>
                        </div>

                        <div class="actions">
                            <button class="blue" onclick="openStoredDocument('${doc.id}')">Apri</button>
                            <button class="secondary" onclick="shareStoredDocument('${doc.id}')">Condividi</button>
                            <button class="danger" onclick="deleteStoredDocumentFromArchive('${doc.id}')">Elimina</button>
                        </div>
                    </div>
                `;
            }).join("") : '<div class="empty">Nessun documento caricato.</div>'}
        </div>

        <button class="secondary" style="width:100%" onclick="closeModal()">Chiudi</button>
    `;

    $("modal").classList.add("modal-center");
    $("modal").classList.remove("hidden");
}

async function deleteStoredDocumentFromArchive(id){
    const d=jobDocuments.find(x=>String(x.id)===String(id));
    if(!d || !confirm("Eliminare questo documento?"))return;

    const del=await igeaTrash("job_documents",id);

    if(del.error){
        alert(del.error.message);
        return;
    }

    jobDocuments=jobDocuments.filter(x=>String(x.id)!==String(id));
    openAllDocuments();
    toast("Documento eliminato");
}

async function openJobDocuments(appointmentId){
    const docs=jobDocuments.filter(d=>String(d.appointment_id)===String(appointmentId));
    $("modalContent").innerHTML=`${igeaCards.bar("detail",appointmentId)}<h2>Documenti allegati</h2><button class="blue" style="width:100%;margin-bottom:12px" onclick="galleryForJob('${appointmentId}')"><svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h5l2-3h4l2 3h5v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0"/></svg> Aggiungi foto alla galleria cliente</button><button class="blue" style="width:100%;margin-bottom:12px" onclick="startDocumentScanAndUpload('${appointmentId}')"><svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h5l2-3h4l2 3h5v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0"/></svg> Scansiona e aggiungi documento</button><div id="jobDocsBox">${docs.length?docs.map(d=>`<div class="item" data-tap="file" data-ref="${escapeHTML(d.id)}"><b>${escapeHTML(d.name)}</b><div class="actions"><button class="blue" onclick="openStoredDocument('${d.id}')">Apri</button><button class="secondary" onclick="shareStoredDocument('${d.id}')">Condividi</button><button class="danger" onclick="deleteStoredDocument('${d.id}')">Elimina</button></div></div>`).join(""):'<div class="empty">Nessun documento allegato.</div>'}</div><button class="secondary" style="width:100%" onclick="closeModal()">Chiudi</button>`;
    $("modal").classList.add("modal-center");$("modal").classList.remove("hidden");
}

async function signedDocumentUrl(doc){
    const {data,error}=await supabaseClient.storage.from("job-documents").createSignedUrl(doc.storage_path,300);
    if(error)throw error; return data.signedUrl;
}
async function openStoredDocument(id){try{const d=jobDocuments.find(x=>String(x.id)===String(id));if(!d)return;window.open(await signedDocumentUrl(d),"_blank");}catch(e){alert(e.message)}}
async function shareStoredDocument(id){try{const d=jobDocuments.find(x=>String(x.id)===String(id));if(!d)return;const url=await signedDocumentUrl(d);if(navigator.share)await navigator.share({title:d.name,url});else window.open(url,"_blank");}catch(e){if(e?.name!=="AbortError")alert(e.message)}}
async function deleteStoredDocument(id){
    const d=jobDocuments.find(x=>String(x.id)===String(id));if(!d||!confirm("Eliminare questo documento?"))return;
    const del=await igeaTrash("job_documents",id);if(del.error){alert(del.error.message);return;}
    jobDocuments=jobDocuments.filter(x=>String(x.id)!==String(id));openJobDocuments(d.appointment_id);
}
function openAppointmentExpense(appointmentId){
    const appointment=appointments.find(a=>String(a.id)===String(appointmentId));
    if(!appointment){toast("Appuntamento non trovato");return;}
    const client=findClient(appointment.client_id);

    $("modalContent").innerHTML=`
        <h2><svg class="sIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18v14H3zM3 10h18M7 15h4"/></svg> Registra entrata o uscita</h2>
        <div class="sub" style="margin-bottom:10px">
            ${escapeHTML(client?.name||"Cliente")} · ${formatDate(appointment.date)}
        </div>
        ${jobMovementPreview(appointmentId)}
        <label>Tipo di movimento</label>
        <select id="quickExpenseType"><option value="expense">Uscita</option><option value="income">Entrata</option></select>
        <label>Importo</label>
        <input id="quickExpenseAmount" type="number" inputmode="decimal" min="0" step="0.01" placeholder="0,00">
        <label>Descrizione</label>
        <input id="quickExpenseNotes" placeholder="Es. materiale elettrico, telecamere, cavo...">
        <label>Data movimento</label>
        <input id="quickExpenseDate" type="date" value="${today()}">
        <button class="primary" style="width:100%" onclick="saveAppointmentExpense('${appointmentId}')">Salva movimento</button>
        <button class="secondary" style="width:100%;margin-top:8px" onclick="closeModal()">Annulla</button>
    `;
    $("modal").classList.add("modal-center");
    $("modal").classList.remove("hidden");
}

async function saveAppointmentExpense(appointmentId){
    const appointment=appointments.find(a=>String(a.id)===String(appointmentId));
    if(!appointment)return;
    const amount=Number(String($("quickExpenseAmount")?.value||"").replace(",","."));
    const type=$("quickExpenseType")?.value==="income"?"income":"expense";
    const notes=$("quickExpenseNotes")?.value.trim()||(type==="income"?"Entrata lavoro":"Spesa lavoro");
    const date=$("quickExpenseDate")?.value||today();
    if(!amount || amount<=0){toast("Inserisci l'importo della spesa");return;}

    // Uses the same expenses table already used by the gestionale.
    const payload={
        description:notes,
        amount,
        date,
        category:type==="income"?"Entrata lavoro":"Spesa lavoro",
        notes:"",
        type,
        client_id:appointment.client_id,
        appointment_id:appointment.id
    };

    const result=await supabaseClient.from("expenses").insert(payload).select().single();

    if(result.error){alert("Errore salvataggio spesa:\n"+result.error.message);return;}
    expenses.unshift(result.data);
    closeModal();
    renderAll();
    toast("Movimento salvato senza completare il lavoro");
}

function startDocumentScanAndUpload(appointmentId){
    pickDocumentFiles(files=>runScannedDocument(files,appointmentId,"job"));
}

document.querySelectorAll("[data-scan]").forEach(button=>button.addEventListener("click",()=>window.startExpenseDocumentScan()));

function openAppointmentFromNotification(){
    const params=new URLSearchParams(location.search); const id=params.get("appointment"); if(!id)return;
    const a=appointments.find(x=>String(x.id)===String(id));
    history.replaceState({},"",location.pathname);
    if(!a){showPage("dashboard");toast("Appuntamento non trovato");return;}
    showPage("appointments");
    if(a.status==="programmato") setTimeout(()=>editProgrammedAppointment(a.id),150);
}
navigator.serviceWorker?.addEventListener("message",event=>{if(event.data?.type==="OPEN_APPOINTMENT"&&event.data.appointmentId){const a=appointments.find(x=>String(x.id)===String(event.data.appointmentId));if(a){showPage("appointments");if(a.status==="programmato")editProgrammedAppointment(a.id);}}});

/* =====================================================
   DATE
===================================================== */

function setDefaultDates(){

    if(
        !$("appointmentDate").value
    ){

        $("appointmentDate")
            .value =
            today();

    }


    if(
        !$("expenseDate").value
    ){

        $("expenseDate")
            .value =
            today();

    }

}


/* =====================================================
   MODALE
===================================================== */

function closeModal(){
    window.flow?.release();

    $("modal")
        .classList
        .add("hidden");

    $("modal")
        .classList
        .remove("modal-center");

}


/* =====================================================
   RENDER GENERALE
===================================================== */

function renderAll(){

    renderDashboard();

    renderClients();

    renderAppointments();

    renderPayments();

    refreshExpenseClients();

    refreshExpenseJobs();

    renderExpenses();

    renderWorkTasks();
    renderNextAppointment();
    window.dispatchEvent(new Event("igea:render"));

}


/* =====================================================
   AVVIO
===================================================== */

init().catch(error => {
    console.error("Avvio Igea:", error);
    document.getElementById("loginScreen").classList.remove("hidden");
    document.getElementById("loginMessage").textContent = "Connessione non riuscita. Controlla la rete e riprova.";
});
