// FEAT-010: extracción del patrón FEAT-008 de apertura del proyector
// (spec D10). Antes vivía dentro de app/page.tsx; se centraliza aquí para
// reutilizarlo sin duplicar ~30 líneas (p. ej. desde /canciones).
// Sin cambio de comportamiento observable: misma ventana nombrada
// (proyectorBiblico, 1280×720) y misma estrategia de monitor secundario.

// FEAT-008: Window Multi-Screen API (getScreenDetails) es experimental y no
// está en los tipos de lib.dom de TypeScript; se tipa con un tipo mínimo
// explícito (mejor que @ts-ignore) para no usar `any` sin justificar.
type ScreenDetailsWindow = Window & {
  getScreenDetails?: () => Promise<{
    screens: Array<{
      isPrimary: boolean;
      availLeft: number;
      availTop: number;
      availWidth: number;
      availHeight: number;
    }>;
  }>;
};

/** FEAT-008: mueve/escala la ventana del proyector al monitor secundario.
 *  Devuelve "secundaria" si se localizó un monitor no primario,
 *  "sin-secundaria" si la Multi-Screen API no encuentra ninguno, o
 *  "sin-api" si el navegador no la expone (o denegó el permiso). El
 *  posicionamiento en sí puede seguir bloqueado por el navegador. */
async function moverAPantallaSecundaria(
  w: Window,
): Promise<"secundaria" | "sin-secundaria" | "sin-api"> {
  const win = window as ScreenDetailsWindow;
  if (typeof win.getScreenDetails !== "function") return "sin-api";
  try {
    const detalles = await win.getScreenDetails();
    const secundaria = detalles.screens.find((pantalla) => !pantalla.isPrimary);
    if (secundaria && !w.closed) {
      try {
        w.moveTo(secundaria.availLeft, secundaria.availTop);
        w.resizeTo(secundaria.availWidth, secundaria.availHeight);
      } catch {
        /* El navegador puede bloquear el posicionamiento; se queda donde lo colocó. */
      }
      return "secundaria";
    }
  } catch {
    /* Permiso de multi-pantalla denegado; fallback silencioso. */
    return "sin-api";
  }
  return "sin-secundaria";
}

/** Resultado de abrir la ventana proyector: "bloqueada" si el navegador impide
 *  la ventana emergente; el resto describe dónde quedó colocada. */
export type ResultadoApertura = "bloqueada" | "secundaria" | "sin-secundaria" | "sin-api";

/** FEAT-008/FEAT-010: abre la ventana proyector (nombrada, 1280×720) y la
 *  coloca en el monitor secundario si el navegador lo permite. Debe llamarse
 *  de forma síncrona dentro del gesto de clic para evitar el bloqueador de
 *  emergentes (window.open ocurre antes del primer await). */
export async function abrirProyector(): Promise<ResultadoApertura> {
  const w = window.open("/proyector", "proyectorBiblico", "popup=yes,width=1280,height=720");
  if (!w) return "bloqueada";
  return moverAPantallaSecundaria(w);
}