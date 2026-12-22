import {movimientosActivos} from "./estado-movimientos.js?v=20261221r8";
import {compararOrden,proveedorOrden} from "./orden-stock.js?v=20261217r4";
import {db,collection,getDocs,doc,updateDoc,addDoc,serverTimestamp} from "./firebase.js?v=20261217r4";
import {familiaDe} from "./familias.js?v=20261217r4";

const producto=document.getElementById("producto");
const buscadorProducto=document.getElementById("buscadorProducto");
const resultadosProducto=document.getElementById("resultadosProducto");
const datosProducto=document.getElementById("datosProducto");
const pcn=document.getElementById("pcn");
const pvn=document.getElementById("pvn");
const cantidadPedida=document.getElementById("cantidadPedida");
const cantidad=document.getElementById("cantidad");
const observaciones=document.getElementById("observaciones");
const boton=document.getElementById("guardarEntrada");
const resumen=document.getElementById("resumenEntrada");
const tabla=document.getElementById("tablaEntradas");

let productos=[],movimientos=[],seleccionado=null;
const norm=v=>String(v||"").trim().toUpperCase();

function entradasMismoPedido(){
 const P=norm(pcn.value),V=norm(pvn.value);
 if(!seleccionado||(!P&&!V)) return [];
 return movimientos.filter(m=>m.tipo==="Entrada" &&
   (m.productoId===seleccionado.id || (m.codigo&&m.codigo===seleccionado.codigo)) &&
   (!P||norm(m.pcn)===P) && (!V||norm(m.pvn)===V));
}
function recibidoAnterior(){return entradasMismoPedido().reduce((s,m)=>s+Number(m.cantidad||0),0)}
function recuperarPedido(){
 const prev=entradasMismoPedido();
 if(prev.length){
   const ped=Number(prev[0].cantidadPedida||0);
   if(ped>0) cantidadPedida.value=ped;
 }
 actualizarResumen();
}
function actualizarResumen(){
 const ped=Number(cantidadPedida.value||0);
 const ant=recibidoAnterior();
 const ahora=Number(cantidad.value||0);
 const total=ant+ahora;
 if(!ped){resumen.textContent=ant?`Recibido anteriormente: ${ant}`:"";return}
 const pend=ped-total;
 resumen.textContent=pend>0?`Recibido anteriormente: ${ant} · Con esta entrada: ${total} · Pendiente: ${pend}`:
 pend===0?`Pedido completo · Total recibido: ${total}`:`Exceso: ${Math.abs(pend)} · Total recibido: ${total}`;
}
function actualizarProducto(){
 seleccionado=productos.find(x=>x.id===producto.value)||null;
 if(seleccionado){
   const codigo=seleccionado.codigo||seleccionado.referencia||"";
   const descripcion=seleccionado.nombre||seleccionado.descripcion||"";
   datosProducto.innerHTML=`<strong>${codigo}</strong>${descripcion?` · ${descripcion}`:""} · Stock: ${Number(seleccionado.stock||0)}`;
 }else{
   datosProducto.innerHTML="";
 }
 recuperarPedido();
}

function mostrarResultadosProducto(){
 const q=String(buscadorProducto.value||"").trim().toLowerCase();
 if(!q){resultadosProducto.style.display="none";resultadosProducto.innerHTML="";return;}
 const lista=productos.filter(x=>{
   const codigo=String(x.codigo||x.referencia||"").toLowerCase();
   return codigo.includes(q);
 }).slice(0,30);

 resultadosProducto.innerHTML=lista.length?lista.map(x=>{
   const codigo=x.codigo||x.referencia||"";
   const desc=x.nombre||x.descripcion||"";
   return `<div data-id="${x.id}" style="padding:9px 10px;border-bottom:1px solid #eee;cursor:pointer"><strong>${codigo}</strong>${desc?` · ${desc}`:""} · Stock ${Number(x.stock||0)}</div>`;
 }).join(""):'<div style="padding:10px">No se encontró ningún TA/PF.</div>';
 resultadosProducto.style.display="block";

 resultadosProducto.querySelectorAll("[data-id]").forEach(el=>{
   el.onclick=()=>{
     producto.value=el.dataset.id;
     seleccionado=productos.find(x=>x.id===producto.value)||null;
     buscadorProducto.value=seleccionado?(seleccionado.codigo||seleccionado.referencia||""):"";
     resultadosProducto.style.display="none";
     actualizarProducto();
   };
 });
}
function fecha(m){try{return (m.fecha?.toDate?m.fecha.toDate():new Date(m.fecha)).toLocaleDateString("es-ES")}catch{return""}}
function pintar(){
 const ens=movimientos.filter(m=>m.tipo==="Entrada"&&(m.pcn||m.pvn)).sort((a,b)=>(b.fecha?.seconds||0)-(a.fecha?.seconds||0));
 tabla.innerHTML=ens.length?ens.map(m=>{
   const ped=Number(m.cantidadPedida||0),rec=Number(m.recibidoAcumulado||m.cantidad||0),pen=Math.max(ped-rec,0);
   const est=ped?rec<ped?"Parcial":rec===ped?"Completo":"Exceso":"";
   return `<tr><td style="padding:9px;border-bottom:1px solid #eee">${fecha(m)}</td><td style="padding:9px;border-bottom:1px solid #eee"><b>${m.pcn||""}</b></td><td style="padding:9px;border-bottom:1px solid #eee"><b>${m.pvn||""}</b></td><td style="padding:9px;border-bottom:1px solid #eee">${m.codigo||m.referencia||m.producto||""}</td><td style="padding:9px;border-bottom:1px solid #eee;text-align:right">${ped}</td><td style="padding:9px;border-bottom:1px solid #eee;text-align:right">${rec}</td><td style="padding:9px;border-bottom:1px solid #eee;text-align:right">${pen}</td><td style="padding:9px;border-bottom:1px solid #eee">${est}</td></tr>`;
 }).join(""):'<tr><td colspan="8" style="padding:14px">Todavía no hay entradas.</td></tr>';
}
async function cargar(){
 const[ps,ms]=await Promise.all([getDocs(collection(db,"productos")),getDocs(collection(db,"movimientos"))]);
 productos=ps.docs.map(d=>({id:d.id,...d.data()})).filter(p=>p.archivadoEVASea!==true).sort(compararOrden);
 movimientos=movimientosActivos(ms.docs.map(d=>({id:d.id,...d.data()})));
 producto.value=""; seleccionado=null; datosProducto.innerHTML=""; pintar();
}
buscadorProducto.oninput=mostrarResultadosProducto;
pcn.oninput=recuperarPedido;pvn.oninput=recuperarPedido;
cantidadPedida.oninput=actualizarResumen;cantidad.oninput=actualizarResumen;

boton.onclick=async()=>{
 actualizarProducto();
 const P=norm(pcn.value),V=norm(pvn.value),ped=Number(cantidadPedida.value),rec=Number(cantidad.value);
 if(!seleccionado)return alert("Selecciona un producto");
 if(!P)return alert("Introduce el PCN");
 if(!V)return alert("Introduce el PVN");
 if(!(ped>0))return alert("Introduce la cantidad pedida");
 if(!(rec>0))return alert("Introduce la cantidad recibida");
 const ant=recibidoAnterior(),acu=ant+rec,pend=Math.max(ped-acu,0),dif=acu-ped;
 const estado=acu<ped?"Parcial":acu===ped?"Completo":"Exceso";
 const stockAnterior=Number(seleccionado.stock||0),stockFinal=stockAnterior+rec;
 await updateDoc(doc(db,"productos",seleccionado.id),{stock:stockFinal});
 await addDoc(collection(db,"movimientos"),{tipo:"Entrada",productoId:seleccionado.id,codigo:seleccionado.codigo||"",producto:seleccionado.nombre||"",categoria:familiaDe(seleccionado),pcn:P,pvn:V,cantidadPedida:ped,cantidad:rec,recibidoAnterior:ant,recibidoAcumulado:acu,pendiente:pend,diferencia:dif,estadoPedido:estado,stockAnterior,stockFinal,observaciones:observaciones.value.trim(),fecha:serverTimestamp()});
 alert(`✅ Entrada registrada · Pendiente: ${pend}`);
 location.reload();
};
cargar();