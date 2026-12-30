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
import { spawn } from "node:child_process";
import { rmSync } from "node:fs";

// Puerto y perfil ÚNICOS por corrida: un Chrome residual de una corrida previa
// no debe secuestrar la depuración de la siguiente (causa raíz del falso rojo).
const PORT = 9333 + Math.floor(Math.random() * 600);
const FRONT = "http://localhost:3000";
const API = "http://localhost:8080";
const BASE = `http://127.0.0.1:${PORT}`;
const PERFIL = `/tmp/opencode/chrome-feat010-e2e-${Date.now()}-${process.pid}`;
const KEYS = ["biblia:cancion-actual", "biblia:modo-proyector", "biblia:canciones"];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Sondea `fn` hasta que devuelva true o expire (timeout generous: dev server). */
async function until(label: string, fn: () => Promise<boolean>, timeoutMs = 60000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    if (await fn()) return;
    await sleep(250);
  }
  throw new Error(`TIMEOUT esperando: ${label}`);
}

/** Cliente CDP mínimo sobre el WebSocket nativo de node (sin dependencias). */
class CDP {
  private ws!: WebSocket;
  private nextId = 0;
  private pending = new Map<number, { ok: (v: unknown) => void; err: (e: Error) => void }>();
  private handlers = new Map<string, Array<(p: Record<string, unknown>) => void>>();

  static async connect(wsUrl: string): Promise<CDP> {
    const c = new CDP();
    c.ws = await new Promise<WebSocket>((resolve, reject) => {
      const ws = new WebSocket(wsUrl);
      ws.addEventListener("open", () => resolve(ws));
      ws.addEventListener("error", () => reject(new Error("CDP: fallo de conexión WebSocket")));
    });
    c.ws.addEventListener("message", (e: MessageEvent) => {
      const msg = JSON.parse(String(e.data)) as {
        id?: number;
        method?: string;
        params?: Record<string, unknown>;
        error?: { message: string };
      };
      if (msg.id !== undefined) {
        const p = c.pending.get(msg.id);
        c.pending.delete(msg.id);
        if (p) msg.error ? p.err(new Error(msg.error.message)) : p.ok(msg);
      } else if (msg.method) {
        for (const fn of c.handlers.get(msg.method) ?? []) fn(msg.params ?? {});
      }
    });
    return c;
  }

  send(method: string, params: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
    return new Promise((ok, err) => {
      const id = ++this.nextId;
      this.pending.set(id, { ok: (m) => ok((m as { result?: Record<string, unknown> }).result ?? {}), err });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  on(method: string, fn: (p: Record<string, unknown>) => void) {
    const a = this.handlers.get(method) ?? [];
    a.push(fn);
    this.handlers.set(method, a);
  }

  /** Evalúa JS en la página; lanza si hay excepción de página. */
  async eval(expression: string, awaitPromise = false): Promise<unknown> {
    const r = await this.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise });
    if (r.exceptionDetails) throw new Error(`excepción en página: ${JSON.stringify(r.exceptionDetails)}`);
    return (r.result as { value?: unknown } | undefined)?.value;
  }
}

async function main() {
  rmSync(PERFIL, { recursive: true, force: true });
  const chrome = spawn(
    "/usr/bin/google-chrome",
    [
      "--headless=new", "--no-sandbox", "--disable-gpu",
      `--remote-debugging-port=${PORT}`, `--user-data-dir=${PERFIL}`,
      "--window-size=1280,900", "about:blank",
    ],
    { stdio: "ignore", detached: true },
  );
  try {
    await until("puerto de depuración", async () => {
      try { return (await fetch(`${BASE}/json/version`)).ok; } catch { return false; }
    });
    const targets = async () =>
      (await (await fetch(`${BASE}/json/list`)).json()) as Array<{ type: string; url: string; webSocketDebuggerUrl?: string }>;

    // Pestaña principal: /canciones (con auto-aprobación de window.confirm).
    const list = await targets();
    const inicial = list.find((t) => t.type === "page");
    assert.ok(inicial?.webSocketDebuggerUrl, "no hay pestaña inicial");
    const main = await CDP.connect(inicial.webSocketDebuggerUrl);
    await main.send("Page.enable");
    await main.send("Runtime.enable");
    main.on("Page.javascriptDialogOpening", () => {
      void main.send("Page.handleJavaScriptDialog", { accept: true });
    });

    await main.send("Page.navigate", { url: `${FRONT}/canciones` });
    await until("página /canciones", async () => {
      try { return (await main.eval(`!!document.querySelector('input[type="search"]')`)) === true; } catch { return false; }
    });
    assert.strictEqual(await main.eval(`!!document.querySelector('nav[aria-label="Secciones"]')`), true,
      "AC11: /canciones debe tener navbar");

    // Alta de canción vía API (no hay formulario en la UI; decisión registrada).
    const titulo = `E2E-LIMPIAR-${Date.now()}`;
    const body = JSON.stringify({ titulo, cantante: null, genero: "otros", anio: null,
      letra: "parrafo uno de e2e\nparrafo dos de e2e" });
    const status = await main.eval(
      `fetch(${JSON.stringify(`${API}/canciones`)}, { method: "POST",
        headers: { "Content-Type": "application/json" }, body: ${JSON.stringify(body)} })
        .then((r) => r.status)`, true);
    assert.strictEqual(status, 201, "POST /canciones debe responder 201");

    // Recargar para que el catálogo incluya la canción; buscarla y seleccionarla.
    await main.send("Page.reload");
    await until("catálogo recargado", async () => {
      try { return (await main.eval(`!!document.querySelector('input[type="search"]')`)) === true; } catch { return false; }
    });
    // La búsqueda se aplica con el setter nativo + evento input. Antes de que
    // React hidrate, el evento se pierde y React restaura q="" (catálogo
    // completo → primera fila = otra canción). Se reintenta hasta que el
    // filtrado sea efectivo en el DOM: todas las filas visibles contienen el
    // título único de esta corrida (causa raíz del falso rojo anterior).
    await until("búsqueda filtrada (React hidratado)", async () => {
      await main.eval(`(() => {
        const input = document.querySelector('input[type="search"]');
        if (!input) return false;
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
        setter.call(input, ${JSON.stringify(titulo)});
        input.dispatchEvent(new Event("input", { bubbles: true }));
        return true;
      })()`);
      try {
        return (await main.eval(
          `(() => {
             const bots = [...document.querySelectorAll('button[title="Seleccionar para proyectar"]')];
             return bots.length > 0 && bots.every((b) => (b.textContent ?? "").includes(${JSON.stringify(titulo)}));
           })()`,
        )) === true;
      } catch {
        return false;
      }
    }, 30000);
    await main.eval(`document.querySelector('button[title="Seleccionar para proyectar"]').click()`);
    // Guard de selección correcta: la línea «Actual:» debe contener el título
    // de ESTA canción; si la carrera de hidratación ganara, esto fallaría con
    // TIMEOUT en vez de continuar con la canción equivocada.
    await until("línea «Actual:» de la canción correcta", async () => {
      try {
        const lineas = String(await main.eval("document.body.innerText")).split("\n");
        const linea = lineas.find((l) => l.includes("Actual:"));
        return !!linea && linea.includes(titulo);
      } catch {
        return false;
      }
    });

    // Abrir el proyector en una pestaña nueva (determinista vía /json/new).
    let proy = list.find((t) => t.type === "page" && t.url.includes("/proyector"));
    if (!proy) {
      try {
        const r = await fetch(`${BASE}/json/new?${encodeURIComponent(`${FRONT}/proyector`)}`, { method: "PUT" });
        if (r.ok) {
          const nuevo = (await r.json()) as { webSocketDebuggerUrl?: string };
          if (nuevo.webSocketDebuggerUrl) proy = { type: "page", url: `${FRONT}/proyector`, webSocketDebuggerUrl: nuevo.webSocketDebuggerUrl };
        }
      } catch { /* fallback abajo */ }
    }
    if (!proy) {
      await main.eval(`window.open(${JSON.stringify(`${FRONT}/proyector`)}, "proyectorBiblico", "popup=yes,width=1280,height=720")`);
      await until("pestaña proyector", async () => (await targets()).some((t) => t.type === "page" && t.url.includes("/proyector")));
      proy = (await targets()).find((t) => t.type === "page" && t.url.includes("/proyector"));
    }
    assert.ok(proy?.webSocketDebuggerUrl, "no se pudo abrir el proyector");
    const ventana = await CDP.connect(proy.webSocketDebuggerUrl);
    await ventana.send("Runtime.enable");
    ventana.on("Runtime.exceptionThrown", (p) =>
      console.error("DIAG excepcion proyector:", JSON.stringify(p).slice(0, 400)),
    );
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
      try { return (await main.eval(`[...document.querySelectorAll('button')].some((b) => b.textContent?.includes("Limpiar panel"))`)) === true; } catch { return false; }
    });
    await main.eval(`[...document.querySelectorAll('button')].find((b) => b.textContent?.includes("Limpiar panel"))?.click()`);

    // 1) Panel vacío.
    await until("panel vacío", async () => {
      try { return String(await main.eval(`document.querySelector('aside[aria-label="Canciones a proyectar"]')?.innerText ?? ''`)).includes("Aún no hay canciones"); } catch { return false; }
    });
    // 2) Línea «Actual:» desaparecida.
    assert.strictEqual(String(await main.eval("document.body.innerText")).includes("Actual:"), false,
      "la línea «Actual:» debe desaparecer al limpiar");
    // 3) Keys de localStorage borradas (deepStrictEqual: dos arrays distintos
    //    nunca son Object.is-iguales; strictEqual aquí fallaría siempre).
    assert.deepStrictEqual(
      await main.eval(`[${KEYS.map((k) => `localStorage.getItem(${JSON.stringify(k)})`).join(",")}]`),
      KEYS.map(() => null),
      "limpiar debe borrar las keys de la canción",
    );
    // 4) Proyector vuelve a «Esperando canción…».
    await until("proyector en «Esperando canción…»", async () => {
      try { return String(await ventana.eval("document.body.innerText ?? ''")).includes("Esperando canción"); } catch { return false; }
    });
    // 5) Biblia intacta (AC10): `/` carga con navbar.
    await main.send("Page.navigate", { url: `${FRONT}/` });
    await until("página /", async () => {
      try { return (await main.eval(`!!document.querySelector('nav[aria-label="Secciones"]')`)) === true; } catch { return false; }
    });
    console.log("PASS test-limpiar-e2e: panel, «Actual:», keys, proyector y navbar Biblia intacta");
  } finally {
    // Limpieza que NO enmascara el resultado real: matar el grupo de procesos
    // de Chrome (spawn detached), esperar a que cierre y tolerar ENOTEMPTY
    // (Chrome aún escribiendo el perfil) sin convertirlo en fallo de prueba.
    try {
      process.kill(-chrome.pid!, "SIGTERM");
    } catch {
      try { chrome.kill("SIGTERM"); } catch { /* ya murió */ }
    }
    await sleep(500);
    try {
      rmSync(PERFIL, { recursive: true, force: true });
    } catch (e) {
      console.warn("WARN: no se pudo borrar el perfil de Chrome:", String(e));
    }
  }
}

main().catch((e) => {
  console.error(`FAIL test-limpiar-e2e: ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 1;
});