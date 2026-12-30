// FEAT-006: capa de datos cliente contra la API Go (:8080).
// MVC: los componentes nunca llaman a fetch directamente; usan esta capa.

export type Versiculo = {
  libro: string;
  capitulo: number;
  versiculo: number;
  texto: string;
};

/** FEAT-010: canción tal como la sirve el backend (envelope {data}). */
export type Cancion = {
  id: number;
  titulo: string;
  cantante: string | null;
  genero: string;
  anio: number | null;
  letra: string;
};

export const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080";

async function errorMessage(r: Response): Promise<string> {
  try {
    const body = await r.json();
    return (body?.error?.message as string) ?? r.statusText;
  } catch {
    return r.statusText;
  }
}

/** GET /versiculo/{libro}/{capitulo}/{versiculo} — versículo singular. */
export async function fetchVersiculo(
  libro: string,
  capitulo: number,
  versiculo: number,
): Promise<Versiculo> {
  const url = `${API_BASE}/versiculo/${encodeURIComponent(libro)}/${capitulo}/${versiculo}`;
  const r = await fetch(url);
  if (!r.ok) throw new Error(await errorMessage(r));
  return r.json() as Promise<Versiculo>;
}

/** GET /versiculos/{libro}/{capitulo} — versículos del capítulo (envelope
 *  {libro, capitulo, versiculos}; el backend responde 404 si no existe). */
export async function fetchCapitulo(libro: string, capitulo: number): Promise<Versiculo[]> {
  const url = `${API_BASE}/versiculos/${encodeURIComponent(libro)}/${capitulo}`;
  const r = await fetch(url);
  if (!r.ok) throw new Error(await errorMessage(r));
  const body = (await r.json()) as { versiculos?: Versiculo[] };
  return body.versiculos ?? [];
}