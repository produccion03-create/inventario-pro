import {leerVista} from "./vista-stock.js?v=20261222r9";
import {getDocsFromServer,getDocFromServer} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {cargarPDF} from "./exportaciones.js?v=20261217r4";
import {invalidarFicha,compararOrden,proveedorOrden,camposArticulo,cabeceraArticulo,celdasArticulo} from "./orden-stock.js?v=20261217r4";
import {precioBase,precioRecuento,pendienteRecuento,resumenRecuento,numero,avisoValoracion} from "./datos-stock.js?v=20261222r15";
import {db,collection,getDocs,getDoc,query,where,doc,setDoc,serverTimestamp} from "./firebase.js?v=20261217r4";
import {FAMILIAS,familiaDe,normalizarFamilia} from "./familias.js?v=20261217r4";
const familiaSelect=document.getElementById("familia"),mesSelect=document.getElementById("mesRevision"),tbody=document.getElementById("tablaRevision"),resumen=document.getElementById("resumen");
let productos=[],revisiones=new Map(),cerrado=false,mesCargado=null,secuenciaMes=0;
const estadoMes=document.getElementById("estadoMesRevision");
const ahora=new Date(),mesActual=`${ahora.getFullYear()}-${String(ahora.getMonth()+1).padStart(2,"0")}`;
mesSelect.value=mesActual;
const mesElegido=()=>mesSelect.value||mesActual;
const t=v=>String(v??"").trim(), n=numero;
function esc(v){return t(v).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;")}
function articulosVista(){
 if(!cerrado)return productos;
 // Los artículos de un mes cerrado se obtienen del recuento persistido,
 // no del catálogo que puede cambiar con altas, bajas o cambios de familia.
 const actuales=new Map(productos.map(p=>[p.id,p]));
 return [...revisiones].map(([id,r])=>{
  const p={...(actuales.get(id)||{}),...r,id,familia:normalizarFamilia(r.familia),stock:r.stockSistema,nombre:r.nombreProducto};
  if(r.fichaArticulo?.length===7){
   [p.codigo,p.nombreMaterial,p.material,p.descripcion,p.color,p.proveedor,p.formato]=r.fichaArticulo;
   p.fichaExcelCompleta=true;
  }
  return p;
 }).filter(p=>FAMILIAS.includes(familiaDe(p)));
}
async function cargarMes(){
 const m=mesElegido(),turno=++secuenciaMes,anterior=familiaSelect.value;
 mesCargado=null;familiaSelect.disabled=true;estadoMes.textContent="Consultando revisión…";
 tbody.innerHTML='<tr><td colspan="12">Consultando revisión…</td></tr>';resumen.innerHTML="";
 try{
  const [rs,cs]=await Promise.all([getDocsFromServer(query(collection(db,"revisionesStock"),where("mes","==",m))),getDocFromServer(doc(db,"cierresInventario",m))]);
  if(turno!==secuenciaMes||m!==mesElegido())return;
  cerrado=!!(cs.exists()&&cs.data().cerrado);
  revisiones.clear();rs.forEach(d=>{const r=d.data();if(r.mes===m&&r.productoId)revisiones.set(r.productoId,r)});
  const vista=articulosVista();
  familiaSelect.innerHTML='<option value="">Selecciona una familia...</option>';
  FAMILIAS.forEach(f=>{const c=vista.filter(p=>familiaDe(p)===f).length;if(c){const o=document.createElement("option");o.value=f;o.textContent=`${f} (${c})`;familiaSelect.appendChild(o)}});
  familiaSelect.value=anterior;mesCargado=m;
  estadoMes.textContent=cerrado?"🔒 Inventario cerrado. Las diferencias del recuento son históricas, no ajustes pendientes. Solo lectura.":"";
  render();
 }catch(e){if(turno===secuenciaMes){estadoMes.textContent="No se pudo consultar la revisión: "+e.message;console.error(e);}}
 finally{if(turno===secuenciaMes)familiaSelect.disabled=false;}
}
async function cargarDatos(){
 const ps=await leerVista("productos");
 productos=ps.filas.map(p=>({...p})).filter(p=>FAMILIAS.includes(familiaDe(p)));
 await cargarMes();
}
function lista(){return articulosVista().filter(p=>familiaDe(p)===familiaSelect.value).sort(compararOrden)}
function resumenUI(l){if(!l.length){resumen.innerHTML="";return}const r=l.filter(p=>revisiones.get(p.id)?.revisado).length;resumen.innerHTML=`<span class="chip">Total: ${l.length}</span><span class="chip">Revisados: ${r}</span><span class="chip">Pendientes: ${l.length-r}</span><span class="chip">Mes: ${mesElegido()}</span>`}
function render(){
 if(mesCargado!==mesElegido())return;
 const l=lista();if(!familiaSelect.value){tbody.innerHTML='<tr><td colspan="12">Selecciona una familia.</td></tr>';resumenUI([]);return}
 tbody.innerHTML=l.map(p=>{const r=revisiones.get(p.id),f=r?.stockFisico??"",base=r?.stockSistema??p.stock,d=f===""?"":n(f)-n(base),ok=!!r?.revisado;return `<tr data-id="${p.id}" class="${ok?"revisado":""}">${celdasArticulo(p)}<td>${n(base)}</td><td><input class="stock-fisico" type="number" step="any" inputmode="decimal" value="${f}" ${cerrado?"disabled":""}></td><td class="diferencia">${d===""?"—":d}</td><td><input class="check-revisado" type="checkbox" ${ok?"checked":""} ${cerrado?"disabled":""}></td><td class="estado">${ok?(cerrado?"✓ Cerrado":"✓ Revisado"):"Pendiente"}</td></tr>`}).join("");
 resumenUI(l);
}
async function guardar(tr,ok=true){
 if(cerrado||mesCargado!==mesElegido())return;
 const p=productos.find(x=>x.id===tr.dataset.id),input=tr.querySelector(".stock-fisico"),check=tr.querySelector(".check-revisado"),estado=tr.querySelector(".estado"),dif=tr.querySelector(".diferencia");
 const cierre=await getDocFromServer(doc(db,"cierresInventario",mesElegido())); if(cierre.exists()&&cierre.data().cerrado){alert("Mes cerrado: no se puede modificar el recuento.");render();return;}
 const actual=await getDocFromServer(doc(db,"productos",p.id));if(!actual.exists()){alert("Producto no encontrado");return;} if(actual.data().archivadoEVASea===true){alert("Referencia archivada; vuelve a cargar la revisión.");return;} Object.assign(p,actual.data());invalidarFicha(p);
 if(input.value===""){if(ok){alert("Introduce el stock físico.");check.checked=false;input.focus()}return}
 const fisico=Number(input.value);if(!Number.isFinite(fisico)||fisico<0){alert("Stock físico no válido.");check.checked=false;return}
 tr.classList.add("guardando");estado.textContent="Guardando...";
 const datos={fichaArticulo:camposArticulo(p),productoId:p.id,codigo:p.codigo||"",nombreProducto:p.nombre||"",familia:familiaDe(p),subfamilia:p.subfamilia||"",material:p.material||"",descripcion:p.descripcion||"",formato:p.formato||"",precioRevision:revisiones.get(p.id)?.precioRevision??precioBase(p),precioBaseEsPlanchaRevision:revisiones.has(p.id)?revisiones.get(p.id).precioBaseEsPlanchaRevision===true:p.precioBaseEsPlancha===true,stockSistema:n(revisiones.get(p.id)?.stockSistema??p.stock),stockFisico:fisico,diferencia:fisico-n(revisiones.get(p.id)?.stockSistema??p.stock),mes:mesElegido(),revisado:ok,fechaRevision:serverTimestamp()};
 try{await setDoc(doc(db,"revisionesStock",`${mesElegido()}_${p.id}`),datos,{merge:true});revisiones.set(p.id,{...datos});dif.textContent=datos.diferencia;check.checked=ok;tr.classList.toggle("revisado",ok);estado.textContent=ok?"✓ Revisado":"Pendiente";resumenUI(lista())}catch(e){console.error(e);estado.textContent="Error";alert(`No se pudo guardar: ${e.message}`)}finally{tr.classList.remove("guardando")}
}
mesSelect.addEventListener("change",cargarMes);
familiaSelect.addEventListener("change",render);
tbody.addEventListener("focusin",e=>{const tr=e.target.closest("tr[data-id]");if(tr){tbody.querySelectorAll(".activa").forEach(x=>x.classList.remove("activa"));tr.classList.add("activa")}});
tbody.addEventListener("input",e=>{if(!e.target.classList.contains("stock-fisico"))return;const tr=e.target.closest("tr"),p=productos.find(x=>x.id===tr.dataset.id),c=tr.querySelector(".diferencia");c.textContent=e.target.value===""?"—":Number(e.target.value)-n(revisiones.get(p.id)?.stockSistema??p.stock)});
tbody.addEventListener("change",async e=>{const tr=e.target.closest("tr[data-id]");if(tr&&e.target.classList.contains("check-revisado"))await guardar(tr,e.target.checked);else if(tr&&e.target.classList.contains("stock-fisico")&&tr.querySelector(".check-revisado").checked&&!tr.classList.contains("guardando"))await guardar(tr,true)});
tbody.addEventListener("keydown",async e=>{if(!e.target.classList.contains("stock-fisico")||e.key!=="Enter")return;e.preventDefault();const tr=e.target.closest("tr[data-id]"),c=tr.querySelector(".check-revisado");c.checked=true;await guardar(tr,true);const sig=tr.nextElementSibling?.querySelector(".stock-fisico");if(sig){sig.focus();sig.select();sig.scrollIntoView({block:"center",behavior:"smooth"})}});

cargarDatos().catch(e=>{console.error(e);tbody.innerHTML=`<tr><td colspan="12">Error: ${esc(e.message)}</td></tr>`});
// Exportación de solo lectura: consulta directamente los recuentos persistidos.
async function exportar(tipo){
 const m=mesElegido(),f=familiaSelect.value;if(mesCargado!==m)return alert("Espera a que termine la consulta.");if(!f)return alert("Selecciona una familia.");
 const rs=await getDocsFromServer(query(collection(db,"revisionesStock"),where("mes","==",mesElegido())));
 const registros=rs.docs.map(d=>d.data()).filter(r=>r.mes===m&&normalizarFamilia(r.familia)===f&&r.productoId);
 const ids=new Set();for(const r of registros){if(ids.has(r.productoId))throw Error("Revisiones duplicadas: no se puede generar un informe fiable.");ids.add(r.productoId);}
 const mapa=new Map(registros.map(r=>[r.productoId,r]));
 const ps=lista();const filas=[...ps,...registros.filter(r=>!ps.some(p=>p.id===r.productoId)).map(r=>({id:r.productoId,codigo:r.codigo,nombre:r.nombreProducto}))].map(p=>{
 const r=mapa.get(p.id);const valido=v=>v!==null&&v!==undefined&&v!==""&&Number.isFinite(Number(v));
 const a=valido(r?.stockSistema)?Number(r.stockSistema):null,b=valido(r?.stockFisico)?Number(r.stockFisico):null,c=r&&!pendienteRecuento(r,p)?precioRecuento(r,p):null;
 return [...(r?.fichaArticulo?.length===7?r.fichaArticulo:camposArticulo(p)),a??"",b??"",a!==null&&b!==null?b-a:"",c??"",b!==null&&c!==null?b*c:"",a!==null&&b!==null&&c!==null?(b-a)*c:"",r?.revisado?"Revisado":"Pendiente",r&&pendienteRecuento(r,p)?"Sin rendimiento; excluido":""];
 });
 const totalRevisado=resumenRecuento(registros,new Map(ps.map(p=>[p.id,p])));
 const head=[...cabeceraArticulo,"Stock al revisar","Stock físico","Diferencia al revisar","Precio EUR","Valor físico EUR","Variación EUR","Estado","Criterio valoración"];
 const nombre=`revision_${m}_${f.replaceAll(" ","_")}`;
 if(tipo==="csv"){
 const q=v=>'"'+String(typeof v==="number"?String(v).replace(".",","):v??"").replaceAll('"','""')+'"';
 const csv='\uFEFF'+[["Mes","Familia",...head],...filas.map(r=>[m,f,...r])].map(r=>r.map(q).join(";")).join("\r\n");
 const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download=nombre+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }else{await cargarPDF();const pdf=new window.jspdf.jsPDF({orientation:"landscape",format:"a3"});pdf.text(`Revisión de stock - ${m} - ${f}`,10,15);pdf.setFontSize(10);pdf.text(`Valor físico de los revisados: ${totalRevisado.total.toLocaleString("es-ES",{style:"currency",currency:"EUR"})}. Planchas sin rendimiento excluidas.`,10,22);pdf.autoTable({startY:28,head:[head],body:filas.map(r=>r.map(v=>typeof v==="number"?String(Math.round(v*1000000)/1000000):v)),styles:{fontSize:8,cellPadding:1.5}});pdf.save(nombre+".pdf");}
}
for(const [id,tipo] of [["exportPDF","pdf"],["exportCSV","csv"]])document.getElementById(id).onclick=()=>exportar(tipo).catch(e=>alert("Error de exportación: "+e.message));

avisoValoracion();
