/**
 * OpenCode Plugin (V2): Software Factory Hooks
 * Implementa compuertas de seguridad previas a ejecución y validación ligera post-edición.
 *
 * Contrato V2: export default Plugin.define({ id, setup(ctx) {...} })
 * Mapeo V1→V2:
 *   tool.execute.before/after  -> ctx.tool.hook("execute.before"/"execute.after")
 *   (input, output)            -> (event) con event.tool y event.input
 */
import { Plugin } from "@opencode/plugin";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { extname } from "node:path";

const DENY_PATTERNS = [
  { re: /\brm\s+-rf\s+\/(?:\s|$)/, reason: "Bloqueado: rm -rf sobre la raíz del sistema." },
  { re: /\bmkfs\./, reason: "Bloqueado: formateo de sistema de archivos." },
  { re: /\bdd\s+if=.*\bof=\/dev\//, reason: "Bloqueado: escritura directa a dispositivo de bloque." },
];

// "push" añadido con confirmación explícita del usuario (FEAT-005, 2026-12-30);
// el push directo a main sigue bloqueado por la compuerta dedicada más abajo.
const ALLOWED_GIT_SUBCOMMANDS = new Set(["init", "status", "add", "commit", "log", "diff", "branch", "checkout", "merge", "push"]);

function validateJson(filePath) {
  try {
    JSON.parse(readFileSync(filePath, "utf8"));
    return null;
  } catch (error) {
    return `JSON inválido: ${error.message}`;
  }
}

function validatePython(filePath) {
  try {
    execFileSync("python3", ["-m", "py_compile", filePath], { stdio: "pipe" });
    return null;
  } catch (error) {
    return `Python inválido: ${String(error.stderr || error.message).split("\n").slice(-1)[0]}`;
  }
}

function validateGo(filePath) {
  try {
    execFileSync("gofmt", ["-e", filePath], { stdio: "pipe" });
    return null;
  } catch (error) {
    return `Go inválido: ${String(error.stderr || error.message).split("\n").slice(-1)[0]}`;
  }
}

function validateShell(filePath) {
  try {
    execFileSync("bash", ["-n", filePath], { stdio: "pipe" });
    return null;
  } catch (error) {
    return `Shell inválido: ${String(error.stderr || error.message).split("\n").slice(-1)[0]}`;
  }
}

function validateDrawio(filePath) {
  try {
    const content = readFileSync(filePath, "utf8");
    if (!content.trim()) return "draw.io vacío.";
    if (content.trimStart().startsWith("<mxfile") && !/<\/mxfile>/.test(content)) return "draw.io: falta la etiqueta de cierre </mxfile>.";
    if (!/<(mxGraphModel|object)/.test(content)) return "draw.io: no contiene un grafo (mxGraphModel u object).";
    return null;
  } catch (error) {
    return `draw.io inválido: ${error.message}`;
  }
}

function log(ctx, level, message) {
  // La API de logging de V1 (client.app.log) no está disponible en hooks V2;
  // se usa la API de la instancia de ctx si existe, con degradación silenciosa.
  const api = ctx?.client ?? ctx;
  api?.app?.log?.(level, message);
}

export default Plugin.define({
  id: "software-factory-hooks",
  setup(ctx) {
    ctx.tool.hook("execute.before", (event) => {
      if (event.tool !== "bash" && event.tool !== "shell") return;
      const command = event.input?.command ?? "";

      for (const { re, reason } of DENY_PATTERNS) {
        if (re.test(command)) {
          throw new Error(`[SoftwareFactory Safety Gate] ${reason}`);
        }
      }

      const gitMatch = command.match(/\bgit\s+(\w+)/);
      if (gitMatch && !ALLOWED_GIT_SUBCOMMANDS.has(gitMatch[1])) {
        throw new Error(`[SoftwareFactory Git Flow] Solo se permiten subcomandos de Git seguros: ${[...ALLOWED_GIT_SUBCOMMANDS].join(", ")}.`);
      }

      // Solo se bloquea cuando el DESTINO REAL del merge es main/origin/main (fix Error #7:
      // el regex anterior escaneaba toda la cadena y daba falso positivo con rutas como backend/main.go).
      if (/\bgit\s+merge\s+(?:--[\w-]+(?:\s[\w.\/-]+)?\s+)*(?:origin\/)?main\b/.test(command)) {
        throw new Error("[SoftwareFactory Git Flow] Prohibido merge directo a main. Usa PR desde release/* o hotfix/*.");
      }

      if (/\bgit\s+push\s+.*\bmain\b/.test(command) && !/\bgit\s+push\s+.*\b--delete\b/.test(command)) {
        throw new Error("[SoftwareFactory Git Flow] Prohibido push directo a main.");
      }

      if (/\bgit\s+reset\s+--hard/.test(command) || /\bgit\s+clean\s+-f/.test(command)) {
        throw new Error("[SoftwareFactory Safety Gate] Bloqueado: comando Git destructivo (reset --hard / clean -f).");
      }
    });

    ctx.tool.hook("execute.after", (event) => {
      if (event.tool !== "write" && event.tool !== "edit") return;
      const filePath = event.input?.filePath;
      if (!filePath) return;

      const ext = extname(filePath).toLowerCase();
      let error = null;

      if (ext === ".json") {
        error = validateJson(filePath);
      } else if (ext === ".py") {
        error = validatePython(filePath);
      } else if (ext === ".go") {
        error = validateGo(filePath);
      } else if (ext === ".sh") {
        error = validateShell(filePath);
      } else if (ext === ".drawio" || ext === ".dio") {
        error = validateDrawio(filePath);
      }

      if (error) {
        log(ctx, "WARN", `[SoftwareFactory Post-Edit] ${error} (archivo: ${filePath})`);
      }
    });
  },
});
