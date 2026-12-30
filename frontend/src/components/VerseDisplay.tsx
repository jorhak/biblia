"use client";

// FEAT-006: visualización del versículo actual y errores (AC2).
import type { Versiculo } from "@/lib/api";

type Props = {
  versiculo: Versiculo | null;
  error: string | null;
  cargando: boolean;
};

export default function VerseDisplay({ versiculo, error, cargando }: Props) {
  if (error) {
    return (
      <p role="alert" style={{ color: "#b00020", border: "1px solid #b00020", padding: "0.75rem", borderRadius: 4 }}>
        {error}
      </p>
    );
  }
  if (!versiculo) {
    return <p style={{ color: "#666" }}>Busca un versículo o usa las flechas ↑/↓ para navegar.</p>;
  }
  return (
    <article aria-live="polite" style={{ border: "1px solid #ddd", borderRadius: 4, padding: "1rem" }}>
      <header style={{ fontWeight: 700, marginBottom: "0.5rem" }}>
        {versiculo.libro} {versiculo.capitulo}:{versiculo.versiculo}
      </header>
      <p style={{ fontSize: "1.25rem", lineHeight: 1.6, margin: 0 }}>{versiculo.texto}</p>
      {cargando && <p style={{ color: "#666" }}>Cargando…</p>}
    </article>
  );
}