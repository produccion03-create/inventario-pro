import {leerVista,barraLectura,vigente} from "./vista-stock.js?v=20261216r1";
import {paginador} from "./paginacion.js?v=20261216r1";
import {familiaDe} from "./familias.js?v=20261216r1";

import {numero as num,productoActual,resumenInventario,avisoValoracion} from "./datos-stock.js?v=20261216r1";
const norm=v=>String(v||"").trim().toUpperCase();

function pintarStock(productos){
 const totalProductos=productos.length;
 const {categorias,valorTotal:valorAlmacen}=resumenInventario(productos.map(productoActual));
 document.getElementById("totalProductos").textContent=totalProductos;
 document.getElementById("valorAlmacen").textContent=valorAlmacen.toLocaleString("es-ES",{style:"currency",currency:"EUR"});
 const listaCategorias=document.getElementById("listaCategorias");
 const ordenFamilias=["Stock de planchas","Envases y embalaje","Materias primas auxiliares","Stock de productos terminados"];
 const catsOrdenadas=Object.entries(categorias).sort((a,b)=>ordenFamilias.indexOf(a[0])-ordenFamilias.indexOf(b[0]));
 listaCategorias.innerHTML=catsOrdenadas.length
   ? `<table class="tabla-productos"><thead><tr><th>Categoría</th><th>Productos</th><th>Stock</th><th>Valor</th></tr></thead><tbody>${
       catsOrdenadas.map(([cat,d])=>`<tr><td><strong>${cat}</strong></td><td>${d.productos}</td><td>${d.stock}</td><td><strong>${d.valor.toLocaleString("es-ES",{style:"currency",currency:"EUR"})}</strong></td></tr>`).join("")
     }</tbody></table>`
   : "No hay categorías.";

 const ctx=document.getElementById("graficoCategorias");
 if(ctx && window.Chart){
   const datosCategorias=Object.entries(categorias).sort((a,b)=>ordenFamilias.indexOf(a[0])-ordenFamilias.indexOf(b[0]));
   Chart.getChart(ctx)?.destroy();
   new Chart(ctx,{
     type:"bar",
     data:{
       labels:datosCategorias.map(([cat])=>cat),
       datasets:[{label:"Valor €",data:datosCategorias.map(([,d])=>d.valor)}]
     },
     options:{
       responsive:true,
       maintainAspectRatio:false,
       plugins:{legend:{display:false}},
       scales:{y:{beginAtZero:true}}
     }
   });
 }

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
let stockVista=null, movimientosVista=null,cargando=false;
const barra=barraLectura(refrescar);
async function refrescar(forzar=false){
 if(cargando)return;
 if(!forzar&&vigente(stockVista)&&vigente(movimientosVista))return;
 cargando=true;barra.inicio();
 try{
  await Promise.all([
   leerVista("productos",{forzar}).then(v=>{if(v!==stockVista){pintarStock(v.filas);stockVista=v;}}),
   leerVista("movimientos",{forzar}).then(v=>{if(v!==movimientosVista){pintarMovimientos(v.filas);movimientosVista=v;}})
  ]);
  barra.fin(stockVista.fecha<=movimientosVista.fecha?stockVista:movimientosVista);
 }catch(e){console.error(e);barra.error(e);}
 finally{cargando=false;}
}
refrescar();
window.addEventListener("focus",()=>refrescar());
avisoValoracion();
