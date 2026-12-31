"use client";

// FEAT-008/010: lienzo de proyección (/proyector) — ventana emergente tipo
// proyector: fondo negro, cursor oculto (doble clic lo alterna), aviso
// pulsante «Esperando versículo…». FEAT-010: además proyecta canciones por
// párrafo (modo "canciones": título + párrafo actual, navegable ↑/↓). Toda
// la lógica (sync en vivo por BroadcastChannel("proyectorBiblico") + respaldo
// `storage`, Escape y ↑/↓) vive en lib/useProyector.ts; esta página solo
// presenta (MVC).
import { useProyector } from "@/lib/useProyector";

export default function ProyectorPage() {
  const { modo, versiculo, cancion, conMouse, alternarCursor } = useProyector();

  return (
    <main
      onDoubleClick={alternarCursor}
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        background: "#000",
        color: "#fff",
        fontFamily: "Georgia, serif",
        padding: "2rem",
        textAlign: "center",
        overflow: "hidden",
        cursor: conMouse ? "auto" : "none",
      }}
    >
      <style>{`@keyframes pulso-proyector { 0%, 100% { opacity: .3 } 50% { opacity: 1 } }`}</style>
      {modo === "canciones" && cancion ? (
        <>
          <p
            style={{
              fontFamily: "system-ui, Arial, sans-serif",
              fontWeight: "bold",
              color: "#ffd54f",
              textTransform: "uppercase",
              letterSpacing: 1,
              marginBottom: "1.75rem",
              fontSize: "clamp(0.9rem, 2vw, 1.4rem)",
            }}
          >
            {cancion.titulo} · {cancion.indice + 1}/{cancion.parrafos.length}
          </p>
          <p style={{ fontSize: "clamp(1.5rem, 4vw, 3rem)", lineHeight: 1.5, maxWidth: "90vw", margin: 0, whiteSpace: "pre-line" }}>
            {cancion.parrafos[cancion.indice]}
          </p>
        </>
      ) : versiculo ? (
        <>
          <p
            style={{
              fontFamily: "system-ui, Arial, sans-serif",
              fontWeight: "bold",
              color: "#ffd54f",
              textTransform: "uppercase",
              letterSpacing: 1,
              marginBottom: "1.75rem",
              fontSize: "clamp(0.9rem, 2vw, 1.4rem)",
            }}
          >
            {versiculo.libro} {versiculo.capitulo}:{versiculo.versiculo}
          </p>
          <p style={{ fontSize: "clamp(1.5rem, 4vw, 3rem)", lineHeight: 1.5, maxWidth: "90vw", margin: 0 }}>
            “{versiculo.texto}”
          </p>
        </>
      ) : (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "0.75rem",
            color: "#888",
            fontFamily: "system-ui, Arial, sans-serif",
          }}
        >
          <span
            style={{
              width: 22,
              height: 22,
              borderRadius: "50%",
              background: "#333",
              animation: "pulso-proyector 1.6s ease-in-out infinite",
            }}
          />
          <span style={{ fontSize: "clamp(1rem, 2.5vw, 1.75rem)" }}>
            {modo === "canciones" ? "Esperando canción…" : "Esperando versículo…"}
          </span>
          <span style={{ fontSize: "0.9rem", color: "#777" }}>
            Doble clic para mostrar/ocultar el cursor · Escape vuelve al panel
          </span>
        </div>
      )}
    </main>
  );
}