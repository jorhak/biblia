// FEAT-010: fixtures + runner mínimo de las pruebas de búsqueda difusa
// (frontend/src/lib/busqueda.ts). Dividido para el estándar de PR ≤150 líneas
// por archivo; el runner principal sigue siendo test-busqueda.ts.
// Ejecutar desde frontend/ con node v26 (type stripping):
//   node scripts/test-busqueda.ts
// Sin dependencias externas: solo node:assert (patrón test-historial.ts / FEAT-009).
import assert from "node:assert";
import { normalizarTexto, buscarCanciones } from "../src/lib/busqueda.ts";

export type CancionFixture = {
  id: number;
  titulo: string;
  cantante: string | null;
  genero: string;
  anio: number | null;
  letra: string;
};

export function mkC(i: number, titulo: string, cantante: string | null, genero: string): CancionFixture {
  return { id: i, titulo, cantante, genero, anio: 2000, letra: `letra ${i}` };
}

// Catálogo fijo de fixtures (contenido curado de volumen bajo, como asume la spec).
export const catalogo: CancionFixture[] = [
  mkC(1, "Ave María", "Juan Luis Guerra", "pop"),
  mkC(2, "Cumbia de Amor", null, "cumbia"),
  mkC(3, "Alabanza", "Coro Hill Song", "alabanzas"),
  mkC(4, "Dios de Pacto", null, "himno"),
];

let casos = 0;
export function caso(nombre: string, fn: () => void) {
  fn();
  casos += 1;
  console.log(`  ✓ ${nombre}`);
}
export function totalCasos() {
  return casos;
}

/** Casos 1-9: normalizarTexto, query vacía/espacios, acentos, case-insensitive,
 *  substring, campo género y typos Damerau ≤1 (contratos D5/AC6). */
export function casosBase() {
  // (1) normalizarTexto: NFD + strip diacríticos + lowercase; idempotente.
  caso("normalizarTexto: quita acentos y pasa a minúsculas (idempotente)", () => {
    assert.equal(normalizarTexto("Ave María"), "ave maria");
    assert.equal(normalizarTexto("ACCIÓN"), "accion");
    assert.equal(normalizarTexto("ave maria"), "ave maria"); // idempotencia
    assert.equal(normalizarTexto("  "), "  "); // solo conserva espacios
  });

  // (2) Query vacía → lista completa en orden estable (D5: «coherente, no forzoso»).
  caso("query vacía devuelve la lista completa (coherente, no forzoso)", () => {
    const out = buscarCanciones("", catalogo);
    assert.equal(out.length, catalogo.length);
    assert.deepEqual(out.map((c) => c.id), catalogo.map((c) => c.id));
  });

  // (3) Query de solo espacios → mismo comportamiento que vacía (.trim() antes
  //     de puntuar; los espacios accidentales de un <input> son la norma).
  caso("query de solo espacios equivale a query vacía", () => {
    const out = buscarCanciones("   ", catalogo);
    assert.equal(out.length, catalogo.length);
    assert.deepEqual(out.map((c) => c.id), catalogo.map((c) => c.id));
  });

  // (4) Acentos en ambas direcciones: «ave maria» encuentra «Ave María» y viceversa.
  caso("acentos: «ave maria» ↔ «Ave María» (ambas direcciones)", () => {
    const sinAcento = buscarCanciones("ave maria", catalogo);
    const conAcento = buscarCanciones("ave maría", catalogo);
    assert.equal(sinAcento.length, 1);
    assert.equal(sinAcento[0].id, 1);
    assert.deepEqual(conAcento.map((c) => c.id), [1]);
  });

  // (5) Mayúsculas/minúsculas ignoradas (AC6: «CUMBIA»→«cumbia»).
  caso("case-insensitive: «CUMBIA» encuentra «Cumbia de Amor»", () => {
    const out = buscarCanciones("CUMBIA", catalogo);
    assert.deepEqual(out.map((c) => c.id), [2]);
  });

  // (6) Substring normalizado (AC6: «aman»-like): «cumb» encuentra «Cumbia de Amor».
  caso("substring: «cumb» encuentra «Cumbia de Amor»", () => {
    const out = buscarCanciones("cumb", catalogo);
    assert.deepEqual(out.map((c) => c.id), [2]);
  });

  // (7) Campo genero pesa 1: query «pop» devuelve las canciones de género pop.
  caso("género: «pop» encuentra la canción de género pop", () => {
    const out = buscarCanciones("pop", catalogo);
    assert.deepEqual(out.map((c) => c.id), [1]);
  });

  // (8) Damerau ≤1 en palabras ≥4: 1 delete («cumia» ← cumbia) coincide.
  caso("typo 1 delete («cumia») coincide con «Cumbia de Amor»", () => {
    const out = buscarCanciones("cumia", catalogo);
    assert.deepEqual(out.map((c) => c.id), [2]);
  });

  // (9) Damerau ≤1: 1 sustitución («alabansa» ← alabanza) coincide.
  caso("typo 1 sustitución («alabansa») coincide con «Alabanza»", () => {
    const out = buscarCanciones("alabansa", catalogo);
    assert.deepEqual(out.map((c) => c.id), [3]);
  });
}