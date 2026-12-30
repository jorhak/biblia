"use client";

// FEAT-008: controlador del lienzo de proyección (/proyector) — espejo del
// patrón de useVersiculo.ts (MVC: este hook es el "controlador" cliente; la
// página solo presenta). Encapsula: versículo mostrado, toggle de cursor,
// lectura inicial desde localStorage, listener BroadcastChannel, listener del
// evento `storage`, deduplicación con mismaClave y handlers de teclado
// (Escape cierra con opener; ↑/↓ publican navegación en el canal).
import { useCallback, useEffect, useRef, useState } from "react";
import type { Versiculo } from "./api";
import {
  ACTUAL_KEY,
  CANAL_PROYECTOR,
  mismaClave,
  type MensajeProyector,
} from "./useVersiculo";

export function useProyector() {
  const [versiculo, setVersiculo] = useState<Versiculo | null>(null);
  const [conMouse, setConMouse] = useState(false);
  const canalRef = useRef<BroadcastChannel | null>(null);

  // FEAT-008: deduplica entre el evento `storage` y el BroadcastChannel
  // (ambos pueden entregar el mismo versículo) comparando libro/capítulo/versículo.
  const aplicarVersiculo = useCallback((nuevo: Versiculo | null) => {
    setVersiculo((prev) => {
      if (nuevo === null) return null;
      if (prev && mismaClave(prev, nuevo)) return prev;
      return nuevo;
    });
  }, []);

  /** Doble clic en el lienzo: muestra/oculta el cursor. */
  const alternarCursor = useCallback(() => setConMouse((m) => !m), []);

  useEffect(() => {
    const leer = (): Versiculo | null => {
      try {
        return JSON.parse(window.localStorage.getItem(ACTUAL_KEY) ?? "") as Versiculo | null;
      } catch {
        return null;
      }
    };
    aplicarVersiculo(leer());

    // Respaldo: el evento `storage` solo se dispara entre pestañas/ventanas
    // del mismo origen; se mantiene como vía adicional de sincronización.
    const onStorage = (e: StorageEvent) => {
      if (e.key === ACTUAL_KEY) aplicarVersiculo(leer());
    };
    window.addEventListener("storage", onStorage);

    // Canal vivo ventana↔ventana: la principal publica {tipo:"mostrar"} y
    // aquí ↑/↓ publican {tipo:"navegar"} hacia ella (ver efecto de teclado).
    let canal: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      canal = new BroadcastChannel(CANAL_PROYECTOR);
      canalRef.current = canal;
      canal.onmessage = (e: MessageEvent) => {
        const d = e.data as MensajeProyector | null;
        if (!d || typeof d !== "object") return;
        if (d.tipo === "mostrar" && d.versiculo) aplicarVersiculo(d.versiculo);
      };
    }

    return () => {
      window.removeEventListener("storage", onStorage);
      if (canal) canal.close();
      canalRef.current = null;
    };
  }, [aplicarVersiculo]);

  // FEAT-008: Escape cierra la ventana si hay opener; ↑/↓ publican
  // {tipo:"navegar", direccion} en el canal con preventDefault.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (window.opener && window.opener !== window) window.close();
        return;
      }
      if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
      if (!window.opener || window.opener === window) return;
      e.preventDefault();
      const mensaje: MensajeProyector = {
        tipo: "navegar",
        direccion: e.key === "ArrowUp" ? -1 : 1,
      };
      canalRef.current?.postMessage(mensaje);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return { versiculo, conMouse, alternarCursor };
}