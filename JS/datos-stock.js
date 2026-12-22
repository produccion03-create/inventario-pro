import {esPlanchaDirecta} from "./eva-sea.js?v=20261222r11";
import {camposArticulo} from "./orden-stock.js?v=20261217r4";
import {familiaDe,normalizarFamilia,FAMILIAS} from "./familias.js?v=20261217r4";
export function numero(v){const n=Number(String(v??"").trim().replace(",","."));return Number.isFinite(n)?n:0;}
export function precioBase(p){return numero(p.precio ?? p.precioUnitario ?? p.precio_unitario ?? p.precioUnidad ?? p.coste ?? p.costo ?? p.valorUnitario ?? p.valor_unitario ?? 0);}
const norm=v=>String(v??"").trim().toLowerCase().replace(/\s+/g," ");
export function esPlancha(p){
 const formato=norm(p.formato||p.fichaArticulo?.[6]||camposArticulo(p)[6]);
 return familiaDe(p)==="Stock de planchas" && (/^planchas?$/.test(formato)||(!formato&&/-\s*plancha$/i.test(p.nombre||"")));
}
// Provisional desde diciembre: estos proveedores conservan ambos formatos
// y usan el precio base guardado, que en las parejas auditadas es el mismo.
const proveedoresPrecioIgual=new Set(["eva en","espigas","espigas 28mm","epdm","marmol","tacos wip","eva naup","eva naup panal suelo","eva bandeletas","pemarsa","colchoneta pemarsa","personalizadas","personalizados"]);
export function esPrecioProvisionalIgual(p){
 if(familiaDe(p)!=="Stock de planchas")return false;
 const ficha=camposArticulo(p);
 const prov=norm(ficha[5]||p.proveedor||p.ubicacion).normalize("NFD").replace(/[\u0300-\u036f]/g,"");
 if(prov)return proveedoresPrecioIgual.has(prov);
 // Solo identificar por descripción cuando no hay proveedor y el
 // material está expresamente indicado; nunca inferir por un color.
 return /\bEVA[ -]NAUP\b|\bEVA[ -]EPDM\b|\b(?:PR-)?ESPIGAS-28\b|\bEVA[ -]EN\b|\bEVA[ -]BANDELETAS\b/i.test([ficha[1],ficha[3],p.nombre,p.descripcion].join(" "));
}
export function rendimiento(p){return [p.proveedor,p.ubicacion,p.material,p.fichaArticulo?.[5],camposArticulo(p)[5]].some(v=>norm(v)==="eva nau")?8:0;}
// Regla de valoración de los informes de noviembre: la plancha sin
// rendimiento no se valora. No se pone a cero ni el stock ni el precio guardado.
const pendienteHistorico=p=>esPlancha(p)&&rendimiento(p)===0;
export const precioDirectoConfirmado=p=>esPlancha(p)&&p.precioBaseEsPlancha===true;
export function pendienteValor(p){return pendienteHistorico(p)&&!esPlanchaDirecta(p)&&!esPrecioProvisionalIgual(p)&&!precioDirectoConfirmado(p);}
export function precioDe(p){
 if(pendienteValor(p))return 0;
 if(precioDirectoConfirmado(p)||esPrecioProvisionalIgual(p))return precioBase(p);
 return esPlancha(p)&&rendimiento(p)===8?precioBase(p)/8:precioBase(p);
}
export function productoActual(p){return {...p,stock:numero(p.stock),precio:precioDe(p),valorPendiente:pendienteValor(p)};}
function fichaRecuento(r,p={}){
 const completa=Array.isArray(r.fichaArticulo)&&r.fichaArticulo.length===7;
 const ficha=completa?r.fichaArticulo:camposArticulo(p);
 const precio=r.precioRevision==null||r.precioRevision===""?precioBase(p):r.precioRevision;
 // Una ficha histórica completa prevalece sobre cualquier edición posterior.
 if(completa)return {familia:r.familia||familiaDe(p),nombre:r.nombreProducto||ficha[1],nombreMaterial:ficha[1],material:ficha[2],descripcion:ficha[3],proveedor:ficha[5],formato:ficha[6],fichaArticulo:ficha,fichaExcelCompleta:true,precio,precioBaseEsPlancha:r.precioBaseEsPlanchaRevision===true};
 return {...p,...r,familia:r.familia||familiaDe(p),formato:ficha[6]||r.formato||p.formato,proveedor:ficha[5]||p.proveedor,precio,precioBaseEsPlancha:r.precioBaseEsPlanchaRevision??p.precioBaseEsPlancha??false};
}
export function pendienteRecuento(r,p={}){return r.mes>="2026-11"&&(r.mes<"2026-12"?pendienteHistorico:pendienteValor)(fichaRecuento(r,p));}
export function precioRecuento(r,p={}){
 if(r.mes<"2026-11")return numero(r.precioRevision==null||r.precioRevision===""?precioBase(p):r.precioRevision);
 const ficha=fichaRecuento(r,p);
 if(r.mes<"2026-12"){
  if(pendienteHistorico(ficha))return 0;
  return esPlancha(ficha)&&rendimiento(ficha)===8?precioBase(ficha)/8:precioBase(ficha);
 }
 return precioDe(ficha);
}
export function avisoValoracion(){
 if(typeof document==="undefined")return;
 const titulo=document.querySelector("main h1")||document.querySelector("h1");
 if(!titulo)return;
 const nota=document.createElement("p");
 nota.className="aviso-valoracion";
 nota.textContent="Desde diciembre: EVA SEA y EVA YOGA valorados por plancha al precio base (1:1); EVA EN, Espigas, EPDM, Mármol, TACOS WIP, EVA NAUP, EVA Bandeletas, PEMARSA, Colchoneta PEMARSA y Personalizadas: tacos y planchas al mismo precio unitario provisional; EVA NAU a 8 planchas por taco. Las planchas con precio unitario confirmado se valoran directamente. Otras planchas sin rendimiento mantienen su stock y precio base sin valoración. Los recuentos anteriores conservan su criterio original.";
 titulo.insertAdjacentElement("afterend",nota);
}

// Única agregación para las vistas de stock ACTUAL. Recibe filas ya normalizadas
// con productoActual, de modo que EVA NAU nunca se divide entre 8 dos veces.
export function resumenInventario(productos){
 const categorias=Object.create(null);
 let unidades=0,bajo=0,sin=0;
 const compensaciones=Object.create(null);
 for(const p of productos){
  const stock=numero(p.stock),precio=numero(p.precio),valor=stock*precio;
  const cat=familiaDe(p)||"Sin categoría";
  const c=categorias[cat]??=( {productos:0,cantidad:0,stock:0,valor:0} );
  c.productos++;c.cantidad++;c.stock+=stock;
  // Suma compensada: evita que el orden de las filas altere la valoración.
  const y=valor-(compensaciones[cat]||0), t=c.valor+y;
  compensaciones[cat]=(t-c.valor)-y;c.valor=t;
  unidades+=stock;
  if(stock===0)sin++;
  if(stock>0&&stock<=numero(p.stockMinimo??5))bajo++;
 }
 // Redondear cada familia una sola vez; la suma de los subtotales coincide
 // con el total general y no depende del método de representación de moneda.
 let centimos=0;
 for(const c of Object.values(categorias)){
  const x=c.valor*100;
  const cents=Math.round(x+Math.abs(x)*Number.EPSILON*4);
  c.valor=cents/100;centimos+=cents;
 }
 return {valorTotal:centimos/100,unidades,bajo,sin,categorias};
}


// Valor físico de los recuentos del mes, nunca sustituye al stock actual.
export function resumenRecuento(revisiones,productos){
 const categorias=Object.fromEntries(FAMILIAS.map(f=>[f,{revisados:0,excluidos:0,sinPrecio:0,stock:0,valor:0}]));
 const ids=new Set();
 let total=0,revisados=0,excluidos=0,sinPrecio=0;
 for(const r of revisiones){
  const f=normalizarFamilia(r.familia);
  if(!r.revisado||!r.productoId||!Object.hasOwn(categorias,f))continue;
  if(ids.has(r.productoId))throw Error("Hay recuentos duplicados. Comprueba el cierre antes de valorar.");
  ids.add(r.productoId);
  const p=productos.get(r.productoId)||{};
  const stock=Number(r.stockFisico);
  if(r.stockFisico==null||r.stockFisico===""||!Number.isFinite(stock)||stock<0)throw Error("Hay un recuento físico sin cantidad válida.");
  const c=categorias[f];c.revisados++;c.stock+=stock;revisados++;
  if(pendienteRecuento(r,p)){if(stock>0){c.excluidos++;excluidos++;}continue;}
  if(r.precioRevision==null||r.precioRevision===""){c.sinPrecio++;sinPrecio++;}
  const valor=stock*precioRecuento(r,p);
  total+=valor;c.valor+=valor;
 }
 // Suma los importes de familia redondeados a céntimos, como en los cuatro PDF.
 const totalExacto=total;total=Object.values(categorias).reduce((s,c)=>s+Math.round(c.valor*100),0)/100;
 return {categorias,total,totalExacto,revisados,excluidos,sinPrecio};
}
