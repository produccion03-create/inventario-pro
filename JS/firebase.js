import {
    initializeApp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";

import {
    getFirestore,
    collection,
    addDoc as firebaseAddDoc,
    getDoc,
    getDocs,
    getDocsFromServer,
    query,
    where,
    orderBy,
    doc,
    updateDoc as firebaseUpdateDoc,
    deleteDoc as firebaseDeleteDoc,
    setDoc as firebaseSetDoc,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

import {
    getAuth,
    signInAnonymously
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";


const firebaseConfig = {

    apiKey: "AIzaSyCfSzNFaAl3fEe8DCwLse1f-OxXXufO_Kk",

    authDomain: "inventario-pro-9acde.firebaseapp.com",

    projectId: "inventario-pro-9acde",

    storageBucket: "inventario-pro-9acde.firebasestorage.app",

    messagingSenderId: "987898985060",

    appId: "1:987898985060:web:29cf410d0a0199199abd71"

};


const app = initializeApp(firebaseConfig);

const db = getFirestore(app);

const auth = getAuth(app);


/*
==========================================================
AUTENTICACIÓN
==========================================================
*/

const autenticacion = signInAnonymously(auth)
    .then(() => {

        console.log("✅ Firebase autenticado");

    })
    .catch((error) => {

        console.error(
            "❌ Error de autenticación:",
            error
        );

        throw error;

    });


// Invalidación tras cambios confirmados; las pantallas de escritura siguen usando Firestore.
function invalidarSiStock(ref){
    const nombre=ref?.path?.split("/")[0];
    if(nombre!=="productos"&&nombre!=="movimientos")return;
    invalidarVistasStock();
}
export function invalidarVistasStock(){
    try{localStorage.setItem("inventarioStockActualizado",Date.now()+":"+Math.random());}catch{}
}
async function addDoc(...args){const r=await firebaseAddDoc(...args);invalidarSiStock(args[0]);return r;}
async function updateDoc(...args){const r=await firebaseUpdateDoc(...args);invalidarSiStock(args[0]);return r;}
async function deleteDoc(...args){const r=await firebaseDeleteDoc(...args);invalidarSiStock(args[0]);return r;}
async function setDoc(...args){const r=await firebaseSetDoc(...args);invalidarSiStock(args[0]);return r;}

export {
    db,
    auth,
    autenticacion,

    collection,
    addDoc,
    getDoc,
    getDocs,
    getDocsFromServer,
    query,
    where,
    orderBy,
    doc,
    updateDoc,
    deleteDoc,
    setDoc,
    serverTimestamp
};