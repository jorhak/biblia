---
name: docs-update-after-merge
description: >-
  Actualiza la documentación después de hacer merge de una feature a develop/qa,
  solo cuando existan cambios que deban representarse en los docs. Úsala como
  compuerta final de cada integración Gitflow antes de borrar la rama feature.
---

# Actualizar Documentación tras Merge a develop/qa

Garantiza que la documentación refleje el estado real del código después de integrar
una feature. Regla de oro: **los docs se actualizan por cambios, no por costumbre** —
si no hay nada que representar, se registra la decisión y no se toca nada.

## Cuándo aplicar

- Después de `git merge --no-ff feature/*` hacia `develop` y/o `qa`.
- Antes de borrar la rama feature y de cerrar el run en `trace.py`.
- Cuando `@reviewer` apruebe y el código ya esté integrado.

## Inventario de documentación (qué representa cada archivo)

| Archivo | Debe reflejar |
| :--- | :--- |
| `docs/instalacion.md` | Orden de arranque de servicios, puertos, conflictos y comandos verificados. |
| `docs/manual-usuario.md` | Uso funcional de la API con ejemplos curl **copy-paste ready y su salida real**. |
| `docs/backend-postgres.md` | Contrato de endpoints, formas JSON y capturas verbatim de la API real. |
| `docs/arquitectura.md` | Capas MVC, archivos por responsabilidad y diagramas. |
| `.software-factory/STATUS.md` + `runs/<RUN_ID>.json` | Trazabilidad de fases (vía `trace.py`, no a mano). |

## Flujo de trabajo (obligatorio)

1. **Detectar cambios representables**: compara la feature integrada contra el estado
   documentado:
   ```bash
   git log develop --oneline -n 10
   git diff develop~N develop --stat   # N = commits de la feature
   ```
   Clasifica cada cambio: (a) nuevo endpoint/parámetro → actualizar `backend-postgres.md`
   y `manual-usuario.md`; (b) cambio de arranque/puertos → `instalacion.md`;
   (c) cambio estructural → `arquitectura.md`; (d) nada representable → anexar a
   `HISTORY.md`/`PROGRESS.md` y continuar.

2. **Capturar evidencia real, no inventada**: todo ejemplo curl nuevo se captura contra
   el servicio en ejecución y se pega **verbatim** (comando + salida) en los docs:
   ```bash
   curl -s http://localhost:8080/<ruta>   # guardar salida real
   ```
   Prohibido escribir salidas hipotéticas; si el servicio no está arriba, levantarlo
   siguiendo `docs/instalacion.md` antes de documentar.

3. **Editar mínimo y atómico**: un cambio por responsabilidad; conservar frontmatter
   YAML y wikilinks `[[...]]`; respetar el estándar de tamaño de PR
   (`python3 .software-factory/pr_check.py --base develop`).

4. **Verificar coherencia cruzada**: los wikilinks apuntan a archivos existentes;
   las cifras citadas (p. ej. `31104|66`) coinciden con la fuente de verdad
   (`SELECT COUNT(*), COUNT(DISTINCT libro) FROM versiculos;`).

5. **Registrar y cerrar**: anexar a `PROGRESS.md`/`HISTORY.md` (nunca reescribir),
   `trace.py step --phase docs ...` y mergear `--no-ff` a `develop` y `qa`
   (comandos `git merge` aislados, sin el token "main" en la misma línea).

## Criterios de salida

- [ ] Cada endpoint/parámetro nuevo tiene fila en `backend-postgres.md` y ejemplo con salida en `manual-usuario.md`.
- [ ] Todo ejemplo curl de los docs es copy-paste ready y muestra su salida real.
- [ ] `pr_check.py --base develop` en PASS.
- [ ] Merge `--no-ff` a `develop` y `qa`; memoria anexada; run cerrado en `trace.py`.
