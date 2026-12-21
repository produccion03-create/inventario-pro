// Los movimientos de prueba archivados se conservan para trazabilidad, no para operaciones.
export const movimientosActivos=filas=>filas.filter(m=>m.anulado!==true);
export const movimientosAnulados=filas=>filas.filter(m=>m.anulado===true);
export function movimientosDeEntradas(filas,ids){
 const seleccion=new Set(ids);
 return movimientosActivos(filas).filter(m=>
   (m.tipo==="Entrada"&&seleccion.has(m.id))||
   (m.tipo==="Salida"&&seleccion.has(m.entradaOrigenId)));
}
export function firmaMovimiento(m){
 return JSON.stringify([m.id,m.tipo,m.productoId,m.codigo,m.pcn,m.pvn,m.cantidad,m.cantidadPedida,m.entradaOrigenId,m.fecha?.seconds,m.fecha?.nanoseconds,m.anulado===true,m.grupoAnulacion]);
}
