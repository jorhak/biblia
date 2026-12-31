"use client";

// FEAT-015: caja de vista previa del párrafo a proyectar en /canciones
// (spec docs/specs/FEAT-015-caja-preview-parrafo.md, D1-D6). Función pura
// de props, SIN estado propio: la fuente única de verdad es `useCanciones`
// (mismo `parrafos`/`indice` que la línea «Actual:» y /proyector), por eso
// la navegación originada en la ventana proyector se refleja en vivo (AC2).
// XSS se previene solo con el escaping de React (D6/AC6): prohibido
// cualquier sink de HTML crudo (inyección sin escapado). El hint del
// estado (a) NO usa el literal «Actual:» (D5: test-limpiar-e2e.ts:96-98).
type Props = {
  /** Párrafos de la canción (`useCanciones.parrafos`); [] si no hay canción
   *  o la letra está vacía (AC4). */
  parrafos: string[];
  /** Índice 0-based del párrafo actual; se acota en vista a [0, total−1]
   *  (defensa en profundidad del clamp de `restaurarActual`, AC5). */
  indice: number;
  /** Hay canción seleccionada (`actual !== null`): distingue el hint D4(a)
   *  (sin canción) del D4(b) (canción sin párrafos que proyectar). */
  hayCancion: boolean;
};

export default function PreviewParrafo({ parrafos, indice, hayCancion }: Props) {
  // D4(a): sin canción → hint gris (sin el literal «Actual:», D5).
  if (!hayCancion) {
    return (
      <p style={{ color: "#666" }}>
        Selecciona una canción para previsualizar el párrafo a proyectar.
      </p>
    );
  }
  // D4(b): canción cuya letra no genera párrafos (vacía/solo blancos, AC4).
  if (parrafos.length === 0) {
    return <p style={{ color: "#666" }}>Esta canción no tiene párrafos que proyectar.</p>;
  }
  // D4(c): contenido. Clamp defensivo del índice (AC5) y aria-live (AC7);
  // pre-line conserva los saltos internos del párrafo (precedente /proyector).
  const idx = Math.min(Math.max(indice, 0), parrafos.length - 1);
  return (
    <article
      aria-live="polite"
      style={{ border: "1px solid #ddd", borderRadius: 4, padding: "1rem", marginTop: "1rem" }}
    >
      <header style={{ color: "#666", fontSize: "0.85rem", marginBottom: "0.5rem" }}>
        Párrafo {idx + 1} de {parrafos.length}
      </header>
      <p style={{ fontSize: "1.25rem", lineHeight: 1.6, margin: 0, whiteSpace: "pre-line", overflowWrap: "anywhere" }}>
        {parrafos[idx]}
      </p>
    </article>
  );
}