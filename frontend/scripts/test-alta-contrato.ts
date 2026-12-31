// FEAT-011: contrato HTTP de POST /canciones contra el backend VIVO (:8080).
// Cubre: 201 + Location + envelope {data}; round-trip GET por id; 400 por campo
// inválido con mensaje EXACTO (validateCancionRequest) y su orden; 413 >64 KiB;
// JSON malformado; 405/204 en métodos; envelope GET colección. Backend en :8080.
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

const base = (extra: Record<string, unknown> = {}) => ({ titulo: "CONTRATO-ALTA", cantante: "Artista X", genero: "cumbia", anio: 1990, letra: "verso uno\nverso dos", ...extra });

/** 400 bad_request con mensaje exacto esperado. */
async function espera400(body: unknown, mensaje: string) {
  const r = await post(body);
  assert.strictEqual(r.status, 400, `status esperado 400, obtenido ${r.status}`);
  assert.deepStrictEqual(r.json, { error: { code: "bad_request", message: mensaje } });
}

try {
  await caso("201 válido: Location /canciones/{id}, envelope {data}, letra con saltos", async () => {
    const r = await post(base({ titulo: "CONTRATO-OK-201" }));
    assert.strictEqual(r.status, 201);
    assert.match(r.headers.get("location") ?? "", /^\/canciones\/\d+$/);
    const data = (r.json as { data: Record<string, unknown> }).data;
    assert.strictEqual(data.titulo, "CONTRATO-OK-201");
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
    assert.strictEqual((await post(base({ titulo: "a".repeat(200) }))).status, 201);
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

  console.log(`OK ${casos} casos de contrato POST /canciones`);
} catch (e) {
  console.error("FALLO:", e);
  process.exit(1);
}