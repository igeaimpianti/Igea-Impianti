/* Cache application files only. Supabase records, credentials and documents are never cached. */
const SHELL_CACHE = "igea-pro-shell-ii-20261221-garanzia";
const SHELL_FILES = ["./cards.css?v=ii-20261220-19","./cards.js?v=ii-20261220-19","./flow.css?v=ii-20261220-18","./flow.js?v=ii-20261220-18","./energia.css?v=17","./assets/energia.svg","./azienda.css?v=ii-20261220-16","./azienda.js?v=ii-20261220-18","./custodia.js?v=ii-20261220-16","./officina.js?v=ii-20261220-18","./officina.css?v=ii-20261219-13","./assets/linee-ii.svg","./platinum.css?v=ii-20261219-12","./platinum.js?v=ii-20261220-19","./assets/igea-original.png","./assets/igea-ii-180.png","./assets/igea-ii-192.png","./assets/igea-ii-512.png","./vault.js?v=1","./recovery.js?v=ii-20261219-13","./studio.css?v=ii-20261219-12","./device.js?v=ii-20261219-11","./sync.js?v=ii-20261220-18","./studio.js?v=ii-20261220-19","./assets/album-zip.js?v=1","./pro.js?v=ii-20261221-garanzia","./pro.css?v=ii-20261219-12","./", "./index.html", "./manifest.json?v=ii-20261219-11", "./assets/igea-mark.svg", "./icon.png", "./assets/components.css?v=ii-20261219-12", "./igea-pro.css?v=ii-20261219-12", "./igea-refined.css?v=ii-20261219-12", "./igea-jobs.css?v=ii-20261219-12", "./app.js?v=ii-20261221-scan-pdf", "./preventivi.js?v=20261219-1", "./igea-pro-ui.js?v=ii-20261221-scan", "./igea-jobs.js?v=ii-20261220-19", "./igea-gallery.js?v=ii-20261219-12", "./assets/igea-logo-bianco.svg?v=1"];
self.addEventListener("install", event => {
    event.waitUntil(caches.open(SHELL_CACHE).then(cache => cache.addAll(SHELL_FILES)));
    self.skipWaiting();
});
self.addEventListener("activate", event => {
    event.waitUntil((async () => {
        const names = await caches.keys();
        await Promise.all(names.filter(name => name.startsWith("igea-pro-shell-") && name !== SHELL_CACHE).map(name => caches.delete(name)));
        await self.clients.claim();
    })());
});
self.addEventListener("fetch", event => {
    const request = event.request;
    const url = new URL(request.url);
    if (request.method !== "GET" || url.origin !== self.location.origin) return;
    // Serve versioned static assets from cache and navigation from the network; no generic API or document interception.
    const shellURLs = SHELL_FILES.concat("./logo-preventivo.png?v=1").map(path => new URL(path, self.registration.scope).href);
    if (request.mode !== "navigate" && !shellURLs.includes(url.href)) return;
    event.respondWith((async () => {
        const cache = await caches.open(SHELL_CACHE);
        try {
            if(request.mode!=="navigate" && url.searchParams.has("v")){
                const cached=await cache.match(request);
                if(cached)return cached;
            }
            const response = await fetch(request, {cache:"no-store"});
            if(response.status>=500)throw Error("Servizio temporaneamente non disponibile");
            if (response.ok && shellURLs.includes(url.href)) await cache.put(request, response.clone());
            return response;
        } catch (error) {
            const cached = await cache.match(request);
            if (cached) return cached;
            if (request.mode === "navigate") return (await cache.match(new URL("./index.html", self.registration.scope).href)) || Response.error();
            return Response.error();
        }
    })());
});

const APP_SCOPE = self.registration.scope;

self.addEventListener("push", event => {
    let data = {};

    try {
        data = event.data ? event.data.json() : {};
    } catch {
        data = {
            body: event.data?.text() || "Nuovo promemoria"
        };
    }

    const appointmentId =
        data.appointmentId ||
        data.appointment_id ||
        data.id ||
        null;

    event.waitUntil(
        self.registration.showNotification(
            data.title || "Igea Impianti",
            {
                body:
                    data.body ||
                    "Promemoria appuntamento",

                icon:
                    "./assets/igea-ii-192.png",

                badge:
                    "./assets/igea-ii-192.png",

                tag:
                    data.tag ||
                    (
                        appointmentId
                        ? `igea-appointment-${appointmentId}`
                        : "igea-appointment"
                    ),

                renotify: true,

                data: {
                    appointmentId
                }
            }
        )
    );
});


self.addEventListener(
    "notificationclick",
    event => {

        event.notification.close();

        event.waitUntil(
            (async () => {

                const appointmentId =
                    event.notification
                    .data
                    ?.appointmentId ||
                    null;

                /*
                 * IMPORTANTE:
                 * usiamo lo scope reale della PWA.
                 * In questo modo funziona anche
                 * dentro una cartella GitHub Pages.
                 */
                const target =
                    new URL(
                        "./",
                        APP_SCOPE
                    );

                if(appointmentId){

                    target.searchParams.set(
                        "appointment",
                        appointmentId
                    );

                }


                const windows =
                    await clients.matchAll({
                        type:"window",
                        includeUncontrolled:true
                    });


                for(
                    const windowClient
                    of windows
                ){

                    if(
                        windowClient.url.startsWith(APP_SCOPE) &&
                        "focus" in windowClient
                    ){

                        await windowClient
                            .focus();


                        if(
                            appointmentId &&
                            "postMessage"
                            in windowClient
                        ){

                            windowClient
                                .postMessage({
                                    type:
                                        "OPEN_APPOINTMENT",

                                    appointmentId
                                });

                        }else if(
                            "navigate"
                            in windowClient
                        ){

                            await windowClient
                                .navigate(
                                    target.href
                                );

                        }

                        return;

                    }

                }


                if(
                    clients.openWindow
                ){

                    await clients
                        .openWindow(
                            target.href
                        );

                }

            })()
        );

    }
);
