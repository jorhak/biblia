// FEAT-010: utilidades E2E compartidas — sleep, sondeo `until` y cliente CDP
// mínimo sobre el WebSocket nativo de node (sin dependencias externas).
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Sondea `fn` hasta que devuelva true o expire (timeout generoso: dev server). */
export async function until(label: string, fn: () => Promise<boolean>, timeoutMs = 60000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    if (await fn()) return;
    await sleep(250);
  }
  throw new Error(`TIMEOUT esperando: ${label}`);
}

/** Cliente CDP mínimo sobre el WebSocket nativo de node (sin dependencias). */
export class CDP {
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
