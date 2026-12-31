// FEAT-015 (test-first): casos de lógica PURA de la caja de preview de
// párrafos (spec docs/specs/FEAT-015-caja-preview-parrafo.md).
// Ejecutar desde frontend/:  node scripts/test-preview-parrafo.ts
// Alcance aquí: AC5 (clamp/defensivo de restaurarActual), AC4 (contrato de
// dividirParrafos), ruta de datos AC4→AC1 (resolverCancion) y AC6 ( sinks
// XSS estáticos). Los casos de render (AC1/AC2/AC3/AC6-render/AC7) requieren
// PreviewParrafo.tsx y se verifican por e2e en navegador tras implementar.
import assert from "node:assert";
import { registerHooks } from "node:module";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// El type-stripping nativo de Node no resuelve imports relativos sin
// extensión ("./api" en cancionEstado.ts): hook que añade ".ts". Sin deps.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (/^\.{1,2}\//.test(specifier) && !/\.(ts|tsx|js|mjs|cjs|json)$/.test(specifier)) {
      specifier += ".ts";
    }
    return nextResolve(specifier, context);
  },
});

const { mkC, caso, totalCasos } = await import("./test-canciones-fixtures.ts");
const { restaurarActual, resolverCancion } = await import("../src/lib/cancionEstado.ts");
const { dividirParrafos } = await import("../src/lib/canciones.ts");

// ---- AC5: restaurarActual acota índice a [0, total−1] y es defensivo ----
caso("AC5 restaurarActual(null) → null", () => {
  assert.equal(restaurarActual(null), null);
});

caso("AC5 id no numérico → null (forma corrupta)", () => {
  assert.equal(restaurarActual({ id: "1", parrafos: ["a"] } as never), null);
});

caso("AC5 parrafos no array → null (forma corrupta)", () => {
  assert.equal(restaurarActual({ id: 1, parrafos: "no-array" } as never), null);
});

caso("AC5 índice en rango se conserva; titulo ausente → \"\"", () => {
  const r = restaurarActual({ id: 7, parrafos: ["a", "b", "c"], indice: 1 } as never);
  assert.equal(r!.indice, 1);
  assert.equal(r!.actual.id, 7);
  assert.equal(r!.actual.titulo, ""); // ?? "" (defensivo)
});

caso("AC5 índice > total−1 se recorta a total−1 (borde)", () => {
  const r = restaurarActual({ id: 1, parrafos: ["a", "b", "c"], indice: 99 } as never);
  assert.equal(r!.indice, 2);
});

caso("AC5 índice negativo se recorta a 0 (borde)", () => {
  const r = restaurarActual({ id: 1, parrafos: ["a", "b"], indice: -5 } as never);
  assert.equal(r!.indice, 0);
});

caso("AC5 índice no numérico (\"1\", null, undefined) → 0", () => {
  for (const mal of ["1", null, undefined]) {
    const r = restaurarActual({ id: 1, parrafos: ["a", "b"], indice: mal } as never);
    assert.equal(r!.indice, 0, `indice=${String(mal)}`);
  }
});

caso("AC5/D8 índice NaN → 0 (Number.isFinite; typeof NaN es \"number\")", () => {
  const r = restaurarActual({ id: 1, parrafos: ["a", "b"], indice: Number.NaN } as never);
  assert.equal(r!.indice, 0);
});

caso("AC5/D8 índice +Infinity → 0 (Number.isFinite excluye infinitos; MEJORA review)", () => {
  const r = restaurarActual({ id: 1, parrafos: ["a", "b"], indice: Number.POSITIVE_INFINITY } as never);
  assert.equal(r!.indice, 0);
  const r2 = restaurarActual({ id: 1, parrafos: [], indice: Number.POSITIVE_INFINITY } as never);
  assert.equal(r2!.indice, 0);
});

caso("AC5 parrafos vacío → índice 0 cualquiera el entrada (borde)", () => {
  for (const idx of [0, 5, -1]) {
    const r = restaurarActual({ id: 1, parrafos: [], indice: idx } as never);
    assert.equal(r!.indice, 0);
  }
});

caso("AC5/D3 round-trip fiel: dividirParrafos(letra restaurada) == parrafos", () => {
  const r = restaurarActual({ id: 1, parrafos: ["a1\na2", "b", "c1", "c2"], indice: 0 } as never);
  assert.deepEqual(dividirParrafos(r!.actual.letra), ["a1\na2", "b", "c1", "c2"]);
});

// ---- AC4: contrato dividirParrafos (letra vacía/blancos → []) ----
caso("AC4 letra vacía \"\" → []", () => {
  assert.deepEqual(dividirParrafos(""), []);
});

caso("AC4 sólo blancos (espacios/tabs/saltos) → []", () => {
  assert.deepEqual(dividirParrafos("   \n\t \n  \n"), []);
});

caso("AC4 normal: bloques separados por blancos; blancos consecutivos colapsan", () => {
  assert.deepEqual(dividirParrafos("a1\na2\n\n\nb1\n \nc1"), ["a1\na2", "b1", "c1"]);
});

caso("AC4 línea única → [línea]", () => {
  assert.deepEqual(dividirParrafos("solo una línea"), ["solo una línea"]);
});

caso("AC4 CRLF separa párrafos igual que LF", () => {
  assert.deepEqual(dividirParrafos("a\r\n\r\nb\r\nc"), ["a", "b\nc"]);
});

caso("AC4 cada línea se trimea; blancos de borde ignorados", () => {
  assert.deepEqual(dividirParrafos("\n\n  a  \n  b  \n\n"), ["a\nb"]);
});

// ---- AC4→AC1: resolverCancion alimenta la preview con párrafos ----
caso("AC4→AC1 resolverCancion expone parrafos divididos + índice", () => {
  const r = resolverCancion(mkC(1) as never, 0);
  assert.deepEqual(r.parrafos, ["letra 1"]);
  assert.equal(r.indice, 0);
  assert.equal(r.id, mkC(1).id);
  assert.equal(r.titulo, mkC(1).titulo);
});

caso("AC4 letra vacía → parrafos [] (estado AC3 \"sin párrafos\")", () => {
  assert.deepEqual(resolverCancion(mkC(2, "") as never, 0).parrafos, []);
});

// ---- AC6: sin sinks de inyección HTML en src/ (estático) ----
caso("AC6 ningún dangerouslySetInnerHTML/innerHTML/eval en src/", () => {
  const src = join(import.meta.dirname, "..", "src");
  const sink = /dangerouslySetInnerHTML|\.innerHTML|insertAdjacentHTML|document\.write\(|\beval\s*\(/;
  const hallados: string[] = [];
  for (const f of readdirSync(src, { recursive: true }) as string[]) {
    if (!/\.(ts|tsx)$/.test(f)) continue;
    if (sink.test(readFileSync(join(src, f), "utf8"))) hallados.push(f);
  }
  assert.deepEqual(hallados, [], `sinks XSS encontrados: ${hallados.join(", ")}`);
});

console.log(`OK ${totalCasos()} casos (test-preview-parrafo)`);
