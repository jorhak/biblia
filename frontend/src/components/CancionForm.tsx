"use client";

// FEAT-011: formulario de alta de canciones — columna derecha de /canciones
// (spec D1/AC2). La validación cliente es mínima (HTML5 required/maxlength);
// el servidor es autoritativo (AC5). El envío pasa por el controlador cliente
// (useCanciones.crear → api.postCancion); nunca fetch directo (AC3/MVC).
import { useState, type CSSProperties, type FormEvent } from "react";
import { type NuevaCancion } from "@/lib/api";
import { GENEROS_CANCION } from "@/lib/cancionEstado";

type Props = {
  onGuardar: (nueva: NuevaCancion) => Promise<void>;
};

const estiloInput = {
  padding: "0.5rem",
  fontSize: "1rem",
  border: "1px solid #999",
  borderRadius: 4,
  width: "100%",
  boxSizing: "border-box" as const,
};

const estiloCampo: CSSProperties = { display: "flex", flexDirection: "column", gap: 4 };

export default function CancionForm({ onGuardar }: Props) {
  const [titulo, setTitulo] = useState("");
  const [cantante, setCantante] = useState("");
  const [genero, setGenero] = useState("");
  const [anio, setAnio] = useState("");
  const [letra, setLetra] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [errorServidor, setErrorServidor] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  // FEAT-011/D5: el año se acota al mismo rango que el servidor (1000..hoy+1).
  const anioMax = new Date().getFullYear() + 1;

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (guardando) return;
    setGuardando(true);
    setErrorServidor(null);
    setOk(null);
    const anioNum = anio.trim() === "" ? null : Number.parseInt(anio, 10);
    const payload: NuevaCancion = {
      titulo: titulo.trim(),
      cantante: cantante.trim() === "" ? null : cantante.trim(),
      genero,
      anio: anioNum !== null && Number.isFinite(anioNum) ? anioNum : null,
      letra: letra.trim(),
    };
    try {
      await onGuardar(payload);
      // AC4: éxito → resetear formulario y confirmar con aria-live.
      setTitulo("");
      setCantante("");
      setGenero("");
      setAnio("");
      setLetra("");
      setOk(`Canción «${payload.titulo}» guardada.`);
    } catch (err) {
      // AC5: el mensaje del servidor es autoritativo; solo se muestra.
      setErrorServidor(err instanceof Error ? err.message : "Error desconocido");
      setOk(null);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <form
      onSubmit={enviar}
      style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}
    >
      <h2 style={{ fontSize: "1.1rem", margin: 0 }}>Nueva canción</h2>
      <label style={estiloCampo}>
        Título
        <input
          value={titulo}
          onChange={(e) => setTitulo(e.target.value)}
          required
          maxLength={200}
          placeholder="Título de la canción"
          style={estiloInput}
        />
      </label>
      <label style={estiloCampo}>
        Cantante
        <input
          value={cantante}
          onChange={(e) => setCantante(e.target.value)}
          maxLength={200}
          placeholder="Opcional"
          style={estiloInput}
        />
      </label>
      <label style={estiloCampo}>
        Género
        <select
          value={genero}
          onChange={(e) => setGenero(e.target.value)}
          required
          style={estiloInput}
        >
          <option value="" disabled>
            — género —
          </option>
          {GENEROS_CANCION.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>
      </label>
      <label style={estiloCampo}>
        Año
        <input
          type="number"
          value={anio}
          onChange={(e) => setAnio(e.target.value)}
          min={1000}
          max={anioMax}
          placeholder={`1000–${anioMax}`}
          style={estiloInput}
        />
      </label>
      <label style={estiloCampo}>
        Letra
        <textarea
          value={letra}
          onChange={(e) => setLetra(e.target.value)}
          required
          maxLength={20000}
          rows={8}
          placeholder="Cada salto de línea define un párrafo"
          style={{ ...estiloInput, resize: "vertical" }}
        />
      </label>
      <button
        type="submit"
        disabled={guardando}
        style={{
          padding: "0.5rem 1.25rem",
          fontSize: "0.95rem",
          cursor: guardando ? "default" : "pointer",
        }}
      >
        {guardando ? "Guardando…" : "Guardar"}
      </button>
      <span aria-live="polite" style={{ color: "#2e7d32", fontSize: "0.85rem" }}>
        {ok}
      </span>
      {errorServidor && (
        <span role="alert" style={{ color: "#b71c1c", fontSize: "0.85rem" }}>
          {errorServidor}
        </span>
      )}
    </form>
  );
}