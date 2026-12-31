// FEAT-015: E2E de RENDER de la caja de previsualización (PreviewParrafo) en
// navegador real: AC1 (contador «Párrafo 1 de N»), AC2 (sync proyector→preview
// vía BroadcastChannel), AC3 (D4(a) sin canción; sin literal «Actual:», D5),
// AC4-borde (letra «\n» → parrafos=[] → D4(b), sin crash ni «Párrafo NaN»),
// AC6-render (payload XSS escapado como texto) y AC7 (aria-live + contador).
// Sin dependencias nuevas. El backend no expone DELETE: las filas de prueba
// quedan en la BD (patrón E2E ya registrado para test-limpiar-e2e).
import assert from "node:assert";
import { spawn } from "node:child_process";
import { rmSync } from "node:fs";
import { CDP, until } from "./e2e-cdp.ts";
import { esperarDepuracion, listarTargets, matarChrome, buscarFiltrado } from "./test-limpiar-flujo.ts";

// Puerto y perfil ÚNICOS por corrida (patrón test-limpiar-e2e: evita que un
// Chrome residual secuestre la depuración de la siguiente).
const PORT = 9333 + Math.floor(Math.random() * 600);
const FRONT = "http://localhost:3000";
const API = "http://localhost:8080";
const BASE = `http://127.0.0.1:${PORT}`;
const PERFIL = `/tmp/opencode/chrome-feat015-render-${Date.now()}-${process.pid}`;

const TS = Date.now();
const T_MULTI = `E2E-RENDER-MULTI-${TS}`;
const T_VACIA = `E2E-RENDER-VACIA-${TS}`;
const T_XSS = `E2E-RENDER-XSS-${TS}`;
const L_MULTI = "primero uno\nprimero dos\n\nsegundo parrafo\n\ntercero parrafo"; // 3 párrafos
const L_VACIA = "\n"; // AC4-borde: 1 char → dividirParrafos → []
const L_XSS = `<script>window.__xss=1</script><img src=x onerror="window.__xss=1">`;

/** Alta personalizada vía API desde el contexto de página (mismo patrón que
 *  altaCancion, pero con letra arbitraria; el backend la almacena literal). */
async function alta(cdp: CDP, titulo: string, letra: string): Promise<number> {
  const body = JSON.stringify({ titulo, cantante: null, genero: "otros", anio: null, letra });
  return (await cdp.eval(
    `fetch(${JSON.stringify(`${API}/canciones`)}, { method: "POST",
      headers: { "Content-Type": "application/json" }, body: ${JSON.stringify(body)} })
      .then((r) => r.status)`, true)) as number;
}

/** innerText del body (aserciones de texto visible). */
const texto = async (cdp: CDP) => String(await cdp.eval("document.body.innerText"));
/** Sondeo tolerante a excepciones de transición (página en reload/hidratación). */
const hastaTexto = async (cdp: CDP, label: string, aguja: string) => {
  await until(label, async () => { try { return (await texto(cdp)).includes(aguja); } catch { return false; } });
};

async function main() {
  rmSync(PERFIL, { recursive: true, force: true });
  // Chrome propio: lanzarChrome trae args fijos y aquí se exige además
  // --disable-popup-blocking; el popup DEBE abrirse con window.open desde la
  // principal para tener window.opener (la guarda de ↑/↓ en useProyector.ts:138
  // lo exige; la ruta /json/new de abrirYConectarProyector abriría sin opener).
  const chrome = spawn("/usr/bin/google-chrome", [
    "--headless=new", "--no-sandbox", "--disable-gpu",
    `--remote-debugging-port=${PORT}`, `--user-data-dir=${PERFIL}`,
    "--window-size=1280,900", "--disable-popup-blocking", "about:blank",
  ], { stdio: "ignore", detached: true });
  try {
    await esperarDepuracion(BASE);
    const targets = () => listarTargets(BASE);
    const inicial = (await targets()).find((t) => t.type === "page");
    assert.ok(inicial?.webSocketDebuggerUrl, "no hay pestaña inicial");
    const pag = await CDP.connect(inicial.webSocketDebuggerUrl);
    await pag.send("Page.enable");
    await pag.send("Runtime.enable");
    const ir = async () => {
      await pag.send("Page.navigate", { url: `${FRONT}/canciones` });
      await until("página /canciones", async () => {
        try { return (await pag.eval(`!!document.querySelector('input[type="search"]')`)) === true; } catch { return false; }
      });
    };
    await ir();

    // AC3 (perfil fresco: actual===null → D4(a) y NO la línea «Actual:», D5).
    await hastaTexto(pag, "AC3: D4(a) hint gris", "Selecciona una canción para previsualizar el párrafo a proyectar.");
    assert.strictEqual((await texto(pag)).includes("Actual:"), false, "AC3: sin canción no debe existir «Actual:»");

    // Altas personalizadas (el catálogo se recarga con Page.navigate, patrón
    // test-limpiar-e2e.ts:57-61).
    assert.strictEqual(await alta(pag, T_MULTI, L_MULTI), 201, "POST multi-párrafo → 201");
    assert.strictEqual(await alta(pag, T_VACIA, L_VACIA), 201, "POST letra «\\n» → 201");
    assert.strictEqual(await alta(pag, T_XSS, L_XSS), 201, "POST payload XSS → 201");
    await ir();

    // AC1: seleccionar la canción de 3 párrafos → contador «Párrafo 1 de 3».
    await buscarFiltrado(pag, T_MULTI);
    await pag.eval(`document.querySelector('button[title="Seleccionar para proyectar"]').click()`);
    await hastaTexto(pag, "AC1: contador «Párrafo 1 de 3»", "Párrafo 1 de 3");

    // AC2+AC7: abrir el proyector con window.open (popup con opener), anunciar ↓
    // desde la ventana del proyector y verificar que la preview sincroniza.
    await pag.eval(`(() => { window.open(${JSON.stringify(`${FRONT}/proyector`)}, "proyectorFeat015", "popup=yes,width=1280,height=720"); return "ok"; })()`);
    await until("pestaña proyector", async () => (await targets()).some((t) => t.type === "page" && t.url.includes("/proyector")));
    const proy = (await targets()).find((t) => t.type === "page" && t.url.includes("/proyector"));
    assert.ok(proy?.webSocketDebuggerUrl, "no se pudo abrir el proyector");
    const v = await CDP.connect(proy.webSocketDebuggerUrl);
    await v.send("Runtime.enable");
    // El proyector hidrata en modo canciones (MODO_PROYECTOR_KEY lo escribió
    // seleccionar→persistirEmision) y muestra el párrafo 0: señal de listo.
    await until("proyector hidratado con la canción", async () => {
      try { return String(await v.eval("document.body?.innerText ?? ''")).includes("primero uno"); } catch { return false; }
    });
    await v.eval(`window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }))`);
    await hastaTexto(pag, "AC2: sync proyector→preview «Párrafo 2 de 3»", "Párrafo 2 de 3");
    // AC7: el contenido vive en <article aria-live="polite"> y el contador cambió.
    assert.strictEqual(await pag.eval(`!!document.querySelector('article[aria-live="polite"]')`), true, "AC7: article aria-live");

    // AC4-borde: letra «\n» → parrafos=[] → D4(b); sin crash ni «Párrafo NaN».
    await buscarFiltrado(pag, T_VACIA);
    await pag.eval(`document.querySelector('button[title="Seleccionar para proyectar"]').click()`);
    await hastaTexto(pag, "AC4: D4(b) hint", "Esta canción no tiene párrafos que proyectar.");
    assert.strictEqual((await texto(pag)).includes("Párrafo NaN"), false, "AC4: no debe renderizar «Párrafo NaN»");
    assert.strictEqual(await pag.eval(`!!document.querySelector('article[aria-live="polite"]')`), false, "AC4: D4(b) no renderiza article");

    // AC6-render: el payload XSS se muestra como texto escapado; no ejecuta.
    await buscarFiltrado(pag, T_XSS);
    await pag.eval(`document.querySelector('button[title="Seleccionar para proyectar"]').click()`);
    await hastaTexto(pag, "AC6: payload visible como texto", "<script>window.__xss=1</script>");
    assert.strictEqual(await pag.eval("typeof window.__xss"), "undefined", "AC6: el payload no debe ejecutarse");
    assert.strictEqual(await v.eval("typeof window.__xss"), "undefined", "AC6: el proyector tampoco ejecuta el payload");

    console.log("PASS test-preview-render-e2e: AC1, AC2, AC3, AC4-borde, AC6-render y AC7 verificados en navegador real");
  } finally {
    await matarChrome(chrome, PERFIL);
  }
}

main().catch((e) => {
  console.error(`FAIL test-preview-render-e2e: ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 1;
});