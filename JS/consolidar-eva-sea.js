import {autenticacion,db,collection,doc,query,where,getDocsFromServer,serverTimestamp,invalidarVistasStock} from "./firebase.js?v=20261217r4";
import {getDocFromServer,runTransaction} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {prepararConsolidacion,firmaSEA} from "./eva-sea.js?v=20261222r10";
const mes="2026-12";
const convertir=s=>s.docs.map(d=>({...d.data(),id:d.id}));
export async function leerPlanSEA(){
 await autenticacion;
 const [ps,rs,cs,ms]=await Promise.all([
  getDocsFromServer(collection(db,"productos")),
  getDocsFromServer(query(collection(db,"revisionesStock"),where("mes","==",mes))),
  getDocFromServer(doc(db,"cierresInventario",mes)),
  getDocsFromServer(collection(db,"movimientos"))
 ]);
 const plan=prepararConsolidacion(convertir(ps));
 const ids=new Set(plan.planes.filter(p=>p.haceFalta).flatMap(p=>[p.dest.id,...p.archivados.map(x=>x.id)]));
 if(cs.exists()&&cs.data().cerrado)plan.errores.push("Diciembre ya está cerrado.");
 if(rs.docs.some(d=>ids.has(d.data().productoId)))plan.errores.push("Hay recuentos de diciembre de EVA SEA guardados; no se puede consolidar sin conciliarlos.");
 if(ms.docs.some(d=>d.data().anulado!==true&&ids.has(d.data().productoId)))plan.errores.push("Hay movimientos activos de estas referencias; requieren conciliación.");
 return plan;
}
const firma=plan=>JSON.stringify(plan.planes.flatMap(p=>[firmaSEA(p.dest),...p.archivados.map(firmaSEA)]).sort());
export async function aplicarPlanSEA(esperado){
 const actual=await leerPlanSEA();
 if(actual.errores.length)throw Error(actual.errores.join(" "));
 if(firma(actual)!==firma(esperado))throw Error("El catálogo cambió; vuelve a preparar el plan.");
 const planes=actual.planes.filter(p=>p.haceFalta);
 const filas=planes.flatMap(p=>[p.dest,...p.archivados]);
 if(!filas.length)return 0;
 if(filas.length>450)throw Error("Demasiadas referencias para una única operación.");
 await runTransaction(db,async tx=>{
  const refs=filas.map(p=>doc(db,"productos",p.id));
  const conteos=filas.map(p=>doc(db,"revisionesStock",mes+"_"+p.id));
  const [leidos,revisiones,cierre]=await Promise.all([Promise.all(refs.map(r=>tx.get(r))),Promise.all(conteos.map(r=>tx.get(r))),tx.get(doc(db,"cierresInventario",mes))]);
  if(cierre.exists()&&cierre.data().cerrado||revisiones.some(x=>x.exists()))throw Error("Hay una revisión abierta de EVA SEA o diciembre está cerrado. No se ha modificado nada.");
  if(leidos.some((s,i)=>!s.exists()||firmaSEA({...s.data(),id:filas[i].id})!==firmaSEA(filas[i])))throw Error("El stock o la ficha ha cambiado.");
  for(const p of planes){
   // Mantener datos originales y relación de origen para una recuperación documentada.
   const anteriores=Object.fromEntries(Object.keys(p.datos).map(k=>[k,p.dest[k]??null]));
   tx.update(doc(db,"productos",p.dest.id),{...p.datos,consolidacionEVASea:{fecha:serverTimestamp(),anteriores,origenes:p.archivados.map(x=>x.id),criterio:"1:1"}});
   for(const a of p.archivados)tx.update(doc(db,"productos",a.id),{archivadoEVASea:true,planchaDestinoId:p.dest.id,fechaArchivoEVASea:serverTimestamp()});
  }
 });
 invalidarVistasStock();
 return filas.length;
}
