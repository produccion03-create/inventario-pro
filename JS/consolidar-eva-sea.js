import {autenticacion,db,collection,doc,query,where,getDocsFromServer,serverTimestamp,invalidarVistasStock} from "./firebase.js?v=20261217r4";
import {runTransaction} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {prepararConsolidacion,firmaSEA} from "./eva-sea.js?v=20261222r11";
import {leerVista} from "./vista-stock.js?v=20261222r9";
const mes="2026-12";
// La vista de Productos ya contiene el catálogo. Reutilizarla únicamente
// para preparar una propuesta; las fichas afectadas se leen del servidor
// y se verifican de nuevo dentro de la transacción antes de escribir.
export async function leerPlanSEA(tipo="SEA"){
 await autenticacion;
 const vista=await leerVista("productos");
 const plan=prepararConsolidacion(vista.filas,tipo);
 return {...plan,tipo,fecha:Date.now()};
}
async function comprobarEnlaces(filas){
 const ids=filas.map(p=>p.id),conjunto=new Set(ids);
 // Evitar leer todos los movimientos del almacén: solo los documentos
 // vinculados a los artículos que se van a modificar.
 const lotes=[];
 for(let i=0;i<ids.length;i+=30)lotes.push(ids.slice(i,i+30));
 const [rs,...movs]=await Promise.all([
  getDocsFromServer(query(collection(db,"revisionesStock"),where("mes","==",mes))),
  ...lotes.map(lote=>getDocsFromServer(query(collection(db,"movimientos"),where("productoId","in",lote))))
 ]);
 if(rs.docs.some(d=>conjunto.has(d.data().productoId)))throw Error("Hay recuentos de diciembre de este material guardados; no se puede consolidar sin conciliarlos.");
 if(movs.some(s=>s.docs.some(d=>d.data().anulado!==true&&conjunto.has(d.data().productoId))))throw Error("Hay movimientos activos de estas referencias; requieren conciliación.");
}
export async function aplicarPlanSEA(esperado,tipo="SEA"){
 if(!esperado||esperado.tipo!==tipo||esperado.errores.length)throw Error("Prepara una propuesta válida antes de aplicar.");
 if(Date.now()-esperado.fecha>5*60*1000)throw Error("La propuesta ha caducado; vuelve a prepararla.");
 const planes=esperado.planes.filter(p=>p.haceFalta);
 const filas=planes.flatMap(p=>[p.dest,...p.archivados]);
 if(!filas.length)return 0;
 if(filas.length>450)throw Error("Demasiadas referencias para una única operación.");
 await comprobarEnlaces(filas);
 await runTransaction(db,async tx=>{
  const refs=filas.map(p=>doc(db,"productos",p.id));
  const conteos=filas.map(p=>doc(db,"revisionesStock",mes+"_"+p.id));
  const [leidos,revisiones,cierre]=await Promise.all([Promise.all(refs.map(r=>tx.get(r))),Promise.all(conteos.map(r=>tx.get(r))),tx.get(doc(db,"cierresInventario",mes))]);
  if(cierre.exists()&&cierre.data().cerrado||revisiones.some(x=>x.exists()))throw Error("Hay una revisión abierta de este material o diciembre está cerrado. No se ha modificado nada.");
  if(leidos.some((s,i)=>!s.exists()||firmaSEA({...s.data(),id:filas[i].id})!==firmaSEA(filas[i])))throw Error("El stock o la ficha ha cambiado.");
  for(const p of planes){
   // Mantener datos originales y relación de origen para una recuperación documentada.
   const anteriores=Object.fromEntries(Object.keys(p.datos).map(k=>[k,p.dest[k]??null]));
   tx.update(doc(db,"productos",p.dest.id),{...p.datos,consolidacionEVASea:{fecha:serverTimestamp(),anteriores,origenes:p.archivados.map(x=>x.id),criterio:"1:1",material:tipo}});
   for(const a of p.archivados)tx.update(doc(db,"productos",a.id),{archivadoEVASea:true,materialConsolidado:tipo,planchaDestinoId:p.dest.id,fechaArchivoEVASea:serverTimestamp()});
  }
 },{maxAttempts:1});
 invalidarVistasStock();
 return filas.length;
}
