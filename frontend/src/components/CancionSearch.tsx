"use client";

// FEAT-010: búsqueda difusa coherente (AC6). Input controlado; los
// resultados salen de buscarCanciones (modelo puro, lib/busqueda): acentos,
// mayúsculas, substrings y typos ligeros (Damerau ≤1). Con cero resultados y
// candidato próximo se muestra el aviso «¿querías decir…?» (sugerirTitulo).
// Clic en un resultado selecciona la canción para proyectar (alcance 4).
import { useMemo, useState } from "react";
import type { Cancion } from "@/lib/api";
import { buscarCanciones, sugerirTitulo } from "@/lib/busqueda";

/** Tope de filas renderizadas: el catálogo puede llegar a 1000; la búsqueda
 *  es instantánea en cliente, así que se acota el DOM visible. */
const MAX_VISIBLE = 50;

type Props = {
  catalogo: Cancion[];
  onSelect: (c: Cancion) => void;
  cargando?: boolean;
  error?: string | null;
};

export default function CancionSearch({ catalogo, onSelect, cargando, error }: Props) {
  const [q, setQ] = useState("");
  const resultados = useMemo(() => buscarCanciones(q, catalogo), [q, catalogo]);
  // AC6: el aviso solo aplica con query no vacía y cero resultados.
  const sugerencia = useMemo(
    () => (q.trim() && resultados.length === 0 ? sugerirTitulo(q, catalogo) : null),
    [q, catalogo, resultados.length],
  );

  return (
    <div>
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Buscar por título, cantante o género…"
        aria-label="Buscar canciones"
        style={{ width: "100%", padding: "0.5rem", fontSize: "1rem", boxSizing: "border-box" }}
      />
      {cargando && <p style={{ color: "#666" }}>Cargando catálogo…</p>}
      {error && (
        <p role="alert" style={{ color: "#b71c1c" }}>
          {error}
        </p>
      )}
      {!cargando && !error && resultados.length === 0 && q.trim() && (
        <p style={{ color: "#666" }}>
          Sin resultados.
          {sugerencia && (
            <>
              {" "}
              ¿Querías decir{" "}
              <button
                type="button"
                onClick={() => setQ(sugerencia)}
                style={{
                  background: "none",
                  border: "none",
                  padding: 0,
                  cursor: "pointer",
                  color: "#1a3d8f",
                  textDecoration: "underline",
                  fontSize: "inherit",
                }}
              >
                «{sugerencia}»
              </button>
              ?
            </>
          )}
        </p>
      )}
      {/* FEAT-017: solo si el catálogo está realmente vacío (antes también se
          mostraba con input en blanco teniendo canciones: texto falso). */}
      {!cargando && !error && catalogo.length === 0 && (
        <p style={{ color: "#666" }}>Aún no hay canciones en el catálogo.</p>
      )}
      {resultados.length > 0 && (
        <>
          <p style={{ color: "#666", fontSize: "0.85rem" }}>
            {resultados.length} resultado{resultados.length === 1 ? "" : "s"}
            {resultados.length > MAX_VISIBLE && ` (mostrando ${MAX_VISIBLE})`}
          </p>
          <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {resultados.slice(0, MAX_VISIBLE).map((c) => {
              const meta = [c.cantante, c.genero, c.anio != null ? String(c.anio) : null]
                .filter((x): x is string => Boolean(x))
                .join(" · ");
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(c)}
                    title="Seleccionar para proyectar"
                    style={{
                      width: "100%",
                      textAlign: "left",
                      padding: "0.4rem 0.5rem",
                      marginBottom: 2,
                      cursor: "pointer",
                      background: "transparent",
                      border: "1px solid transparent",
                      borderRadius: 4,
                      // D-UI-1: títulos largos SIN espacios (dato vivo del
                      // catálogo) deben partirse, no ensanchar el documento.
                      overflowWrap: "anywhere",
                    }}
                  >
                    <strong>{c.titulo}</strong>
                    {meta && <span style={{ color: "#666", fontSize: "0.85rem" }}> — {meta}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}