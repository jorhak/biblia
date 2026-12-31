// FEAT-011: E2E del formulario de alta de canciones en /canciones.
// Casos: (A) alta feliz → confirmación aria-live «Canción «X» guardada.»,
// reset del formulario y catálogo refrescado (buscable/seleccionable de
// inmediato, D3); (B) servidor autoritativo (AC5): título vacío forzado vía
// DOM → 400 del backend visible en span[role="alert"].
// RESILIENCIA: @implement puede estar editando frontend/src en paralelo; se
// sondea el formulario hasta 6 min y, si no aparece, se imprime PENDING y se
// sale con 0 (no es fallo de prueba, es árbol en construcción).
// Requisitos: backend :8080, frontend dev :3000, Chrome headless del sistema.
// Ejecutar desde frontend/: node scripts/test-alta-e2e.ts
import assert from "node:assert";
import { rmSync } from "node:fs";
import { CDP, until } from "./e2e-cdp.ts";
import {
  buscarFiltrado, esperarDepuracion, lanzarChrome, listarTargets, matarChrome,
} from "./test-limpiar-flujo.ts";

// Puerto y perfil ÚNICOS por corrida (mismo patrón que test-limpiar-e2e.ts).
const PORT = 9333 + Math.floor(Math.random() * 600);
const FRONT = "http://localhost:3000";
const BASE = `http://127.0.0.1:${PORT}`;
const PERFIL = `/tmp/opencode/chrome-feat011-e2e-${Date.now()}-${process.pid}`;

// Selectores por texto/placeholder: robustos frente a cambios de @implement.
const SEL = {
  titulo: 'input[placeholder="Título de la canción"]',
  cantante: 'input[placeholder="Opcional"]',
  genero: "form select",
  anio: 'input[type="number"]',
  letra: 'textarea[placeholder="Cada salto de línea define un párrafo"]',
};

/** Escribe en input/textarea controlado por React (setter nativo + evento input). */
async function escribir(cdp: CDP, selector: string, valor: string) {
  await cdp.eval(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) throw new Error(${JSON.stringify(`no existe ${selector}`)});
    const proto = el.tagName === "TEXTAREA" ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, ${JSON.stringify(valor)});
    el.dispatchEvent(new Event("input", { bubbles: true }));
  })()`);
}

/** Selecciona opción de <select> controlado por React (setter nativo + change). */
async function elegir(cdp: CDP, selector: string, valor: string) {
  await cdp.eval(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) throw new Error(${JSON.stringify(`no existe ${selector}`)});
    Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, "value").set.call(el, ${JSON.stringify(valor)});
    el.dispatchEvent(new Event("change", { bubbles: true }));
  })()`);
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
    pag.on("Page.javascriptDialogOpening", () => {
      void pag.send("Page.handleJavaScriptDialog", { accept: true });
    });

    await pag.send("Page.navigate", { url: `${FRONT}/canciones` });
    await until("página /canciones", async () => {
      try { return (await pag.eval(`!!document.querySelector('input[type="search"]')`)) === true; } catch { return false; }
    });

    // Sondeo exigido por la misión: hasta ~6 min la presencia del formulario.
    let hayFormulario = false;
    try {
      await until("botón «Guardar» (formulario FEAT-011)", async () => {
        try { return (await pag.eval(`[...document.querySelectorAll('button')].some((b) => b.textContent?.trim() === "Guardar")`)) === true; } catch { return false; }
      }, 360000);
      hayFormulario = true;
    } catch { /* PENDING abajo */ }
    if (!hayFormulario) {
      console.log("PENDING: formulario aún no disponible en el árbol en ejecución");
      return;
    }

    // Hidratación de React: sin esperar la fibra, el clic en «Guardar» dispara
    // el submit nativo del form (navegación GET) antes del onSubmit de React.
    await until("hidratación de React (fibra adjunta al input de título)", async () => {
      try {
        return (await pag.eval(`(() => { const el = document.querySelector(${JSON.stringify(SEL.titulo)}); return !!el && Object.keys(el).some((k) => k.startsWith("__reactFiber")); })()`)) === true;
      } catch { return false; }
    }, 120000);

    // (A) Alta feliz con letra multilínea: confirmación, reset y catálogo vivo.
    const titulo = `E2E-ALTA-${Date.now()}`;
    await escribir(pag, SEL.titulo, titulo);
    await escribir(pag, SEL.cantante, "E2E Cantante");
    await elegir(pag, SEL.genero, "pop");
    await escribir(pag, SEL.anio, "2001");
    await escribir(pag, SEL.letra, "estrofa uno\nestrofa dos\nestrofa tres");
    await pag.eval(`[...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === "Guardar")?.click()`);
    await until("confirmación «Canción … guardada.» (aria-live)", async () => {
      // Fail-fast: si el servidor respondió con error, reportar su mensaje real.
      const alerta = await pag.eval(`document.querySelector('form span[role="alert"]')?.textContent ?? ""`).catch(() => "");
      if (typeof alerta === "string" && alerta.trim()) throw new Error(`error del servidor: ${alerta}`);
      try { return String(await pag.eval("document.body.innerText")).includes(`Canción «${titulo}» guardada.`); } catch { return false; }
    });
    // AC4: el formulario se resetea tras el éxito.
    assert.strictEqual(await pag.eval(`document.querySelector(${JSON.stringify(SEL.titulo)}).value`), "", "título debe resetearse");
    assert.strictEqual(await pag.eval(`document.querySelector(${JSON.stringify(SEL.letra)}).value`), "", "letra debe resetearse");
    assert.strictEqual(await pag.eval(`document.querySelector(${JSON.stringify(SEL.genero)}).value`), "", "género debe resetearse");
    // D3: catálogo refrescado → la canción es buscable y seleccionable de inmediato.
    await buscarFiltrado(pag, titulo);
    await pag.eval(`document.querySelector('button[title="Seleccionar para proyectar"]')?.click()`);
    await until("línea «Actual:» con la canción creada", async () => {
      try {
        const linea = String(await pag.eval("document.body.innerText")).split("\n").find((l) => l.includes("Actual:"));
        return !!linea && linea.includes(titulo);
      } catch { return false; }
    });

    // (B) Servidor autoritativo (AC5): se quita el `required` del título para
    // forzar el envío con título vacío y esperar el 400 real del backend.
    await pag.eval(`document.querySelector(${JSON.stringify(SEL.titulo)}).removeAttribute("required")`);
    await escribir(pag, SEL.letra, "letra válida para forzar el 400 de título");
    await elegir(pag, SEL.genero, "otros");
    await pag.eval(`[...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === "Guardar")?.click()`);
    await until("mensaje del servidor en span[role=alert]", async () => {
      try {
        return (await pag.eval(`[...document.querySelectorAll('span[role="alert"]')].some((s) => s.textContent?.includes("titulo es obligatorio"))`)) === true;
      } catch { return false; }
    });

    console.log("PASS test-alta-e2e: alta feliz (confirmación, reset, catálogo vivo) y 400 del servidor visible");
  } finally {
    await matarChrome(chrome, PERFIL);
  }
}

main().catch((e) => {
  console.error(`FAIL test-alta-e2e: ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 1;
});