// FEAT-013: lógica PURA de canciones (MVC: capa de modelo/datos; sin DOM,
// testeable con node). La letra de una canción es texto multi-párrafo: para
// proyectarla se divide en párrafos separados por línea en blanco (spec FEAT-013 D1).
import type { Cancion } from "./api";

/** FEAT-013: divide la letra en párrafos proyectables: un párrafo es un bloque
 *  maximal de líneas consecutivas no vacías (cada línea se trimea); las líneas
 *  en blanco (sólo espacios/tabs) separan párrafos. Letra vacía/sólo blancos → []. */
export function dividirParrafos(letra: string): string[] {
  const parrafos: string[] = [];
  let bloque: string[] = [];
  for (const linea of letra.split(/\r?\n/)) {
    const lineaTrim = linea.trim();
    if (lineaTrim === "") {
      if (bloque.length > 0) parrafos.push(bloque.join("\n"));
      bloque = [];
      continue;
    }
    bloque.push(lineaTrim);
  }
  if (bloque.length > 0) parrafos.push(bloque.join("\n"));
  return parrafos;
}

export type { Cancion };