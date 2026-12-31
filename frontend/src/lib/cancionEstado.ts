// FEAT-010: helpers puros del estado de canciones (spec D5/D6/D7/D8).
// Extraídos de useCanciones.ts para respetar el estándar de PR ≤150 líneas
// por archivo. Sin React: todo aquí es determinista y testeable.
import { fetchCanciones, type Cancion, type NuevaCancion } from "./api";
import { dividirParrafos } from "./canciones";
import { normalizarProyectar, type EntradaProyectar } from "./proyectar";
import {
  CANCION_ACTUAL_KEY,
  MODO_PROYECTOR_KEY,
  leerJSON,
  type CancionProyector,
} from "./useVersiculo";

/** FEAT-010: clave localStorage del panel «a proyectar» (D7). NO se toca
 *  `biblia:historial` (aislado por diseño, AC8). */
export const PANT_PANEL_KEY = "biblia:canciones";

/** FEAT-010: tope duro del catálogo en cliente (D5) y tamaño de página. */
export const TOPE_CATALOGO = 1000;
export const PAGE_SIZE = 100;

/** FEAT-011: lista cerrada de géneros del formulario de alta (enum del
 *  servidor; spec D2 — constante pura testeable sin DOM). */
export const GENEROS_CANCION = [
  "cumbia",
  "pop",
  "himno",
  "alabanzas",
  "adoracion",
  "otros",
] as const;
export type GeneroCancion = (typeof GENEROS_CANCION)[number];

/** FEAT-011: constructor puro del payload de alta (spec D1/AC2): trim de las
 *  cadenas, cantante vacío → null y año → entero o null. El servidor sigue
 *  siendo autoritativo (AC5); aquí solo se normaliza lo que envía el form. */
export function construirNuevaCancion(campos: {
  titulo: string;
  cantante: string;
  genero: string;
  anio: string;
  letra: string;
}): NuevaCancion {
  const anioTrim = campos.anio.trim();
  const anioNum = anioTrim === "" ? null : Number.parseInt(campos.anio, 10);
  return {
    titulo: campos.titulo.trim(),
    cantante: campos.cantante.trim() === "" ? null : campos.cantante.trim(),
    genero: campos.genero,
    anio: anioNum !== null && Number.isFinite(anioNum) ? anioNum : null,
    letra: campos.letra.trim(),
  };
}

/** Resuelve la canción a la forma del proyector (párrafos divididos, D6). */
export function resolverCancion(c: Cancion, idx: number): CancionProyector {
  return {
    id: c.id,
    titulo: c.titulo,
    parrafos: dividirParrafos(c.letra),
    indice: idx,
  };
}

/** Persiste la canción resuelta + marcador de modo (la última emisión gana,
 *  simétrico a useVersiculo.aplicar → ACTUAL_KEY + "biblia"). */
export function persistirEmision(resuelta: CancionProyector): void {
  window.localStorage.setItem(CANCION_ACTUAL_KEY, JSON.stringify(resuelta));
  window.localStorage.setItem(MODO_PROYECTOR_KEY, "canciones");
}

/** Borra las tres keys de la canción (limpieza total del botón «Limpiar»). */
export function borrarClavesCancion(): void {
  window.localStorage.removeItem(PANT_PANEL_KEY);
  window.localStorage.removeItem(CANCION_ACTUAL_KEY);
  window.localStorage.removeItem(MODO_PROYECTOR_KEY);
}

/** Lee el panel, descarta formas corruptas y expiradas (TTL 6 h) y reescribe. */
export function leerPanel(): EntradaProyectar[] {
  const norm = normalizarProyectar(leerJSON(PANT_PANEL_KEY, []));
  window.localStorage.setItem(PANT_PANEL_KEY, JSON.stringify(norm));
  return norm;
}

/** Persiste el panel «a proyectar» tal cual se le entrega. */
export function guardarPanel(entradas: EntradaProyectar[]): void {
  window.localStorage.setItem(PANT_PANEL_KEY, JSON.stringify(entradas));
}

/** Restaura la canción actual tras recarga (AC9): round-trip fiel
 *  dividirParrafos(parrafos.join("\n\n")) (spec FEAT-013 D3); índice acotado
 *  a [0, total−1]. */
export function restaurarActual(
  resuelta: CancionProyector | null,
): { actual: Cancion; indice: number } | null {
  if (!resuelta || typeof resuelta.id !== "number" || !Array.isArray(resuelta.parrafos)) {
    return null;
  }
  const total = resuelta.parrafos.length;
  return {
    actual: {
      id: resuelta.id,
      titulo: resuelta.titulo ?? "",
      cantante: null,
      genero: "",
      anio: null,
      letra: resuelta.parrafos.join("\n\n"),
    },
    indice:
      // FEAT-015/D8: Number.isFinite (en vez de typeof) acota también NaN,
      // que satisface typeof === "number" y se propagaría a la UI.
      Number.isFinite(resuelta.indice) && total > 0
        ? Math.min(Math.max(resuelta.indice, 0), total - 1)
        : 0,
  };
}

/** Carga el catálogo completo paginando de 100 en 100 hasta agotar `total`
 *  o alcanzar el tope duro (D5). */
export async function cargarCatalogo(): Promise<Cancion[]> {
  const todas: Cancion[] = [];
  let offset = 0;
  for (;;) {
    const lote = await fetchCanciones({ limit: PAGE_SIZE, offset });
    todas.push(...lote.data);
    const siguiente = lote.next_offset;
    if (lote.data.length === 0 || siguiente <= offset) break; // guarda defensiva
    offset = siguiente;
    if (offset >= lote.total || todas.length >= TOPE_CATALOGO) break;
  }
  return todas.slice(0, TOPE_CATALOGO);
}