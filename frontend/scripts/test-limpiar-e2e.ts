// FEAT-010: E2E de regresión del bug «Limpiar panel» en /canciones.
// Contrato: al pulsar «🗑 Limpiar panel» debe desaparecer TODO lo de la canción:
//   1) el panel «a proyectar» queda vacío; 2) la línea «Actual:» desaparece;
//   3) se borran las keys biblia:cancion-actual, biblia:modo-proyector y
//      biblia:canciones; 4) la ventana proyector abierta (si la hay) vuelve a
//      «Esperando canción…» vía {tipo:"limpiar_cancion"}; 5) la Biblia queda
//      intacta (AC10): `/` y `/canciones` conservan la navbar y `/proyector`
//      no la tiene (AC11).
// TEST-FIRST: contra el código sin el fix la ejecución debe fallar (rojo).
// Requisitos: backend :8080, frontend dev :3000, Chrome headless del sistema.
// Ejecutar desde frontend/ con node v26: node scripts/test-limpiar-e2e.ts
import assert from "node:assert";
import { rmSync } from "node:fs";
import { CDP, until } from "./e2e-cdp.ts";
import {
  abrirYConectarProyector, altaCancion, buscarFiltrado, esperarDepuracion,
  lanzarChrome, listarTargets, matarChrome,
} from "./test-limpiar-flujo.ts";

// Puerto y perfil ÚNICOS por corrida: un Chrome residual de una corrida previa
// no debe secuestrar la depuración de la siguiente (causa raíz del falso rojo).
const PORT = 9333 + Math.floor(Math.random() * 600);
const FRONT = "http://localhost:3000";
const API = "http://localhost:8080";
const BASE = `http://127.0.0.1:${PORT}`;
const PERFIL = `/tmp/opencode/chrome-feat010-e2e-${Date.now()}-${process.pid}`;
const KEYS = ["biblia:cancion-actual", "biblia:modo-proyector", "biblia:canciones"];

async function main() {
  rmSync(PERFIL, { recursive: true, force: true });
  const chrome = lanzarChrome(PORT, PERFIL);
  try {
    await esperarDepuracion(BASE);
    const targets = () => listarTargets(BASE);

    // Pestaña principal: /canciones (con auto-aprobación de window.confirm).
    const inicial = (await targets()).find((t) => t.type === "page");
    assert.ok(inicial?.webSocketDebuggerUrl, "no hay pestaña inicial");
    const pag = await CDP.connect(inicial.webSocketDebuggerUrl);
    await pag.send("Page.enable");
    await pag.send("Runtime.enable");
    pag.on("Page.javascriptDialogOpening", () => {
      void pag.send("Page.handleJavaScriptDialog", { accept: true });
    });

    await pag.send("Page.navigate", { url: `${FRONT}/canciones` });
    await until("página /canciones", async () => {
      try { return (await pag.eval(`!!document.querySelector('input[type="search"]')`)) === true; } catch { return false; }
    });
    assert.strictEqual(await pag.eval(`!!document.querySelector('nav[aria-label="Secciones"]')`), true,
      "AC11: /canciones debe tener navbar");

    // Alta de canción vía API (no hay formulario en la UI; decisión registrada).
    const titulo = `E2E-LIMPIAR-${Date.now()}`;
    assert.strictEqual(await altaCancion(pag, API, titulo), 201, "POST /canciones debe responder 201");

    // Recargar para que el catálogo incluya la canción; buscar con reintento.
    await pag.send("Page.reload");
    await until("catálogo recargado", async () => {
      try { return (await pag.eval(`!!document.querySelector('input[type="search"]')`)) === true; } catch { return false; }
    });
    await buscarFiltrado(pag, titulo);
    await pag.eval(`document.querySelector('button[title="Seleccionar para proyectar"]').click()`);
    // Guard de selección correcta: la línea «Actual:» debe contener el título
    // de ESTA canción; si no, falla con TIMEOUT en vez de continuar con otra.
    await until("línea «Actual:» de la canción correcta", async () => {
      try {
        const linea = String(await pag.eval("document.body.innerText")).split("\n").find((l) => l.includes("Actual:"));
        return !!linea && linea.includes(titulo);
      } catch { return false; }
    });

    const ventana = await abrirYConectarProyector(pag, BASE, FRONT);
    try {
      await until("letra proyectada", async () => {
        try { return String(await ventana.eval("document.body?.innerText ?? ''")).includes("parrafo uno de e2e"); } catch { return false; }
      });
    } catch (e) {
      const diag = await ventana
        .eval(`location.href + " | body=" + String(document.body?.innerText ?? "(sin body)").slice(0, 300)`)
        .catch(() => "(eval falló)");
      console.error("DIAG estado proyector:", diag);
      throw e;
    }

    // El gesto del bug: «🗑 Limpiar panel» (confirm auto-aprobado arriba).
    await until("botón «Limpiar panel»", async () => {
      try { return (await pag.eval(`[...document.querySelectorAll('button')].some((b) => b.textContent?.includes("Limpiar panel"))`)) === true; } catch { return false; }
    });
    await pag.eval(`[...document.querySelectorAll('button')].find((b) => b.textContent?.includes("Limpiar panel"))?.click()`);

    // 1) Panel vacío.
    await until("panel vacío", async () => {
      try { return String(await pag.eval(`document.querySelector('aside[aria-label="Canciones a proyectar"]')?.innerText ?? ''`)).includes("Aún no hay canciones"); } catch { return false; }
    });
    // 2) Línea «Actual:» desaparecida.
    assert.strictEqual(String(await pag.eval("document.body.innerText")).includes("Actual:"), false,
      "la línea «Actual:» debe desaparecer al limpiar");
    // 3) Keys de localStorage borradas (deepStrictEqual: dos arrays distintos
    //    nunca son Object.is-iguales; strictEqual aquí fallaría siempre).
    assert.deepStrictEqual(
      await pag.eval(`[${KEYS.map((k) => `localStorage.getItem(${JSON.stringify(k)})`).join(",")}]`),
      KEYS.map(() => null),
      "limpiar debe borrar las keys de la canción",
    );
    // 4) Proyector vuelve a «Esperando canción…».
    await until("proyector en «Esperando canción…»", async () => {
      try { return String(await ventana.eval("document.body.innerText ?? ''")).includes("Esperando canción"); } catch { return false; }
    });
    // 5) Biblia intacta (AC10): `/` carga con navbar.
    await pag.send("Page.navigate", { url: `${FRONT}/` });
    await until("página /", async () => {
      try { return (await pag.eval(`!!document.querySelector('nav[aria-label="Secciones"]')`)) === true; } catch { return false; }
    });
    console.log("PASS test-limpiar-e2e: panel, «Actual:», keys, proyector y navbar Biblia intacta");
  } finally {
    // Limpieza que NO enmascara el resultado real: matar el grupo de Chrome
    // (spawn detached), esperar el cierre y tolerar ENOTEMPTY (Chrome aún
    // escribiendo el perfil) sin convertirlo en fallo de prueba.
    await matarChrome(chrome, PERFIL);
  }
}

main().catch((e) => {
  console.error(`FAIL test-limpiar-e2e: ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 1;
});
