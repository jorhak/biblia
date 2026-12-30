"use client";

// FEAT-006: pantalla de proyección (/proyector) para proyector/monitor
// externo. Muestra en grande el versículo actual; se sincroniza en vivo
// con la pestaña principal mediante el evento `storage` de localStorage.
import { useEffect, useState } from "react";
import type { Versiculo } from "@/lib/api";

const ACTUAL_KEY = "biblia:actual";

export default function ProyectorPage() {
  const [versiculo, setVersiculo] = useState<Versiculo | null>(null);

  useEffect(() => {
    const leer = (): Versiculo | null => {
      try {
        return JSON.parse(window.localStorage.getItem(ACTUAL_KEY) ?? "") as Versiculo | null;
      } catch {
        return null;
      }
    };
    setVersiculo(leer());
    const onStorage = (e: StorageEvent) => {
      if (e.key === ACTUAL_KEY) setVersiculo(leer());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        background: "#101014",
        color: "#f5f5f5",
        fontFamily: "Georgia, serif",
        padding: "2rem",
        textAlign: "center",
      }}
    >
      {versiculo ? (
        <>
          <p style={{ fontSize: "clamp(1.5rem, 4vw, 3rem)", lineHeight: 1.5, maxWidth: "90vw", margin: 0 }}>
            “{versiculo.texto}”
          </p>
          <p style={{ fontSize: "clamp(1rem, 2.5vw, 1.75rem)", color: "#aaa", marginTop: "2rem" }}>
            {versiculo.libro} {versiculo.capitulo}:{versiculo.versiculo}
          </p>
        </>
      ) : (
        <p style={{ fontSize: "clamp(1rem, 2.5vw, 1.75rem)", color: "#888" }}>
          Esperando versículo… abre la pantalla principal y busca uno.
        </p>
      )}
    </main>
  );
}