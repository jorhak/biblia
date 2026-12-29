/**
 * OpenCode Plugin: Software Factory Hooks
 * Implementa compuertas de seguridad previas a ejecución y validación ligera post-edición.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { extname } from "node:path";

const DENY_PATTERNS = [
  { re: /\brm\s+-rf\s+\/(?:\s|$)/, reason: "Bloqueado: rm -rf sobre la raíz del sistema." },
  { re: /\bmkfs\./, reason: "Bloqueado: formateo de sistema de archivos." },
  { re: /\bdd\s+if=.*\bof=\/dev\//, reason: "Bloqueado: escritura directa a dispositivo de bloque." },
];

const ALLOWED_GIT_SUBCOMMANDS = new Set(["init", "status", "add", "commit", "log", "branch", "checkout"]);

export const SoftwareFactoryHooks = async ({ client }) => {
  return {
    "tool.execute.before": async (input, output) => {
      if (input.tool !== "bash") return;
      const command = output?.args?.command ?? "";
      for (const { re, reason } of DENY_PATTERNS) {
        if (re.test(command)) {
          throw new Error(`[SoftwareFactory Safety Gate] ${reason}`);
        }
      }
      for (const segment of command.split(/(?:&&|\|\||[;|])/)) {
        const match = segment.match(/^\s*(?:sudo\s+)?git\s+([a-zA-Z0-9-]+)/);
        if (match && !ALLOWED_GIT_SUBCOMMANDS.has(match[1])) {
          throw new Error(
            `[SoftwareFactory Git Gate] Subcomando git '${match[1]}' no permitido. Permitidos: status, add, commit, log -n, commit --amend, branch, checkout.`
          );
        }
      }
    },

    "tool.execute.after": async (input, output) => {
      if (input.tool !== "write" && input.tool !== "edit") return;
      const filePath = output?.args?.filePath ?? input?.args?.filePath;
      if (!filePath) return;

      const ext = extname(filePath).toLowerCase();
      try {
        if (ext === ".json") {
          JSON.parse(readFileSync(filePath, "utf8"));
        } else if (ext === ".py") {
          execFileSync("python3", ["-m", "py_compile", filePath], { stdio: "pipe" });
        } else if (ext === ".sh") {
          execFileSync("bash", ["-n", filePath], { stdio: "pipe" });
        } else if (ext === ".go") {
          execFileSync("gofmt", ["-l", filePath], { stdio: "pipe" });
        } else if (ext === ".drawio" || ext === ".dio") {
          execFileSync("python3", ["-c", "import sys,xml.etree.ElementTree as ET; ET.parse(sys.argv[1])", filePath], { stdio: "pipe" });
        }
      } catch (err) {
        await client?.app?.log?.({
          body: {
            service: "software-factory-hooks",
            level: "warn",
            message: `Validación post-edición fallida en ${filePath}: ${err.message}`,
          },
        });
      }
    },
  };
};
