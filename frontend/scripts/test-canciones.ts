// FEAT-010: runner de las pruebas de la lógica PURA del panel «a proyectar»
// (frontend/src/lib/proyectar.ts) y dividirParrafos (frontend/src/lib/canciones.ts
// según spec D6). Dividido para el estándar de PR ≤150 líneas por archivo:
// fixtures + casos 1-6 viven en test-canciones-fixtures.ts.
// Ejecutar desde frontend/ con node v26 (type stripping):
//   node scripts/test-canciones.ts
// Sin dependencias externas: solo node:assert (patrón test-historial.ts / FEAT-009).
//
// Contratos esperados (spec FEAT-010, D7 línea 64 + AC8):
//   PANT_TTL_MS = 6h, PANT_MAX = 20, purgarExpiradas, normalizarProyectar
//   (descarta formas inválidas), entradasADedup (dedup por cancion.id, más
//   reciente primero), clave localStorage `biblia:canciones`.
//   dividirParrafos(letra): split /\r?\n/, trim, descarta vacíos (D6/AC7).
import assert from "node:assert";
import { PANT_TTL_MS, purgarExpiradas, entradasADedup } from "../src/lib/proyectar.ts";
import { dividirParrafos } from "../src/lib/canciones.ts";
import { mkC, caso, totalCasos, casosPanel } from "./test-canciones-fixtures.ts";
import type { CancionFixture } from "./test-canciones-fixtures.ts";

/** Casos 7-11: dedup por id (no por título), bordes de entradasADedup,
 *  purgarExpiradas determinista y dividirParrafos (D6/AC7). */
function casosAvanzados() {
  // (7) Decisión documentada (ambigüedad spec vs. tarea): el dedup se hace por
  //     cancion.id (D7), NO por título normalizado. Dos canciones DISTINTAS con el
  //     mismo título normalizado (ej. mismo nombre, distintos artistas) son dos
  //     entradas legítimas y deben conservarse ambas.
  caso("mismo título normalizado con id distinto se conserva (dedup es por id)", () => {
    const a: CancionFixture = { ...mkC(0), titulo: "Ave María" };
    const b: CancionFixture = { ...mkC(0), id: 99, titulo: "ave maria" };
    const out = entradasADedup([{ c: b, ts: 5 }], { c: a, ts: 6 });
    assert.equal(out.length, 2);
    assert.deepEqual(out.map((e) => e.c.id).sort(), [1, 99]);
  });

  // (8) entradasADedup con prev vacío devuelve exactamente [nuevo] (borde).
  caso("entradasADedup con prev vacío devuelve [nuevo]", () => {
    const nuevo = { c: mkC(0), ts: 5 };
    const out = entradasADedup([], nuevo);
    assert.equal(out.length, 1);
    assert.deepEqual(out[0], nuevo);
  });

  // (9) purgarExpiradas determinista con `ahora` inyectado; ts en el futuro se
  //     conserva (reloj adelantado no provoca pérdida errónea; igual que FEAT-009).
  caso("purgarExpiradas determinista; ts futuro se conserva", () => {
    const AHORA = 5_000_000;
    const entries = [
      { c: mkC(1), ts: AHORA - PANT_TTL_MS - 1 }, // expirada
      { c: mkC(2), ts: AHORA - PANT_TTL_MS }, //     frontera → expirada
      { c: mkC(3), ts: AHORA - 1 }, //               viva
      { c: mkC(4), ts: AHORA + 3_600_000 }, //       futura → conservada
    ];
    const out = purgarExpiradas(entries, AHORA);
    // Conserva orden de entrada: mkC(3)→id 4 (viva), mkC(4)→id 5 (futura)
    assert.deepEqual(out.map((e) => e.c.id), [4, 5]);
    assert.deepEqual(purgarExpiradas(entries, AHORA), purgarExpiradas(entries, AHORA));
  });

  // (10) dividirParrafos: split por \n y \r\n, trim, colapso de líneas en blanco.
  caso("dividirParrafos: \\n y \\r\\n, recorta y colapsa líneas en blanco", () => {
    assert.deepEqual(dividirParrafos("uno\ndos\r\ntres"), ["uno", "dos", "tres"]);
    assert.deepEqual(dividirParrafos("  uno  \n\n\n  dos  \n"), ["uno", "dos"]);
  });

  // (11) dividirParrafos: letra vacía → [] (AC7: función defensiva); un solo
  //      párrafo → 1 elemento.
  caso("dividirParrafos: letra vacía → []; 1 párrafo → 1 elemento", () => {
    assert.deepEqual(dividirParrafos(""), []);
    assert.deepEqual(dividirParrafos("\n\n  \n"), []); // solo blancos → [] (decisión: defensivo)
    assert.deepEqual(dividirParrafos("estrofa entera"), ["estrofa entera"]);
  });
}

try {
  casosPanel();
  casosAvanzados();
  console.log(`OK ${totalCasos()} casos`);
} catch (e) {
  console.error("FALLO:", e);
  process.exit(1);
}