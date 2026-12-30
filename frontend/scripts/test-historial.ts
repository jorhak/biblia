// FEAT-009: pruebas de la lógica PURA del historial (frontend/src/lib/historial.ts).
// Ejecutar desde frontend/ con node v26 (type stripping): node scripts/test-historial.ts
// Sin dependencias externas: solo node:assert.
import assert from "node:assert";
import {
  normalizarHistorial,
  purgarExpiradas,
  entradasADedup,
  HIST_TTL_MS,
  HIST_MAX,
} from "../src/lib/historial.ts";
import type { Versiculo } from "../src/lib/api.ts";

function mkV(i: number): Versiculo {
  return { libro: "Juan", capitulo: 1, versiculo: i + 1, texto: `texto ${i}` };
}

let casos = 0;
function caso(nombre: string, fn: () => void) {
  fn();
  casos += 1;
  console.log(`  ✓ ${nombre}`);
}

try {
  // (a) Formato ANTIGUO (Versiculo pelado pre-FEAT-009) se migra sin pérdida.
  caso("formato antiguo se migra con ts≈now y se conserva", () => {
    const AHORA = 1_000_000;
    const raw = [{ libro: "Juan", capitulo: 3, versiculo: 16, texto: "Porque..." }];
    const out = normalizarHistorial(raw, AHORA);
    assert.equal(out.length, 1);
    assert.deepEqual(out[0].v, raw[0]);
    assert.equal(out[0].ts, AHORA);
  });

  // (b) Frontera del TTL: 6h+1ms se descarta; 6h exacto también (elapsed>=TTL);
  //     5h59m se conserva.
  caso("borde TTL: expirada se descarta y reciente se conserva", () => {
    const AHORA = 10 * HIST_TTL_MS;
    const raw = [
      { v: mkV(1), ts: AHORA - HIST_TTL_MS - 1 }, // 6h+1ms → expirada
      { v: mkV(2), ts: AHORA - HIST_TTL_MS }, //     6h exacta → expirada (frontera)
      { v: mkV(3), ts: AHORA - (HIST_TTL_MS - 60_000) }, // 5h59m → vivo
    ];
    const out = normalizarHistorial(raw, AHORA);
    assert.equal(out.length, 1);
    assert.deepEqual(out[0].v, mkV(3));
  });

  // (c) Entrada defensiva: cualquier raw que no sea array devuelve [].
  caso("raw null/string/no-array devuelve []", () => {
    for (const raw of [null, "texto", 42, {}, undefined, NaN]) {
      assert.deepEqual(normalizarHistorial(raw, 0), []);
    }
  });

  // (d) normalizarHistorial ordena ts descendente y corta a HIST_MAX.
  caso("normalizar ordena ts descendente y corta a 20", () => {
    const AHORA = 1_000_000;
    const raw = Array.from({ length: 30 }, (_, i) => ({ v: mkV(i), ts: i * 1000 }));
    const out = normalizarHistorial(raw, AHORA);
    assert.equal(out.length, HIST_MAX);
    for (let i = 1; i < out.length; i += 1) assert.ok(out[i - 1].ts >= out[i].ts);
    assert.deepEqual(out[0].v, mkV(29)); // el ts mayor primero
  });

  // (e) Dedup: conserva el más reciente de cada clave y corta a 20.
  caso("dedup conserva el más reciente y corta a 20", () => {
    const prev = Array.from({ length: 25 }, (_, i) => ({ v: mkV(i), ts: i }));
    const duplicadaAntigua = { v: mkV(0), ts: 0 }; // misma clave que prev[0], más vieja
    const nueva = { v: mkV(0), ts: 999 };
    const out = entradasADedup([...prev, duplicadaAntigua], nueva);
    assert.equal(out.length, HIST_MAX);
    assert.deepEqual(out[0].v, mkV(0));
    assert.equal(out[0].ts, 999); // gana la entrada nueva (más reciente)
    assert.equal(out.filter((e) => e.v.versiculo === 1).length, 1);
  });

  // (f) purgarExpiradas es determinista con `ahora` inyectado.
  caso("purgarExpiradas es determinista con ahora inyectado", () => {
    const AHORA = 5_000_000;
    const entries = [
      { v: mkV(1), ts: AHORA - HIST_TTL_MS - 1 }, // expirada
      { v: mkV(2), ts: AHORA - HIST_TTL_MS }, //     frontera → expirada
      { v: mkV(3), ts: AHORA - 1 }, //               viva
    ];
    assert.deepEqual(purgarExpiradas(entries, AHORA).map((e) => e.v), [mkV(3)]);
    assert.deepEqual(purgarExpiradas(entries, AHORA), purgarExpiradas(entries, AHORA));
  });

  // (g) Array MIXTO en localStorage: formato antiguo + formato nuevo + basura
  //     (null, undefined, string, {}, {v:null}, {v,válido,ts:"no-numero"}).
  //     Protege: la migración no lanza excepciones con datos corruptos y
  //     conserva/sólo lo válido (AC3 + robustez defensiva).
  caso("array mixto: conserva/migra válidos, descarta inválidos sin excepción", () => {
    const AHORA = 2_000_000;
    const antiguo = { libro: "Juan", capitulo: 3, versiculo: 16, texto: "Porque..." };
    const raw = [
      null, // basura
      undefined, // basura
      "string", // basura
      {}, // basura
      { v: null, ts: 1 }, // basura (v inválido)
      { v: { libro: "X", capitulo: 1, versiculo: 1 }, ts: "no-numero" }, // basura (ts no numérico)
      antiguo, // formato ANTIGUO → migra con ts=AHORA
      { v: mkV(5), ts: AHORA - 1000 }, // formato NUEVO vivo
    ];
    const out = normalizarHistorial(raw, AHORA);
    assert.equal(out.length, 2);
    // Orden: ts descendente → el migado (ts=AHORA) primero.
    assert.deepEqual(out[0].v, antiguo);
    assert.equal(out[0].ts, AHORA);
    assert.deepEqual(out[1].v, mkV(5));
    assert.equal(out[1].ts, AHORA - 1000);
  });

  // (h) ts EN EL FUTURO (elapsed negativo): la entrada se CONSERVA; un reloj
  //     adelantado o ts corrupto no debe provocar pérdida errónea (AC2 borde).
  caso("ts en el futuro se conserva (elapsed negativo no expira)", () => {
    const AHORA = 1_000_000;
    const raw = [{ v: mkV(1), ts: AHORA + 3_600_000 }]; // 1 h en el futuro
    const out = normalizarHistorial(raw, AHORA);
    assert.equal(out.length, 1);
    assert.equal(out[0].ts, AHORA + 3_600_000);
    assert.equal(purgarExpiradas([{ v: mkV(2), ts: AHORA + 1 }], AHORA).length, 1);
  });

  // (i) entradasADedup con prev vacío devuelve exactamente [nuevo] (AC4 borde).
  caso("entradasADedup con prev vacío devuelve [nuevo]", () => {
    const nuevo = { v: mkV(0), ts: 5 };
    const out = entradasADedup([], nuevo);
    assert.equal(out.length, 1);
    assert.deepEqual(out[0], nuevo);
  });

  // (j) COMPORTAMIENTO REAL: entradasADedup conserva SIEMPRE al nuevo, aunque
  //     prev tenga una entrada de la misma clave con ts MAYOR. La función NO
  //     compara ts (a pesar del comentario «conserva el más reciente»); eso es
  //     seguro sólo porque el único llamador (useVersiculo.aplicar) siempre
  //     pasa ts=Date.now(). Golden test del contrato real (hallazgo INFO).
  caso("entradasADedup conserva SIEMPRE al nuevo (no compara ts con prev)", () => {
    const prev = [{ v: mkV(7), ts: 999_999 }]; // misma clave, ts MAYOR que nuevo
    const nuevo = { v: mkV(7), ts: 1 };
    const out = entradasADedup(prev, nuevo);
    assert.equal(out.length, 1);
    assert.equal(out[0].ts, 1); // gana el nuevo pese a ser más viejo
  });

  // (k) GOLDEN: normalizarHistorial NO deduplica por clave al restaurar — sólo
  //     valida, purga expiradas, ordena ts desc y corta a 20. Si localStorage
  //     contuviera duplicados de misma clave (p.ej. datos previos a FEAT-007),
  //     se conservan todos. Fija el comportamiento actual (hallazgo INFO para
  //     @reviewer; no rompe ningún AC: el dedup vive en el registro).
  caso("golden: normalizarHistorial NO deduplica por clave (solo ordena+corta)", () => {
    const AHORA = 1_000_000;
    const raw = [
      { v: mkV(3), ts: 5 },
      { v: mkV(3), ts: 10 }, // misma clave que las anteriores
      { v: mkV(3), ts: 1 },
    ];
    const out = normalizarHistorial(raw, AHORA);
    assert.equal(out.length, 3); // los duplicados sobreviven a la restauración
    assert.deepEqual(out.map((e) => e.ts), [10, 5, 1]); // orden ts descendente
  });

  // (l) OBSERVACIÓN: ts=NaN pasa la validación typeof === "number" pero la
  //     purga lo descarta (NaN < TTL es false). Comportamiento seguro por
  //     accidente aritmético; se fija para no romperlo en refactors.
  caso("observación: ts=NaN pasa validación y se descarta en la purga", () => {
    const AHORA = 1_000_000;
    assert.deepEqual(normalizarHistorial([{ v: mkV(1), ts: NaN }], AHORA), []);
  });

  console.log(`OK ${casos} casos`);
} catch (e) {
  console.error("FALLO:", e);
  process.exit(1);
}