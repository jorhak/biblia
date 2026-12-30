// FEAT-010: lógica PURA de búsqueda difusa coherente (MVC: capa de modelo;
// sin DOM, testeable con node). Spec D5: substring normalizado (base alta) +
// tolerancia a typos vía Damerau ≤1 ACOTADO a palabras de ≥4 letras; query
// vacía → lista completa (coherente, no forzoso).
import type { Cancion } from "./api";

/** FEAT-010: NFD + strip de diacríticos + lowercase; conserva espacios internos. */
export function normalizarTexto(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/** FEAT-010: pesos por campo (D5): título pesa doble que cantante; género el
 *  menor. El match por typo vale la mitad del match por substring. */
const PESOS = {
  titulo: { substr: 100, typo: 50 },
  cantante: { substr: 50, typo: 25 },
  genero: { substr: 10, typo: 5 },
} as const;

type PesoCampo = { substr: number; typo: number };

/** FEAT-010: distancia Damerau-Levenshtein ≤1 (sustitución, inserción,
 *  borrado o transposición de adyacentes). Acotado: devuelve false en cuanto
 *  excede 1 edición. */
function esDamerau1(a: string, b: string): boolean {
  if (a === b) return true;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  if (la === lb) {
    const dif: number[] = [];
    for (let i = 0; i < la; i += 1) if (a[i] !== b[i]) dif.push(i);
    if (dif.length <= 1) return true; // 1 sustitución
    // 2 diferencias sólo si son una transposición de adyacentes
    return (
      dif.length === 2 &&
      dif[1] === dif[0] + 1 &&
      a[dif[0]] === b[dif[1]] &&
      a[dif[1]] === b[dif[0]]
    );
  }
  // Inserción/borrado: una palabra se obtiene de la otra quitando 1 carácter.
  const [larga, corta] = la > lb ? [a, b] : [b, a];
  let i = 0;
  let j = 0;
  let sobo = false;
  while (i < larga.length && j < corta.length) {
    if (larga[i] === corta[j]) {
      i += 1;
      j += 1;
    } else if (!sobo) {
      sobo = true;
      i += 1;
    } else {
      return false;
    }
  }
  return true; // el resto de `larga` es como máximo 1 carácter
}

/** FEAT-010: puntaje de un campo: substring normalizado → base alta; sin
 *  substring, tolera 1 edición de Damerau sólo entre palabras de ≥4 letras. */
function puntajeCampo(qn: string, campo: string, p: PesoCampo): number {
  const cn = normalizarTexto(campo);
  if (!cn) return 0;
  if (cn.includes(qn)) return p.substr;
  const palabrasQ = qn.split(/\s+/).filter(Boolean);
  const tokens = cn.split(/\s+/).filter(Boolean);
  for (const w of palabrasQ) {
    if (w.length < 4) continue; // D5: sin tolerancia en palabras cortas
    for (const t of tokens) {
      if (t.length < 4) continue;
      if (esDamerau1(w, t)) return p.typo;
    }
  }
  return 0;
}

/** FEAT-010: puntaje total de una canción para una query; 0 = sin match. */
export function puntajeCancion(q: string, c: Cancion): number {
  const qn = normalizarTexto(q).trim();
  if (!qn) return 1; // query vacía: toda canción coincide (coherente)
  return (
    puntajeCampo(qn, c.titulo, PESOS.titulo) +
    puntajeCampo(qn, c.cantante ?? "", PESOS.cantante) +
    puntajeCampo(qn, c.genero, PESOS.genero)
  );
}

/** FEAT-010: búsqueda difusa coherente: filtra puntaje > 0 y ordena por
 *  puntaje desc (estable). Query vacía/solo espacios → lista completa. */
export function buscarCanciones(q: string, lista: Cancion[]): Cancion[] {
  const qn = normalizarTexto(q).trim();
  if (!qn) return [...lista];
  return lista
    .map((c) => ({ c, p: puntajeCancion(qn, c) }))
    .filter((x) => x.p > 0)
    .sort((a, b) => b.p - a.p)
    .map((x) => x.c);
}