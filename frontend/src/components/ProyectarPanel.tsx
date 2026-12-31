"use client";

// FEAT-010: panel izquierdo «a proyectar» (columna, patrón HistoryPanel).
// Máximo 20 canciones, más reciente primero; clic la selecciona para
// proyectar. El botón «Limpiar panel» pide confirmación (window.confirm
// vive aquí, no en el hook — patrón HistoryPanel.tsx:23). La expiración
// automática de 6 h la gestiona useCanciones (D7/AC8), no la vista.
import type { Cancion } from "@/lib/api";

type Props = {
  items: Cancion[];
  onSelect: (c: Cancion) => void;
  actual?: Cancion | null;
  /** Si se define, muestra el botón «Limpiar panel» (con entradas). */
  onLimpiar?: () => void;
};

/** FEAT-010: botón «Limpiar panel» con confirmación previa. */
function BotonLimpiar({ onLimpiar }: { onLimpiar: () => void }) {
  return (
    <button
      type="button"
      onClick={() => {
        if (typeof window !== "undefined" && !window.confirm("¿Vaciar el panel «a proyectar»?")) return;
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
      🗑 Limpiar panel
    </button>
  );
}

export default function ProyectarPanel({ items, onSelect, actual, onLimpiar }: Props) {
  return (
    <aside
      aria-label="Canciones a proyectar"
      style={{
        width: 260,
        flexShrink: 0,
        borderRight: "1px solid #ccc",
        padding: "1rem",
        overflowY: "auto",
        maxHeight: "100vh",
      }}
    >
      <h2 style={{ fontSize: "1rem", margin: "0 0 0.5rem" }}>A proyectar</h2>
      {/* El botón solo se muestra si hay entradas que limpiar. */}
      {onLimpiar && items.length > 0 && <BotonLimpiar onLimpiar={onLimpiar} />}
      {items.length === 0 && <p style={{ color: "#666" }}>Aún no hay canciones.</p>}
      <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
        {items.map((c) => {
          const esActual = actual && actual.id === c.id;
          return (
            <li key={c.id}>
              <button
                onClick={() => onSelect(c)}
                style={{
                  width: "100%",
                  textAlign: "left",
                  padding: "0.4rem 0.5rem",
                  marginBottom: 2,
                  cursor: "pointer",
                  background: esActual ? "#e8f0fe" : "transparent",
                  border: esActual ? "1px solid #4a7cf7" : "1px solid transparent",
                  borderRadius: 4,
                  overflowWrap: "anywhere",
                }}
              >
                {c.titulo}
                {c.cantante && (
                  <span style={{ color: "#666", fontSize: "0.85rem" }}> — {c.cantante}</span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}