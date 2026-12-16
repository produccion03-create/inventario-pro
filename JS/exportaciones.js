const cargas=new Map();
function cargar(url,comprobar){
 if(comprobar())return Promise.resolve();
 if(cargas.has(url))return cargas.get(url);
 const p=new Promise((resolve,reject)=>{
  const s=document.createElement("script");s.src=url;s.async=true;
  s.onload=()=>comprobar()?resolve():reject(Error("No se pudo inicializar la librería de exportación."));
  s.onerror=()=>{s.remove();reject(Error("No se pudo cargar la librería de exportación."));};
  document.head.append(s);
 });
 cargas.set(url,p);p.catch(()=>cargas.delete(url));return p;
}
export async function cargarPDF(){
 await cargar("https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js",()=>!!window.jspdf?.jsPDF);
 await cargar("https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js",()=>!!window.jspdf?.jsPDF?.API?.autoTable);
}
export function cargarExcel(){return cargar("https://cdn.jsdelivr.net/npm/xlsx/dist/xlsx.full.min.js",()=>!!window.XLSX);}
