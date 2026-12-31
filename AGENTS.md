# Software Factory — Guía de Orquestación y Reglas del Proyecto

Este repositorio opera bajo la estrategia de **Software Factory** basada en la configuración de `~/.config/opencode/opencode.json` (proveedor `ollama-aws`), extendida con roles de arquitectura y revisión.

## Stack Tecnológico y Herramientas

- **Backend**: **Go (Golang)** (`gofmt`, `go vet ./...`, `go test ./...`).
- **Frontend**: **Next.js** (React/TypeScript, `npm run lint`, `npm run build`, pruebas del proyecto). Todo componente UI reutilizable debe consultarse y registrarse en `frontend/src/components/REGISTRY.md` (skill `frontend-component-reuse`) para evitar duplicación.
- **Skills para tareas repetitivas**: Si una tarea o flujo se repite entre features, debe encapsularse como skill en `.agents/skills/<nombre>/SKILL.md` (compartida automáticamente con `.opencode/skills`).
- **Arquitectura**: **MVC (Modelo-Vista-Controlador)** — separación estricta entre Modelos (datos y lógica de dominio), Vistas (UI en Next.js) y Controladores (handlers/orquestación en Go).
- **Seguridad**: Validación obligatoria contra el **OWASP Top 10**.
- **Diagramas**: **draw.io** (archivos `.drawio` en XML versionables en el repositorio).
- **Documentación**: **Obsidian** (bóveda/carpeta en Markdown con frontmatter YAML y wikilinks `[[...]]` para documentación técnica, manual de usuario y guía de instalación).

## Flujo Git (Gitflow) y Comandos Permitidos

- **Metodología**: **Gitflow** con ramas `main` (producción), `qa` (calidad/pre-producción), `develop` (integración), `feature/<FEAT-ID>-<slug>`, `release/*` y `hotfix/*`.
- **Reglas de integración**:
  - `feature/*` puede integrarse mediante `git merge --no-ff` hacia `develop` y `qa`.
  - **Prohibido** hacer `merge` directo de `develop` o `qa` hacia `main`.
  - Toda integración hacia `main` debe realizarse únicamente mediante **Pull Request** aprobado (tras pasar `@test` y `@reviewer`).
- **Comandos Git permitidos**: **todos** los subcomandos de Git están permitidos por el plugin `software-factory-hooks` (instrucción del usuario, 2026-12-30). Única excepción bloqueada por compuerta: `push` desde `develop` o `qa` hacia `main` (forms `develop:main`, `qa:refs/heads/main`, etc.). La integración hacia `main` debe hacerse siempre mediante PR aprobado; los merges `--no-ff feature/*` siguen dirigiéndose solo a `develop` o `qa`.
- **Estándar de Tamaño de Pull Request (anti-fatiga visual)**:
  - Máximo **400 líneas** modificadas por PR (`adiciones + eliminaciones`, excluyendo lockfiles/datos/diagramas y harnesses de prueba `frontend/scripts/*`, excluidos por decisión del usuario 2026-12-31; estos mantienen el límite de 150 líneas por archivo).
  - Máximo **150 líneas** de diff por archivo y **300 líneas** totales por archivo fuente (`.go`, `.ts`, `.tsx`, `.js`, `.py`, `.sh`).
  - Máximo **50 líneas** por función/método.
  - Verificación obligatoria con `python3 .software-factory/pr_check.py` antes de abrir un Pull Request hacia `main`; si excede el estándar, dividir en features/PRs más pequeños.

## Trazabilidad e Identificadores del Pipeline

- Cada ejecución del pipeline genera un **Feature ID** (`FEAT-NNN`) y un **Run ID** (`SF-YYYYMMDD-NNN`), creando su rama `feature/<FEAT-ID>-<slug>` desde `develop`.
- El estado de cada fase (`spec`, `research`, `test_first`, `implement`, `verify_parallel`, `review`) se registra en `.software-factory/runs/<RUN_ID>.json` y se resume en `.software-factory/STATUS.md` usando `python3 .software-factory/trace.py`.
- Si una fase falla o `@reviewer` emite `CHANGES_REQUESTED`, el registro guarda exactamente **en qué fase se detuvo**, el **motivo de falla** y la **marca de tiempo** antes de volver a `implement`.

## Roles y Modelos

| Rol | Modo | Modelo | Responsabilidad |
| :--- | :--- | :--- | :--- |
| **orquestador** | `primary` | `ollama-aws/qwen4:latest` | Planifica tareas, descompone en unidades atómicas, delega y coordina el pipeline. No escribe código directamente si puede delegarlo. |
| **architect** | `subagent` | `ollama-aws/qwen4:latest` | Define especificaciones técnicas, contratos, criterios de aceptación y plan de descomposición antes de implementar. |
| **research** | `subagent` | `ollama-aws/qwen4:latest` | Investiga documentación, APIs, patrones y código existente. Devuelve resúmenes concisos con fuentes citadas (`archivo:línea` o URL). No escribe código de producción. |
| **test** | `subagent` | `ollama-aws/qwen4:latest` | Diseña casos de prueba (incluyendo borde y error), ejecuta la suite y reporta fallos con pasos de reproducción. Criterio adversarial. |
| **implement** | `subagent` | `ollama-aws/qwen4:latest` | Escribe y refactoriza código de producción limpio siguiendo el plan y las convenciones del repo. Lee antes de escribir. |
| **reviewer** | `subagent` | `ollama-aws/qwen4:latest` | Audita calidad, seguridad, cumplimiento de la especificación y cobertura de pruebas antes de cerrar la entrega. |

## Pipeline de Software Factory

Todo cambio no trivial sigue este flujo con compuertas de calidad (*quality gates*) y bucle de retroalimentación:

1. **Spec (`architect`)**: Definir alcance, criterios de aceptación y tareas atómicas.
2. **Research (`research`)**: Mapear archivos afectados, dependencias y restricciones con citas exactas.
3. **Test-First (`test`)**: Definir o preparar pruebas que validen los criterios de aceptación y casos borde.
4. **Implement (`implement`)**: Ejecutar la implementación mínima y limpia por tarea atómica.
5. **Verify & Auditorías en Paralelo (`test`)**: Ejecutar la suite de pruebas y lanzar en paralelo 6 verificaciones especializadas:
   - **Seguridad**
   - **UX** (Experiencia de usuario)
   - **UI** (Interfaz de usuario)
   - **Arquitectura**
   - **System Design**
   - **Patrones de Diseño**
6. **Review Gate (`reviewer`)**: Evaluar si se cumplió con lo especificado y emitir `APPROVE` o `CHANGES_REQUESTED`.
   - **Bucle de corrección**: Si `reviewer` emite `CHANGES_REQUESTED`, el flujo vuelve a **Implement (`implement`)** → **Verify & Auditorías en Paralelo (`test`)** → **Review Gate (`reviewer`)** hasta obtener `APPROVE`.

## Reglas Operativas

- **Sin suposiciones sin verificar**: Leer archivos antes de modificarlos; citar rutas y líneas exactas.
- **Cambios atómicos**: Un cambio por responsabilidad; no mezclar refactors no solicitados.
- **Seguridad**: Nunca ejecutar comandos destructivos sin confirmación explícita ni introducir dependencias sin justificación.
- **Trazabilidad**: Cada entrega debe indicar qué se cambió, cómo se verificó y el resultado real de las pruebas.
