export const productoActivo=p=>p?.archivadoEVASea!==true;
export const productosActivos=filas=>filas.filter(productoActivo);
export const productosArchivados=filas=>filas.filter(p=>!productoActivo(p));
