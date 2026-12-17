import {leerVista,barraLectura,vigente,fechaMovimiento} from "./vista-stock.js?v=20261217r4";
import {paginador} from "./paginacion.js?v=20261217r4";
let movimientos=[],vista=null,cargando=false,sumaSalidas=new Map();
const buscar=document.getElementById("buscar");
const tabla=document.getElementById("tablaTrazabilidad");
const detalle=document.getElementById("listaMovimientos");
const norm=v=>String(v||"").trim().toLowerCase();

function fecha(f){try{return fechaMovimiento(f).toLocaleString("es-ES")}catch{return""}}

function codigoDe(e){return e.codigo||e.referencia||""}
function salidasEntrada(id){return sumaSalidas.get(id)||0;}
function coincide(m,q){
 if(!q)return true;
 return [m.codigo,m.referencia,m.producto,m.pcn,m.pvn].some(v=>norm(v).includes(q));
}
const pagEntradas=paginador(tabla.closest("table"),{repintar:pintar});
const pagDetalle=paginador(detalle,{repintar:pintar});
const barra=barraLectura(cargar);
function pintar(){
 const q=norm(buscar.value);
 const entradas=movimientos.filter(m=>m.tipo==="Entrada"&&(m.pcn||m.pvn)&&coincide(m,q));

 const visibles=pagEntradas.filas(entradas);
 if(!entradas.length){
   tabla.innerHTML='<tr><td colspan="8">No hay entradas que coincidan.</td></tr>';
 }else{
   tabla.innerHTML=visibles.map(e=>{
     const pedido=Number(e.cantidadPedida||0);
     const recibido=Number(e.cantidad||0);
     const salidas=salidasEntrada(e.id);
     const disponible=Math.max(recibido-salidas,0);
     const estado=disponible<=0?"Agotada":salidas>0?"Parcial":"Disponible";
     return `<tr>
       <td><strong>${codigoDe(e)}</strong></td>
       <td><strong>${e.pcn||""}</strong></td>
       <td><strong>${e.pvn||""}</strong></td>
       <td>${pedido}</td><td>${recibido}</td><td>${salidas}</td>
       <td><strong>${disponible}</strong></td><td>${estado}</td>
     </tr>`;
   }).join("");
 }

 const ids=new Set(entradas.map(e=>e.id));
 const claves=new Set(entradas.map(e=>`${norm(e.pcn)}|${norm(e.pvn)}|${norm(e.codigo)}`));
 const datos=movimientos.filter(m=>{
   if(m.tipo==="Entrada") return ids.has(m.id);
   if(m.tipo==="Salida"&&m.entradaOrigenId) return ids.has(m.entradaOrigenId);
   return q&&coincide(m,q);
 }).sort((a,b)=>(b.fecha?.seconds||0)-(a.fecha?.seconds||0));

 const visiblesDetalle=pagDetalle.filas(datos);
 detalle.innerHTML=datos.length?`<table class="tabla-productos"><thead><tr><th>Fecha</th><th>Tipo</th><th>Código</th><th>PCN</th><th>PVN</th><th>Producto</th><th>Cantidad</th><th>Stock final</th></tr></thead><tbody>${
 visiblesDetalle.map(m=>`<tr><td>${fecha(m.fecha)}</td><td>${m.tipo||""}</td><td>${m.codigo||m.referencia||""}</td><td>${m.pcn||""}</td><td>${m.pvn||""}</td><td>${m.producto||""}</td><td>${Number(m.cantidad||0)}</td><td>${m.stockFinal??""}</td></tr>`).join("")
 }</tbody></table>`:'No hay movimientos para mostrar.';
}
async function cargar(forzar=false){
 if(cargando||(!forzar&&vigente(vista)))return;
 cargando=true;barra.inicio();
 try{
  const nueva=await leerVista("movimientos",{forzar});
  if(nueva!==vista){
   vista=nueva;
   movimientos=[...nueva.filas].sort((a,b)=>(b.fecha?.seconds||0)-(a.fecha?.seconds||0));
   sumaSalidas=new Map();
   for(const m of movimientos)if(m.tipo==="Salida")sumaSalidas.set(m.entradaOrigenId,(sumaSalidas.get(m.entradaOrigenId)||0)+Number(m.cantidad||0));
   pintar();
  }
  barra.fin(nueva);
 }catch(e){console.error(e);barra.error(e);if(!vista)tabla.innerHTML='<tr><td colspan="8">Error cargando trazabilidad.</td></tr>';}
 finally{cargando=false;}
}
let espera;
buscar.addEventListener("input",()=>{clearTimeout(espera);espera=setTimeout(()=>{pagEntradas.reiniciar();pagDetalle.reiniciar();pintar();},120);});
cargar();window.addEventListener("focus",()=>cargar());
