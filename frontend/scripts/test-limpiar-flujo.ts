// FEAT-010: helpers de flujo del E2E «Limpiar panel»: ciclo de vida de Chrome
// headless, alta vía API, búsqueda con reintento y apertura del proyector.
import assert from "node:assert";
import { spawn } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import { rmSync } from "node:fs";
import { CDP, sleep, until } from "./e2e-cdp.ts";

export type Target = { type: string; url: string; webSocketDebuggerUrl?: string };

/** Lanza Chrome headless con puerto de depuración único (grupo detached). */
export function lanzarChrome(port: number, perfil: string): ChildProcess {
  return spawn(
    "/usr/bin/google-chrome",
    [
      "--headless=new", "--no-sandbox", "--disable-gpu",
      `--remote-debugging-port=${port}`, `--user-data-dir=${perfil}`,
      "--window-size=1280,900", "about:blank",
    ],
    { stdio: "ignore", detached: true },
  );
}

/** Mata el grupo de Chrome y borra el perfil; tolera ENOTEMPTY sin fallar. */
export async function matarChrome(proceso: ChildProcess, perfil: string): Promise<void> {
  try {
    process.kill(-proceso.pid!, "SIGTERM");
  } catch {
    try { proceso.kill("SIGTERM"); } catch { /* ya murió */ }
  }
  await sleep(500);
  try {
    rmSync(perfil, { recursive: true, force: true });
  } catch (e) {
    console.warn("WARN: no se pudo borrar el perfil de Chrome:", String(e));
  }
}

/** Espera a que el puerto de depuración de Chrome responda. */
export async function esperarDepuracion(base: string): Promise<void> {
  await until("puerto de depuración", async () => {
    try { return (await fetch(`${base}/json/version`)).ok; } catch { return false; }
  });
}

export async function listarTargets(base: string): Promise<Target[]> {
  return (await (await fetch(`${base}/json/list`)).json()) as Target[];
}

/** Alta de canción vía API POST desde el contexto de página (no hay formulario). */
export async function altaCancion(cdp: CDP, api: string, titulo: string): Promise<number> {
  const body = JSON.stringify({ titulo, cantante: null, genero: "otros", anio: null,
    letra: "parrafo uno de e2e\nparrafo dos de e2e" });
  return (await cdp.eval(
    `fetch(${JSON.stringify(`${api}/canciones`)}, { method: "POST",
      headers: { "Content-Type": "application/json" }, body: ${JSON.stringify(body)} })
      .then((r) => r.status)`, true)) as number;
}

/** Aplica el setter nativo + evento input en la búsqueda; reintenta hasta que el
 *  filtrado sea efectivo en el DOM (causa raíz del falso rojo por hidratación
 *  de React: antes de hidratar, el evento se pierde y React restaura q=""). */
export async function buscarFiltrado(cdp: CDP, titulo: string): Promise<void> {
  await until("búsqueda filtrada (React hidratado)", async () => {
    await cdp.eval(`(() => {
      const input = document.querySelector('input[type="search"]');
      if (!input) return false;
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
      setter.call(input, ${JSON.stringify(titulo)});
      input.dispatchEvent(new Event("input", { bubbles: true }));
      return true;
    })()`);
    try {
      return (await cdp.eval(
        `(() => {
           const bots = [...document.querySelectorAll('button[title="Seleccionar para proyectar"]')];
           return bots.length > 0 && bots.every((b) => (b.textContent ?? "").includes(${JSON.stringify(titulo)}));
         })()`,
      )) === true;
    } catch {
      return false;
    }
  }, 30000);
}

/** Abre el proyector en pestaña nueva (determinista vía /json/new; fallback
 *  window.open) y devuelve su conexión CDP con diagnostico de excepciones. */
export async function abrirYConectarProyector(cdp: CDP, base: string, front: string): Promise<CDP> {
  const targets = () => listarTargets(base);
  let proy = (await targets()).find((t) => t.type === "page" && t.url.includes("/proyector"));
  if (!proy) {
    try {
      const r = await fetch(`${base}/json/new?${encodeURIComponent(`${front}/proyector`)}`, { method: "PUT" });
      if (r.ok) {
        const nuevo = (await r.json()) as { webSocketDebuggerUrl?: string };
        if (nuevo.webSocketDebuggerUrl) proy = { type: "page", url: `${front}/proyector`, webSocketDebuggerUrl: nuevo.webSocketDebuggerUrl };
      }
    } catch { /* fallback abajo */ }
  }
  if (!proy) {
    await cdp.eval(`window.open(${JSON.stringify(`${front}/proyector`)}, "proyectorBiblico", "popup=yes,width=1280,height=720")`);
    await until("pestaña proyector", async () => (await targets()).some((t) => t.type === "page" && t.url.includes("/proyector")));
    proy = (await targets()).find((t) => t.type === "page" && t.url.includes("/proyector"));
  }
  assert.ok(proy?.webSocketDebuggerUrl, "no se pudo abrir el proyector");
  const ventana = await CDP.connect(proy.webSocketDebuggerUrl);
  await ventana.send("Runtime.enable");
  ventana.on("Runtime.exceptionThrown", (p) =>
    console.error("DIAG excepcion proyector:", JSON.stringify(p).slice(0, 400)),
  );
  return ventana;
}
