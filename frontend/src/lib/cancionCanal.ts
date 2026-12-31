// FEAT-010: canal BroadcastChannel + teclado para canciones (FEAT-010).
// Módulo PLANO (sin React) extraído de useCanciones.ts para respetar el
// estándar de PR ≤150 líneas por archivo. Mismo comportamiento observable:
// canal perezoso (se recrea tras cerrarse) y doble vía con el evento `storage`.
import { type Cancion } from "./api";
import { persistirEmision, resolverCancion } from "./cancionEstado";
import { CANAL_PROYECTOR, type MensajeProyector } from "./useVersiculo";

let canalEmision: BroadcastChannel | null = null;

/** Devuelve el canal de emisión perezoso, o null si el entorno no lo soporta
 *  (SSR). Tras cerrarSe() el próximo uso lo reconstruye. */
function obtenerCanal(): BroadcastChannel | null {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return null;
  if (!canalEmision) canalEmision = new BroadcastChannel(CANAL_PROYECTOR);
  return canalEmision;
}

/** Resuelve la canción, persiste CANCION_ACTUAL_KEY + MODO y publica
 *  {tipo:"cancion"} hacia /proyector (spec D6/D8). */
export function emitirCancion(c: Cancion, idx: number): void {
  if (typeof window === "undefined") return;
  const resuelta = resolverCancion(c, idx);
  persistirEmision(resuelta);
  const mensaje: MensajeProyector = { tipo: "cancion", cancion: resuelta };
  obtenerCanal()?.postMessage(mensaje);
}

/** Publica {tipo:"limpiar_cancion"} hacia el proyector vivo (respaldo de la
 *  limpieza vía evento `storage`; ambas vías son idempotentes). */
export function emitirLimpiarCancion(): void {
  const mensaje: MensajeProyector = { tipo: "limpiar_cancion" };
  obtenerCanal()?.postMessage(mensaje);
}

/** Cierra el canal de emisión al desmontar (evita fugas); el próximo uso lo
 *  reconstruye de forma perezosa. */
export function cerrarCanalCancion(): void {
  canalEmision?.close();
  canalEmision = null;
}

/** Suscribe la navegación ↑/↓ anunciada por /proyector
 *  ({tipo:"navegar_cancion"}); devuelve la función de baja (close). */
export function escucharNavegacionCancion(cb: (delta: number) => void): () => void {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return () => {};
  const canal = new BroadcastChannel(CANAL_PROYECTOR);
  canal.onmessage = (e: MessageEvent) => {
    const d = e.data as MensajeProyector | null;
    if (d && d.tipo === "navegar_cancion" && (d.direccion === -1 || d.direccion === 1)) {
      cb(d.direccion);
    }
  };
  return () => canal.close();
}

/** Navegación global con flechas; los inputs/textarea/select conservan su
 *  comportamiento nativo mientras se editan (mismo criterio que useVersiculo).
 *  Devuelve la función de baja (removeEventListener). */
export function escucharTecladoCancion(onDelta: (delta: number) => void): () => void {
  const onKey = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT")) return;
    if (e.key === "ArrowUp") {
      e.preventDefault();
      onDelta(-1);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      onDelta(1);
    }
  };
  window.addEventListener("keydown", onKey);
  return () => window.removeEventListener("keydown", onKey);
}