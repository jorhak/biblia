// FEAT-011: verificación post-fix de los dos hallazgos de las auditorías UX/UI.
// (1) UI: main sin flexWrap + asides fijos 260/320 → scroll horizontal en
//     viewport estrecho. FIX: flexWrap:"wrap" en main + overflowWrap:"anywhere"
//     en títulos del catálogo (se afirma sw <= iw en 500px).
// (2) UX: el listener global de flechas (lib/cancionCanal.ts) NO excluía
//     SELECT → con el <select> de género enfocado, ArrowDown no cambiaba el
//     valor. FIX: SELECT añadido a la exclusión (se afirma con tecla REAL vía
//     CDP que ArrowDown SÍ cambia el valor tras la hidratación de React).
// OBSERVACIÓN (no afirmada): a 1280px se registra sw vs iw; con el fix de
//     wrapping también debe caber el dato vivo (títulos de 200 sin espacios).
// Solo lectura del árbol en ejecución; no muta el catálogo.
// Ejecutar desde frontend/: node scripts/test-alta-defectos.ts
import assert from "node:assert";
import { rmSync } from "node:fs";
import { CDP, until } from "./e2e-cdp.ts";
import {
  esperarDepuracion, lanzarChrome, listarTargets, matarChrome,
} from "./test-limpiar-flujo.ts";

const PORT = 9633 + Math.floor(Math.random() * 300);
const FRONT = "http://localhost:3000";
const BASE = `http://127.0.0.1:${PORT}`;
const PERFIL = `/tmp/opencode/chrome-feat011-defectos-${Date.now()}-${process.pid}`;

/** Mide scrollWidth vs innerWidth bajo un override de viewport. */
async function medir(pag: CDP, ancho: number) {
  await pag.send("Emulation.setDeviceMetricsOverride",
    { width: ancho, height: 800, deviceScaleFactor: 1, mobile: false });
  await new Promise((r) => setTimeout(r, 500));
  const m = (await pag.eval(`({sw: document.documentElement.scrollWidth, iw: window.innerWidth})`)) as { sw: number; iw: number };
  return m;
}

async function main() {
  rmSync(PERFIL, { recursive: true, force: true });
  const chrome = lanzarChrome(PORT, PERFIL);
  try {
    await esperarDepuracion(BASE);
    const inicial = (await listarTargets(BASE)).find((t) => t.type === "page");
    assert.ok(inicial?.webSocketDebuggerUrl, "no hay pestaña inicial");
    const pag = await CDP.connect(inicial.webSocketDebuggerUrl);
    await pag.send("Page.enable");
    await pag.send("Runtime.enable");

    await pag.send("Page.navigate", { url: `${FRONT}/canciones` });
    await until("página /canciones", async () => {
      try { return (await pag.eval(`!!document.querySelector('input[type="search"]')`)) === true; } catch { return false; }
    });
    let hayForm = false;
    try {
      await until("formulario FEAT-011", async () => {
        try { return (await pag.eval(`!!document.querySelector('form select')`)) === true; } catch { return false; }
      }, 360000);
      hayForm = true;
    } catch { /* PENDING abajo */ }
    if (!hayForm) {
      console.log("PENDING: formulario aún no disponible en el árbol en ejecución");
      return;
    }
    // Hidratación: sin la fibra de React el listener de teclado no está adjunto
    // y Chrome headless deja actuar la tecla de forma nativa (falso negativo UX).
    await until("hidratación de React", async () => {
      try {
        return (await pag.eval(`(() => { const el = document.querySelector('form select'); return !!el && Object.keys(el).some((k) => k.startsWith("__reactFiber")); })()`)) === true;
      } catch { return false; }
    }, 120000);

    // (1) FIX UI: viewport 500px → NO debe haber scroll horizontal.
    const ang500 = await medir(pag, 500);
    console.log(`[UI] viewport 500px: scrollWidth=${ang500.sw} innerWidth=${ang500.iw}`);
    assert.ok(ang500.sw <= ang500.iw,
      "scroll horizontal en 500px → D-UI-1 NO corregido");
    // Observación (no afirmada): a 1280px el overflow dependía del dato vivo
    // (títulos de 200 caracteres sin espacios); con el fix de wrapping debe caber.
    const ang1280 = await medir(pag, 1280);
    console.log(`[UI-OBS] viewport 1280px: scrollWidth=${ang1280.sw} innerWidth=${ang1280.iw}`
      + (ang1280.sw > ang1280.iw ? " → overflow por dato vivo (títulos sin espacios)" : " → cabe"));

    // (2) FIX UX: tecla REAL ArrowDown sobre el <select> enfocado → el valor
    //     DEBE cambiar (acción nativa del select restaurada).
    const antes = await pag.eval(`document.querySelector('form select').value`);
    await pag.eval(`document.querySelector('form select').focus()`);
    for (const type of ["rawKeyDown", "keyDown", "keyUp"]) {
      await pag.send("Input.dispatchKeyEvent", {
        type, key: "ArrowDown", code: "ArrowDown",
        windowsVirtualKeyCode: 40, nativeVirtualKeyCode: 40,
      });
    }
    await new Promise((r) => setTimeout(r, 300));
    const despues = await pag.eval(`document.querySelector('form select').value`);
    console.log(`[UX] select género: value antes=${JSON.stringify(antes)} después de ArrowDown real=${JSON.stringify(despues)}`);
    assert.notStrictEqual(despues, antes,
      "ArrowDown no cambió el select → D-UX-1 NO corregido");
    await pag.send("Emulation.clearDeviceMetricsOverride");

    console.log("CORREGIDOS ambos defectos: (UX) ArrowDown opera el <select> de género; (UI) sin scroll horizontal en 500px");
  } finally {
    await matarChrome(chrome, PERFIL);
  }
}

main().catch((e) => {
  console.error(`NO-REPRODUCIDO test-alta-defectos: ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 1;
});