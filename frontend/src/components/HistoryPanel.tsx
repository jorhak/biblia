"use client";

// FEAT-006: panel de historial (columna izquierda — AC4). Máximo 20
// entradas, más reciente primero; clic navega al versículo.
import type { Versiculo } from "@/lib/api";

type Props = {
  items: Versiculo[];
  onSelect: (v: Versiculo) => void;
  actual?: Versiculo | null;
};

export default function HistoryPanel({ items, onSelect, actual }: Props) {
  return (
    <aside
      aria-label="Historial de versículos"
      style={{
        width: 260,
        flexShrink: 0,
        borderRight: "1px solid #ccc",
        padding: "1rem",
        overflowY: "auto",
        maxHeight: "100vh",
      }}
    >
      <h2 style={{ fontSize: "1rem", margin: "0 0 0.5rem" }}>Historial</h2>
      {items.length === 0 && <p style={{ color: "#666" }}>Aún no hay versículos.</p>}
      <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
        {items.map((v) => {
          const esActual =
            actual &&
            actual.libro === v.libro &&
            actual.capitulo === v.capitulo &&
            actual.versiculo === v.versiculo;
          return (
            <li key={`${v.libro}/${v.capitulo}/${v.versiculo}`}>
              <button
                onClick={() => onSelect(v)}
                style={{
                  width: "100%",
                  textAlign: "left",
                  padding: "0.4rem 0.5rem",
                  marginBottom: 2,
                  cursor: "pointer",
                  background: esActual ? "#e8f0fe" : "transparent",
                  border: esActual ? "1px solid #4a7cf7" : "1px solid transparent",
                  borderRadius: 4,
                }}
              >
                {v.libro} {v.capitulo}:{v.versiculo}
              </button>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}