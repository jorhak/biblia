// FEAT-010: lógica PURA del panel «a proyectar» (MVC: capa de modelo/datos;
// sin DOM ni "use client", testeable con node). Análogo exacto de historial.ts
// (FEAT-009): localStorage como dato NO confiable, TTL 6 h, máximo 20 entradas.
import type { Cancion } from "./api";

/** FEAT-010: una entrada «a proyectar» es su canción + marca de registro. */
export type EntradaProyectar = { c: Cancion; ts: number };

/** FEAT-010: tiempo de vida de cada entrada del panel (6 horas, D7/AC8). */
export const PANT_TTL_MS = 6 * 60 * 60 * 1000;

/** FEAT-010: número máximo de entradas conservadas (más reciente primero). */
export const PANT_MAX = 20;

/** FEAT-010: identidad de una canción (clave de deduplicación del panel). */
export const mismaCancion = (a: Cancion, b: Cancion) => a.id === b.id;

/** FEAT-010: descarta las entradas cuyo elapsed >= TTL (frontera inclusiva). */
export function purgarExpiradas(
  entries: EntradaProyectar[],
  ahora: number,
): EntradaProyectar[] {
  return entries.filter((e) => ahora - e.ts < PANT_TTL_MS);
}

/** FEAT-010: validación defensiva de la forma Cancion venida de localStorage. */
function esCancion(x: unknown): x is Cancion {
  const c = x as Partial<Cancion> | null;
  return (
    !!c &&
    typeof c.id === "number" &&
    typeof c.titulo === "string" &&
    (typeof c.cantante === "string" || c.cantante === null || c.cantante === undefined) &&
    typeof c.genero === "string" &&
    (typeof c.anio === "number" || c.anio === null || c.anio === undefined) &&
    typeof c.letra === "string"
  );
}

/** FEAT-010: hidratación defensiva del localStorage: descarta formas corruptas
 *  (raw no-array, ts no numérico, canción mal formada, expiradas), ordena ts
 *  descendente y corta a PANT_MAX. Sin migración de formato antiguo (no hay
 *  formato previo de `biblia:canciones`, a diferencia de historial). */
export function normalizarProyectar(raw: unknown, ahora: number = Date.now()): EntradaProyectar[] {
  if (!Array.isArray(raw)) return [];
  const entradas: EntradaProyectar[] = [];
  for (const elem of raw) {
    if (elem && typeof elem === "object" && "c" in elem && "ts" in elem) {
      const e = elem as { c?: unknown; ts?: unknown };
      if (esCancion(e.c) && typeof e.ts === "number") {
        entradas.push({ c: e.c, ts: e.ts });
      }
    }
  }
  return purgarExpiradas(entradas, ahora)
    .sort((a, b) => b.ts - a.ts)
    .slice(0, PANT_MAX);
}

/** FEAT-010: prepend + deduplica por id de canción (conserva el más reciente,
 *  que es el nuevo) y corta a PANT_MAX. Dedup por id (D7), NO por título. */
export function entradasADedup(
  entries: EntradaProyectar[],
  nuevo: EntradaProyectar,
): EntradaProyectar[] {
  const sinRepeticiones = [nuevo, ...entries.filter((e) => !mismaCancion(e.c, nuevo.c))];
  return sinRepeticiones.slice(0, PANT_MAX);
}