"use client";

// FEAT-010: estado cliente de canciones (MVC: este hook es el "controlador"
// cliente; los componentes solo presentan). Réplica del ciclo de vida de
// useVersiculo (FEAT-006/009): hidratación + purga al montar, purga en
// escritura, setInterval 60 s con cleanup, BroadcastChannel perezoso y
// navegación por teclado global. Spec D5/D7/D8.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fetchCanciones, type Cancion } from "./api";
import { dividirParrafos } from "./canciones";
import {
  entradasADedup,
  normalizarProyectar,
  purgarExpiradas,
  type EntradaProyectar,
} from "./proyectar";
import {
  CANAL_PROYECTOR,
  leerJSON,
  type MensajeProyector,
} from "./useVersiculo";

/** FEAT-010: clave localStorage del panel «a proyectar» (D7). NO se toca
 *  `biblia:historial` (aislado por diseño, AC8). */
const PANT_KEY = "biblia:canciones";

/** FEAT-010: tope duro del catálogo en cliente (D5): se pagina de 100 en 100
 *  vía next_offset hasta agotar el total o alcanzar el tope. */
const TOPE_CATALOGO = 1000;
const PAGE_SIZE = 100;

export function useCanciones() {
  const [catalogo, setCatalogo] = useState<Cancion[]>([]);
  // FEAT-010: el estado guarda entradas con ts (análogo de useVersiculo);
  // la API pública deriva `panel` como Cancion[].
  const [entradas, setEntradas] = useState<EntradaProyectar[]>([]);
  const panel = useMemo(() => entradas.map((e) => e.c), [entradas]);
  const [actual, setActual] = useState<Cancion | null>(null);
  const [indice, setIndice] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  // FEAT-008/010: canal creado perezosamente solo en cliente; se cierra al
  // desmontar y se reconstruye perezosamente si el hook vuelve a montarse.
  const canalRef = useRef<BroadcastChannel | null>(null);

  /** FEAT-010: publica {tipo:"cancion"} con la canción YA resuelta
   *  (párrafos divididos en cliente, spec D6). El proyector no recalcula. */
  const emitir = useCallback((c: Cancion, idx: number) => {
    if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return;
    if (!canalRef.current) canalRef.current = new BroadcastChannel(CANAL_PROYECTOR);
    const mensaje: MensajeProyector = {
      tipo: "cancion",
      cancion: { id: c.id, titulo: c.titulo, parrafos: dividirParrafos(c.letra), indice: idx },
    };
    canalRef.current.postMessage(mensaje);
  }, []);

  // Al desmontar cierra el canal perezoso (evita fugas); emitir lo
  // reconstruye si hace falta (mismo patrón que useVersiculo).
  useEffect(
    () => () => {
      canalRef.current?.close();
      canalRef.current = null;
    },
    [],
  );

  // FEAT-010/AC8: hidratación defensiva del panel tras una recarga —
  // normalizarProyectar descarta formas corruptas y las expiradas (TTL 6 h).
  useEffect(() => {
    const norm = normalizarProyectar(leerJSON(PANT_KEY, []));
    setEntradas(norm);
    window.localStorage.setItem(PANT_KEY, JSON.stringify(norm));
  }, []);

  // FEAT-010/D5: carga el catálogo completo una sola vez, paginando de 100 en
  // 100 hasta agotar `total` o alcanzar el tope duro de 1000 canciones.
  useEffect(() => {
    let activo = true;
    void (async () => {
      setCargando(true);
      setError(null);
      try {
        const todas: Cancion[] = [];
        let offset = 0;
        for (;;) {
          const lote = await fetchCanciones({ limit: PAGE_SIZE, offset });
          todas.push(...lote.data);
          const siguiente = lote.next_offset;
          if (lote.data.length === 0 || siguiente <= offset) break; // guarda defensiva
          offset = siguiente;
          if (offset >= lote.total || todas.length >= TOPE_CATALOGO) break;
        }
        if (activo) setCatalogo(todas.slice(0, TOPE_CATALOGO));
      } catch (e) {
        if (activo) setError(e instanceof Error ? e.message : "Error de red");
      } finally {
        if (activo) setCargando(false);
      }
    })();
    return () => {
      activo = false;
    };
  }, []);

  // FEAT-010/AC8: purga cada minuto las entradas expiradas (TTL 6 h) para que
  // el panel «se borre solo» aunque el usuario no recargue la página.
  useEffect(() => {
    const id = setInterval(() => {
      setEntradas((prev) => {
        const next = purgarExpiradas(prev, Date.now());
        if (next.length === prev.length) return prev;
        window.localStorage.setItem(PANT_KEY, JSON.stringify(next));
        return next;
      });
    }, 60_000);
    return () => clearInterval(id);
  }, []);

  /** FEAT-010: seleccionar una canción la inserta en el panel (dedup por id,
   *  más reciente primero, máx 20), la marca como actual con índice de
   *  párrafo 0 y la publica hacia /proyector (D8: fuente de verdad). */
  const seleccionar = useCallback(
    (c: Cancion) => {
      setEntradas((prev) => {
        const next = entradasADedup(prev, { c, ts: Date.now() });
        window.localStorage.setItem(PANT_KEY, JSON.stringify(next));
        return next;
      });
      setActual(c);
      setIndice(0);
      setError(null);
      emitir(c, 0);
    },
    [emitir],
  );

  /** ↑ = párrafo−1, ↓ = párrafo+1, acotado a [0, total−1] (AC9: se navega
   *  por PÁRRAFO, no por canción). Cada cambio se re-publica (D8). */
  const navegar = useCallback(
    (delta: number) => {
      if (!actual) return;
      const total = dividirParrafos(actual.letra).length;
      if (total === 0) return;
      const idx = Math.min(Math.max(indice + delta, 0), total - 1);
      if (idx === indice) return; // borde: no-op silencioso
      setIndice(idx);
      emitir(actual, idx);
    },
    [actual, indice, emitir],
  );

  // FEAT-010/AC9: el /proyector anuncia {tipo:"navegar_cancion"} cuando el
  // usuario pulsa ↑/↓ dentro de él en modo canciones; aquí se aplica el
  // cambio de índice localmente (y se re-publica vía navegar). El ref evita
  // re-suscribir el canal en cada render (patrón FEAT-008 C6).
  const navegarRef = useRef(navegar);
  useEffect(() => {
    navegarRef.current = navegar;
  }, [navegar]);
  useEffect(() => {
    if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return;
    const canal = new BroadcastChannel(CANAL_PROYECTOR);
    canal.onmessage = (e: MessageEvent) => {
      const d = e.data as MensajeProyector | null;
      if (d && d.tipo === "navegar_cancion" && (d.direccion === -1 || d.direccion === 1)) {
        navegarRef.current(d.direccion);
      }
    };
    return () => canal.close();
  }, []);

  // Navegación global con flechas; los inputs conservan su comportamiento
  // nativo mientras se editan (mismo criterio que useVersiculo).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
      if (e.key === "ArrowUp") {
        e.preventDefault();
        navegar(-1);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        navegar(1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navegar]);

  /** FEAT-010: botón «Limpiar panel» — vacía el panel por completo (el
   *  window.confirm vive en el componente, patrón HistoryPanel). */
  const limpiarPanel = useCallback(() => {
    window.localStorage.removeItem(PANT_KEY);
    setEntradas([]);
  }, []);

  return {
    catalogo,
    panel,
    actual,
    indice,
    parrafos: actual ? dividirParrafos(actual.letra) : [],
    error,
    cargando,
    seleccionar,
    navegar,
    limpiarPanel,
  };
}