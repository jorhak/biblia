"use client";

// FEAT-010: página de gestión de canciones — composición MVC cliente:
// `useCanciones` es el controlador/estado, `CancionSearch` +
// `ProyectarPanel` las vistas y `Navbar` marca la sección activa
// (D9/AC11: se renderiza aquí y en `/`, NO en el layout raíz). La ventana
// proyector se abre con lib/abrirProyector (D10); las canciones viajan ya
// resueltas en párrafos (D6/D8: useCanciones es la fuente de verdad).
// FEAT-011: columna derecha de alta (`CancionForm` → `useCanciones.crear` →
// POST /canciones; el catálogo se refresca tras cada alta, AC4).
import { useCallback, useState } from "react";
import CancionForm from "@/components/CancionForm";
import CancionSearch from "@/components/CancionSearch";
import Navbar from "@/components/Navbar";
import PreviewParrafo from "@/components/PreviewParrafo";
import ProyectarPanel from "@/components/ProyectarPanel";
import { abrirProyector as abrirVentanaProyector } from "@/lib/abrirProyector";
import { useCanciones } from "@/lib/useCanciones";

export default function CancionesPage() {
  const { catalogo, panel, actual, indice, parrafos, error, cargando, seleccionar, limpiarPanel, crear } =
    useCanciones();
  const [estadoProyector, setEstadoProyector] = useState<string | null>(null);
  const [errorPopup, setErrorPopup] = useState<string | null>(null);

  // Mismo patrón que app/page.tsx (FEAT-008): window.open debe ejecutarse
  // de forma síncrona dentro del gesto de clic; el posicionamiento en el
  // monitor secundario ocurre después (puede fallar silenciosamente).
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
      setEstadoProyector(
        "No se detectó una segunda pantalla; el proyector quedó como ventana emergente.",
      );
    } else {
      setEstadoProyector("Proyector abierto en ventana emergente.");
    }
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
      <Navbar />
      <main style={{ display: "flex", flex: 1, flexWrap: "wrap" }}>
        <ProyectarPanel
          items={panel}
          onSelect={seleccionar}
          actual={actual}
          onLimpiar={limpiarPanel}
        />
        <section style={{ flex: 1, padding: "1.5rem", maxWidth: 720 }}>
          <h1 style={{ fontSize: "1.5rem" }}>Canciones</h1>
          <p style={{ color: "#555", marginTop: 0 }}>
            Busca por título, cantante o género con búsqueda difusa (acentos, mayúsculas,
            substrings y typos ligeros). Seleccionar una canción la añade al panel «a
            proyectar» (máximo 20; se borran solas 6 horas después de registrarse) y la
            proyecta en <code>/proyector</code>, donde ↑/↓ navegan por párrafo de la letra.
          </p>
          <CancionSearch
            catalogo={catalogo}
            onSelect={seleccionar}
            cargando={cargando}
            error={error}
          />
          {actual && (
            <p
              aria-live="polite"
              style={{ color: "#666", fontSize: "0.85rem", marginTop: "1rem", overflowWrap: "anywhere" }}
            >
              Actual: <strong>{actual.titulo}</strong> — párrafo {indice + 1} de{" "}
              {parrafos.length} (↑ anterior · ↓ siguiente)
            </p>
          )}
          {/* FEAT-015 (D1/D3): vista previa del párrafo a proyectar — mismo
              estado del hook (sin estado nuevo); se sincroniza con /proyector. */}
          <PreviewParrafo parrafos={parrafos} indice={indice} hayCancion={actual !== null} />
          <div
            style={{
              marginTop: "1.5rem",
              display: "flex",
              alignItems: "center",
              gap: "0.75rem",
              flexWrap: "wrap",
            }}
          >
            <button
              type="button"
              onClick={() => void abrirProyector()}
              title="Abre la ventana de proyección (/proyector) con la canción seleccionada"
              style={{ padding: "0.5rem 1.25rem", fontSize: "0.95rem", cursor: "pointer" }}
            >
              📽 Abrir proyector
            </button>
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
        {/* FEAT-011/AC1: columna derecha de alta — ancho fijo que no rompe
            el panel izquierdo (260) ni el centro (maxWidth 720). */}
        <aside
          style={{
            width: 320,
            flexShrink: 0,
            padding: "1.5rem",
            borderLeft: "1px solid #ddd",
          }}
        >
          <CancionForm onGuardar={crear} />
        </aside>
      </main>
    </div>
  );
}