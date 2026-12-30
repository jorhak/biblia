"use client";

// FEAT-006: formulario de búsqueda (inputs libro/capítulo/versículo — AC1).
import { useState, type FormEvent } from "react";

type Props = {
  onBuscar: (libro: string, capitulo: number, versiculo: number) => void;
  cargando: boolean;
};

export default function VerseForm({ onBuscar, cargando }: Props) {
  const [libro, setLibro] = useState("S. Juan");
  const [capitulo, setCapitulo] = useState("3");
  const [versiculo, setVersiculo] = useState("16");

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    const cap = Number.parseInt(capitulo, 10);
    const ver = Number.parseInt(versiculo, 10);
    if (!libro.trim() || !Number.isFinite(cap) || cap < 1) return;
    if (!Number.isFinite(ver) || ver < 1) return;
    onBuscar(libro, cap, ver);
  };

  const estiloInput = {
    padding: "0.5rem",
    fontSize: "1rem",
    border: "1px solid #999",
    borderRadius: 4,
  };

  return (
    <form onSubmit={enviar} style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
      <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        Libro
        <input
          value={libro}
          onChange={(e) => setLibro(e.target.value)}
          placeholder="p. ej. S. Juan"
          style={{ ...estiloInput, minWidth: 180 }}
        />
      </label>
      <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        Capítulo
        <input
          type="number"
          min={1}
          value={capitulo}
          onChange={(e) => setCapitulo(e.target.value)}
          style={{ ...estiloInput, width: 90 }}
        />
      </label>
      <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        Versículo
        <input
          type="number"
          min={1}
          value={versiculo}
          onChange={(e) => setVersiculo(e.target.value)}
          style={{ ...estiloInput, width: 90 }}
        />
      </label>
      <button type="submit" disabled={cargando} style={{ alignSelf: "flex-end", padding: "0.5rem 1.25rem" }}>
        {cargando ? "Buscando…" : "Buscar"}
      </button>
    </form>
  );
}