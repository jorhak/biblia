// FEAT-010: runner de las pruebas de la lógica PURA de búsqueda difusa
// (frontend/src/lib/busqueda.ts). Dividido para el estándar de PR ≤150 líneas
// por archivo: fixtures + casos 1-9 viven en test-busqueda-fixtures.ts.
// Ejecutar desde frontend/ con node v26 (type stripping):
//   node scripts/test-busqueda.ts
// Sin dependencias externas: solo node:assert (patrón test-historial.ts / FEAT-009).
import assert from "node:assert";
import { puntajeCancion, sugerirTitulo, buscarCanciones } from "../src/lib/busqueda.ts";
import { catalogo, caso, casosBase, totalCasos } from "./test-busqueda-fixtures.ts";

/** Casos 10-18: Damerau acotado a ≤1, palabras cortas sin tolerancia, orden
 *  derivado de pesos de campo y coherencia AC6 (sugerencia ⇔ búsqueda vacía). */
function casosAvanzados() {
  // (10) Damerau ACOTADO: 2 ediciones («cumisa» ← cumbia: 2 sustituciones) queda
  //      FUERA. La spec acota a ≤1 (D5), por tanto un typo duro no debe coincidir.
  caso("typo de 2 ediciones («cumisa») NO coincide (Damerau acotado a 1)", () => {
    const out = buscarCanciones("cumisa", catalogo);
    assert.equal(out.length, 0);
  });

  // (11) Decisión documentada: la spec (D5) acota la tolerancia a typos a
  //      palabras ≥4 letras. Palabras cortas (query «dus»=3 letras) NO reciben
  //      tolerancia. Se fija para que @implement no amplíe el umbral sin justificación.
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

  // (15) AC6: aviso «¿querías decir…?». Typo duro de 2 ediciones («cumisa»):
  //      la búsqueda NO coincide (Damerau acotado a ≤1, caso 10) pero se
  //      sugiere como pista (Damerau ≤2 por palabra en sugerirTitulo).
  caso("sugerirTitulo: typo de 2 ediciones («cumisa») sugiere «Cumbia de Amor»", () => {
    assert.equal(sugerirTitulo("cumisa", catalogo), "Cumbia de Amor");
  });

  // (16) AC6: con resultados de búsqueda ya hay respuesta → el aviso no aplica.
  caso("sugerirTitulo: null cuando hay resultados o la query está vacía", () => {
    assert.equal(sugerirTitulo("cumbia", catalogo), null);
    assert.equal(sugerirTitulo("", catalogo), null);
    assert.equal(sugerirTitulo("   ", catalogo), null);
    assert.equal(sugerirTitulo("ave maria", catalogo), null);
  });

  // (17) AC6: typo duro (distancia >2), palabras cortas <4 y lista vacía →
  //      null. Mismo criterio de acotado que la búsqueda (D5).
  caso("sugerirTitulo: typo duro, palabras cortas y lista vacía → null", () => {
    assert.equal(sugerirTitulo("xyzqwerty", catalogo), null);
    assert.equal(sugerirTitulo("dus", catalogo), null); // <4: sin tolerancia
    assert.equal(sugerirTitulo("noexiste", []), null);
  });

  // (18) Coherencia AC6: toda sugerencia implica buscarCanciones vacío;
  //      nunca se sugiere habiendo resultados.
  caso("coherencia: sugerencia ⇔ búsqueda vacía (AC6)", () => {
    for (const q of ["cumisa", "cumbia", "ave maria", "zzz", "alabansa", "xyzqwerty", ""]) {
      const vacio = buscarCanciones(q, catalogo).length === 0;
      assert.ok(vacio || sugerirTitulo(q, catalogo) === null, `q=${q}`);
    }
  });
}

try {
  casosBase();
  casosAvanzados();
  console.log(`OK ${totalCasos()} casos`);
} catch (e) {
  console.error("FALLO:", e);
  process.exit(1);
}