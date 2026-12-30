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

  console.log(`OK ${casos} casos`);
} catch (e) {
  console.error("FALLO:", e);
  process.exit(1);
}