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

/** FEAT-010: envelope del listado de canciones (mismo shape que /versiculos:
 *  {data, limit, offset, total, next_offset}; next_offset = offset + limit). */
export type ListadoCanciones = {
  data: Cancion[];
  limit: number;
  offset: number;
  total: number;
  next_offset: number;
};

/** FEAT-010: payload de alta de canción (cantante/anio opcionales según D3). */
export type NuevaCancion = {
  titulo: string;
  cantante?: string | null;
  genero: string;
  anio?: number | null;
  letra: string;
};

/** GET /canciones?genero=&limit=&offset= — listado paginado; genero inválido
 *  o fuera de rango → Error con el mensaje del backend (400). */
export async function fetchCanciones(
  opts: { genero?: string; limit?: number; offset?: number } = {},
): Promise<ListadoCanciones> {
  const q = new URLSearchParams();
  if (opts.genero) q.set("genero", opts.genero);
  q.set("limit", String(opts.limit ?? 100));
  q.set("offset", String(opts.offset ?? 0));
  const r = await fetch(`${API_BASE}/canciones?${q.toString()}`);
  if (!r.ok) throw new Error(await errorMessage(r));
  return r.json() as Promise<ListadoCanciones>;
}

/** GET /canciones/{id} — canción singular (envelope {data}). */
export async function fetchCancionById(id: number): Promise<Cancion> {
  const r = await fetch(`${API_BASE}/canciones/${id}`);
  if (!r.ok) throw new Error(await errorMessage(r));
  const body = (await r.json()) as { data?: Cancion };
  if (!body.data) throw new Error("respuesta inesperada del servidor");
  return body.data;
}

/** POST /canciones — alta validada; 400 con mensaje por campo, 413 si body
 *  supera 64 KiB (AC3/AC12; el servidor es autoritativo). Timeout cliente de
 *  10 s vía AbortController (D-SD-2); los errores HTTP se propagan intactos. */
export async function postCancion(nueva: NuevaCancion): Promise<Cancion> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10_000);
  let r: Response;
  try {
    r = await fetch(`${API_BASE}/canciones`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(nueva),
      signal: ctrl.signal,
    });
  } catch {
    throw new Error("el servidor no responde (timeout de 10 s)");
  } finally {
    clearTimeout(timer);
  }
  if (!r.ok) throw new Error(await errorMessage(r));
  const body = (await r.json()) as { data?: Cancion };
  if (!body.data) throw new Error("respuesta inesperada del servidor");
  return body.data;
}