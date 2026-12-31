// FEAT-013 (sustituye a FEAT-010): runner de las pruebas de la lógica PURA del
// panel «a proyectar» (frontend/src/lib/proyectar.ts) y dividirParrafos
// (frontend/src/lib/canciones.ts según spec FEAT-013, D1/D2). Dividido para el
// estándar de PR ≤150 líneas por archivo: fixtures + casos 1-6 viven en
// test-canciones-fixtures.ts.
// Ejecutar desde frontend/ con node v26 (type stripping):
//   node scripts/test-canciones.ts
// Sin dependencias externas: solo node:assert (patrón test-historial.ts / FEAT-009).
//
// Contratos esperados (spec FEAT-013, D1/D2 + FEAT-010 D7 línea 64 + AC8):
//   PANT_TTL_MS = 6h, PANT_MAX = 20, purgarExpiradas, normalizarProyectar
//   (descarta formas inválidas), entradasADedup (dedup por cancion.id, más
//   reciente primero), clave localStorage `biblia:canciones`.
//   dividirParrafos(letra): párrafo = bloque maximal de líneas consecutivas no
//   vacías separadas por ≥1 línea en blanco (solo espacios/tabs cuenta como
//   blanco); normaliza \r\n→\n, trimea cada línea y preserva los \n internos del
//   párrafo en UN string. Letra vacía / solo blancos → [] (AC1-AC6).
import assert from "node:assert";
import { PANT_TTL_MS, purgarExpiradas, entradasADedup } from "../src/lib/proyectar.ts";
import { dividirParrafos } from "../src/lib/canciones.ts";
import { mkC, caso, totalCasos, casosPanel } from "./test-canciones-fixtures.ts";
import type { CancionFixture } from "./test-canciones-fixtures.ts";

/** Casos 7-14: dedup por id (no por título), bordes de entradasADedup,
 *  purgarExpiradas determinista y dividirParrafos con la semántica de
 *  párrafos de FEAT-013 (AC1-AC8; los casos 10-11 reemplazan la semántica
 *  por línea de FEAT-010). */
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

  // (10) dividirParrafos — AC1/AC2 (FEAT-013 D1): párrafo = bloque maximal de
  //      líneas consecutivas no vacías; ≥1 línea en blanco separa párrafos.
  caso("dividirParrafos: semántica por párrafo — AC1/AC2", () => {
    // AC1: dos líneas consecutivas forman UN párrafo; línea en blanco inicia otro.
    assert.deepEqual(dividirParrafos("verso a\nverso b\n\nestribillo"), [
      "verso a\nverso b",
      "estribillo",
    ]);
    // AC2: letra vacía y letra sólo-blancos → [] (función defensiva).
    assert.deepEqual(dividirParrafos(""), []);
    assert.deepEqual(dividirParrafos("\n\n  \n\t\n"), []);
  });

  // (11) dividirParrafos — AC3/AC4: \r\n se normaliza a \n antes de dividir;
  //      una línea compuesta sólo por espacios/tabs cuenta como en blanco.
  caso("dividirParrafos: CRLF y líneas sólo-espacios como separador — AC3/AC4", () => {
    // AC3: a, b y c son líneas consecutivas no vacías → UN párrafo "a\nb\nc";
    //      la línea CRLF en blanco separa el párrafo "d".
    assert.deepEqual(dividirParrafos("a\r\nb\nc\r\n\nd"), ["a\nb\nc", "d"]);
    // AC4: la línea sólo-espacios cuenta como en blanco → 2 párrafos de 1 línea cada uno.
    assert.deepEqual(dividirParrafos("uno\n   \ndos"), ["uno", "dos"]);
  });

  // (12) dividirParrafos — AC5/AC6: blancos en bordes no generan elementos
  //      vacíos; N líneas sin blancos internos → 1 elemento con \n internos.
  caso("dividirParrafos: blancos en bordes y párrafo multi-línea — AC5/AC6", () => {
    // AC5: blancos iniciales/finales se ignoran → exactamente 2 párrafos.
    assert.deepEqual(dividirParrafos("\n\nuno\n\ndos\n\n"), ["uno", "dos"]);
    // AC6: 3 líneas sin blancos entre ellas → 1 elemento con 2 \n internos.
    assert.deepEqual(dividirParrafos("línea 1\nlínea 2\nlínea 3"), ["línea 1\nlínea 2\nlínea 3"]);
  });

  // (13) dividirParrafos — AC7 (round-trip fiel): para cada fixture de letra
  //      kitchen-sink (mezcla CRLF, espacios, bordes), dividir los párrafos
  //      unidos con "\n\n" debe deep-equal los párrafos originales.
  caso("dividirParrafos: propiedad round-trip fiel — AC7", () => {
    const kitchenSink: Array<{ letra: string; parrafos: string[] }> = [
      {
        // Mezcla CRLF/LF, blanks entre estrofa y estribillo, salto final.
        letra: "estrofa 1a\nestrofa 1b\r\n\r\nestribillo 1\nestribillo 1b\r\n\nestrofa 2\n",
        parrafos: ["estrofa 1a\nestrofa 1b", "estribillo 1\nestribillo 1b", "estrofa 2"],
      },
      {
        // Líneas con espacios en bordes y blank sólo-tab como separador.
        letra: "  estrofa con espacios  \n\n\t\n\núltima estrofa  ",
        parrafos: ["estrofa con espacios", "última estrofa"],
      },
      {
        // Letra de una sola línea (borde mínimo).
        letra: "línea única",
        parrafos: ["línea única"],
      },
    ];
    for (const { letra, parrafos } of kitchenSink) {
      // Propiedad: dividir(parrafos.join("\n\n")) reproduce los párrafos.
      assert.deepEqual(dividirParrafos(parrafos.join("\n\n")), parrafos);
      // Y la letra cruda (mezcla CRLF/espacios/bordes) da esos mismos párrafos.
      assert.deepEqual(dividirParrafos(letra), parrafos);
    }
  });

  // (14) dividirParrafos — AC8 (degradación elegante): un array estilo
  //      FEAT-010/011 (una línea por elemento) unido con "\n\n" produce N
  //      párrafos sin excepción (localStorage antiguo degrada; D4).
  caso("dividirParrafos: degradación de forma antigua → N párrafos — AC8", () => {
    const antiguo = ["verso 1", "verso 2", "verso 3"]; // FEAT-010: una línea por elemento
    assert.deepEqual(dividirParrafos(antiguo.join("\n\n")), antiguo);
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