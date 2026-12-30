"use client";

// FEAT-008/010: controlador del lienzo de proyección (/proyector) — espejo
// del patrón de useVersiculo.ts (MVC: este hook es el "controlador" cliente;
// la página solo presenta). Encapsula: contenido proyectado según el modo
// activo ("biblia" → versículo, "canciones" → párrafo de canción FEAT-010),
// toggle de cursor, lectura inicial desde localStorage, listener
// BroadcastChannel, listener del evento `storage`, deduplicación y handlers
// de teclado (Escape cierra con opener; ↑/↓ publican navegación en el canal:
// {tipo:"navegar"} en modo biblia, {tipo:"navegar_cancion"} en modo
// canciones). El modo activo lo decide MODO_PROYECTOR_KEY: el último actor
// gana (useVersiculo.aplicar escribe "biblia", useCanciones.emitir escribe
// "canciones"). La hidratación inicial sigue el patrón de useVersiculo.ts:
// el botón «Abrir proyector» funciona aunque la emisión haya ocurrido antes
// de que existiera esta ventana.
import { useCallback, useEffect, useRef, useState } from "react";
import type { Versiculo } from "./api";
import {
  ACTUAL_KEY,
  CANAL_PROYECTOR,
  CANCION_ACTUAL_KEY,
  MODO_PROYECTOR_KEY,
  mismaClave,
  type CancionProyector,
  type MensajeProyector,
} from "./useVersiculo";

/** Modo activo del proyector; "biblia" si el marcador no existe o es inválido. */
function modoInicial(): "biblia" | "canciones" {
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
type Estado = {
  modo: "biblia" | "canciones";
  versiculo: Versiculo | null;
  cancion: CancionProyector | null;
};

function leerVersiculo(): Versiculo | null {
  if (typeof window === "undefined") return null;
  try {
    return JSON.parse(window.localStorage.getItem(ACTUAL_KEY) ?? "") as Versiculo | null;
  } catch {
    return null;
  }
}

function leerCancion(): CancionProyector | null {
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

export function useProyector() {
  const [estado, setEstado] = useState<Estado>({
    modo: "biblia",
    versiculo: null,
    cancion: null,
  });
  const [conMouse, setConMouse] = useState(false);
  const estadoRef = useRef(estado);
  const canalRef = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    estadoRef.current = estado;
  }, [estado]);

  // Doble clic en el lienzo: muestra/oculta el cursor (FEAT-008).
  const alternarCursor = useCallback(() => setConMouse((m) => !m), []);

  // Hidratación inicial + respaldo `storage` (patrón FEAT-008): el evento
  // `storage` solo se dispara entre pestañas/ventanas del mismo origen; se
  // mantiene como vía adicional de sincronización. La canción actual se
  // persiste bajo CANCION_ACTUAL_KEY (FEAT-010) de forma simétrica al
  // versículo bajo ACTUAL_KEY.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const aplicarVersiculo = (v: Versiculo | null) => {
      setEstado((prev) => {
        if (v === null) return { modo: "biblia", versiculo: null, cancion: null };
        if (prev.modo === "biblia" && prev.versiculo && mismaClave(prev.versiculo, v)) return prev;
        return { modo: "biblia", versiculo: v, cancion: null };
      });
    };
    const aplicarCancion = (c: CancionProyector | null) => {
      setEstado((prev) => {
        if (c === null) return { modo: "canciones", versiculo: null, cancion: null };
        if (
          prev.modo === "canciones" &&
          prev.cancion &&
          prev.cancion.id === c.id &&
          prev.cancion.indice === c.indice
        )
          return prev;
        return { modo: "canciones", versiculo: null, cancion: c };
      });
    };

    // Hidratación: el marcador de modo decide qué fuente restaurar.
    if (modoInicial() === "canciones") aplicarCancion(leerCancion());
    else aplicarVersiculo(leerVersiculo());

    const onStorage = (e: StorageEvent) => {
      if (e.key === ACTUAL_KEY) aplicarVersiculo(leerVersiculo());
      if (e.key === CANCION_ACTUAL_KEY) aplicarCancion(leerCancion());
    };
    window.addEventListener("storage", onStorage);

    // Canal vivo ventana↔ventana.
    let canal: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      canal = new BroadcastChannel(CANAL_PROYECTOR);
      canalRef.current = canal;
      canal.onmessage = (e: MessageEvent) => {
        const d = e.data as MensajeProyector | null;
        if (!d || typeof d !== "object") return;
        if (d.tipo === "mostrar" && d.versiculo) aplicarVersiculo(d.versiculo);
        if (d.tipo === "cancion" && d.cancion) aplicarCancion(d.cancion);
        // FEAT-010: «Limpiar panel» en la ventana principal limpia el lienzo
        // (modo canciones → «Esperando canción…»); no toca el modo biblia.
        if (d.tipo === "limpiar_cancion") aplicarCancion(null);
        // {tipo:"navegar"} y {tipo:"navegar_cancion"} son anuncios hacia la
        // ventana principal, no contenido: se ignoran aquí.
      };
    }

    return () => {
      window.removeEventListener("storage", onStorage);
      if (canal) canal.close();
      canalRef.current = null;
    };
  }, []);

  // FEAT-008/010: el proyector anuncia su navegación ↑/↓ hacia la ventana
  // principal. El guard `window.opener` (FEAT-008) se aplica igual en ambos
  // modos: solo se publica si la ventana fue abierta con window.open desde
  // la principal. En modo canciones se publica {tipo:"navegar_cancion"}
  // (FEAT-010/AC9), que useCanciones.navegar acota el índice y re-emite
  // {tipo:"cancion"} de vuelta.
  const navegar = useCallback((direccion: -1 | 1) => {
    if (typeof window === "undefined" || !window.opener) return;
    if (typeof BroadcastChannel === "undefined") return;
    const canal = new BroadcastChannel(CANAL_PROYECTOR);
    const mensaje: MensajeProyector =
      estadoRef.current.modo === "canciones"
        ? { tipo: "navegar_cancion", direccion }
        : { tipo: "navegar", direccion };
    canal.postMessage(mensaje);
    canal.close();
  }, []);

  // Teclado global: Escape cierra con opener (FEAT-008); ↑/↓ publican
  // navegación en el canal con preventDefault (mismo guard de opener).
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (window.opener && window.opener !== window) window.close();
        return;
      }
      if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
      if (!window.opener || window.opener === window) return;
      e.preventDefault();
      navegar(e.key === "ArrowUp" ? -1 : 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navegar]);

  return { ...estado, conMouse, alternarCursor };
}