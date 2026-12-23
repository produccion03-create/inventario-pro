import {bajaAuxiliarDiciembre,excluirBajasAuxiliares} from "./bajas-auxiliares-diciembre.js?v=20261223r20";
import {autenticacion,db,collection,query,where,getDocsFromServer} from "./firebase.js?v=20261217r4";
import {leerVista,barraLectura,vigente} from "./vista-stock.js?v=20261222r9";
import {paginador} from "./paginacion.js?v=20261217r4";

import {numero as num,productoActual,resumenInventario,resumenRecuento,avisoValoracion} from "./datos-stock.js?v=20261222r16";
const norm=v=>String(v||"").trim().toUpperCase();

const el=id=>document.getElementById(id);
const modo=el("modoDashboard"),mesDashboard=el("mesDashboard");
const euro=v=>v.toLocaleString("es-ES",{style:"currency",currency:"EUR"});
const numES=v=>Number(v).toLocaleString("es-ES",{maximumFractionDigits:6});
const ordenFamilias=["Stock de planchas","Envases y embalaje","Materias primas auxiliares","Stock de productos terminados"];
const anterior=new Date(new Date().getFullYear(),new Date().getMonth()-1,1);
mesDashboard.value=`${anterior.getFullYear()}-${String(anterior.getMonth()+1).padStart(2,"0")}`;
modo.value="recuento";

function esRecuento(){return modo.value==="recuento";}
function tituloVista(){
 const mensual=esRecuento();
 el("filtroMesDashboard").hidden=!mensual;
 el("tituloProductos").textContent=mensual?"📦 Artículos revisados":"📦 Productos actuales";
 el("textoProductos").textContent=mensual?"Recuento físico guardado":"Referencias registradas";
 el("tituloValor").textContent=mensual?"💰 Valor recuento mensual":"💰 Valor actual almacén";
 el("textoValor").textContent=mensual?`Valor físico parcial · ${mesDashboard.value}`:"Valor parcial de Productos";
 el("tituloCategorias").textContent=mensual?`📊 Valor del recuento por categoría · ${mesDashboard.value}`:"📊 Valor actual por categoría";
}
function limpiarResumen(mensaje){
 el("totalProductos").textContent="—";
 el("valorAlmacen").textContent="—";
 el("listaCategorias").textContent=mensaje;
 if(window.Chart)Chart.getChart(el("graficoCategorias"))?.destroy();
}
function grafico(categorias,mensual){
 const ctx=el("graficoCategorias");
 if(ctx&&window.Chart){
  Chart.getChart(ctx)?.destroy();
  new Chart(ctx,{type:"bar",data:{labels:categorias.map(([cat])=>cat),datasets:[{label:mensual?"Valor físico €":"Valor actual €",data:categorias.map(([,d])=>d.valor)}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{y:{beginAtZero:true}}}});
 }
}
function ordenar(categorias){
 const orden=k=>{const i=ordenFamilias.indexOf(k);return i<0?99:i;};
 return Object.entries(categorias).sort(([a],[b])=>orden(a)-orden(b));
}
function pintarStock(productos){
 const {categorias,valorTotal}=resumenInventario(productos.map(productoActual));
 const cats=ordenar(categorias);
 el("totalProductos").textContent=productos.length;
 el("valorAlmacen").textContent=euro(valorTotal);
 el("estadoRecuento").textContent="Stock actual de Productos; puede diferir del recuento de un mes si hubo ajustes o movimientos posteriores.";
 el("listaCategorias").innerHTML=cats.length?
  `<table class="tabla-productos"><thead><tr><th>Categoría</th><th>Productos</th><th>Stock actual</th><th>Valor parcial</th></tr></thead><tbody>${cats.map(([cat,d])=>`<tr><td><strong>${cat}</strong></td><td>${d.productos}</td><td>${numES(d.stock)}</td><td><strong>${euro(d.valor)}</strong></td></tr>`).join("")}</tbody><tfoot><tr><th>TOTAL</th><th>${productos.length}</th><th></th><th>${euro(valorTotal)}</th></tr></tfoot></table>`:"No hay productos.";
 grafico(cats,false);
}
function pintarRecuento(r,m){
 if(!r.revisados){
  limpiarResumen("No hay recuentos revisados para este mes.");
  el("estadoRecuento").textContent="Selecciona otro mes. No se han utilizado existencias actuales en su lugar.";
  return;
 }
 const cats=ordenar(r.categorias);
 el("totalProductos").textContent=r.revisados;
 el("valorAlmacen").textContent=euro(r.total);
 el("estadoRecuento").textContent=`${m} · Recuento físico guardado. ${r.excluidos} planchas con stock sin rendimiento excluidas de la valoración.${r.sinPrecio?" "+r.sinPrecio+" registros sin precio histórico: se usa el precio disponible de Productos.":""}`;
 el("listaCategorias").innerHTML=`<table class="tabla-productos"><thead><tr><th>Categoría</th><th>Revisados</th><th>Stock físico</th><th>Sin valoración (con stock)</th><th>Valor físico parcial</th></tr></thead><tbody>${cats.map(([f,c])=>`<tr><td><strong>${f}</strong></td><td>${c.revisados}</td><td>${c.revisados?numES(c.stock):"—"}</td><td>${c.excluidos}</td><td><strong>${c.revisados?euro(c.valor):"Sin recuento"}</strong></td></tr>`).join("")}</tbody><tfoot><tr><th>TOTAL RECUENTO</th><th>${r.revisados}</th><th></th><th>${r.excluidos}</th><th>${euro(r.total)}</th></tr></tfoot></table>`;
 grafico(cats.filter(([,c])=>c.revisados>0),true);
}
let pendientes=[],disponibles=[];
const periodoPendientes=paginador(document.getElementById("tablaPendientes").closest("table"),{repintar:pintarTablas});
const periodoDisponibles=paginador(document.getElementById("tablaDisponibles").closest("table"),{repintar:pintarTablas});
function pintarMovimientos(movimientos){
 const entradas=movimientos.filter(m=>m.tipo==="Entrada"&&(m.pcn||m.pvn));
 const salidas=movimientos.filter(m=>m.tipo==="Salida");

 const sumaSalidas=new Map();
 for(const x of salidas)sumaSalidas.set(x.entradaOrigenId,(sumaSalidas.get(x.entradaOrigenId)||0)+num(x.cantidad));
 const salidaEntrada=id=>sumaSalidas.get(id)||0;

 // Group order receipts by product + PCN + PVN to avoid counting the same ordered qty several times.
 const pedidos={};
 entradas.forEach(e=>{
   const k=`${e.productoId||e.codigo}|${norm(e.pcn)}|${norm(e.pvn)}`;
   if(!pedidos[k]) pedidos[k]={codigo:e.codigo||e.referencia||"",pcn:e.pcn||"",pvn:e.pvn||"",pedido:num(e.cantidadPedida),recibido:0};
   pedidos[k].pedido=Math.max(pedidos[k].pedido,num(e.cantidadPedida));
   pedidos[k].recibido+=num(e.cantidad);
 });
 const listaPedidos=Object.values(pedidos).map(p=>({...p,pendiente:Math.max(p.pedido-p.recibido,0)}));
 pendientes=listaPedidos.filter(p=>p.pendiente>0);
 const pendienteRecibir=pendientes.reduce((s,p)=>s+p.pendiente,0);

 disponibles=entradas.map(e=>{
   const entro=num(e.cantidad),salio=salidaEntrada(e.id);
   return {codigo:e.codigo||e.referencia||"",pcn:e.pcn||"",pvn:e.pvn||"",entro,salio,disponible:Math.max(entro-salio,0)};
 }).filter(x=>x.disponible>0);
 const disponibleEntradas=disponibles.reduce((s,x)=>s+x.disponible,0);


 document.getElementById("pendienteRecibir").textContent=pendienteRecibir;
 document.getElementById("disponibleEntradas").textContent=disponibleEntradas;
 pintarTablas();
}
function pintarTablas(){
 const visiblesPendientes=periodoPendientes.filas(pendientes),visiblesDisponibles=periodoDisponibles.filas(disponibles);
 document.getElementById("tablaPendientes").innerHTML=pendientes.length?visiblesPendientes.map(p=>`<tr><td><b>${p.codigo}</b></td><td>${p.pcn}</td><td>${p.pvn}</td><td>${p.pedido}</td><td>${p.recibido}</td><td><b>${p.pendiente}</b></td></tr>`).join(""):'<tr><td colspan="6">✅ No hay pedidos pendientes.</td></tr>';

 document.getElementById("tablaDisponibles").innerHTML=disponibles.length?visiblesDisponibles.map(x=>`<tr><td><b>${x.codigo}</b></td><td>${x.pcn}</td><td>${x.pvn}</td><td>${x.entro}</td><td>${x.salio}</td><td><b>${x.disponible}</b></td></tr>`).join(""):'<tr><td colspan="6">No hay material disponible de entradas.</td></tr>';
}
// El recuento mensual es la vista inicial. No se vuelca sobre Productos.
let stockVista=null,movimientosVista=null,mesVista=null,cargando=false,modoMostrado=null;
const barra=barraLectura(refrescar);
const tokenActual=()=>{try{return localStorage.getItem("inventarioStockActualizado")||"";}catch{return null;}};
async function leerRecuento(m,forzar){
 if(!/^\d{4}-\d{2}$/.test(m))throw Error("Selecciona un mes válido.");
 if(!forzar&&mesVista?.mes===m&&vigente(mesVista))return mesVista;
 await autenticacion;
 const sello=tokenActual();
 const snap=await getDocsFromServer(query(collection(db,"revisionesStock"),where("mes","==",m)));
 const registros=snap.docs.map(d=>({...d.data(),id:d.id})).filter(x=>x.mes===m);
 // Si el recuento contiene su ficha y precio guardados, no necesita consultar
 // Productos. Así la valoración no cambia por modificaciones posteriores.
 const necesitaProductos=registros.some(r=>r.revisado&&r.productoId&&(!Array.isArray(r.fichaArticulo)||r.fichaArticulo.length!==7||r.precioRevision==null||r.precioRevision===""));
 let p=new Map();
 if(necesitaProductos||registros.some(bajaAuxiliarDiciembre)){const v=await leerVista("productos",{forzar});p=new Map([...v.filas,...(v.archivados||[])].map(x=>[x.id,x]));}
 return {mes:m,resumen:resumenRecuento(excluirBajasAuxiliares(registros,p),p),fecha:Date.now(),token:sello};
}
async function refrescar(forzar=false){
 if(cargando)return;
 const mensual=esRecuento(),m=mesDashboard.value,clave=mensual?"mes:"+m:"actual";
 const vistaVigente=mensual?mesVista?.mes===m&&vigente(mesVista):vigente(stockVista);
 if(!forzar&&modoMostrado===clave&&vistaVigente&&vigente(movimientosVista))return;
 cargando=true;modo.disabled=mesDashboard.disabled=true;barra.inicio();tituloVista();
 if(modoMostrado!==clave){limpiarResumen("Consultando datos…");el("estadoRecuento").textContent=mensual?"Consultando recuentos del mes…":"Consultando stock actual…";}
 const principal=(async()=>{
  try{
   if(mensual){mesVista=await leerRecuento(m,forzar);pintarRecuento(mesVista.resumen,m);barra.fin(mesVista);}
   else{stockVista=await leerVista("productos",{forzar});pintarStock(stockVista.filas);barra.fin(stockVista);}
   modoMostrado=clave;
  }catch(e){
   console.error(e);modoMostrado=null;limpiarResumen("No se pudo consultar la vista seleccionada.");
   el("estadoRecuento").textContent="Error de consulta: "+(e.code==="resource-exhausted"?"Límite de Firebase agotado.":e.message);
   barra.error(e);
  }
 })();
 const operaciones=(async()=>{
  try{
   const v=await leerVista("movimientos",{forzar});
   if(v!==movimientosVista){pintarMovimientos(v.filas);movimientosVista=v;}
   el("estadoMovimientos").textContent="";
  }catch(e){console.error(e);el("estadoMovimientos").textContent="No se pudieron actualizar los movimientos. "+(e.code==="resource-exhausted"?"Límite de Firebase agotado.":e.message);}
 })();
 try{await Promise.all([principal,operaciones]);}
 finally{cargando=false;modo.disabled=mesDashboard.disabled=false;}
}
modo.addEventListener("change",()=>refrescar());
mesDashboard.addEventListener("change",()=>refrescar());
window.addEventListener("focus",()=>refrescar());
avisoValoracion();
refrescar();
