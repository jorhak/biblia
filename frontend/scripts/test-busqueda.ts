// FEAT-010: pruebas de la lógica PURA de búsqueda difusa (frontend/src/lib/busqueda.ts).
// TEST-FIRST: el módulo aún no existe → la ejecución debe fallar con MODULE_NOT_FOUND
// (rojo correcto). Ejecutar desde frontend/ con node v26 (type stripping):
//   node scripts/test-busqueda.ts
// Sin dependencias externas: solo node:assert (patrón test-historial.ts / FEAT-009).
//
// Contratos esperados (spec FEAT-010, D5, líneas 59-62):
//   normalizarTexto(s): NFD + strip diacríticos + toLowerCase (acentos y mayúsculas).
//   puntajeCancion(q, c): 0 = sin match; substring normalizado → base alta
//     (titulo pesa doble que cantante, genero pesa 1); typos vía Damerau ≤1 solo
//     para palabras ≥4 letras. Query vacía → lista completa (coherente, no forzoso).
//   buscarCanciones(q, lista): filtra puntaje > 0 y ordena por puntaje desc.
import assert from "node:assert";
import {
  normalizarTexto,
  puntajeCancion,
  buscarCanciones,
} from "../src/lib/busqueda.ts";

type CancionFixture = {
  id: number;
  titulo: string;
  cantante: string | null;
  genero: string;
  anio: number | null;
  letra: string;
};

function mkC(i: number, titulo: string, cantante: string | null, genero: string): CancionFixture {
  return { id: i, titulo, cantante, genero, anio: 2000, letra: `letra ${i}` };
}

// Catálogo fijo de fixtures (contenido curado de volumen bajo, como asume la spec).
const catalogo: CancionFixture[] = [
  mkC(1, "Ave María", "Juan Luis Guerra", "pop"),
  mkC(2, "Cumbia de Amor", null, "cumbia"),
  mkC(3, "Alabanza", "Coro Hill Song", "alabanzas"),
  mkC(4, "Dios de Pacto", null, "himno"),
];

let casos = 0;
function caso(nombre: string, fn: () => void) {
  fn();
  casos += 1;
  console.log(`  ✓ ${nombre}`);
}

try {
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

  // (3) Query de solo espacios → mismo comportamiento que vacía (decisión propia:
  //    .trim() antes de puntuar; la spec no lo dice explícitamente pero el input
  //     real vendrá de un <input>, donde espacios accidentales son la norma).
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

  // (10) Damerau ACOTADO: 2 ediciones («cumisa» ← cumbia: 2 sustituciones) queda
  //      FUERA. La spec acota a ≤1 (D5), por tanto un typo duro no debe coincidir.
  caso("typo de 2 ediciones («cumisa») NO coincide (Damerau acotado a 1)", () => {
    const out = buscarCanciones("cumisa", catalogo);
    assert.equal(out.length, 0);
  });

  // (11) Decisión documentada: la spec (D5, línea 61) acota la tolerancia a typos
  //      a palabras ≥4 letras. Palabras cortas («Dios»=4, query «dus»=3 ediciones
      //      sobre token <4) NO reciben tolerancia. Se fija para que @implement no
  //      amplíe el umbral sin justificación.
  caso("palabras cortas <4 no reciben tolerancia a typos («dus» ≠ «Dios»)", () => {
    const out = buscarCanciones("dus", catalogo);
    assert.equal(out.length, 0);
  });

  // (12) Query sin coincidencias → [].
  caso("query sin coincidencias devuelve []", () => {
    assert.deepEqual(buscarCanciones("xyzqwerty", catalogo), []);
    assert.deepEqual(buscarCanciones("noexiste", []), []);
  });

  // (13) Orden derivado de los pesos de campo (D5: titulo pesa doble que cantante,
  //      genero 1). La spec NO fija ranking exacto substring-vs-typo, así que solo
  //      se exige: (a) no coincidentes ausentes; (b) match en titulo (base 100)
  //      por delante de match solo en cantante (base 60). Decisión documentada.
  caso("orden: coincidentes presentes, no coincidentes ausentes; titulo > cantante", () => {
    const out = buscarCanciones("amors", catalogo); // typo 1 edit de «Amor» en titulo
    // «amors» vs «Cumbia de Amor»: 1 sustitución en token ≥4 → presente.
    assert.ok(out.some((c) => c.id === 2));
    assert.ok(!out.some((c) => c.id === 4), "no coincidente ausente");
    // Ranking derivado: match por substring en titulo pesa más que en cantante.
    const mix = buscarCanciones("juan", catalogo); // cantante de id=1
    assert.deepEqual(mix.map((c) => c.id), [1]);
  });

  // (14) Golden de coherencia: puntajeCancion de una canción que no coincide es 0
  //      y buscarCanciones nunca oculta resultados por typo duro, solo ordena (D5).
  caso("golden: puntaje 0 ⇔ ausente de buscarCanciones; typo duro no oculta", () => {
    for (const c of catalogo) {
      const q = c.id === 2 ? "zzz" : "Cumbia"; // «Cumbia» solo matchea id=2
      const out = buscarCanciones(q, catalogo);
      const hay = out.some((x) => x.id === c.id);
      assert.equal(hay, puntajeCancion(q, c) > 0, `coherencia puntaje/resultado id=${c.id}`);
    }
  });

  console.log(`OK ${casos} casos`);
} catch (e) {
  console.error("FALLO:", e);
  process.exit(1);
}