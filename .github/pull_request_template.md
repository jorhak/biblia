## Trazabilidad Software Factory
- **Feature ID**: `FEAT-___`
- **Run ID**: `SF-________-___`
- **Rama origen**: `feature/...` / `release/...` / `hotfix/...`

## Resumen del Cambio
<!-- Describe brevemente qué cambia y por qué -->

## Checklist Obligatorio
- [ ] Arquitectura **MVC** respetada (Modelo-Vista-Controlador)
- [ ] Tamaño de PR validado (`python3 .software-factory/pr_check.py` → `PASS`, máx. 400 líneas)
- [ ] Pruebas ejecutadas (`go test ./...`, `npm run lint` / `npm test`)
- [ ] Auditorías paralelas (`@test`) aprobadas:
  - [ ] Seguridad (**OWASP Top 10**)
  - [ ] UX
  - [ ] UI
  - [ ] Arquitectura (MVC)
  - [ ] System Design
  - [ ] Patrones de Diseño
- [ ] Diagramas **draw.io** (`.drawio`) y docs **Obsidian** (`docs/`) actualizados (si aplica)
- [ ] Veredicto `@reviewer`: `APPROVE`
