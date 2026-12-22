import {camposArticulo} from "./orden-stock.js?v=20261217r4";
import {familiaDe} from "./familias.js?v=20261217r4";
const norm=v=>String(v??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/\s+/g," ").trim();
const base=v=>norm(v).replace(/\s*-\s*plancha$/,"").replace(/^\s*(?:pf|ta)\d+\s+/,"");
const ref=v=>norm(v);
const textos=p=>{const f=camposArticulo(p);return [f[1],f[3],p.nombre,p.descripcion].map(base).filter(Boolean)};
const grupos={
 naup:"EVA NAUP            PANAL SUELO",yoga:"EVA YOGA           Y                        X-SOFT",nau:"EVA NAU",en:"eva en",espigas:"ESPIGAS 28MM",pemarsa:"pemarsa",colchoneta:"COLCHONETA PEMARSA",personalizadas:"PERSONALIZADAS",bandeletas:"EVA BANDELETAS",epdm:"EPDM",sea:"EVA SEA",marmol:"MARMOL"
};
export function planProveedores(productos){
 const conocidos=productos.filter(p=>String(camposArticulo(p)[5]||"").trim());
 const propuestas=[],pendientes=[];
 for(const p of productos){
  if(String(camposArticulo(p)[5]||"").trim())continue;
  const f=familiaDe(p),campos=camposArticulo(p),t=textos(p).join(" | ");
  let prov="",motivo="";
  const conocidosFamilia=conocidos.filter(q=>familiaDe(q)===f);
  const nombreGrupo=v=>conocidosFamilia.find(q=>norm(camposArticulo(q)[5])===norm(v))&&v;
  const elegir=(v,m)=>{if(!prov&&nombreGrupo(v)){prov=v;motivo=m;}};
  if(String(p.ubicacion||"").trim()){prov=String(p.ubicacion).trim();motivo="Ubicación ya registrada en la ficha";}
  if(f==="Stock de planchas"){
   if(/\beva[ -]naup\b/.test(t))elegir(grupos.naup,"EVA NAUP en la descripción");
   if(/\beva[ -]yoga\b|\beva[ -]?x[- ]?soft\b/.test(t))elegir(grupos.yoga,"EVA YOGA o X-SOFT en la descripción");
   if(/\beva[ -]nau\b/.test(t))elegir(grupos.nau,"EVA NAU en la descripción");
   if(/\bespigas[- ]28\b/.test(t))elegir(grupos.espigas,"ESPIGAS-28 en la descripción");
   if(/\bpavigym sm 160 ultraflex-180 d25 16mm 170x130\b/.test(t))elegir(grupos.pemarsa,"Misma referencia técnica que las fichas PEMARSA");
   if(/\beva[ -]epdm\b/.test(t))elegir(grupos.epdm,"EVA EPDM en la descripción");
   if(/\beva[ -]sea\b/.test(t))elegir(grupos.sea,"EVA SEA en la descripción");
   if(/\beva[ -]bandeletas\b/.test(t))elegir(grupos.bandeletas,"EVA BANDELETAS en la descripción");
   if(/\beva[ -]en\b/.test(t))elegir(grupos.en,"EVA EN en la descripción");
  }
  if(f==="Materias primas auxiliares"||f==="Envases y embalaje"){
   if(/\bsprintis\b/.test(t))elegir("SPRINTIS","SPRINTIS indicado en el nombre");
   if(/\binsoco\b/.test(t))elegir("INSOCO","INSOCO indicado en el nombre");
  }
  // Solo equivalencias inequívocas de la MISMA familia. Nunca usar la
  // referencia del taco para inventar la ubicación de un producto terminado.
  if(!prov){
   const codigo=ref(campos[0]);
   const nombres=new Set(textos(p).filter(v=>v.length>=20));
   const pares=conocidosFamilia.filter(q=>{
    const refq=ref(camposArticulo(q)[0]);
    return (f!=="Stock de productos terminados"&&/^(?:pf|ta)\d{4,}$/.test(codigo)&&codigo===refq)||textos(q).some(v=>nombres.has(v));
   });
   const opciones=new Map(pares.map(q=>[norm(camposArticulo(q)[5]),camposArticulo(q)[5]]));
   if(opciones.size===1){prov=[...opciones.values()][0];motivo="Referencia o descripción inequívoca en la misma familia";}
  }
  if(prov)propuestas.push({p,proveedor:prov,motivo});
  else pendientes.push({p,motivo:"No consta una ubicación o proveedor inequívoco"});
 }
 return {propuestas,pendientes};
}
