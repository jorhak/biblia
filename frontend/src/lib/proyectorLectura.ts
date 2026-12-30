// FEAT-010: lectura defensiva del estado persistido del proyector (modo activo,
// versículo y canción actuales). Módulo PLANO (sin React) extraído de
// useProyector.ts para respetar el estándar de PR ≤150 líneas por archivo.
// Mismo comportamiento observable: ante cualquier fallo de lectura (SSR,
// JSON corrupto, clave ausente) se devuelve el valor por defecto.
import type { Versiculo } from "./api";
import { ACTUAL_KEY, CANCION_ACTUAL_KEY, MODO_PROYECTOR_KEY, type CancionProyector } from "./useVersiculo";

/** Modo activo del proyector; "biblia" si el marcador no existe o es inválido. */
export function modoInicial(): "biblia" | "canciones" {
  if (typeof window === "undefined") return "biblia";
  try {
    return window.localStorage.getItem(MODO_PROYECTOR_KEY) === "canciones"
      ? "canciones"
      : "biblia";
  } catch {
    return "biblia";
  }
}

/** Estado de la proyección: modo + contenido del modo activo. */
export type EstadoProyector = {
  modo: "biblia" | "canciones";
  versiculo: Versiculo | null;
  cancion: CancionProyector | null;
};

/** Estado inicial del hook: modo biblia y sin contenido proyectado. */
export function estadoInicial(): EstadoProyector {
  return { modo: "biblia", versiculo: null, cancion: null };
}

/** Lee el versículo actual persistido bajo ACTUAL_KEY (FEAT-008). */
export function leerVersiculo(): Versiculo | null {
  if (typeof window === "undefined") return null;
  try {
    return JSON.parse(window.localStorage.getItem(ACTUAL_KEY) ?? "") as Versiculo | null;
  } catch {
    return null;
  }
}

/** Lee la canción actual persistida bajo CANCION_ACTUAL_KEY (FEAT-010),
 *  validando la forma mínima (id e índices numéricos). */
export function leerCancion(): CancionProyector | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = JSON.parse(window.localStorage.getItem(CANCION_ACTUAL_KEY) ?? "") as
      | CancionProyector
      | null;
    if (!raw || typeof raw.id !== "number" || typeof raw.indice !== "number") return null;
    return raw;
  } catch {
    return null;
  }
}