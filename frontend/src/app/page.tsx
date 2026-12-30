"use client";

// FEAT-006: pantalla principal — visor de versículos con inputs
// libro/capítulo/versículo, navegación ↑/↓ e historial a la izquierda.
// FEAT-008: «Abrir proyector» abre una VENTANA emergente con nombre
// (proyectorBiblico, 1280×720), la coloca en el monitor secundario si el
// navegador lo permite y recibe {tipo:"navegar"} por BroadcastChannel.
// FEAT-009: el historial expira solo 6 h después de registrarse y puede
// vaciarse con el botón «Eliminar historial» del panel lateral.
// FEAT-010: la lógica de apertura del proyector se extrajo a
// lib/abrirProyector.ts (reutilizable desde /canciones); esta página solo
// la consume — sin cambio de comportamiento observable.
import { useCallback, useEffect, useRef, useState } from "react";
import HistoryPanel from "@/components/HistoryPanel";
import Navbar from "@/components/Navbar";
import VerseDisplay from "@/components/VerseDisplay";
import VerseForm from "@/components/VerseForm";
import { abrirProyector as abrirVentanaProyector } from "@/lib/abrirProyector";
import type { Versiculo } from "@/lib/api";
import { CANAL_PROYECTOR, type MensajeProyector, useVersiculo } from "@/lib/useVersiculo";

export default function HomePage() {
  const { actual, error, cargando, historial, buscar, navegar, limpiarHistorial } = useVersiculo();
  const [errorPopup, setErrorPopup] = useState<string | null>(null);
  // FEAT-008: estado de la ventana proyector para la línea aria-live (C7).
  const [estadoProyector, setEstadoProyector] = useState<string | null>(null);

  const onSelectHistorial = (v: Versiculo) => buscar(v.libro, v.capitulo, v.versiculo);

  // FEAT-008: window.open debe ejecutarse de forma síncrona dentro del gesto
  // de clic para que el navegador no bloquee la ventana emergente; el
  // posicionamiento en el monitor secundario ocurre después (puede fallar).
  // FEAT-010: la apertura y el posicionamiento viven en lib/abrirProyector;
  // aquí solo se traducen los estados a mensajes aria-live (C7).
  const abrirProyector = useCallback(async () => {
    const destino = await abrirVentanaProyector();
    if (destino === "bloqueada") {
      setErrorPopup("El navegador bloqueó la ventana emergente; permítela para este sitio.");
      setEstadoProyector(null);
      return;
    }
    setErrorPopup(null);
    if (destino === "secundaria") {
      setEstadoProyector("Proyector abierto en la segunda pantalla.");
    } else if (destino === "sin-secundaria") {
      setEstadoProyector("No se detectó una segunda pantalla; el proyector quedó como ventana emergente.");
    } else {
      setEstadoProyector("Proyector abierto en ventana emergente.");
    }
  }, []);

  // FEAT-008: la ventana proyector anuncia {tipo:"navegar", direccion} por
  // BroadcastChannel cuando el usuario pulsa ↑/↓ dentro de ella.
  // FEAT-008 (C6): `navegar` se guarda en un ref para que el efecto del
  // canal dependa solo de [], evitando re-suscripciones en cada cambio
  // (navegar cambia de identidad en cada render).
  const navegarRef = useRef(navegar);
  useEffect(() => {
    navegarRef.current = navegar;
  }, [navegar]);
  useEffect(() => {
    if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return;
    const canal = new BroadcastChannel(CANAL_PROYECTOR);
    canal.onmessage = (e: MessageEvent) => {
      const d = e.data as MensajeProyector | null;
      if (d && d.tipo === "navegar" && (d.direccion === -1 || d.direccion === 1)) {
        void navegarRef.current(d.direccion);
      }
    };
    return () => canal.close();
  }, []);

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        minHeight: "100vh",
        fontFamily: "system-ui, sans-serif",
      }}
    >
      {/* FEAT-010/D9/AC11: navbar de secciones; se renderiza aquí y en
          /canciones — NO en el layout raíz (no debe aparecer en /proyector). */}
      <Navbar />
      <main style={{ display: "flex", flex: 1 }}>
        <HistoryPanel items={historial} onSelect={onSelectHistorial} actual={actual} onLimpiar={limpiarHistorial} />
        <section style={{ flex: 1, padding: "1.5rem", maxWidth: 720 }}>
          <h1 style={{ fontSize: "1.5rem" }}>Biblia RVR1960</h1>
          <p style={{ color: "#555", marginTop: 0 }}>
            Busca un versículo o usa las flechas ↑/↓ para navegar (cruza de capítulo en los
            bordes). El historial guarda solo los versículos buscados; navegar con las
            flechas no los registra. El historial se borra solo 6 horas después de
            registrarse o con el botón «Eliminar historial» del panel izquierdo. El botón
            «Abrir proyector» muestra el versículo actual en la ventana de proyección{" "}
            <code>/proyector</code> (ventana emergente, sincronizada en vivo).
          </p>
          <VerseForm onBuscar={buscar} cargando={cargando} />
          <div style={{ marginTop: "1.5rem" }}>
            <VerseDisplay versiculo={actual} error={error} cargando={cargando} />
          </div>
          <div style={{ marginTop: "1.5rem", display: "flex", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
            {/* FEAT-008: ventana emergente con nombre; el sync en vivo usa
                BroadcastChannel("proyectorBiblico") + evento `storage` como respaldo. */}
            <button
              type="button"
              onClick={() => void abrirProyector()}
              title="Abre el versículo actual en una ventana de proyección (/proyector)"
              style={{ padding: "0.5rem 1.25rem", fontSize: "0.95rem", cursor: "pointer" }}
            >
              📽 Abrir proyector
            </button>
            <span style={{ color: "#888", fontSize: "0.85rem" }}>
              ↑ versículo anterior · ↓ versículo siguiente
            </span>
            {/* FEAT-008 (C7): estado de la ventana proyector anunciado a
                lectores de pantalla (aria-live="polite"). */}
            <span aria-live="polite" style={{ color: "#2e7d32", fontSize: "0.85rem" }}>
              {estadoProyector}
            </span>
            {errorPopup && (
              <span role="alert" style={{ color: "#b71c1c", fontSize: "0.85rem" }}>
                {errorPopup}
              </span>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}