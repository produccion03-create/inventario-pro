import {excluirBajasAuxiliares} from "./bajas-auxiliares-diciembre.js?v=20261223r18";
import {movimientosActivos} from "./estado-movimientos.js?v=20261221r8";
import {leerVista} from "./vista-stock.js?v=20261222r9";
import {cargarPDF} from "./exportaciones.js?v=20261217r4";
import {runTransaction,getDocsFromServer,getDocFromServer} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {compararOrden,proveedorOrden,camposArticulo,cabeceraArticulo,celdasArticulo} from "./orden-stock.js?v=20261217r4";
import {precioDe,precioRecuento,pendienteRecuento,productoActual,resumenInventario,resumenRecuento,pendienteValor,avisoValoracion} from "./datos-stock.js?v=20261222r16";
import {autenticacion,db,collection,getDocs,query,where,doc,setDoc,updateDoc,serverTimestamp,invalidarVistasStock} from "./firebase.js?v=20261217r4";
import {FAMILIAS,normalizarFamilia,familiaDe} from "./familias.js?v=20261217r4";
const F=FAMILIAS;
const mes=document.getElementById("mes"),familia=document.getElementById("familia"),tabla=document.getElementById("tabla"),resumen=document.getElementById("resumen"),estado=document.getElementById("estadoCierre");
const hoy=new Date();mes.value=`${hoy.getFullYear()}-${String(hoy.getMonth()+1).padStart(2,"0")}`;
F.forEach(x=>familia.insertAdjacentHTML("beforeend",`<option>${x}</option>`));
let productos=new Map(),revs=[],movs=[],cierreActual=null,seleccionCargada=null,cargando=false;
const norm=v=>String(v??"").trim().toLowerCase();
function productoParaRevision(r){const p=productos.get(r.productoId)||{};return {...p,precioUnitario:precioRecuento(r,p),valorPendiente:pendienteRecuento(r,p)};}
const e=s=>String(s??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
async function cargar(conMovimientos=false){
 if(cargando)throw Error("Hay una consulta en curso. Espera a que termine.");
 cargando=true;seleccionCargada=null;
 const m=mes.value,f=familia.value;
 estado.textContent="Consultando datos…";
 try{
 await autenticacion;
 const consultas=[leerVista("productos",{forzar:true}),getDocsFromServer(query(collection(db,"revisionesStock"),where("mes","==",m))),getDocFromServer(doc(db,"cierresInventario",m))];
 // El historial completo solo es necesario para verificar y aplicar ajustes.
 if(conMovimientos)consultas.push(getDocsFromServer(collection(db,"movimientos")));
 const [ps,rs,cs,ms]=await Promise.all(consultas);
 if(m!==mes.value||f!==familia.value)throw Error("Selección cambiada. Actualiza el resumen.");
 movs=ms?movimientosActivos(ms.docs.map(d=>d.data())):[];
 productos=new Map([...ps.filas,...(ps.archivados||[])].map(p=>[p.id,p]));
 revs=rs.docs.map(d=>({id:d.id,...d.data()})).filter(r=>{
   // Solo revisiones creadas por la pantalla actual y pertenecientes
   // a las cuatro familias válidas del inventario.
   if(r.mes!==mes.value) return false;
   r.familia=normalizarFamilia(r.familia);
   if(!F.includes(r.familia)) return false;
   if(familia.value && r.familia!==familia.value) return false;

   // Las revisiones actuales guardan productoId. Los registros antiguos
   // que provocaban los 81 falsos revisados no se usan en el cierre.
   if(!r.productoId) return false;
   return true;
  });
 revs=excluirBajasAuxiliares(revs,productos);
 const cierre=cs.exists()?cs.data():null;
 cierreActual=cierre;
 estado.innerHTML=cierre?.cerrado?`<div class="chip">🔒 Inventario cerrado: ${e(cierre.mes)}</div>`:"";
 seleccionCargada={m,f,conMovimientos};
 render();
 }catch(err){estado.textContent="No se pudo actualizar: "+err.message;throw err;}
 finally{cargando=false;}
}
function render(){
 const total=revs.length,revisados=revs.filter(r=>r.revisado).length,difs=revs.filter(r=>r.revisado&&Number(r.diferencia)!==0).length;
 const valorFisico=resumenRecuento(revs,productos).total;
 const actual=resumenInventario([...productos.values()].filter(p=>p.archivadoEVASea!==true&&(!familia.value||familiaDe(p)===familia.value)).map(productoActual)).valorTotal;
 resumen.innerHTML=`<span class="chip">Revisados: ${revisados}</span><span class="chip">Diferencias históricas del recuento: ${difs}</span><span class="chip">Registros: ${total}</span><span class="chip">Valor físico de los revisados: ${valorFisico.toLocaleString("es-ES",{style:"currency",currency:"EUR"})}</span><span class="chip">Valor actual (Productos): ${actual.toLocaleString("es-ES",{style:"currency",currency:"EUR"})}</span>`;
 tabla.innerHTML=revs.sort((a,b)=>compararOrden(productos.get(a.productoId)||a,productos.get(b.productoId)||b)).map(r=>{const p=productoParaRevision(r);const precio=Number(p.precioUnitario)||0;const valor=(Number(r.stockFisico)||0)*precio;return `<tr>${r.fichaArticulo? r.fichaArticulo.map(v=>`<td>${e(v)}</td>`).join(""):celdasArticulo(p)}<td>${e(r.familia)}</td><td>${Number(r.stockSistema||0)}</td><td>${r.stockFisico??""}</td><td class="dif">${(Number(r.stockFisico||0)-Number(r.stockSistema||0))}</td><td>${p.valorPendiente?"Sin valoración":precio.toLocaleString("es-ES",{style:"currency",currency:"EUR"})}</td><td>${p.valorPendiente?"Excluido":valor.toLocaleString("es-ES",{style:"currency",currency:"EUR"})}</td><td>${r.revisado?"✓ Revisado":"Pendiente"}</td></tr>`}).join("")||'<tr><td colspan="9">No hay revisiones para este mes.</td></tr>';
}
document.getElementById("cargar").onclick=()=>cargar().catch(err=>{estado.textContent=err.message;console.error(err);});
// Auditoría previa: nunca se sobrescriben existencias desde un cierre histórico.
function fechaMs(v){return v?.toMillis?v.toMillis():v?.seconds!=null?v.seconds*1000:typeof v==="string"?Date.parse(v):NaN;}
function filasAuditoria(){
 if(!seleccionCargada?.conMovimientos||seleccionCargada.m!==mes.value||seleccionCargada.f!==familia.value)throw Error("La auditoría requiere una consulta actualizada.");
 const porId=new Map(),porCodigo=new Map();
 function registrar(mapa,clave,m){
  const fecha=fechaMs(m.fecha),marca=Number.isFinite(fecha)?fecha:Infinity;
  mapa.set(clave,Math.max(mapa.get(clave)??-Infinity,marca));
 }
 for(const m of movs){
  if(m.productoId)registrar(porId,m.productoId,m);
  else if(m.codigo)registrar(porCodigo,m.codigo,m);
 }
 const counts=new Map();for(const r of revs)counts.set(r.productoId,(counts.get(r.productoId)||0)+1);
 const fin=new Date(Number(mes.value.slice(0,4)),Number(mes.value.slice(5)),1).getTime();
 return revs.filter(r=>r.revisado).map(r=>{
 const p=productos.get(r.productoId),valid=v=>v!==null&&v!==undefined&&v!==""&&Number.isFinite(Number(v));
 const fisico=valid(r.stockFisico)?Number(r.stockFisico):NaN,actual=valid(p?.stock)?Number(p.stock):NaN,anterior=valid(r.stockSistema)?Number(r.stockSistema):NaN;
 const fecha=fechaMs(r.fechaRevision),limite=Math.min(fin,fecha);
 const posteriores=Math.max(porId.get(r.productoId)??-Infinity,porCodigo.get(p?.codigo)??-Infinity)>=limite;
 let estado="LISTO";
 if(counts.get(r.productoId)>1)estado="REVISIÓN DUPLICADA";
 else if(!p)estado="PRODUCTO NO ENCONTRADO";
 else if(![fisico,actual,anterior].every(Number.isFinite)||fisico<0)estado="DATOS NO VÁLIDOS";
 else if(p.ajustesInventario?.[r.mes]?.revisionId===r.id&&p.ajustesInventario[r.mes].fisico===fisico)estado="APLICADO";
 else if(p.ajustesInventario?.[r.mes])estado="AJUSTE PREVIO DISTINTO";
 else if(!Number.isFinite(fecha)||posteriores)estado="MOVIMIENTOS O FECHA A REVISAR";
 else if(actual===fisico)estado="YA COINCIDE";
 else if(actual!==anterior)estado="CAMBIÓ DESDE EL RECUENTO";
 return {r,p,fisico,actual,anterior,estado};
 });
}
function descargarAuditoria(filas){
 const cols=["Mes","Familia","ID producto","Referencia","Producto","Stock al revisar","Stock físico","Stock actual","Estado","Precio unitario actual EUR","Valor actual EUR","Precio unitario recuento EUR","Valor físico EUR","Criterio valoración actual","Criterio valoración recuento"];
 const escCsv=v=>'"'+String(v??"").replaceAll('"','""')+'"';
 const rows=filas.map(({r,p,fisico,actual,anterior,estado})=>[r.mes,r.familia,r.productoId,r.codigo,r.nombreProducto,anterior,Number.isFinite(fisico)?fisico:"",Number.isFinite(actual)?actual:"",estado,p&&!pendienteValor(p)?precioDe(p):"",p&&!pendienteValor(p)&&Number.isFinite(actual)?actual*precioDe(p):"",pendienteRecuento(r,p||{})?"":precioRecuento(r,p||{}),!pendienteRecuento(r,p||{})&&Number.isFinite(fisico)?fisico*precioRecuento(r,p||{}):"",p&&pendienteValor(p)?"Sin rendimiento; excluido":"",pendienteRecuento(r,p||{})?"Sin rendimiento; excluido":""]);
 const csv='\uFEFF'+[cols,...rows].map(row=>row.map(escCsv).join(';')).join('\r\n');
 const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download=`auditoria_inventario_${mes.value}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
document.getElementById("auditoria").onclick=async()=>{
 const b=document.getElementById("auditoria");b.disabled=true;
 try{await cargar(true);descargarAuditoria(filasAuditoria());}
 catch(e){alert("No se pudo generar la auditoría: "+e.message);}
 finally{b.disabled=false;}
};
for(const el of [mes,familia])el.addEventListener("change",()=>{seleccionCargada=null;resumen.textContent="Pulsa Actualizar resumen para ver esta selección.";tabla.innerHTML="";});
const progreso=document.getElementById("progresoAjustes");
const mostrar=t=>{progreso.textContent=t;};
const controlesOperacion=[mes,familia,...["aplicar","regularizarCerrar","cerrar","cargar","auditoria","pdf","conciliarHistorico"].map(id=>document.getElementById(id))];
let operando=false;
function bloquear(si){operando=si;controlesOperacion.forEach(x=>{if(x)x.disabled=si;});}
function confirmarOperacion(texto){
 const d=document.getElementById("confirmacionCierre");
 document.getElementById("confirmacionTexto").textContent=texto;
 return new Promise(resolve=>{
  function decidir(si){d.oncancel=null;d.close();resolve(si);}
  document.getElementById("aceptarConfirmacion").onclick=()=>decidir(true);
  document.getElementById("cancelarConfirmacion").onclick=()=>decidir(false);
  d.oncancel=e=>{e.preventDefault();decidir(false);};
  d.showModal();
 });
}
const conflictosNoSeguros=filas=>filas.filter(x=>!["LISTO","YA COINCIDE","APLICADO"].includes(x.estado));
function auditarCierre(filas,aceptarPendientes=false){
 const ids=new Set(filas.map(x=>x.r.productoId));
 const faltan=[...productos.values()].filter(p=>p.archivadoEVASea!==true&&F.includes(familiaDe(p))&&!ids.has(p.id));
 const conflictos=filas.filter(x=>!(aceptarPendientes?["LISTO","YA COINCIDE","APLICADO"]:["YA COINCIDE","APLICADO"]).includes(x.estado));
 if(!filas.length||faltan.length||revs.some(r=>!r.revisado)||conflictos.length)throw Error(`No se puede cerrar: ${faltan.length} productos sin revisión y ${conflictos.length} ajustes pendientes/conflictos. Consulta la auditoría.`);
}
async function aplicarLotes(listos,m){
 let ok=0;
 for(let i=0;i<listos.length;i+=20){
 const lote=listos.slice(i,i+20);
 mostrar(`Procesando ${i+1}–${i+lote.length}/${listos.length} · Guardados: ${ok}`);
 try{
 await runTransaction(db,async tx=>{
 const cr=await tx.get(doc(db,"cierresInventario",m));
 if(cr.exists()&&cr.data().cerrado)throw Error("Mes cerrado");
 const registros=await Promise.all(lote.map(async x=>{
 const pr=doc(db,"productos",x.r.productoId),rr=doc(db,"revisionesStock",x.r.id);
 const [ps,rs]=await Promise.all([tx.get(pr),tx.get(rr)]);
 if(!ps.exists()||!rs.exists())throw Error("Registro ausente: "+x.r.productoId);
 const p=ps.data(),r=rs.data();
 if(p.archivadoEVASea===true)throw Error("La referencia está archivada; comprueba el recuento.");
 if(!r.revisado||r.mes!==m||r.productoId!==x.r.productoId||Number(r.stockFisico)!==x.fisico||Number(r.stockSistema)!==x.anterior||!Object.is(fechaMs(r.fechaRevision),fechaMs(x.r.fechaRevision)))throw Error("Recuento cambiado: "+x.r.productoId);
 if(p.ajustesInventario?.[m]||Number(p.stock)!==x.anterior)throw Error("Stock o ajuste cambiado: "+x.r.productoId);
 return {pr,x};
 }));
 for(const {pr,x} of registros)tx.update(pr,{stock:x.fisico,stockAnteriorRevision:x.anterior,ultimaRevisionStock:serverTimestamp(),[`ajustesInventario.${m}`]:{revisionId:x.r.id,fisico:x.fisico,anterior:x.anterior,fecha:serverTimestamp()}});
 },{maxAttempts:2});

 ok+=lote.length;
 }catch(err){
  if(ok)invalidarVistasStock();
  throw Error(`Guardados: ${ok}/${listos.length}. Ajuste detenido: ${err.code||""} ${err.message}`);
 }
 }
 if(ok)invalidarVistasStock();
 return ok;
}
async function guardarCierre(m,filas){
 auditarCierre(filas);
 const valoracion=resumenRecuento(revs,productos);
 // Conserva una foto del valor revisado y de los recuentos en el cierre.
 const valores=Object.fromEntries(Object.entries(valoracion.categorias).map(([k,v])=>[k,{revisados:v.revisados,stock:v.stock,valor:Math.round(v.valor*100)/100,excluidos:v.excluidos}]));
 await runTransaction(db,async tx=>{
  const ref=doc(db,"cierresInventario",m),snap=await tx.get(ref);
  if(snap.exists()&&snap.data().cerrado)throw Error("Mes ya cerrado");
  tx.set(ref,{mes:m,cerrado:true,totalRevisiones:filas.length,conDiferencias:filas.filter(x=>x.fisico!==x.anterior).length,pendientesRegularizacion:0,valorFisico:valoracion.total,valoracionParcial:valoracion.excluidos>0,excluidasValoracion:valoracion.excluidos,valorPorFamilia:valores,fechaCierre:serverTimestamp()},{merge:true});
 });
}
async function regularizar(cerrarAlFinal){
 if(operando)return;
 const m=mes.value,fam=familia.value;
 bloquear(true);
 try{
  if(cerrarAlFinal&&fam)throw Error("Selecciona Todas para regularizar y cerrar el mes completo.");
  mostrar("Preparando auditoría de todas las existencias seleccionadas…");
  await cargar(true);
  if(m!==mes.value||fam!==familia.value)throw Error("Selección cambiada.");
  if(cierreActual?.cerrado)return mostrar("Mes ya cerrado. No se modifica.");
  const filas=filasAuditoria();
  if(!filas.length)throw Error("No hay recuentos revisados.");
  const listos=filas.filter(x=>x.estado==="LISTO"),conflictos=conflictosNoSeguros(filas);
  descargarAuditoria(filas);
  if(cerrarAlFinal)auditarCierre(filas,true);
  if(!listos.length&&!cerrarAlFinal)return mostrar(`Sin ajustes seguros pendientes. Conflictos: ${conflictos.length}.`);
  const valoracion=resumenRecuento(revs,productos);
  const nota=cerrarAlFinal?`\nTras guardar y verificar los cambios, se cerrará el mes. Valor físico: ${valoracion.total.toLocaleString("es-ES",{style:"currency",currency:"EUR"})}. ${valoracion.excluidos?valoracion.excluidos+" planchas con stock quedan sin valoración por falta de rendimiento.":""}`:"";
  if(!await confirmarOperacion(`${m} · ${fam||"Todas"}\nAjustes seguros: ${listos.length}\nConflictos: ${conflictos.length}${nota}\n\nDetén entradas, salidas y ediciones en otros equipos antes de confirmar.`))return mostrar("Operación cancelada. No se ha modificado el stock.");
  const ok=await aplicarLotes(listos,m);
  mostrar(`Actualizados: ${ok}/${listos.length}. Verificando los datos guardados…`);
  await cargar(true);
  const verificadas=filasAuditoria();
  descargarAuditoria(verificadas);
  const pendientes=verificadas.filter(x=>x.estado==="LISTO").length,conflictosFinal=conflictosNoSeguros(verificadas).length;
  if(cerrarAlFinal){
   mostrar(`Actualizados: ${ok}/${listos.length}. Comprobando el cierre…`);
   await guardarCierre(m,verificadas);
   await cargar();
   if(!cierreActual?.cerrado)throw Error("Se guardaron los ajustes, pero no se pudo verificar el cierre.");
   mostrar(`Inventario ${m} cerrado. Ajustes guardados: ${ok}/${listos.length}. Recuentos comprobados: ${verificadas.length}. Pendientes: ${pendientes}; conflictos: ${conflictosFinal}.`);
  }else mostrar(`Actualizados: ${ok}/${listos.length}. Pendientes: ${pendientes}; conflictos: ${conflictosFinal}.`);
 }catch(err){mostrar(err.message);console.error(err);}
 finally{bloquear(false);}
}
document.getElementById("aplicar").onclick=()=>regularizar(false);
document.getElementById("regularizarCerrar").onclick=()=>regularizar(true);

// Conciliación histórica: guarda una foto verificable del cierre SIN escribir en productos.
const btnConciliar=document.getElementById("conciliarHistorico");
const avisoConciliar=document.getElementById("avisoConciliacion");
const fechaConciliacion="2026-10";
function idConciliacion(m,f){return `${m}__${f.replace(/[^a-z0-9]+/gi,"_").toLowerCase()}`;}
async function estadoConciliacion(){
 const visible=mes.value===fechaConciliacion&&!!familia.value;
 btnConciliar.hidden=!visible;
 avisoConciliar.textContent=visible?"Conciliación histórica: guarda las diferencias de octubre; no modifica Productos ni movimientos.":"";
}
mes.addEventListener("change",estadoConciliacion);
familia.addEventListener("change",estadoConciliacion);
btnConciliar.onclick=async()=>{
 try{
  if(mes.value!==fechaConciliacion||!familia.value)return alert("Selecciona octubre de 2026 y una familia concreta.");
  const m=mes.value,f=familia.value;
  await cargar(true);
  if(mes.value!==m||familia.value!==f)return alert("La selección ha cambiado. Repite la operación.");
  if(!cierreActual?.cerrado)return alert("El mes no figura cerrado. No se ha guardado nada.");
  const filas=filasAuditoria();
  if(!filas.length)return alert("No hay recuentos revisados para esta familia.");
  const ids=new Set();
  if(filas.some(x=>!x.r.productoId||ids.has(x.r.productoId)||(ids.add(x.r.productoId),false)))return alert("Hay identificadores ausentes o duplicados. No se ha guardado nada.");
  const invalidas=filas.filter(x=>!x.p||!Number.isFinite(x.fisico)||x.fisico<0||!Number.isFinite(x.anterior)||!Number.isFinite(x.actual));
  if(invalidas.length)return alert(`${invalidas.length} registros sin datos válidos. No se ha guardado nada.`);
  const registros=filas.map(({r,anterior,fisico,actual,estado})=>({
   revisionId:r.id,productoId:r.productoId,referencia:r.codigo||"",producto:r.nombreProducto||"",
   stockSistemaOctubre:anterior,stockFisicoOctubre:fisico,diferenciaOctubre:fisico-anterior,
   stockActualAlConciliar:actual,estadoAuditoria:estado,
   situacion:actual===fisico?"COINCIDE_ACTUAL":actual===anterior?"PENDIENTE_DE_JUSTIFICAR":"CAMBIO_POSTERIOR_REVISAR"
  }));
  const diferencias=registros.filter(x=>x.diferenciaOctubre!==0);
  const pendientes=registros.filter(x=>x.situacion!=="COINCIDE_ACTUAL");
  const texto=`Octubre ${m} · ${f}\nRevisados: ${registros.length}\nDiferencias históricas: ${diferencias.length}\nNo coinciden actualmente: ${pendientes.length}\n\nSe guardará la conciliación documental en Firestore. NO se modificará el stock actual, movimientos ni el cierre original.\n\n¿Guardar conciliación?`;
  if(!confirm(texto))return;
  const destino=doc(db,"conciliacionesInventario",idConciliacion(m,f));
  await setDoc(destino,{
   mes:m,familia:f,tipo:"CONCILIACION_HISTORICA",estado:pendientes.length?"CON_INCIDENCIAS":"CONCILIADO",
   fechaRegistro:serverTimestamp(),totalRevisados:registros.length,totalDiferenciasOctubre:diferencias.length,
   totalIncidencias:pendientes.length,nota:"Registro documental; no cambia productos, movimientos ni cierresInventario.",
   registros
  });
  alert(`Conciliación histórica guardada: ${f}.\n${diferencias.length} diferencias de octubre; ${pendientes.length} incidencias para justificar.\nNo se ha modificado ningún stock.`);
 }catch(err){console.error(err);alert("No se pudo guardar la conciliación: "+err.message)}
};
estadoConciliacion();

document.getElementById("pdf").onclick=async()=>{
 try{
 if(!seleccionCargada||seleccionCargada.m!==mes.value||seleccionCargada.f!==familia.value)await cargar();
 await cargarPDF();
 if(!seleccionCargada||seleccionCargada.m!==mes.value||seleccionCargada.f!==familia.value)return alert("Actualiza el resumen de la selección.");
 if(!revs.length)return alert("No hay revisiones para generar el informe.");
 const {jsPDF}=window.jspdf;
 const pdf=new jsPDF({orientation:"landscape",unit:"mm",format:"a4"});
 const revisados=revs.filter(r=>r.revisado);
 const diferencias=revisados.filter(r=>Number(r.diferencia)!==0);
 const valorTotal=resumenRecuento(revisados,productos).total;
 pdf.setFontSize(18);pdf.text("Inventario Pro - Informe de cierre mensual",14,15);
 pdf.setFontSize(11);pdf.text(`Mes: ${mes.value}`,14,23);pdf.text(`Familia: ${familia.value||"Todas"}`,14,29);
 pdf.text(`Productos revisados: ${revisados.length}`,14,35);pdf.text(`Productos con diferencias: ${diferencias.length}`,14,41);
 pdf.text(`Valor parcial del stock físico: ${valorTotal.toLocaleString("es-ES",{style:"currency",currency:"EUR"})}`,14,47);
 pdf.text("Desde noviembre: sin rendimiento, valor excluido.",140,53);pdf.text(`Fecha del informe: ${new Date().toLocaleDateString("es-ES")}`,14,53);
 const filas=revs.map(r=>{const p=productoParaRevision(r);const precio=Number(p.precioUnitario)||0;const valor=(Number(r.stockFisico)||0)*precio;return [...(r.fichaArticulo||camposArticulo(p)),r.familia||"",String(Number(r.stockSistema||0)),String(r.stockFisico??""),String((Number(r.stockFisico||0)-Number(r.stockSistema||0))),p.valorPendiente?"":precio.toFixed(4),p.valorPendiente?"":valor.toFixed(2),r.revisado?"Revisado":"Pendiente"]});
 pdf.autoTable({startY:59,head:[[...cabeceraArticulo,"Familia","Stock sistema","Stock físico","Diferencia","Precio €","Valor €","Estado"]],body:filas,styles:{fontSize:6.5,cellPadding:1.4},margin:{left:7,right:7}});
 if(diferencias.length){pdf.addPage("a4","landscape");pdf.setFontSize(16);pdf.text("Diferencias encontradas",14,15);pdf.autoTable({startY:22,head:[[...cabeceraArticulo,"Familia","Stock sistema","Stock físico","Diferencia","Precio €","Valor físico €"]],body:diferencias.map(r=>{const p=productoParaRevision(r);const precio=Number(p.precioUnitario)||0;return [...(r.fichaArticulo||camposArticulo(p)),r.familia||"",String(Number(r.stockSistema||0)),String(r.stockFisico??""),String((Number(r.stockFisico||0)-Number(r.stockSistema||0))),p.valorPendiente?"":precio.toFixed(4),p.valorPendiente?"":((Number(r.stockFisico)||0)*precio).toFixed(2)]}),styles:{fontSize:7,cellPadding:1.5},margin:{left:7,right:7}});}
 pdf.save(`inventario_${mes.value}_${(familia.value||"todas").replaceAll(" ","_")}.pdf`);
 }catch(err){alert("No se pudo exportar: "+err.message);}
};

document.getElementById("cerrar").onclick=async()=>{
 if(operando)return;bloquear(true);
 try{
  if(familia.value)throw Error("Selecciona Todas para cerrar el mes completo.");
  const m=mes.value;await cargar(true);
  if(m!==mes.value||familia.value)throw Error("Selección cambiada.");
  if(cierreActual?.cerrado)return mostrar("Mes ya cerrado.");
  const filas=filasAuditoria(),valoracion=resumenRecuento(revs,productos);
  auditarCierre(filas);
  if(!await confirmarOperacion(`Cerrar ${m} con ${filas.length} recuentos comprobados? ${valoracion.excluidos?valoracion.excluidos+" planchas sin rendimiento quedan excluidas de la valoración.":""}`))return mostrar("Cierre cancelado.");
  await guardarCierre(m,filas);await cargar();
  mostrar(cierreActual?.cerrado?"Inventario mensual cerrado.":"No se ha podido verificar el cierre.");
 }catch(e){mostrar(e.message);console.error(e);}
 finally{bloquear(false);}
};
cargar().catch(x=>{console.error(x);tabla.innerHTML=`<tr><td colspan="7">Error: ${e(x.message)}</td></tr>`});
avisoValoracion();
