"use client";

// FEAT-006: pantalla principal — visor de versículos con inputs
// libro/capítulo/versículo, navegación ↑/↓ e historial a la izquierda.
import HistoryPanel from "@/components/HistoryPanel";
import VerseDisplay from "@/components/VerseDisplay";
import VerseForm from "@/components/VerseForm";
import type { Versiculo } from "@/lib/api";
import { useVersiculo } from "@/lib/useVersiculo";

export default function HomePage() {
  const { actual, error, cargando, historial, buscar } = useVersiculo();

  const onSelectHistorial = (v: Versiculo) => buscar(v.libro, v.capitulo, v.versiculo);

  return (
    <main style={{ display: "flex", minHeight: "100vh", fontFamily: "system-ui, sans-serif" }}>
      <HistoryPanel items={historial} onSelect={onSelectHistorial} actual={actual} />
      <section style={{ flex: 1, padding: "1.5rem", maxWidth: 720 }}>
        <h1 style={{ fontSize: "1.5rem" }}>Biblia RVR1960</h1>
        <p style={{ color: "#555", marginTop: 0 }}>
          Busca un versículo o usa las flechas ↑/↓ para navegar (cruza de capítulo en los
          bordes). El historial guarda solo los versículos buscados; navegar con las
          flechas no los registra. El botón «Abrir proyector» muestra el versículo actual
          en la pantalla <code>/proyector</code> (pestaña nueva, sincronizada en vivo).
        </p>
        <VerseForm onBuscar={buscar} cargando={cargando} />
        <div style={{ marginTop: "1.5rem" }}>
          <VerseDisplay versiculo={actual} error={error} cargando={cargando} />
        </div>
        <div style={{ marginTop: "1.5rem", display: "flex", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
          {/* FEAT-007: abre /proyector en pestaña nueva; el sync en vivo usa el
              evento `storage`, que solo se dispara entre pestañas del mismo origen. */}
          <button
            type="button"
            onClick={() => window.open("/proyector", "_blank", "noopener,noreferrer")}
            style={{ padding: "0.5rem 1.25rem", fontSize: "0.95rem", cursor: "pointer" }}
          >
            📽 Abrir proyector
          </button>
          <span style={{ color: "#888", fontSize: "0.85rem" }}>
            ↑ versículo anterior · ↓ versículo siguiente
          </span>
        </div>
      </section>
    </main>
  );
}