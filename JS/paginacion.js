// Se muestran todas las coincidencias, por páginas; no limita búsquedas ni totales.
export function paginador(ancla,{tam=80,repintar}={}){
 const cont=document.createElement("div");cont.className="paginacion-stock";
 const prev=document.createElement("button"),next=document.createElement("button"),txt=document.createElement("span");
 prev.type=next.type="button";prev.textContent="Anterior";next.textContent="Siguiente";
 cont.append(prev,txt,next);ancla.insertAdjacentElement("afterend",cont);
 let pagina=0,total=0;
 prev.onclick=()=>{if(pagina>0){pagina--;repintar();}};
 next.onclick=()=>{if((pagina+1)*tam<total){pagina++;repintar();}};
 return {reiniciar(){pagina=0;},filas(lista){
  total=lista.length;pagina=Math.min(pagina,Math.max(0,Math.ceil(total/tam)-1));
  const inicio=pagina*tam,fin=Math.min(inicio+tam,total);
  txt.textContent=total?`${inicio+1}–${fin} de ${total}`:"0 resultados";
  prev.disabled=pagina===0;next.disabled=fin>=total;
  cont.hidden=total===0;
  return lista.slice(inicio,fin);
 }};
}
