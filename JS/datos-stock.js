import {camposArticulo} from "./orden-stock.js?v=20261216r1";
import {familiaDe} from "./familias.js?v=20261216r1";
export function numero(v){const n=Number(String(v??"").trim().replace(",","."));return Number.isFinite(n)?n:0;}
export function precioBase(p){return numero(p.precio ?? p.precioUnitario ?? p.precio_unitario ?? p.precioUnidad ?? p.coste ?? p.costo ?? p.valorUnitario ?? p.valor_unitario ?? 0);}
const norm=v=>String(v??"").trim().toLowerCase().replace(/\s+/g," ");
export function esPlancha(p){return familiaDe(p)==="Stock de planchas" && /^planchas?$/.test(norm(p.formato||p.fichaArticulo?.[6]||camposArticulo(p)[6]));}
export function rendimiento(p){return [p.proveedor,p.ubicacion,p.material,p.fichaArticulo?.[5],camposArticulo(p)[5]].some(v=>norm(v)==="eva nau")?8:0;}
export function pendienteValor(p){return false;}
export function precioDe(p){return esPlancha(p)&&rendimiento(p)===8?precioBase(p)/8:precioBase(p);}
export function productoActual(p){return {...p,stock:numero(p.stock),precio:precioDe(p),valorPendiente:pendienteValor(p)};}
export function precioRecuento(r,p={}){const base=r.precioRevision??precioBase(p);if(r.mes<"2026-11")return numero(base);const ficha=r.fichaArticulo||camposArticulo(p);return precioDe({...p,...r,familia:r.familia||familiaDe(p),formato:ficha[6]||r.formato||p.formato,proveedor:ficha[5]||p.proveedor,precio:base});}
export function avisoValoracion(){}

// Única agregación para las vistas de stock ACTUAL. Recibe filas ya normalizadas
// con productoActual, de modo que EVA NAU nunca se divide entre 8 dos veces.
export function resumenInventario(productos){
 const categorias=Object.create(null);
 let valorTotal=0,unidades=0,bajo=0,sin=0;
 for(const p of productos){
  const stock=numero(p.stock),precio=numero(p.precio),valor=stock*precio;
  const cat=familiaDe(p)||"Sin categoría";
  const c=categorias[cat]??=( {productos:0,cantidad:0,stock:0,valor:0} );
  c.productos++;c.cantidad++;c.stock+=stock;c.valor+=valor;
  valorTotal+=valor;unidades+=stock;
  if(stock===0)sin++;
  if(stock>0&&stock<=numero(p.stockMinimo??5))bajo++;
 }
 return {valorTotal,unidades,bajo,sin,categorias};
}
