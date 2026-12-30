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
          bordes). La segunda pantalla <code>/proyector</code> sigue el versículo actual.
        </p>
        <VerseForm onBuscar={buscar} cargando={cargando} />
        <div style={{ marginTop: "1.5rem" }}>
          <VerseDisplay versiculo={actual} error={error} cargando={cargando} />
        </div>
        <p style={{ color: "#888", fontSize: "0.85rem" }}>
          ↑ versículo anterior · ↓ versículo siguiente
        </p>
      </section>
    </main>
  );
}