// FEAT-010: fixtures + casos 1-6 de las pruebas de la lógica PURA del panel
// «a proyectar» (frontend/src/lib/proyectar.ts) y dividirParrafos
// (frontend/src/lib/canciones.ts según spec D6). Dividido para el estándar de
// PR ≤150 líneas por archivo; el runner sigue siendo test-canciones.ts.
// Ejecutar desde frontend/ con node v26:
//   node scripts/test-canciones.ts
// Sin dependencias externas: solo node:assert (patrón test-historial.ts / FEAT-009).
//
// Contratos esperados (spec FEAT-010, D7 línea 64 + AC8):
//   PANT_TTL_MS = 6h, PANT_MAX = 20, purgarExpiradas, normalizarProyectar
//   (descarta formas inválidas), entradasADedup (dedup por cancion.id, más
//   reciente primero), clave localStorage `biblia:canciones`.
import assert from "node:assert";
import {
  PANT_TTL_MS,
  PANT_MAX,
  normalizarProyectar,
  entradasADedup,
} from "../src/lib/proyectar.ts";

export type CancionFixture = {
  id: number;
  titulo: string;
  cantante: string | null;
  genero: string;
  anio: number | null;
  letra: string;
};

export function mkC(i: number, letra = `letra ${i}`): CancionFixture {
  return { id: i + 1, titulo: `Canción ${i}`, cantante: null, genero: "pop", anio: 2000, letra };
}

let casos = 0;
export function caso(nombre: string, fn: () => void) {
  fn();
  casos += 1;
  console.log(`  ✓ ${nombre}`);
}
export function totalCasos() {
  return casos;
}

/** Casos 1-6: constantes, frontera TTL, máximo 20, raw no-array, array mixto
 *  corrupto y dedup por cancion.id (D7/AC8). */
export function casosPanel() {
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
}