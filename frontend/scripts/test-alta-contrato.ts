// FEAT-011: contrato HTTP de POST /canciones contra el backend VIVO (:8080).
// Cubre: 201 + Location + envelope {data}; round-trip GET por id; 400 por campo
// inválido con mensaje EXACTO (validateCancionRequest) y su orden; 413 >64 KiB;
// JSON malformado; 405/204 en métodos; envelope GET colección. Backend en :8080.
// FEAT-012 añade: 409 secuencial con envelope exacto (AC3), carrera concurrente
// Promise.all → 1×201+1×409 (AC4) y semántica exacta D4 caso/acento/espacio (AC5).
// Ejecutar desde frontend/: node scripts/test-alta-contrato.ts
import assert from "node:assert";

const API = process.env.API_URL ?? "http://localhost:8080";
const ANIO_MAX = new Date().getFullYear() + 1; // mismo límite que el servidor
const MENSAJES = {
  titulo: "titulo es obligatorio y debe tener entre 1 y 200 caracteres",
  genero: "genero fuera del enum cerrado {cumbia,pop,himno,alabanzas,adoracion,otros}",
  letra: "letra es obligatoria y debe tener entre 1 y 20000 caracteres",
  cantante: "cantante debe tener como máximo 200 caracteres",
  anio: `anio debe estar entre 1000 y ${ANIO_MAX}`,
  malformado: "JSON malformado",
  grande: "el cuerpo supera el límite de 64 KiB",
};

// FEAT-012 (AC6): títulos únicos por ejecución para que el harness sea
// reproducible contra una BD con índice UNIQUE (los títulos fijos de FEAT-011
// chocarían entre ejecuciones: 2º run → 409 en casos que esperan 201).
const RUN = Date.now();
let seq = 0;
const uniq = (p: string) => `${p}-${RUN}-${(seq += 1)}`;

// Envelope exacto esperado en el 409 de duplicado (spec AC3/D5).
const ENVELOPE_409 = { error: { code: "conflict", message: "ya existe una canción con ese título" } };

/** Total actual de la colección vía envelope GET /canciones?limit=1. */
async function total(): Promise<number> {
  const r = await fetch(`${API}/canciones?limit=1`);
  const j = (await r.json()) as { total: number };
  return j.total;
}

let casos = 0;
async function caso(nombre: string, fn: () => Promise<void>) {
  await fn();
  casos += 1;
  console.log(`  ✓ ${nombre}`);
}

/** POST crudo; `body` string se envía tal cual (para JSON malformado). */
async function post(body: unknown): Promise<{ status: number; json: unknown; headers: Headers }> {
  const r = await fetch(`${API}/canciones`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
  const texto = await r.text();
  let json: unknown;
  try { json = JSON.parse(texto); } catch { json = texto; }
  return { status: r.status, json, headers: r.headers };
}

const base = (extra: Record<string, unknown> = {}) => ({ titulo: uniq("CONTRATO-ALTA"), cantante: "Artista X", genero: "cumbia", anio: 1990, letra: "verso uno\nverso dos", ...extra });

/** 400 bad_request con mensaje exacto esperado. */
async function espera400(body: unknown, mensaje: string) {
  const r = await post(body);
  assert.strictEqual(r.status, 400, `status esperado 400, obtenido ${r.status}`);
  assert.deepStrictEqual(r.json, { error: { code: "bad_request", message: mensaje } });
}

try {
  await caso("201 válido: Location /canciones/{id}, envelope {data}, letra con saltos", async () => {
    const titulo = uniq("CONTRATO-OK-201");
    const r = await post(base({ titulo }));
    assert.strictEqual(r.status, 201);
    assert.match(r.headers.get("location") ?? "", /^\/canciones\/\d+$/);
    const data = (r.json as { data: Record<string, unknown> }).data;
    assert.strictEqual(data.titulo, titulo);
    assert.strictEqual(data.letra, "verso uno\nverso dos"); // saltos preservados
    assert.strictEqual(data.genero, "cumbia");
    assert.strictEqual(data.anio, 1990);
  });

  await caso("round-trip: GET /canciones/{id del Location} devuelve la canción", async () => {
    const titulo = `CONTRATO-RT-${Date.now()}`;
    const r = await post(base({ titulo }));
    assert.strictEqual(r.status, 201);
    const loc = r.headers.get("location") ?? "";
    const id = loc.replace("/canciones/", "");
    const g = await fetch(`${API}${loc}`);
    assert.strictEqual(g.status, 200);
    const data = (await g.json() as { data: Record<string, unknown> }).data;
    assert.strictEqual(data.id, Number(id));
    assert.strictEqual(data.titulo, titulo);
  });

  await caso("400 título: vacío, ausente y >200 runes (frontera 200 = 201)", async () => {
    await espera400(base({ titulo: "" }), MENSAJES.titulo);
    await espera400(base({ titulo: undefined }), MENSAJES.titulo);
    await espera400(base({ titulo: "a".repeat(201) }), MENSAJES.titulo);
    // Frontera 200: único por ejecución (AC6) pero de longitud exacta 200.
    const t200 = uniq("a").padEnd(200, "a");
    assert.strictEqual(t200.length, 200);
    assert.strictEqual((await post(base({ titulo: t200 }))).status, 201);
  });

  await caso("400 género: inválido y ausente; los 6 géneros del enum → 201", async () => {
    await espera400(base({ genero: "rock" }), MENSAJES.genero);
    await espera400(base({ genero: undefined }), MENSAJES.genero);
    for (const g of ["cumbia", "pop", "himno", "alabanzas", "adoracion", "otros"]) {
      assert.strictEqual((await post(base({ genero: g }))).status, 201, `género ${g}`);
    }
  });

  await caso("400 letra: vacía, ausente y >20000 runes (frontera 20000 = 201)", async () => {
    await espera400(base({ letra: "" }), MENSAJES.letra);
    await espera400(base({ letra: undefined }), MENSAJES.letra);
    await espera400(base({ letra: "a".repeat(20001) }), MENSAJES.letra);
    assert.strictEqual((await post(base({ letra: "a".repeat(20000) }))).status, 201);
  });

  await caso("400 cantante >200 runes (frontera 200 = 201); cantante ausente/null OK", async () => {
    await espera400(base({ cantante: "a".repeat(201) }), MENSAJES.cantante);
    assert.strictEqual((await post(base({ cantante: "a".repeat(200) }))).status, 201);
    assert.strictEqual((await post(base({ cantante: undefined }))).status, 201);
    assert.strictEqual((await post(base({ cantante: null }))).status, 201);
  });

  await caso("400 año fuera de 1000..hoy+1 (999, 3000); \"abc\" → JSON malformado", async () => {
    await espera400(base({ anio: 999 }), MENSAJES.anio);
    await espera400(base({ anio: ANIO_MAX + 1 }), MENSAJES.anio);
    await espera400(base({ anio: 3000 }), MENSAJES.anio);
    await espera400(base({ anio: "abc" }), MENSAJES.malformado); // string donde va int → decode falla
    assert.strictEqual((await post(base({ anio: 1000 }))).status, 201); // frontera inferior
    assert.strictEqual((await post(base({ anio: ANIO_MAX }))).status, 201); // frontera superior
  });

  await caso("orden de validación: título vacío + género inválido → error de título", async () => {
    await espera400(base({ titulo: "", genero: "rock" }), MENSAJES.titulo);
  });

  await caso("400 JSON malformado y body vacío", async () => {
    await espera400("{invalid", MENSAJES.malformado);
    await espera400("", MENSAJES.malformado);
  });

  await caso("413 payload_too_large cuando el cuerpo supera 64 KiB", async () => {
    const r = await post(base({ letra: "a".repeat(70000) }));
    assert.strictEqual(r.status, 413);
    assert.deepStrictEqual(r.json, { error: { code: "payload_too_large", message: MENSAJES.grande } });
  });

  await caso("405 en PUT/DELETE y 204 en OPTIONS sobre /canciones", async () => {
    for (const m of ["PUT", "DELETE"]) {
      const r = await fetch(`${API}/canciones`, { method: m, body: "{}" });
      assert.strictEqual(r.status, 405, `${m} esperado 405`);
    }
    const o = await fetch(`${API}/canciones`, { method: "OPTIONS" });
    assert.strictEqual(o.status, 204);
  });

  await caso("GET colección: envelope {data,limit,offset,total,next_offset}", async () => {
    const r = await fetch(`${API}/canciones?limit=1`);
    assert.strictEqual(r.status, 200);
    const j = (await r.json()) as Record<string, unknown>;
    assert.ok(Array.isArray(j.data));
    assert.strictEqual((j.data as unknown[]).length, 1);
    for (const k of ["limit", "offset", "total", "next_offset"]) assert.ok(k in j, `falta ${k}`);
  });

  // ---- FEAT-012: unicidad de título (AC3/AC4/AC5) ----

  await caso("AC3 409 secuencial: duplicado exacto → envelope conflict exacto; no persiste fila", async () => {
    const titulo = uniq("DUP-SEQ");
    assert.strictEqual((await post(base({ titulo }))).status, 201);
    const antes = await total();
    const dup = await post(base({ titulo }));
    assert.strictEqual(dup.status, 409, `status esperado 409, obtenido ${dup.status} (backend sin índice único?)`);
    assert.deepStrictEqual(dup.json, ENVELOPE_409);
    assert.strictEqual(await total(), antes, "el 409 no debe persistir fila adicional");
  });

  await caso("AC4 carrera concurrente: Promise.all ×2 mismo título → 1×201+1×409 (10 iteraciones)", async () => {
    for (let i = 1; i <= 10; i++) {
      const titulo = uniq(`RACE-${i}`);
      const rs = await Promise.all([post(base({ titulo })), post(base({ titulo }))]);
      const ok = rs.filter((r) => r.status === 201).length;
      const conflict = rs.filter((r) => r.status === 409).length;
      assert.strictEqual(ok, 1, `iteración ${i}: 201s=${ok}, quiero 1 (índice único ausente?)`);
      assert.strictEqual(conflict, 1, `iteración ${i}: 409s=${conflict}, quiero 1`);
      for (const r of rs.filter((x) => x.status === 409)) assert.deepStrictEqual(r.json, ENVELOPE_409);
    }
  });

  await caso("AC5 semántica exacta D4: caso, acento y espacio final son títulos DISTINTOS", async () => {
    const base0 = uniq("DUP-SEM");
    const variantes = [
      base0,                          // original
      base0.toLowerCase(),              // caso distinto
      base0.replace("DUP", "DÚP"),     // acento distinto
      `${base0} `,                     // espacio final distinto (sin trim en servidor)
    ];
    for (const v of variantes) {
      const r = await post(base({ titulo: v }));
      assert.strictEqual(r.status, 201, `variante ${JSON.stringify(v)}: status ${r.status}, quiero 201 (D4)`);
      const data = (r.json as { data: Record<string, unknown> }).data;
      assert.strictEqual(data.titulo, v); // round-trip byte a byte (AC2 FEAT-010)
    }
    // El mismo valor exacto reenviado → 409 (unicidad sobre el valor almacenado).
    const dup = await post(base({ titulo: base0 }));
    assert.strictEqual(dup.status, 409, `reenvío exacto: status ${dup.status}, quiero 409`);
    assert.deepStrictEqual(dup.json, ENVELOPE_409);
  });

  console.log(`OK ${casos} casos de contrato POST /canciones`);
} catch (e) {
  console.error("FALLO:", e);
  process.exit(1);
}