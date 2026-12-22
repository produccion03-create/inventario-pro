import {movimientosActivos,movimientosAnulados} from "./estado-movimientos.js?v=20261221r8";
import {productosActivos,productosArchivados} from "./catalogo-activo.js?v=20261222r9";
// Caché breve de consultas de SOLO LECTURA. Nunca se usa para autorizar escrituras.
import {autenticacion,auth,db,collection,getDocsFromServer} from "./firebase.js?v=20261217r4";
const TTL=60000, prefijo="inventario-vista-v3:", memoria=new Map(), solicitudes=new Map();
const recarga=globalThis.performance?.getEntriesByType?.("navigation")?.[0]?.type==="reload";
const consultadas=new Set();
export const TOKEN_STOCK="inventarioStockActualizado";
const token=()=>{try{return localStorage.getItem(TOKEN_STOCK)||"";}catch{return null;}};
const clave=(nombre)=>prefijo+auth.currentUser?.uid+":"+nombre;
export function vigente(v){const t=token();return !!v&&t!==null&&v.token===t&&Date.now()-v.fecha<TTL;}
function recuperar(k){
 if(memoria.has(k))return memoria.get(k);
 try{const v=JSON.parse(sessionStorage.getItem(k)||"null");if(v&&Array.isArray(v.filas)){memoria.set(k,v);return v;}}catch{}
 return null;
}
function guardar(k,v){
 memoria.set(k,v);
 try{sessionStorage.setItem(k,JSON.stringify(v));}catch{/* almacenamiento lleno: solo memoria */}
}
export async function leerVista(nombre,{forzar=false}={}){
 await autenticacion;
 const k=clave(nombre),v=recuperar(k);
 const primera= !consultadas.has(k);consultadas.add(k);
 if(!forzar&&!(recarga&&primera)&&vigente(v))return v;
 if(solicitudes.has(k))return solicitudes.get(k);
 const tarea=(async()=>{
  for(let intento=0;intento<2;intento++){
   const sello=token();
   const snap=await getDocsFromServer(collection(db,nombre));
   const filas=snap.docs.map(d=>({...d.data(),id:d.id}));
   const nuevo={filas:nombre==="movimientos"?movimientosActivos(filas):nombre==="productos"?productosActivos(filas):filas,fecha:Date.now(),token:sello};
   if(nombre==="movimientos")nuevo.anulados=movimientosAnulados(filas);
   if(nombre==="productos")nuevo.archivados=productosArchivados(filas);
   if(token()===sello){guardar(k,nuevo);return nuevo;}
  }
  throw Error("El inventario cambió durante la consulta. Pulsa Actualizar.");
 })();
 solicitudes.set(k,tarea);
 try{return await tarea;}finally{solicitudes.delete(k);}
}
export function fechaMovimiento(f){
 if(f?.toDate)return f.toDate();
 if(f?.seconds!=null)return new Date(f.seconds*1000+(f.nanoseconds||0)/1e6);
 return new Date(f);
}
// Estado visible: nunca aparentar que una lectura fallida o antigua es actual.
export function barraLectura(refrescar){
 const cont=document.createElement("div");
 cont.className="estado-lectura";
 const aviso=document.createElement("span");
 aviso.setAttribute("role","status");aviso.textContent="Consultando datos…";
 const btn=document.createElement("button");btn.type="button";btn.textContent="Actualizar datos";
 btn.onclick=()=>refrescar(true);
 cont.append(aviso,btn);
 const titulo=document.querySelector("main h1")||document.querySelector("h1");
 titulo?.insertAdjacentElement("afterend",cont);
 let ultimo=null, fallo=null;
 function estado(){
  if(fallo){aviso.textContent=fallo;return;}
  if(!ultimo)return;
  aviso.textContent=(vigente(ultimo)?"Consultado: ":"Datos de la última consulta: ")+new Date(ultimo.fecha).toLocaleTimeString("es-ES")+" · "+(vigente(ultimo)?"Válido hasta 1 min; actualizar si hay cambios en otro equipo.":"Pulsa Actualizar para comprobar el stock.");
 }
 const intervalo=setInterval(estado,15000);
 let temporizador;
 const cambio=e=>{if(e.key!==TOKEN_STOCK)return;estado();clearTimeout(temporizador);if(document.visibilityState==="visible")temporizador=setTimeout(()=>refrescar(false),4000);};
 window.addEventListener("storage",cambio);
 window.addEventListener("pagehide",()=>{clearInterval(intervalo);clearTimeout(temporizador);},{once:true});
 return {
  inicio(){btn.disabled=true;aviso.textContent="Consultando datos…";},
  fin(v){ultimo=v;fallo=null;btn.disabled=false;estado();},
  error(e){fallo="No se pudo actualizar. "+(ultimo?"Se muestra la última consulta. ":"")+(e?.code==="resource-exhausted"?"Límite de Firebase agotado.":e?.message||"Error de conexión.");btn.disabled=false;estado();},
 };
}
