"use client";

// FEAT-006: estado del visor de versículos (MVC: este hook es el
// "controlador" cliente; los componentes solo presentan).
import { useCallback, useEffect, useRef, useState } from "react";
import { fetchCapitulo, fetchVersiculo, type Versiculo } from "./api";

const HIST_KEY = "biblia:historial";
const ACTUAL_KEY = "biblia:actual";
const HIST_MAX = 20;

function leerJSON<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    return JSON.parse(window.localStorage.getItem(key) ?? "") as T;
  } catch {
    return fallback;
  }
}

const mismaClave = (a: Versiculo, b: Versiculo) =>
  a.libro === b.libro && a.capitulo === b.capitulo && a.versiculo === b.versiculo;

export function useVersiculo() {
  const [actual, setActual] = useState<Versiculo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const [historial, setHistorial] = useState<Versiculo[]>([]);
  const maxVersiculoRef = useRef(0);

  // Restaura historial y último versículo tras una recarga (AC4/AC5).
  useEffect(() => {
    setHistorial(leerJSON<Versiculo[]>(HIST_KEY, []));
    setActual(leerJSON<Versiculo | null>(ACTUAL_KEY, null));
  }, []);

  // FEAT-007: registrarHistorial controla si el versículo entra en el historial.
  // Solo las búsquedas explícitas (buscar) registran; la navegación con
  // flechas (navegar) actualiza el versículo actual sin tocar el historial.
  const aplicar = useCallback((v: Versiculo, registrarHistorial: boolean) => {
    setActual(v);
    setError(null);
    if (typeof window === "undefined") return;
    window.localStorage.setItem(ACTUAL_KEY, JSON.stringify(v));
    if (!registrarHistorial) return;
    setHistorial((prev) => {
      const next = [v, ...prev.filter((h) => !mismaClave(h, v))].slice(0, HIST_MAX);
      window.localStorage.setItem(HIST_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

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

  return { actual, error, cargando, historial, buscar, navegar };
}