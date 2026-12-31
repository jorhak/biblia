"use client";

// FEAT-010: estado cliente de canciones (MVC: hook = "controlador" cliente).
// Lógica pura en cancionEstado.ts; canal/teclado en cancionCanal.ts.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type Cancion, type NuevaCancion, postCancion } from "./api";
import { dividirParrafos } from "./canciones";
import { entradasADedup, purgarExpiradas, type EntradaProyectar } from "./proyectar";
import { CANCION_ACTUAL_KEY, leerJSON, type CancionProyector } from "./useVersiculo";
import {
  borrarClavesCancion,
  cargarCatalogo,
  guardarPanel,
  leerPanel,
  restaurarActual,
} from "./cancionEstado";
import {
  cerrarCanalCancion,
  emitirCancion,
  emitirLimpiarCancion,
  escucharNavegacionCancion,
  escucharTecladoCancion,
} from "./cancionCanal";

export function useCanciones() {
  const [catalogo, setCatalogo] = useState<Cancion[]>([]);
  const [entradas, setEntradas] = useState<EntradaProyectar[]>([]);
  const panel = useMemo(() => entradas.map((e) => e.c), [entradas]);
  const [actual, setActual] = useState<Cancion | null>(null);
  const [indice, setIndice] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  // Al desmontar cierra el canal de emisión (el próximo uso lo recrea).
  useEffect(() => cerrarCanalCancion, []);

  // FEAT-010/AC8/AC9: hidratación defensiva al montar — panel normalizado
  // (TTL 6 h) y canción actual restaurada para que ↑/↓ siga funcionando.
  useEffect(() => {
    setEntradas(leerPanel());
    const restaurado = restaurarActual(leerJSON<CancionProyector | null>(CANCION_ACTUAL_KEY, null));
    if (restaurado) {
      setActual(restaurado.actual);
      setIndice(restaurado.indice);
    }
  }, []);

  // FEAT-010/D5: carga el catálogo completo una sola vez (paginado interno).
  useEffect(() => {
    let activo = true;
    void (async () => {
      setCargando(true);
      setError(null);
      try {
        const todas = await cargarCatalogo();
        if (activo) setCatalogo(todas);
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

  // FEAT-010/AC8: purga cada minuto las entradas expiradas (TTL 6 h).
  useEffect(() => {
    const id = setInterval(() => {
      setEntradas((prev) => {
        const next = purgarExpiradas(prev, Date.now());
        if (next.length === prev.length) return prev;
        guardarPanel(next);
        return next;
      });
    }, 60_000);
    return () => clearInterval(id);
  }, []);

  // Seleccionar: inserta en el panel (dedup por id, máx 20), marca actual
  // con índice 0 y publica hacia /proyector (D8: fuente de verdad).
  const seleccionar = useCallback(
    (c: Cancion) => {
      setEntradas((prev) => {
        const next = entradasADedup(prev, { c, ts: Date.now() });
        guardarPanel(next);
        return next;
      });
      setActual(c);
      setIndice(0);
      setError(null);
      emitirCancion(c, 0);
    },
    [],
  );

  // ↑ = párrafo−1, ↓ = párrafo+1, acotado a [0, total−1] (AC9). Cada cambio
  // se re-publica (D8).
  const navegar = useCallback(
    (delta: number) => {
      if (!actual) return;
      const total = dividirParrafos(actual.letra).length;
      if (total === 0) return;
      const idx = Math.min(Math.max(indice + delta, 0), total - 1);
      if (idx === indice) return; // borde: no-op silencioso
      setIndice(idx);
      emitirCancion(actual, idx);
    },
    [actual, indice],
  );

  // El ref evita re-suscribir el canal/teclado en cada cambio de `navegar`.
  const navegarRef = useRef(navegar);
  useEffect(() => {
    navegarRef.current = navegar;
  }, [navegar]);

  // FEAT-010/AC9: el /proyector anuncia {tipo:"navegar_cancion"} cuando el
  // usuario pulsa ↑/↓ en modo canciones.
  useEffect(() => escucharNavegacionCancion((d) => navegarRef.current(d)), []);

  // Navegación global con flechas (los inputs conservan lo nativo).
  useEffect(() => escucharTecladoCancion((d) => navegarRef.current(d)), [navegar]);

  // FEAT-010: «Limpiar panel» — limpieza TOTAL de lo de la canción (el
  // window.confirm vive en el componente). La Biblia queda intacta (AC10).
  const limpiarPanel = useCallback(() => {
    if (typeof window === "undefined") return;
    borrarClavesCancion();
    setEntradas([]);
    setActual(null);
    setIndice(0);
    // Respaldo al proyector vivo: doble vía con el evento `storage`.
    emitirLimpiarCancion();
  }, []);

  // FEAT-011/AC4: alta de canción — POST vía api.postCancion (el servidor es
  // autoritativo). D-SD-3: solo el fallo del POST se propaga al formulario
  // (400/413/timeout); si el refresco del catálogo falla tras un alta 201, se
  // registra como warn no bloqueante (la canción YA quedó guardada).
  const crear = useCallback(async (nueva: NuevaCancion): Promise<void> => {
    await postCancion(nueva);
    setError(null);
    try {
      const todas = await cargarCatalogo();
      setCatalogo(todas);
    } catch (e) {
      console.warn("FEAT-011: catálogo no refrescado tras el alta:", e);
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
    crear,
  };
}