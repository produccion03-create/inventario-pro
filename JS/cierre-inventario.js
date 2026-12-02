import {runTransaction} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {compararOrden,proveedorOrden,camposArticulo,cabeceraArticulo,celdasArticulo} from "./orden-stock.js";
import {precioDe,precioRecuento,pendienteValor,avisoValoracion} from "./datos-stock.js?v=eva20261202";
import {db,collection,getDocs,query,where,doc,setDoc,updateDoc,serverTimestamp} from "./firebase.js";
import {FAMILIAS,normalizarFamilia,familiaDe} from "./familias.js";
const F=FAMILIAS;
const mes=document.getElementById("mes"),familia=document.getElementById("familia"),tabla=document.getElementById("tabla"),resumen=document.getElementById("resumen"),estado=document.getElementById("estadoCierre");
const hoy=new Date();mes.value=`${hoy.getFullYear()}-${String(hoy.getMonth()+1).padStart(2,"0")}`;
F.forEach(x=>familia.insertAdjacentHTML("beforeend",`<option>${x}</option>`));
let productos=new Map(),productosConPrecio=[],revs=[],movs=[],cierreActual=null;
const norm=v=>String(v??"").trim().toLowerCase();
function productoParaRevision(r){const p=productos.get(r.productoId)||{};return {...p,precioUnitario:precioRecuento(r,p)};}
const e=s=>String(s??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
async function cargar(){
 const [ps,rs,cs,ms]=await Promise.all([getDocs(collection(db,"productos")),getDocs(query(collection(db,"revisionesStock"),where("mes","==",mes.value))),getDocs(collection(db,"cierresInventario")),getDocs(collection(db,"movimientos"))]);
 movs=ms.docs.map(d=>d.data());
 productos=new Map(ps.docs.map(d=>[d.id,{id:d.id,...d.data()}]));
 productosConPrecio=[...productos.values()].filter(p=>Number(p.precioUnitario)>0);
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
 const cierre=cs.docs.map(d=>d.data()).find(c=>c.mes===mes.value);
 cierreActual=cierre;
 estado.innerHTML=cierre?.cerrado?`<div class="chip">🔒 Inventario cerrado: ${e(cierre.mes)}</div>`:"";
 render();
}
function render(){
 const total=revs.length,revisados=revs.filter(r=>r.revisado).length,difs=revs.filter(r=>r.revisado&&Number(r.diferencia)!==0).length;
 const valorFisico=revs.filter(r=>r.revisado).reduce((s,r)=>{const p=productoParaRevision(r);return s+(Number(r.stockFisico)||0)*(Number(p.precioUnitario)||0)},0);
 resumen.innerHTML=`<span class="chip">Revisados: ${revisados}</span><span class="chip">Con diferencias: ${difs}</span><span class="chip">Registros: ${total}</span><span class="chip">Valor stock físico: ${valorFisico.toLocaleString("es-ES",{style:"currency",currency:"EUR"})}</span>`;
 tabla.innerHTML=revs.sort((a,b)=>compararOrden(productos.get(a.productoId)||a,productos.get(b.productoId)||b)).map(r=>{const p=productoParaRevision(r);const precio=Number(p.precioUnitario)||0;const valor=(Number(r.stockFisico)||0)*precio;return `<tr>${r.fichaArticulo? r.fichaArticulo.map(v=>`<td>${e(v)}</td>`).join(""):celdasArticulo(p)}<td>${e(r.familia)}</td><td>${Number(r.stockSistema||0)}</td><td>${r.stockFisico??""}</td><td class="dif">${(Number(r.stockFisico||0)-Number(r.stockSistema||0))}</td><td>${precio?precio.toLocaleString("es-ES",{style:"currency",currency:"EUR"}):"—"}</td><td>${precio?valor.toLocaleString("es-ES",{style:"currency",currency:"EUR"}):"—"}</td><td>${r.revisado?"✓ Revisado":"Pendiente"}</td></tr>`}).join("")||'<tr><td colspan="9">No hay revisiones para este mes.</td></tr>';
}
document.getElementById("cargar").onclick=()=>cargar().catch(err=>{estado.textContent=err.message;console.error(err);});
// Auditoría previa: nunca se sobrescriben existencias desde un cierre histórico.
function fechaMs(v){return v?.toMillis?v.toMillis():v?.seconds!=null?v.seconds*1000:typeof v==="string"?Date.parse(v):NaN;}
function filasAuditoria(){
 const counts=new Map();for(const r of revs)counts.set(r.productoId,(counts.get(r.productoId)||0)+1);
 const fin=new Date(Number(mes.value.slice(0,4)),Number(mes.value.slice(5)),1).getTime();
 return revs.filter(r=>r.revisado).map(r=>{
 const p=productos.get(r.productoId),valid=v=>v!==null&&v!==undefined&&v!==""&&Number.isFinite(Number(v));
 const fisico=valid(r.stockFisico)?Number(r.stockFisico):NaN,actual=valid(p?.stock)?Number(p.stock):NaN,anterior=valid(r.stockSistema)?Number(r.stockSistema):NaN;
 const fecha=fechaMs(r.fechaRevision),limite=Math.min(fin,fecha);
 const posteriores=movs.filter(m=> (m.productoId===r.productoId||(!m.productoId&&m.codigo&&m.codigo===p?.codigo))&&(!Number.isFinite(fechaMs(m.fecha))||fechaMs(m.fecha)>=limite));
 let estado="LISTO";
 if(counts.get(r.productoId)>1)estado="REVISIÓN DUPLICADA";
 else if(!p)estado="PRODUCTO NO ENCONTRADO";
 else if(![fisico,actual,anterior].every(Number.isFinite)||fisico<0)estado="DATOS NO VÁLIDOS";
 else if(p.ajustesInventario?.[r.mes]?.revisionId===r.id&&p.ajustesInventario[r.mes].fisico===fisico)estado="APLICADO";
 else if(p.ajustesInventario?.[r.mes])estado="AJUSTE PREVIO DISTINTO";
 else if(!Number.isFinite(fecha)||posteriores.length)estado="MOVIMIENTOS O FECHA A REVISAR";
 else if(actual===fisico)estado="YA COINCIDE";
 else if(actual!==anterior)estado="CAMBIÓ DESDE EL RECUENTO";
 return {r,p,fisico,actual,anterior,estado};
 });
}
function descargarAuditoria(filas){
 const cols=["Mes","Familia","ID producto","Referencia","Producto","Stock al revisar","Stock físico","Stock actual","Estado"];
 const escCsv=v=>'"'+String(v??"").replaceAll('"','""')+'"';
 const rows=filas.map(({r,p,fisico,actual,anterior,estado})=>[r.mes,r.familia,r.productoId,r.codigo,r.nombreProducto,anterior,Number.isFinite(fisico)?fisico:"",Number.isFinite(actual)?actual:"",estado]);
 const csv='\uFEFF'+[cols,...rows].map(row=>row.map(escCsv).join(';')).join('\r\n');
 const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download=`auditoria_inventario_${mes.value}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
document.getElementById("aplicar").onclick=async()=>{
 const btn=document.getElementById("aplicar"),m=mes.value,fam=familia.value;btn.disabled=true;
 try{
 await cargar();if(m!==mes.value||fam!==familia.value)throw Error("Selección cambiada");
 const filas=filasAuditoria();if(!filas.length)return alert("No hay recuentos revisados.");
 descargarAuditoria(filas);
 if(cierreActual?.cerrado)return alert("Mes cerrado: no se modifica.");
 const listos=filas.filter(x=>x.estado==="LISTO"),conflictos=filas.filter(x=>!["LISTO","YA COINCIDE","APLICADO"].includes(x.estado));
 if(!listos.length)return alert(`Sin ajustes seguros. Conflictos: ${conflictos.length}. Consulta el CSV.`);
 if(!confirm(`${m} · ${fam||"Todas"}\nAjustes seguros: ${listos.length}\nConflictos omitidos: ${conflictos.length}\nDetén entradas, salidas y ediciones en otros equipos antes de continuar. ¿Aplicar?`))return;
 let ok=0,procesados=0;const errores=[];
 const progreso=document.getElementById("progresoAjustes");
 const mostrar=t=>{progreso.textContent=t;};
 mostrar(`Iniciando ${listos.length} ajustes. No cierres esta página.`);
 mes.disabled=familia.disabled=document.getElementById("cerrar").disabled=document.getElementById("cargar").disabled=true;
 for(const x of listos){try{
 mostrar(`Procesando ${procesados+1}/${listos.length} · Guardados: ${ok} · Errores: ${errores.length}`);
 await new Promise(resolve=>setTimeout(resolve,0));
 if(m!==mes.value||fam!==familia.value)throw Error("Selección cambiada");
 await runTransaction(db,async tx=>{
 const pr=doc(db,"productos",x.r.productoId),rr=doc(db,"revisionesStock",x.r.id),cr=doc(db,"cierresInventario",m);
 const [ps,rs,cs]=await Promise.all([tx.get(pr),tx.get(rr),tx.get(cr)]);
 if(cs.exists()&&cs.data().cerrado)throw Error("Mes cerrado");
 if(!ps.exists()||!rs.exists())throw Error("Registro ausente");
 const p=ps.data(),r=rs.data();
 if(!r.revisado||r.mes!==m||r.productoId!==x.r.productoId||Number(r.stockFisico)!==x.fisico||Number(r.stockSistema)!==x.anterior||!Object.is(fechaMs(r.fechaRevision),fechaMs(x.r.fechaRevision)))throw Error("Recuento cambiado");
 if(p.ajustesInventario?.[m]||Number(p.stock)!==x.anterior)throw Error("Stock o ajuste cambiado");
 tx.update(pr,{stock:x.fisico,stockAnteriorRevision:x.anterior,ultimaRevisionStock:serverTimestamp(),[`ajustesInventario.${m}`]:{revisionId:x.r.id,fisico:x.fisico,anterior:x.anterior,fecha:serverTimestamp()}});
 });ok++;
 }catch(err){errores.push(x.r.productoId+": "+(err.code||"")+" "+err.message);console.error(err);}
 procesados++;
 if(errores.length){mostrar(`Proceso detenido: ${ok} guardados. Error: ${errores[0]}`);break;}
 }
 mostrar(`Actualizados: ${ok}/${listos.length}. Errores: ${errores.length}. ${errores.join(" | ")}`);
 if(!errores.length){await cargar();descargarAuditoria(filasAuditoria());}alert(`Actualizados: ${ok}. Conflictos previos: ${conflictos.length}. Errores: ${errores.length}.\n${errores.slice(0,10).join("\n")}`);
 }catch(err){document.getElementById("progresoAjustes").textContent=err.message;alert(err.message)}finally{btn.disabled=false;mes.disabled=familia.disabled=document.getElementById("cerrar").disabled=document.getElementById("cargar").disabled=false;}
};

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
  await cargar();
  if(mes.value!==m||familia.value!==f)return alert("La selección ha cambiado. Repite la operación.");
  const cierres=await getDocs(collection(db,"cierresInventario"));
  if(!cierres.docs.some(d=>d.id===m&&d.data().cerrado))return alert("El mes no figura cerrado. No se ha guardado nada.");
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

document.getElementById("pdf").onclick=()=>{
 if(!revs.length)return alert("No hay revisiones para generar el informe.");
 const {jsPDF}=window.jspdf;
 const pdf=new jsPDF({orientation:"landscape",unit:"mm",format:"a4"});
 const revisados=revs.filter(r=>r.revisado);
 const diferencias=revisados.filter(r=>Number(r.diferencia)!==0);
 const valorTotal=revisados.reduce((s,r)=>{const p=productoParaRevision(r);return s+(Number(r.stockFisico)||0)*(Number(p.precioUnitario)||0)},0);
 pdf.setFontSize(18);pdf.text("Inventario Pro - Informe de cierre mensual",14,15);
 pdf.setFontSize(11);pdf.text(`Mes: ${mes.value}`,14,23);pdf.text(`Familia: ${familia.value||"Todas"}`,14,29);
 pdf.text(`Productos revisados: ${revisados.length}`,14,35);pdf.text(`Productos con diferencias: ${diferencias.length}`,14,41);
 pdf.text(`Valor parcial del stock físico: ${valorTotal.toLocaleString("es-ES",{style:"currency",currency:"EUR"})}`,14,47);
 pdf.text("Desde noviembre: sin rendimiento, valor excluido.",140,53);pdf.text(`Fecha del informe: ${new Date().toLocaleDateString("es-ES")}`,14,53);
 const filas=revs.map(r=>{const p=productoParaRevision(r);const precio=Number(p.precioUnitario)||0;const valor=(Number(r.stockFisico)||0)*precio;return [...(r.fichaArticulo||camposArticulo(p)),r.familia||"",String(Number(r.stockSistema||0)),String(r.stockFisico??""),String((Number(r.stockFisico||0)-Number(r.stockSistema||0))),precio?precio.toFixed(4):"",precio?valor.toFixed(2):"",r.revisado?"Revisado":"Pendiente"]});
 pdf.autoTable({startY:59,head:[[...cabeceraArticulo,"Familia","Stock sistema","Stock físico","Diferencia","Precio €","Valor €","Estado"]],body:filas,styles:{fontSize:6.5,cellPadding:1.4},margin:{left:7,right:7}});
 if(diferencias.length){pdf.addPage("a4","landscape");pdf.setFontSize(16);pdf.text("Diferencias encontradas",14,15);pdf.autoTable({startY:22,head:[[...cabeceraArticulo,"Familia","Stock sistema","Stock físico","Diferencia","Precio €","Valor físico €"]],body:diferencias.map(r=>{const p=productoParaRevision(r);const precio=Number(p.precioUnitario)||0;return [...(r.fichaArticulo||camposArticulo(p)),r.familia||"",String(Number(r.stockSistema||0)),String(r.stockFisico??""),String((Number(r.stockFisico||0)-Number(r.stockSistema||0))),precio?precio.toFixed(4):"",precio?((Number(r.stockFisico)||0)*precio).toFixed(2):""]}),styles:{fontSize:7,cellPadding:1.5},margin:{left:7,right:7}});}
 pdf.save(`inventario_${mes.value}_${(familia.value||"todas").replaceAll(" ","_")}.pdf`);
};

document.getElementById("cerrar").onclick=async()=>{
 try{
 if(familia.value)return alert("Selecciona Todas para cerrar el mes completo.");
 const m=mes.value;await cargar();if(m!==mes.value||familia.value)return alert("Selección cambiada.");
 if(cierreActual?.cerrado)return alert("Mes ya cerrado.");
 if(revs.some(r=>Number(r.stockFisico)>0 && pendienteValor({...productos.get(r.productoId),...r})))return alert("Hay planchas con stock y rendimiento pendiente. Configúralo antes de cerrar.");
 const filas=filasAuditoria(),ids=new Set(filas.map(x=>x.r.productoId));
 const faltan=[...productos.values()].filter(p=>F.includes(familiaDe(p))&&!ids.has(p.id));
 const conflictos=filas.filter(x=>!["YA COINCIDE","APLICADO"].includes(x.estado));
 if(!filas.length||faltan.length||revs.some(r=>!r.revisado)||conflictos.length)return alert(`No se puede cerrar: ${faltan.length} productos sin revisión y ${conflictos.length} ajustes pendientes/conflictos. Revisa todas las familias.`);
 if(!confirm(`Cerrar ${m} con ${filas.length} recuentos comprobados?`))return;
 await runTransaction(db,async tx=>{const ref=doc(db,"cierresInventario",m),snap=await tx.get(ref);if(snap.exists()&&snap.data().cerrado)throw Error("Mes ya cerrado");tx.set(ref,{mes:m,cerrado:true,totalRevisiones:filas.length,conDiferencias:filas.filter(x=>x.fisico!==x.anterior).length,fechaCierre:serverTimestamp()},{merge:true});});
 await cargar();alert("Inventario mensual cerrado.");
 }catch(e){alert(e.message)}
};
cargar().catch(x=>{console.error(x);tabla.innerHTML=`<tr><td colspan="7">Error: ${e(x.message)}</td></tr>`});
avisoValoracion();
