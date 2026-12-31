// FEAT-010: lógica PURA de búsqueda difusa coherente (MVC: capa de modelo;
// sin DOM, testeable con node). Spec D5: substring normalizado (base alta) +
// tolerancia a typos vía Damerau ≤1 ACOTADO a palabras de ≥4 letras.
// FEAT-017 reemplaza la decisión FEAT-010 D5: query vacía/solo espacios → []
// (el usuario pide que con el input en blanco no se muestre nada).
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

/** FEAT-017 (reemplaza FEAT-010 D5): búsqueda difusa coherente: filtra puntaje
 *  > 0 y ordena por puntaje desc (estable). Query vacía/solo espacios → []. */
export function buscarCanciones(q: string, lista: Cancion[]): Cancion[] {
  const qn = normalizarTexto(q).trim();
  if (!qn) return []; // FEAT-017: input en blanco no muestra resultados
  return lista
    .map((c) => ({ c, p: puntajeCancion(qn, c) }))
    .filter((x) => x.p > 0)
    .sort((a, b) => b.p - a.p)
    .map((x) => x.c);
}

/** FEAT-010/AC6: distancia Damerau-Levenshtein general, acotada a `max`
 *  (salida anticipada). La usa solo el aviso «¿querías decir…?» (AC6); la
 *  búsqueda real (buscarCanciones) sigue acotada a Damerau ≤1 (D5). */
function distanciaDamerau(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const lb = b.length;
  let prev = Array.from({ length: lb + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i += 1) {
    const curr = [i, ...Array.from({ length: lb }, () => 0)];
    for (let j = 1; j <= lb; j += 1) {
      const costo = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + costo);
      // Transposición de adyacentes (Damerau completo).
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        curr[j] = Math.min(curr[j], prev[j - 2] + 1);
      }
    }
    if (Math.min(...curr) > max) return max + 1;
    prev = curr;
  }
  return prev[lb];
}

/** FEAT-010/AC6: aviso «¿querías decir…?». Devuelve null si la query está
 *  vacía o la búsqueda ya tiene resultados; si no, el título más cercano
 *  (Damerau ≤2 por palabra, palabras ≥4 letras: mismo criterio de acotado
 *  que la búsqueda D5). La UI lo muestra SOLO con cero resultados. */
export function sugerirTitulo(q: string, lista: Cancion[]): string | null {
  const qn = normalizarTexto(q).trim();
  if (!qn || buscarCanciones(qn, lista).length > 0) return null;
  const tokensQ = qn.split(/\s+/).filter((w) => w.length >= 4);
  let mejor: { titulo: string; d: number } | null = null;
  for (const c of lista) {
    for (const t of normalizarTexto(c.titulo).split(/\s+/)) {
      if (t.length < 4) continue;
      for (const w of tokensQ) {
        const d = distanciaDamerau(w, t, 2);
        if (d <= 2 && (mejor === null || d < mejor.d)) mejor = { titulo: c.titulo, d };
      }
    }
  }
  return mejor?.titulo ?? null;
}