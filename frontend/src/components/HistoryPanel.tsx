"use client";

// FEAT-006: panel de historial (columna izquierda — AC4). Máximo 20
// entradas, más reciente primero; clic navega al versículo.
// FEAT-009: botón «Eliminar historial» (prop opcional onLimpiar), visible
// solo cuando hay entradas; las entradas además expiran solas a las 6 h.
import type { Versiculo } from "@/lib/api";

type Props = {
  items: Versiculo[];
  onSelect: (v: Versiculo) => void;
  actual?: Versiculo | null;
  /** FEAT-009: si se define, muestra el botón «Eliminar historial». */
  onLimpiar?: () => void;
};

/** FEAT-009: botón «Eliminar historial» con confirmación previa. */
function BotonLimpiar({ onLimpiar }: { onLimpiar: () => void }) {
  return (
    <button
      type="button"
      onClick={() => {
        if (typeof window !== "undefined" && !window.confirm("¿Eliminar todo el historial?")) return;
        onLimpiar();
      }}
      style={{
        display: "block",
        width: "100%",
        padding: "0.4rem 0.5rem",
        marginBottom: "0.5rem",
        cursor: "pointer",
        fontSize: "0.85rem",
      }}
    >
      🗑 Eliminar historial
    </button>
  );
}

export default function HistoryPanel({ items, onSelect, actual, onLimpiar }: Props) {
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
      {/* FEAT-009: el botón solo se muestra si hay entradas que limpiar. */}
      {onLimpiar && items.length > 0 && <BotonLimpiar onLimpiar={onLimpiar} />}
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