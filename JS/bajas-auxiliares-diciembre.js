// Bajas documentadas en las cuatro fotos del 23/12/2026.
// Se conservan las revisiones en Firestore como trazabilidad; se excluyen
// exclusivamente las 23 fichas duplicadas de diciembre cuya ficha ya no existe.
// Los cierres de otros meses, las fichas originales y los artículos no señalados no cambian.
const normalizar=s=>String(s??"").trim().toLowerCase().replace(/\s+/g," ");
const referenciasBaja=new Set([
  "40mm sprintis tornillo plastico",
  "70mm sprintis tornillo plastico",
  "90mm sprintis tornillo plastico",
  "argolla 24mm",
  "argolla 24mm plana con cadena",
  "argolla 24mm plana negra",
  "argolla 24mm plana sin cadena",
  "argolla 28mm plana",
  "argolla 28mm plana negra",
  "argolla 28mm redonda",
  "cola 25tr",
  "cola 675",
  "cola rokflex insoco",
  "desmodur rc insoco",
  "disolvente 1436 insoco",
  "disolvente 2000 insoco",
  "ollao \"oll14m solo niquelado\"",
  "ollao \"oll14m/4 grande",
  "ollao especial inox",
  "tz-20 serigrafia",
  "tz-21 serigrafia",
  "tz-44 serigrafia",
  "tz-181 serigrafia"
]);
export function bajaAuxiliarDiciembre(r){
 return r?.mes==="2026-12"&&normalizar(r.familia)==="materias primas auxiliares"&&!!r.productoId&&referenciasBaja.has(normalizar(r.fichaArticulo?.[0]||r.codigo));
}
export function excluirBajasAuxiliares(revisiones,productos){
 return revisiones.filter(r=>!bajaAuxiliarDiciembre(r)||productos.has(r.productoId));
}
