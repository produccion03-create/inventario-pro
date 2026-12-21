import {autenticacion,db,collection,doc,getDocsFromServer,serverTimestamp,invalidarVistasStock} from "./firebase.js?v=20261217r4";
import {runTransaction} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {movimientosDeEntradas,movimientosAnulados,firmaMovimiento} from "./estado-movimientos.js?v=20261221r8";

export async function cambiarAnulacion(previstos,{restaurar=false,grupo=null}={}){
 await autenticacion;
 if(!previstos.length||previstos.length>450)throw Error("Selecciona entre 1 y 450 movimientos.");
 const snap=await getDocsFromServer(collection(db,"movimientos"));
 const filas=snap.docs.map(d=>({...d.data(),id:d.id}));
 const ids=previstos.filter(m=>m.tipo==="Entrada").map(m=>m.id);
 const frescos=restaurar?movimientosAnulados(filas).filter(m=>m.grupoAnulacion===grupo):movimientosDeEntradas(filas,ids);
 const firmas=new Map(previstos.map(m=>[m.id,firmaMovimiento(m)]));
 if(frescos.length!==previstos.length||frescos.some(m=>firmas.get(m.id)!==firmaMovimiento(m)))
  throw Error("Los movimientos han cambiado. Actualiza y vuelve a seleccionar.");
 const grupoNuevo=restaurar?grupo:crypto.randomUUID();
 await runTransaction(db,async tx=>{
  const refs=frescos.map(m=>doc(db,"movimientos",m.id));
  const leidos=await Promise.all(refs.map(r=>tx.get(r)));
  if(leidos.some((s,i)=>!s.exists()||firmaMovimiento({...s.data(),id:frescos[i].id})!==firmas.get(frescos[i].id)))
   throw Error("Los movimientos han cambiado durante la operación.");
  for(const ref of refs)tx.update(ref,restaurar?
   {anulado:false,fechaRestauracion:serverTimestamp()}:
   {anulado:true,grupoAnulacion:grupoNuevo,motivoAnulacion:"Movimiento de prueba; stock regularizado por recuento físico",fechaAnulacion:serverTimestamp()});
 });
 invalidarVistasStock();
 return frescos.length;
}
