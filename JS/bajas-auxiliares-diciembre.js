// Bajas documentadas en las cuatro fotos del 23/12/2026.
// Se conservan las revisiones en Firestore como trazabilidad; se excluyen
// exclusivamente las fichas duplicadas aprobadas de diciembre cuya ficha ya no existe.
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
// Bajas de planchas confirmadas el 23/12/2026. Solo excluye fichas
// inexistentes del recuento de diciembre; conserva el historial en Firestore.
const bajasPlanchasDiciembre=new Set([
  "WmDMYcgWpt0ERfnw4AY4",
  "myar6L1V2DdqQzxU4iog",
  "Y08OzLTRLTzqHqbQJqcC",
  "z9fyNqM3SliPwLsZD8Fs",
  "nmURD7B1Y3EsIcTqwFm0",
  "BHqNFM2F1S41J1tB02jx",
  "8j2SuTv1XniOFQQNUl2F",
  "SLResRlLeM2Okc7oh6ZJ",
  "9PJtjydBUypV7B4gnZ1E",
  "9Rmr3y5eCoA8rS6LlnZn",
  "HoYmVob7Ynk0XW93Pq4Z",
  "YqIQW8T4GqgF1Hq0eVTg"
]);
export function bajaAuxiliarDiciembre(r){
 if(r?.mes!=="2026-12"||!r.productoId)return false;
 const familia=normalizar(r.familia);
 if(familia==="stock de planchas"&&bajasPlanchasDiciembre.has(r.productoId))return true;
 // METAL 30MM: se retiró SOLO la ficha de cero existencias. La ficha de 200
 // unidades tiene otro ID y permanece aunque coincida el nombre.
 if(familia==="envases y embalaje"&&r.productoId==="sRHVnxALIfRy9vYFZJBj")return true;
 return familia==="materias primas auxiliares"&&referenciasBaja.has(normalizar(r.fichaArticulo?.[0]||r.codigo));
}
export function excluirBajasAuxiliares(revisiones,productos){
 return revisiones.filter(r=>!bajaAuxiliarDiciembre(r)||productos.has(r.productoId));
}
