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
  CANCION_ACTUAL_KEY,
  MODO_PROYECTOR_KEY,
  leerJSON,
  type CancionProyector,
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
   *  (párrafos divididos en cliente, spec D6). El proyector no recalcula.
   *  Además persiste la forma resuelta bajo CANCION_ACTUAL_KEY y escribe el
   *  marcador de modo "canciones" (FEAT-010): la última emisión gana, simétrico
   *  a useVersiculo.aplicar → ACTUAL_KEY + "biblia". Así el proyector puede
   *  hidratarse al abrirse aunque la emisión haya ocurrido antes (misma
   *  garantía que el flujo de la biblia, FEAT-008). */
  const emitir = useCallback((c: Cancion, idx: number) => {
    if (typeof window === "undefined") return;
    const resuelta: CancionProyector = {
      id: c.id,
      titulo: c.titulo,
      parrafos: dividirParrafos(c.letra),
      indice: idx,
    };
    window.localStorage.setItem(CANCION_ACTUAL_KEY, JSON.stringify(resuelta));
    window.localStorage.setItem(MODO_PROYECTOR_KEY, "canciones");
    if (typeof BroadcastChannel === "undefined") return;
    if (!canalRef.current) canalRef.current = new BroadcastChannel(CANAL_PROYECTOR);
    const mensaje: MensajeProyector = { tipo: "cancion", cancion: resuelta };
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
  // Además restaura la canción actual (CANCION_ACTUAL_KEY) para que ↑/↓
  // siga funcionando en la ventana principal tras una recarga (AC9),
  // simétrico a useVersiculo.ts:94 (ACTUAL_KEY).
  useEffect(() => {
    const norm = normalizarProyectar(leerJSON(PANT_KEY, []));
    setEntradas(norm);
    window.localStorage.setItem(PANT_KEY, JSON.stringify(norm));
    const resuelta = leerJSON<CancionProyector | null>(CANCION_ACTUAL_KEY, null);
    if (resuelta && typeof resuelta.id === "number" && Array.isArray(resuelta.parrafos)) {
      // Round-trip fiel: dividirParrafos(parrafos.join("\n")) devuelve los
      // mismos párrafos (split por saltos de línea + trim + filtro de vacíos).
      setActual({
        id: resuelta.id,
        titulo: resuelta.titulo ?? "",
        cantante: null,
        genero: "",
        anio: null,
        letra: resuelta.parrafos.join("\n"),
      });
      const total = resuelta.parrafos.length;
      setIndice(typeof resuelta.indice === "number" && total > 0
        ? Math.min(Math.max(resuelta.indice, 0), total - 1)
        : 0);
    }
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

  /** FEAT-010: botón «Limpiar panel» — limpieza TOTAL de lo de la canción
   *  (el window.confirm vive en el componente, patrón HistoryPanel): panel
   *  «a proyectar», canción actual e índice, las tres keys de localStorage y
   *  el proyector abierto (vuelve a «Esperando canción…»). El flujo de la
   *  Biblia queda intacto (AC10): `limpiarHistorial` no se toca. */
  const limpiarPanel = useCallback(() => {
    if (typeof window === "undefined") return;
    window.localStorage.removeItem(PANT_KEY);
    window.localStorage.removeItem(CANCION_ACTUAL_KEY);
    window.localStorage.removeItem(MODO_PROYECTOR_KEY);
    setEntradas([]);
    setActual(null);
    setIndice(0);
    // Respaldo al proyector vivo: el borrado de CANCION_ACTUAL_KEY dispara el
    // evento `storage` en OTRAS ventanas (useProyector.onStorage →
    // aplicarCancion(null)); el postMessage garantiza la limpieza también ahí
    // (doble vía). Esta ventana no recibe su propio storage event, por eso el
    // estado local se limpia explícitamente arriba.
    if (typeof BroadcastChannel !== "undefined") {
      if (!canalRef.current) canalRef.current = new BroadcastChannel(CANAL_PROYECTOR);
      const mensaje: MensajeProyector = { tipo: "limpiar_cancion" };
      canalRef.current.postMessage(mensaje);
    }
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