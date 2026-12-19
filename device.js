/* Optional device screen lock. Supabase login remains the account authentication. */
(()=>{
"use strict";
const key=id=>"igea.device."+id;
const random=()=>crypto.getRandomValues(new Uint8Array(32));
const encode=a=>btoa(String.fromCharCode(...new Uint8Array(a)));
const decode=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));
const supported=()=>window.isSecureContext&&window.PublicKeyCredential&&navigator.credentials;
function record(id){return localStorage.getItem(key(id));}
async function verify(id){
 const credential=JSON.parse(record(id)),challenge=random();
 const auth=await navigator.credentials.get({publicKey:{challenge,userVerification:"required",timeout:60000,
  allowCredentials:[{type:"public-key",id:decode(credential.id),transports:["internal"]}]}});
 const {clientDataJSON,authenticatorData,signature}=auth.response;
 const client=JSON.parse(new TextDecoder().decode(clientDataJSON));
 const a=new Uint8Array(authenticatorData),rp=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(location.hostname));
 if(encode(auth.rawId)!==credential.id||client.type!=="webauthn.get"||client.origin!==location.origin||
  client.challenge!==encode(challenge).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"")||
  (a[32]&5)!==5||encode(a.slice(0,32))!==encode(rp))throw Error("Verifica non valida");
 const pub=await crypto.subtle.importKey("spki",decode(credential.pub),{name:"ECDSA",namedCurve:"P-256"},false,["verify"]);
 const bytes=new Uint8Array(signature),size=bytes[3],pos=4+size,raw=new Uint8Array(64);
 for(const [index,n,offset] of [[4,size,0],[pos+2,bytes[pos+1],32]]){
  if(!n||n>33||index+n>bytes.length)throw Error("Firma non valida");
  const part=bytes.slice(index,index+n).slice(-32);
  raw.set(part,offset+32-part.length);
 }
 const signed=new Uint8Array(a.length+32);signed.set(a);
 signed.set(new Uint8Array(await crypto.subtle.digest("SHA-256",clientDataJSON)),a.length);
 if(!await crypto.subtle.verify({name:"ECDSA",hash:"SHA-256"},pub,raw,signed))throw Error("Firma non valida");
}
let active=false,hiddenAt=0,pending=null;
function lock(id){
 if(!id||!record(id))return Promise.resolve();
 if(pending)return pending;
 const d=document.createElement("dialog");d.id="deviceLock";
 d.innerHTML='<div><img src="assets/igea-ii-180.png" width="46" alt=""><h2>IGEA IMPIANTI</h2><p>Schermata bloccata</p><button class="primary">Sblocca con il dispositivo</button><button class="secondary">Esci e accedi con password</button></div>';
 document.body.append(d);d.oncancel=e=>e.preventDefault();
 d.onkeydown=e=>e.stopPropagation();d.showModal();
 pending=new Promise(resolve=>{
  const [unlock,exit]=d.querySelectorAll("button");
  unlock.onclick=async()=>{
   try{active=true;unlock.disabled=true;await verify(id);d.close();d.remove();pending=null;hiddenAt=0;resolve();}
   catch{d.querySelector("p").textContent="Verifica non completata. Riprova.";}
   finally{active=false;unlock.disabled=false;}
  };
  exit.onclick=async()=>{
   const r=await supabaseClient.auth.signOut({scope:"local"});
   if(r.error){d.querySelector("p").textContent="Uscita non riuscita. Riprova.";return;}
   location.reload();
  };
 });
 return pending;
}
window.igeaDevice={lock,has:id=>!!record(id),configure:async user=>{
 if(!supported())throw Error("Verifica del dispositivo non disponibile qui.");
 if(active)return;
 active=true;
 try{
  if(record(user.id)){await verify(user.id);localStorage.removeItem(key(user.id));return;}
  const cred=await navigator.credentials.create({publicKey:{
    challenge:random(),rp:{name:"IGEA Impianti",id:location.hostname},
    user:{id:new TextEncoder().encode(user.id),name:user.email||"IGEA",displayName:"IGEA Impianti"},
    pubKeyCredParams:[{alg:-7,type:"public-key"}],authenticatorSelection:{authenticatorAttachment:"platform",userVerification:"required",residentKey:"preferred"},
    timeout:60000,attestation:"none"}});
  const pub=cred.response.getPublicKey?.();
  if(!pub)throw Error("Dispositivo non supportato");
  localStorage.setItem(key(user.id),JSON.stringify({id:encode(cred.rawId),pub:encode(pub)}));
 }finally{active=false;}
}};
document.addEventListener("visibilitychange",()=>{
 if(!document.hidden)document.documentElement.removeAttribute("data-private");
 if(active||!currentUser||!record(currentUser.id))return;
 if(document.hidden){hiddenAt=Date.now();document.documentElement.setAttribute("data-private","");}
 else if(hiddenAt&&Date.now()-hiddenAt>=60000)lock(currentUser.id);
});
})();
