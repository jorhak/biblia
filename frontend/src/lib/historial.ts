// FEAT-009: lógica PURA del historial con expiración de 6 horas (MVC:
// capa de modelo/datos; sin DOM ni "use client", testeable con node).
// El historial se persiste en localStorage como EntradaHistorial[] (más
// reciente primero); las entradas expiran 6 h después de registrarse.
import type { Versiculo } from "./api";

/** FEAT-009: una entrada de historial es su versículo + marca de registro. */
export type EntradaHistorial = { v: Versiculo; ts: number };

/** FEAT-009: tiempo de vida de cada entrada de historial (6 horas). */
export const HIST_TTL_MS = 6 * 60 * 60 * 1000;

/** FEAT-009: número máximo de entradas conservadas (más reciente primero). */
export const HIST_MAX = 20;

/** FEAT-007: identidad de un versículo (clave de deduplicación del historial). */
export const mismaClave = (a: Versiculo, b: Versiculo) =>
  a.libro === b.libro && a.capitulo === b.capitulo && a.versiculo === b.versiculo;

/** FEAT-009: descarta las entradas cuyo elapsed >= TTL (frontera inclusiva). */
export function purgarExpiradas(
  entries: EntradaHistorial[],
  ahora: number,
): EntradaHistorial[] {
  return entries.filter((e) => ahora - e.ts < HIST_TTL_MS);
}

function esVersiculo(x: unknown): x is Versiculo {
  const v = x as Partial<Versiculo> | null;
  return (
    !!v &&
    typeof v.libro === "string" &&
    typeof v.capitulo === "number" &&
    typeof v.versiculo === "number"
  );
}

/** FEAT-009: migración defensiva del formato ANTIGUO (Versiculo pelado,
 *  pre-FEAT-009) al formato NUEVO ({v, ts}), descartando expiradas,
 *  ordenando ts descendente y cortando a HIST_MAX. */
export function normalizarHistorial(raw: unknown, ahora: number = Date.now()): EntradaHistorial[] {
  if (!Array.isArray(raw)) return [];
  const entradas: EntradaHistorial[] = [];
  for (const elem of raw) {
    if (elem && typeof elem === "object" && "v" in elem) {
      const e = elem as { v?: unknown; ts?: unknown };
      if (esVersiculo(e.v) && typeof e.ts === "number") {
        entradas.push({ v: e.v, ts: e.ts });
      }
    } else if (esVersiculo(elem)) {
      entradas.push({ v: elem, ts: ahora }); // Formato antiguo: se migra sin pérdida.
    }
  }
  return purgarExpiradas(entradas, ahora)
    .sort((a, b) => b.ts - a.ts)
    .slice(0, HIST_MAX);
}

/** FEAT-009: prepend + deduplica por misma clave de versículo (conserva el
 *  más reciente, que es el nuevo) y corta a HIST_MAX. */
export function entradasADedup(
  entries: EntradaHistorial[],
  nuevo: EntradaHistorial,
): EntradaHistorial[] {
  const sinRepeticiones = [nuevo, ...entries.filter((e) => !mismaClave(e.v, nuevo.v))];
  return sinRepeticiones.slice(0, HIST_MAX);
}