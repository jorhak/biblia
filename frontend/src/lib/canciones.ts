// FEAT-010: lógica PURA de canciones (MVC: capa de modelo/datos; sin DOM,
// testeable con node). La letra de una canción es texto multi-párrafo: para
// proyectarla se divide en párrafos por saltos de línea (spec D6 / AC7).
import type { Cancion } from "./api";

/** FEAT-010: divide la letra en párrafos proyectables: split por saltos de
 *  línea, trim de cada línea y descarte de líneas en blanco. Letra vacía → []. */
export function dividirParrafos(letra: string): string[] {
  return letra
    .split(/\r?\n/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
}

export type { Cancion };