"use client";

// FEAT-006: estado del visor de versículos (MVC: este hook es el
// "controlador" cliente; los componentes solo presentan).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fetchCapitulo, fetchVersiculo, type Versiculo } from "./api";
// FEAT-009: lógica pura del historial (TTL 6 h, dedup, corte a 20) vive en ./historial.
import {
  entradasADedup,
  normalizarHistorial,
  purgarExpiradas,
  type EntradaHistorial,
} from "./historial";

const HIST_KEY = "biblia:historial";
/** FEAT-008: fuente única de verdad del versículo actual (compartida con /proyector). */
export const ACTUAL_KEY = "biblia:actual";

/** FEAT-010: fuente única de verdad de la canción actual (compartida con /proyector).
 *  Guarda la forma resuelta CancionProyector (párrafos ya divididos + índice). */
export const CANCION_ACTUAL_KEY = "biblia:cancion-actual";

/** FEAT-010: marcador del modo activo del proyector ("biblia" | "canciones").
 *  El último actor gana: useVersiculo.aplicar escribe "biblia" y
 *  useCanciones.emitir escribe "canciones". El proyector lo lee al montar
 *  para hidratar la fuente correcta (simétrico a ACTUAL_KEY/CANCION_ACTUAL_KEY). */
export const MODO_PROYECTOR_KEY = "biblia:modo-proyector";

/** FEAT-008: canal de sincronización en vivo ventana↔ventana con /proyector. */
export const CANAL_PROYECTOR = "proyectorBiblico";

/** FEAT-010 (D6/D8): canción YA resuelta para proyectar — párrafos divididos
 *  en cliente y el índice del párrafo actual. El receptor (/proyector) no
 *  vuelve a dividir la letra. */
export type CancionProyector = {
  id: number;
  titulo: string;
  parrafos: string[];
  indice: number;
};

/** FEAT-008: protocolo de mensajes del canal (tipo discriminado compartido).
 *  FEAT-010 amplía la unión retrócompatiblemente: los dos miembros originales
 *  no cambian; los nuevos (`cancion`, `navegar_cancion`, `limpiar_cancion`)
 *  los ignora todo consumidor que solo los filtre por `tipo` (AC10: no
 *  regresión). */
export type MensajeProyector =
  | { tipo: "mostrar"; versiculo: Versiculo }
  | { tipo: "navegar"; direccion: -1 | 1 }
  | { tipo: "cancion"; cancion: CancionProyector }
  | { tipo: "navegar_cancion"; direccion: -1 | 1 }
  | { tipo: "limpiar_cancion" };

/** FEAT-010: exportado para reutilización sin duplicar (lo usa useCanciones). */
export function leerJSON<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    return JSON.parse(window.localStorage.getItem(key) ?? "") as T;
  } catch {
    return fallback;
  }
}

// FEAT-007: la deduplicación del historial usa mismaClave, ahora definida en
// ./historial (FEAT-009) y reexportada aquí por compatibilidad de imports.
export { mismaClave } from "./historial";

export function useVersiculo() {
  const [actual, setActual] = useState<Versiculo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  // FEAT-009: el estado guarda entradas con marca temporal (ts); la API
  // pública del hook no cambia: `historial` se deriva como Versiculo[].
  const [entradas, setEntradas] = useState<EntradaHistorial[]>([]);
  const historial = useMemo(() => entradas.map((e) => e.v), [entradas]);
  const maxVersiculoRef = useRef(0);
  // FEAT-008: canal BroadcastChannel creado perezosamente solo en cliente;
  // se cierra en el cleanup del efecto de listeners (abajo) y se
  // reconstruye perezosamente si el hook vuelve a montarse.
  const canalProyectorRef = useRef<BroadcastChannel | null>(null);

  /** FEAT-008: publica el versículo en vivo hacia la ventana /proyector. */
  const publicarProyector = useCallback((v: Versiculo) => {
    if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return;
    if (!canalProyectorRef.current) {
      canalProyectorRef.current = new BroadcastChannel(CANAL_PROYECTOR);
    }
    const mensaje: MensajeProyector = { tipo: "mostrar", versiculo: v };
    canalProyectorRef.current.postMessage(mensaje);
  }, []);

  // FEAT-008: al desmontar, cierra el canal perezoso (evita fugas);
  // publicarProyector lo reconstruye si hace falta.
  useEffect(() => () => {
    canalProyectorRef.current?.close();
    canalProyectorRef.current = null;
  }, []);

  // Restaura historial y último versículo tras una recarga (AC4/AC5).
  // FEAT-009: normaliza (migra formato antiguo, purga expiradas, ordena y
  // corta a 20) y re-persista la forma nueva para migrar en la primera carga.
  useEffect(() => {
    const norm = normalizarHistorial(leerJSON(HIST_KEY, []));
    setEntradas(norm);
    window.localStorage.setItem(HIST_KEY, JSON.stringify(norm));
    setActual(leerJSON<Versiculo | null>(ACTUAL_KEY, null));
  }, []);

  // FEAT-009: purga cada minuto las entradas expiradas (TTL 6 h) para que
  // el historial «se borre solo» aunque el usuario no recargue la página.
  useEffect(() => {
    const id = setInterval(() => {
      setEntradas((prev) => {
        const next = purgarExpiradas(prev, Date.now());
        if (next.length === prev.length) return prev;
        window.localStorage.setItem(HIST_KEY, JSON.stringify(next));
        return next;
      });
    }, 60_000);
    return () => clearInterval(id);
  }, []);

  // FEAT-007: registrarHistorial controla si el versículo entra en el historial.
  // Solo las búsquedas explícitas (buscar) registran; la navegación con
  // flechas (navegar) actualiza el versículo actual sin tocar el historial.
  const aplicar = useCallback((v: Versiculo, registrarHistorial: boolean) => {
    setActual(v);
    setError(null);
    if (typeof window === "undefined") return;
    window.localStorage.setItem(ACTUAL_KEY, JSON.stringify(v));
    // FEAT-010: la biblia pasa a ser el último contenido proyectado.
    window.localStorage.setItem(MODO_PROYECTOR_KEY, "biblia");
    publicarProyector(v); // FEAT-008: sincronización en vivo ventana↔ventana
    if (!registrarHistorial) return;
    // FEAT-009: nueva entrada con ts actual; dedup por clave de versículo,
    // más reciente primero y corte a 20 (lógica pura en ./historial).
    setEntradas((prev) => {
      const next = entradasADedup(prev, { v, ts: Date.now() });
      window.localStorage.setItem(HIST_KEY, JSON.stringify(next));
      return next;
    });
  }, [publicarProyector]);

  const cargarCapitulo = useCallback(async (v: Versiculo) => {
    try {
      const cap = await fetchCapitulo(v.libro, v.capitulo);
      maxVersiculoRef.current = cap.length
        ? Math.max(...cap.map((x) => x.versiculo))
        : v.versiculo;
    } catch {
      maxVersiculoRef.current = v.versiculo;
    }
  }, []);

  /** Busca un versículo por (libro, capítulo, versículo) — AC1/AC2. */
  const buscar = useCallback(
    async (libro: string, capitulo: number, versiculo: number) => {
      setCargando(true);
      setError(null);
      try {
        const v = await fetchVersiculo(libro.trim(), capitulo, versiculo);
        aplicar(v, true); // FEAT-007: solo la búsqueda registra en el historial
        await cargarCapitulo(v);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Error desconocido");
      } finally {
        setCargando(false);
      }
    },
    [aplicar, cargarCapitulo],
  );

  /** ↑ = versículo−1, ↓ = versículo+1; cruza de capítulo en los bordes — AC3. */
  const navegar = useCallback(
    async (delta: number) => {
      if (!actual) return;
      if (maxVersiculoRef.current === 0) await cargarCapitulo(actual);
      const { libro, capitulo, versiculo } = actual;
      try {
        if (delta < 0 && versiculo <= 1) {
          if (capitulo <= 1) {
            setError("Ya estás en el primer versículo del libro.");
            return;
          }
          const cap = await fetchCapitulo(libro, capitulo - 1);
          if (!cap.length) {
            setError("El capítulo anterior no existe en esta versión.");
            return;
          }
          maxVersiculoRef.current = Math.max(...cap.map((x) => x.versiculo));
          // FEAT-007: la navegación no registra en el historial.
          aplicar(cap.reduce((a, b) => (a.versiculo >= b.versiculo ? a : b)), false);
        } else if (delta > 0 && versiculo >= maxVersiculoRef.current) {
          const cap = await fetchCapitulo(libro, capitulo + 1);
          if (!cap.length) {
            setError("Este es el último capítulo disponible del libro.");
            return;
          }
          maxVersiculoRef.current = Math.max(...cap.map((x) => x.versiculo));
          aplicar(cap.reduce((a, b) => (a.versiculo <= b.versiculo ? a : b)), false);
        } else {
          aplicar(await fetchVersiculo(libro, capitulo, versiculo + delta), false);
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : "Error de red");
      }
    },
    [actual, aplicar, cargarCapitulo],
  );

  // Navegación global con flechas; los inputs conservan su comportamiento
  // nativo mientras se editan (decisión 4 de la spec).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
      if (e.key === "ArrowUp") {
        e.preventDefault();
        void navegar(-1);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        void navegar(1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navegar]);

  /** FEAT-009: botón «Eliminar historial» — vacía el historial por completo. */
  const limpiarHistorial = useCallback(() => {
    window.localStorage.removeItem(HIST_KEY);
    setEntradas([]);
  }, []);

  return { actual, error, cargando, historial, buscar, navegar, limpiarHistorial };
}
