import {camposArticulo} from "./orden-stock.js?v=20261217r4";
import {familiaDe} from "./familias.js?v=20261217r4";
import {productoActivo} from "./catalogo-activo.js?v=20261222r9";
const normalizar=s=>String(s??"").trim().toUpperCase().replace(/\s+/g," ");
const limpia=s=>String(s??"").trim().replace(/^PF\d+\s+/i,"").replace(/\s*-\s*Plancha$/i,"").trim();
export function esEVASea(p){
 const f=camposArticulo(p),prov=normalizar(f[5]||p.proveedor||p.ubicacion);
 return familiaDe(p)==="Stock de planchas"&&(prov==="EVA SEA"||(!prov&&/\bEVA[ -]SEA\b/i.test([f[1],f[3],p.nombre,p.descripcion].join(" "))));
}
const YOGA="EVA YOGA Y X-SOFT";
export function esEVAYoga(p){
 const f=camposArticulo(p),prov=normalizar(f[5]||p.proveedor||p.ubicacion);
 return familiaDe(p)==="Stock de planchas"&&(prov===YOGA||(!prov&&/\bEVA[ -](?:YOGA|X[ -]?SOFT)\b/i.test([f[1],f[3],p.nombre,p.descripcion].join(" "))));
}
export const esPlanchaDirecta=p=>esEVASea(p)||esEVAYoga(p);
function valor(p){const v=p.precio??p.precioUnitario??p.precio_unitario??p.precioUnidad??p.coste??p.costo??p.valorUnitario??p.valor_unitario??0;return Number(String(v).replace(",","."));}
export function firmaSEA(p){return JSON.stringify([p.id,p.stock,valor(p),camposArticulo(p),p.nombre,p.archivadoEVASea??false]);}
export function prepararConsolidacion(filas,tipo="SEA"){
 const yoga=tipo==="YOGA",proveedor=yoga?YOGA:"EVA SEA";
 const grupos=new Map(),errores=[];
 for(const p of filas.filter(p=>productoActivo(p)&&(yoga?esEVAYoga(p):esEVASea(p)))){
  const f=camposArticulo(p);
  // CARAMELO: la descripción de dos espesores no identifica una plancha concreta.
  // El nombre individual sí distingue 4,5 y 10 mm; mantenerlos separados.
  const especial=yoga&&/CARAMELO/i.test(f[3])&&/5[.,]5MM Y 10MM/i.test(f[3])&&f[1];
  const descripcion=limpia(especial?f[1]:f[3]||p.descripcion||f[1]||p.nombre);
  if(!descripcion){errores.push("Ficha sin descripción: "+p.id);continue;}
  const k=normalizar(descripcion).replace(/(\d),(\d)/g,"$1.$2")+"|"+normalizar(f[4]);
  const a=grupos.get(k)||[];a.push({p,f,descripcion});grupos.set(k,a);
 }
 const planes=[];
 for(const grupo of grupos.values()){
  const refs=[...new Set(grupo.map(x=>normalizar(x.f[0])).filter(Boolean))];
  // Errata comprobada en la ficha CAMEL 637C: un cero adicional.
  if(refs.length===2&&refs.includes("PF000415")&&refs.includes("PF0000415")&&grupo.every(x=>/CAMEL 637C/i.test(x.descripcion)))refs.splice(refs.indexOf("PF0000415"),1);
  const tacos=grupo.filter(x=>normalizar(x.f[6])==="TACO");
  const preciosTaco=[...new Set(tacos.map(x=>valor(x.p)).filter(x=>x>0))];
  const preciosPlancha=[...new Set(grupo.filter(x=>normalizar(x.f[6])!=="TACO").map(x=>valor(x.p)).filter(x=>x>0))];
  // YOGA: prevalece el precio del taco, tal como se ha solicitado.
  const precios=yoga&&preciosTaco.length?preciosTaco:[...new Set([...preciosTaco,...preciosPlancha])];
  const cantidades=grupo.map(x=>Number(x.p.stock));
  const nombre=grupo[0].descripcion;
  if(refs.length>1||precios.length>1||cantidades.some(x=>!Number.isFinite(x)||x<0)||grupo.some(x=>!Number.isFinite(valor(x.p))||valor(x.p)<0)||(!yoga&&cantidades.filter(x=>x>0).length>1)||(yoga&&grupo.filter(x=>normalizar(x.f[6])==="TACO"&&Number(x.p.stock)>0).length>1)||(yoga&&grupo.filter(x=>normalizar(x.f[6])!=="TACO"&&Number(x.p.stock)>0).length>1)){
   errores.push(nombre+": referencias, precios o cantidades simultáneas a revisar.");continue;
  }
  // Preferir ficha existente en plancha, con código y ficha completa.
  const score=x=>(normalizar(x.f[6])==="PLANCHA"?100:0)+(x.f[0]?10:0)+(x.f[5]?5:0)+(x.f[3]?1:0);
  grupo.sort((a,b)=>score(b)-score(a)||String(a.p.id).localeCompare(String(b.p.id)));
  const dest=grupo[0],stock=cantidades.reduce((a,b)=>a+b,0),precio=precios[0]??0;
  const fichaCompleta=grupo.find(x=>x.f[3]&&normalizar(x.f[5])===proveedor)||grupo.find(x=>x.f[3])||dest;
  const codigo=refs[0]||"",f=fichaCompleta.f;
  const datos={codigo,nombre:limpia(dest.p.nombre||nombre),nombreMaterial:f[1]&&f[1]!==nombre?limpia(f[1]):"",material:f[2]||"EVA",descripcion:nombre,color:f[4]||"",proveedor,ubicacion:proveedor,formato:"Plancha",familia:"Stock de planchas",categoria:"Stock de planchas",fichaExcelCompleta:true,stock,precio};
  if(yoga){
   datos.nombreMaterial=limpia(dest.f[1]||f[1]||"");
   if(!dest.f[3]&&!f[3])datos.descripcion="";
   // For clear individual measurements, correct the ambiguous shared description using the individual name.
   datos.planchasPorTaco=1;
  }
  const archivados=grupo.slice(1).map(x=>x.p);
  const tc=tacos.reduce((n,x)=>n+Number(x.p.stock),0);
  const haceFalta=archivados.length||normalizar(dest.f[6])!=="PLANCHA"||normalizar(dest.f[5])!==proveedor||dest.f[0]!==codigo||valor(dest.p)!==precio;
  planes.push({dest:dest.p,archivados,datos,tc,nombre,haceFalta:!!haceFalta});
 }
 return {planes,errores};
}
