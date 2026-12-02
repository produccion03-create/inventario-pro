import {camposArticulo} from "./orden-stock.js";
import {familiaDe} from "./familias.js";
export function numero(v){const n=Number(String(v??"").trim().replace(",","."));return Number.isFinite(n)?n:0;}
export function precioBase(p){return numero(p.precio ?? p.precioUnitario ?? p.precio_unitario ?? p.precioUnidad ?? p.coste ?? p.costo ?? p.valorUnitario ?? p.valor_unitario ?? 0);}
const norm=v=>String(v??"").trim().toLowerCase().replace(/\s+/g," ");
export function esPlancha(p){return familiaDe(p)==="Stock de planchas" && /^planchas?$/.test(norm(p.formato||p.fichaArticulo?.[6]||camposArticulo(p)[6]));}
export function rendimiento(p){const n=numero(p.planchasPorTaco);if(n>0&&Number.isInteger(n))return n;return [p.proveedor,p.ubicacion,p.material,p.fichaArticulo?.[5],camposArticulo(p)[5]].some(v=>norm(v)==="eva nau")?8:0;}
export function pendienteValor(p){return esPlancha(p)&&!rendimiento(p);}
export function precioDe(p){return esPlancha(p)?(rendimiento(p)?precioBase(p)/rendimiento(p):0):precioBase(p);}
export function productoActual(p){return {...p,stock:numero(p.stock),precio:precioDe(p),valorPendiente:pendienteValor(p)};}
export function precioRecuento(r,p={}){const base=r.precioRevision??precioBase(p);if(r.mes<"2026-11")return numero(base);const ficha=r.fichaArticulo||camposArticulo(p);return precioDe({...p,...r,familia:r.familia||familiaDe(p),formato:ficha[6]||r.formato||p.formato,proveedor:ficha[5]||p.proveedor,precio:base});}
export function avisoValoracion(){if(document.getElementById("avisoValoracion"))return;const el=document.createElement("p");el.id="avisoValoracion";el.style.cssText="padding:12px;background:#fff3cd;color:#594500;margin:12px 0";el.textContent="Valoración parcial: EVA NAU = 8 planchas/taco. Las planchas sin rendimiento configurado se excluyen del valor económico (no del stock). Los precios base se conservan.";(document.querySelector("main")||document.body).prepend(el);}
