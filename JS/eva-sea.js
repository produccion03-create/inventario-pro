import {camposArticulo} from "./orden-stock.js?v=20261217r4";
import {familiaDe} from "./familias.js?v=20261217r4";
import {productoActivo} from "./catalogo-activo.js?v=20261222r9";
const normalizar=s=>String(s??"").trim().toUpperCase().replace(/\s+/g," ");
const limpia=s=>String(s??"").trim().replace(/^PF\d+\s+/i,"").replace(/\s*-\s*Plancha$/i,"").trim();
export function esEVASea(p){
 const f=camposArticulo(p),prov=normalizar(f[5]||p.proveedor||p.ubicacion);
 return familiaDe(p)==="Stock de planchas"&&(prov==="EVA SEA"||(!prov&&/\bEVA[ -]SEA\b/i.test([f[1],f[3],p.nombre,p.descripcion].join(" "))));
}
function valor(p){const v=p.precio??p.precioUnitario??p.precio_unitario??p.precioUnidad??p.coste??p.costo??p.valorUnitario??p.valor_unitario??0;return Number(String(v).replace(",","."));}
export function firmaSEA(p){return JSON.stringify([p.id,p.stock,valor(p),camposArticulo(p),p.nombre,p.archivadoEVASea??false]);}
export function prepararConsolidacion(filas){
 const grupos=new Map(),errores=[];
 for(const p of filas.filter(p=>productoActivo(p)&&esEVASea(p))){
  const f=camposArticulo(p),descripcion=limpia(f[3]||p.descripcion||f[1]||p.nombre);
  if(!descripcion){errores.push("Ficha sin descripción: "+p.id);continue;}
  const k=normalizar(descripcion).replace(/(\d),(\d)/g,"$1.$2")+"|"+normalizar(f[4]);
  const a=grupos.get(k)||[];a.push({p,f,descripcion});grupos.set(k,a);
 }
 const planes=[];
 for(const grupo of grupos.values()){
  const refs=[...new Set(grupo.map(x=>normalizar(x.f[0])).filter(Boolean))];
  // Errata comprobada en la ficha CAMEL 637C: un cero adicional.
  if(refs.length===2&&refs.includes("PF000415")&&refs.includes("PF0000415")&&grupo.every(x=>/CAMEL 637C/i.test(x.descripcion)))refs.splice(refs.indexOf("PF0000415"),1);
  const precios=[...new Set(grupo.map(x=>valor(x.p)).filter(x=>x>0))];
  const cantidades=grupo.map(x=>Number(x.p.stock));
  const nombre=grupo[0].descripcion;
  if(refs.length>1||precios.length>1||cantidades.some(x=>!Number.isFinite(x)||x<0)||grupo.some(x=>!Number.isFinite(valor(x.p))||valor(x.p)<0)||cantidades.filter(x=>x>0).length>1){
   errores.push(nombre+": referencias, precios o cantidades simultáneas a revisar.");continue;
  }
  // Preferir ficha existente en plancha, con código y ficha completa.
  const score=x=>(normalizar(x.f[6])==="PLANCHA"?100:0)+(x.f[0]?10:0)+(x.f[5]?5:0)+(x.f[3]?1:0);
  grupo.sort((a,b)=>score(b)-score(a)||String(a.p.id).localeCompare(String(b.p.id)));
  const dest=grupo[0],stock=cantidades.reduce((a,b)=>a+b,0),precio=precios[0]??0;
  const fichaCompleta=grupo.find(x=>x.f[3]&&normalizar(x.f[5])==="EVA SEA")||grupo.find(x=>x.f[3])||dest;
  const codigo=refs[0]||"",f=fichaCompleta.f;
  const datos={codigo,nombre:limpia(dest.p.nombre||nombre),nombreMaterial:f[1]&&f[1]!==nombre?limpia(f[1]):"",material:f[2]||"EVA",descripcion:nombre,color:f[4]||"",proveedor:"EVA SEA",ubicacion:"EVA SEA",formato:"Plancha",familia:"Stock de planchas",categoria:"Stock de planchas",fichaExcelCompleta:true,stock,precio};
  const archivados=grupo.slice(1).map(x=>x.p);
  const tc=grupo.filter(x=>normalizar(x.f[6])==="TACO").reduce((n,x)=>n+Number(x.p.stock),0);
  const haceFalta=archivados.length||normalizar(dest.f[6])!=="PLANCHA"||normalizar(dest.f[5])!=="EVA SEA"||dest.f[0]!==codigo||valor(dest.p)!==precio;
  planes.push({dest:dest.p,archivados,datos,tc,nombre,haceFalta:!!haceFalta});
 }
 return {planes,errores};
}
