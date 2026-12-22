import {movimientosDeEntradas} from "./estado-movimientos.js?v=20261221r8";
import {leerVista,barraLectura,vigente,fechaMovimiento} from "./vista-stock.js?v=20261222r9";
import {paginador} from "./paginacion.js?v=20261217r4";
let movimientos=[],vista=null,cargando=false,sumaSalidas=new Map();
const buscar=document.getElementById("buscar");
const tabla=document.getElementById("tablaTrazabilidad");
const detalle=document.getElementById("listaMovimientos");
const elegidos=new Set();
let anulados=[],accion=null,guardando=false;
const preparar=document.getElementById("prepararAnulacion"),confirmacion=document.getElementById("confirmacionAnulacion"),resumenAnulacion=document.getElementById("resumenAnulacion"),estadoAnulacion=document.getElementById("estadoAnulacion"),confirmar=document.getElementById("confirmarAnulacion"),cancelar=document.getElementById("cancelarAnulacion");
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
   tabla.innerHTML='<tr><td colspan="9">No hay entradas que coincidan.</td></tr>';
 }else{
   tabla.innerHTML=visibles.map((e,i)=>{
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
       <td><input type="checkbox" class="seleccionar-prueba" data-fila="${i}" aria-label="Seleccionar entrada de prueba" ${elegidos.has(e.id)?"checked":""} ${guardando||accion?"disabled":""}></td>
     </tr>`;
   }).join("");
 }

 for(const control of tabla.querySelectorAll(".seleccionar-prueba"))control.onchange=()=>{
   const fila=visibles[Number(control.dataset.fila)];if(!fila)return;
   if(control.checked)elegidos.add(fila.id);else elegidos.delete(fila.id);
   preparar.disabled=guardando||!!accion||elegidos.size===0;
 };
 preparar.disabled=guardando||!!accion||elegidos.size===0;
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
function describir(m){return [m.tipo,codigoDe(m),m.pcn,m.pvn,Number(m.cantidad||0)+" ud."].join(" · ");}
function mostrarConfirmacion(filas,restaurar=false,grupo=null){
 if(guardando||!filas.length)return;
 accion={filas,restaurar,grupo};
 resumenAnulacion.textContent=(restaurar?"Restaurar":"Anular")+" "+filas.length+" movimiento(s):\n"+filas.map(describir).join("\n")+"\nNo se modifican las existencias ni los cierres.";
 confirmar.textContent=restaurar?"Confirmar restauración":"Confirmar anulación de pruebas";
 confirmacion.hidden=false;estadoAnulacion.textContent="";pintar();
}
function limpiarConfirmacion(){accion=null;confirmacion.hidden=true;pintar();}
function pintarAnulados(){
 const lista=document.getElementById("listaAnulados");
 document.getElementById("tituloAnulados").textContent="Movimientos anulados ("+anulados.length+")";
 lista.textContent="";
 const grupos=new Map();
 for(const m of anulados){const g=m.grupoAnulacion;if(!grupos.has(g))grupos.set(g,[]);grupos.get(g).push(m);}
 for(const [g,filas] of grupos){
  const bloque=document.createElement("div");bloque.style.padding="8px";
  const texto=document.createElement("p");texto.textContent=filas.map(describir).join(" | ");bloque.append(texto);
  if(g){const btn=document.createElement("button");btn.type="button";btn.textContent="Restaurar grupo";btn.onclick=()=>mostrarConfirmacion(filas,true,g);bloque.append(btn);}
  lista.append(bloque);
 }
}
preparar.onclick=()=>mostrarConfirmacion(movimientosDeEntradas(movimientos,[...elegidos]));
cancelar.onclick=()=>{if(!guardando)limpiarConfirmacion();};
confirmar.onclick=async()=>{
 if(!accion||guardando)return;
 guardando=true;confirmar.disabled=cancelar.disabled=true;
 try{
  const {cambiarAnulacion}=await import("./anular-movimientos.js?v=20261221r8");
  const actual=accion;
  const n=await cambiarAnulacion(actual.filas,actual);
  elegidos.clear();limpiarConfirmacion();
  await cargar(true);
  estadoAnulacion.textContent=n+(actual.restaurar?" movimientos restaurados.":" movimientos de prueba anulados. Stock y cierres sin cambios.");
 }catch(e){estadoAnulacion.textContent="No se pudo completar: "+e.message;console.error(e);}
 finally{guardando=false;confirmar.disabled=cancelar.disabled=false;pintar();}
};
async function cargar(forzar=false){
 if(cargando||(!forzar&&vigente(vista)))return;
 cargando=true;barra.inicio();
 try{
  const nueva=await leerVista("movimientos",{forzar});
  if(nueva!==vista){
   vista=nueva;anulados=nueva.anulados||[];
   movimientos=[...nueva.filas].sort((a,b)=>(b.fecha?.seconds||0)-(a.fecha?.seconds||0));
   sumaSalidas=new Map();
   for(const m of movimientos)if(m.tipo==="Salida")sumaSalidas.set(m.entradaOrigenId,(sumaSalidas.get(m.entradaOrigenId)||0)+Number(m.cantidad||0));
   for(const id of elegidos)if(!movimientos.some(m=>m.id===id))elegidos.delete(id);
   pintar();pintarAnulados();
  }
  barra.fin(nueva);
 }catch(e){console.error(e);barra.error(e);if(!vista)tabla.innerHTML='<tr><td colspan="9">Error cargando trazabilidad.</td></tr>';}
 finally{cargando=false;}
}
let espera;
buscar.addEventListener("input",()=>{clearTimeout(espera);espera=setTimeout(()=>{pagEntradas.reiniciar();pagDetalle.reiniciar();pintar();},120);});
cargar();window.addEventListener("focus",()=>cargar());
