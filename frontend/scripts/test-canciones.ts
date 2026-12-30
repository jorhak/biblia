// FEAT-010: pruebas de la lógica PURA del panel «a proyectar» (frontend/src/lib/proyectar.ts)
// y de dividirParrafos (frontend/src/lib/canciones.ts según spec D6).
// TEST-FIRST: los módulos aún no existen → la ejecución debe fallar con
// MODULE_NOT_FOUND (rojo correcto). Ejecutar desde frontend/ con node v26:
//   node scripts/test-canciones.ts
// Sin dependencias externas: solo node:assert (patrón test-historial.ts / FEAT-009).
//
// Contratos esperados (spec FEAT-010, D7 línea 64 + AC8):
//   PANT_TTL_MS = 6h, PANT_MAX = 20, purgarExpiradas, normalizarProyectar
//   (descarta formas inválidas), entradasADedup (dedup por cancion.id, más
//   reciente primero), clave localStorage `biblia:canciones`.
//   dividirParrafos(letra): split /\r?\n/, trim, descarta vacíos (D6/AC7).
import assert from "node:assert";
import {
  PANT_TTL_MS,
  PANT_MAX,
  purgarExpiradas,
  normalizarProyectar,
  entradasADedup,
} from "../src/lib/proyectar.ts";
// Decisión documentada: la spec D6 sitúa dividirParrafos en lib/canciones.ts
// (no en proyectar.ts); se importa de ahí para respetar el contrato de la spec.
import { dividirParrafos } from "../src/lib/canciones.ts";

type CancionFixture = {
  id: number;
  titulo: string;
  cantante: string | null;
  genero: string;
  anio: number | null;
  letra: string;
};

function mkC(i: number, letra = `letra ${i}`): CancionFixture {
  return { id: i + 1, titulo: `Canción ${i}`, cantante: null, genero: "pop", anio: 2000, letra };
}

let casos = 0;
function caso(nombre: string, fn: () => void) {
  fn();
  casos += 1;
  console.log(`  ✓ ${nombre}`);
}

try {
  // (1) Constantes de la spec: TTL 6 h y máximo 20 (D7: análogo exacto de historial).
  caso("constantes: PANT_TTL_MS = 6h y PANT_MAX = 20", () => {
    assert.equal(PANT_TTL_MS, 6 * 60 * 60 * 1000);
    assert.equal(PANT_MAX, 20);
  });

  // (2) Frontera TTL (mismo criterio inclusivo que purgarExpiradas de FEAT-009):
  //     expirada se purga al hidratar; frontera (elapsed == TTL) se purga; viva se conserva.
  caso("TTL 6h: expirada se purga al hidratar, vigente se conserva", () => {
    const AHORA = 10 * PANT_TTL_MS;
    const raw = [
      { c: mkC(1), ts: AHORA - PANT_TTL_MS - 1 }, // 6h+1ms → expirada
      { c: mkC(2), ts: AHORA - PANT_TTL_MS }, //     6h exacta → expirada (frontera)
      { c: mkC(3), ts: AHORA - (PANT_TTL_MS - 60_000) }, // 5h59m → viva
    ];
    const out = normalizarProyectar(raw, AHORA);
    assert.equal(out.length, 1);
    // mkC(3) → id 4 (convención del helper: id = i + 1; cf. caso 5)
    assert.equal(out[0].c.id, 4);
  });

  // (3) Máximo 20: normalizarProyectar corta a PANT_MAX y ordena ts descendente.
  caso("máximo 20: corta a PANT_MAX y ordena ts descendente", () => {
    const AHORA = 1_000_000;
    const raw = Array.from({ length: 30 }, (_, i) => ({ c: mkC(i), ts: i * 1000 }));
    const out = normalizarProyectar(raw, AHORA);
    assert.equal(out.length, PANT_MAX);
    for (let i = 1; i < out.length; i += 1) assert.ok(out[i - 1].ts >= out[i].ts);
    assert.equal(out[0].c.id, 30); // el ts mayor primero
  });

  // (4) localStorage como entrada no confiable: cualquier raw que no sea array
  //     (JSON inválido parseado a null/string/número/objeto) devuelve [] sin lanzar.
  caso("raw no-array (null/string/número/{}) devuelve [] sin excepción", () => {
    for (const raw of [null, "texto", 42, {}, undefined, NaN]) {
      assert.deepEqual(normalizarProyectar(raw, 0), []);
    }
  });

  // (5) Array MIXTO corrupto en localStorage: conserva/migra válidos, descarta
  //     inválidos (ts no numérico, cancion ausente/campos errados) sin excepciones.
  //     Decisión documentada: filtrado defensivo, NO migración de formato antiguo
  //     (no hay formato previo de `biblia:canciones` que migrar, a diferencia de historial).
  caso("array mixto: conserva válidos, descarta corruptos sin excepción", () => {
    const AHORA = 2_000_000;
    const raw = [
      null, // basura
      "string", // basura
      { c: null, ts: 1 }, // basura (canción inválida)
      { c: mkC(1), ts: "no-numero" }, // basura (ts no numérico)
      { c: { id: "x", titulo: 42 }, ts: AHORA - 1000 }, // canción mal formada
      { c: mkC(5), ts: AHORA - 1000 }, // válida y viva
    ];
    const out = normalizarProyectar(raw, AHORA);
    assert.equal(out.length, 1);
    assert.equal(out[0].c.id, 6); // mkC(5) → id 6
    assert.equal(out[0].ts, AHORA - 1000);
  });

  // (6) Dedup por cancion.id (D7): misma canción no se duplica; gana la nueva y
  //     el resultado se corta a PANT_MAX.
  caso("dedup por cancion.id: misma canción no se duplica", () => {
    const prev = Array.from({ length: 25 }, (_, i) => ({ c: mkC(i), ts: i }));
    const duplicadaAntigua = { c: mkC(0), ts: 0 }; // misma id, más vieja
    const nueva = { c: mkC(0), ts: 999 };
    const out = entradasADedup([...prev, duplicadaAntigua], nueva);
    assert.equal(out.length, PANT_MAX);
    assert.equal(out[0].c.id, 1); // mkC(0) → id 1
    assert.equal(out[0].ts, 999); // gana la nueva
    assert.equal(out.filter((e) => e.c.id === 1).length, 1);
  });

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

  console.log(`OK ${casos} casos`);
} catch (e) {
  console.error("FALLO:", e);
  process.exit(1);
}