---
title: Arquitectura del Sistema (MVC)
tags: [arquitectura, mvc, golang, nextjs]
---

# Arquitectura del Sistema

Este proyecto sigue el patrón **MVC (Modelo-Vista-Controlador)**:

- **Modelo (`backend/models/`)**: Entidades de dominio, validaciones y acceso a datos en Go.
- **Controlador (`backend/controllers/` y `backend/routes/`)**: Handlers HTTP en Go, validación de entrada (OWASP Top 10) y orquestación.
- **Vista (`frontend/`)**: Interfaz de usuario en Next.js (React/TypeScript).

## Documentación Relacionada
- [[instalacion]]
- [[manual-usuario]]
- Diagramas en `docs/diagramas/` (`.drawio`).

## Backend Go + Postgres 16 (FEAT-003) — Anexo

Flujo MVC del backend que sirve los **31.104 versículos RVR1960** (66 libros) desde Postgres 16. Documentación de la API con JSON real capturado vía curl: [[backend-postgres]]. Diagrama: `docs/diagramas/backend-postgres.drawio`.

| Capa MVC | Archivo(s) | Responsabilidad |
|---|---|---|
| **Modelo** | `backend/models/pgx_verse_repo.go` | Acceso a datos con `pgx/v5` (consultas preparadas, sin interpolación de SQL). `List(offset, limit)`, `CountTotal()`, `FindByChapter(libro, capitulo)`. |
| **Controlador** | `backend/controllers/versiculo_controller.go` | Validación de entrada (OWASP: límites `limit` 1–100, paths codificados), envelope de lista `{"data","limit","offset","total","next_offset"}`, errores JSON `{"error":{"code","message"}}`, charset `application/json; charset=utf-8`. |
| **Controlador** | `backend/controllers/health_controller.go` | `GET /health` → 200 JSON; otros métodos → 405 JSON con cabecera `Allow: GET`. |
| **Rutas** | `backend/routes/routes.go` | `routes.NewRouter(repo)` — DI del repositorio; `/health`, `/versiculos`, `/versiculos/{libro}/{capitulo}`. |
| **Bootstrap** | `backend/main.go` | DSN desde `DATABASE_URL` (fallback `postgres://biblia:biblia@localhost:5432/biblia?sslmode=disable`), puerto desde `BACKEND_PORT` (default 8080). |
| **Infra** | `backend/docker-compose.yml`, `backend/initdb/` | Postgres 16 (`biblia_db`); initdb: `01_schema.sql` (PK compuesta `libro, capitulo, versiculo`) + `02_seed.sql` (`COPY FORMAT csv` con `DISTINCT ON` para las 106 claves duplicadas del CSV). |

**Vista (frontend Next.js)**: pendiente de consumir esta API vía `NEXT_PUBLIC_API_URL` (ver [[instalacion]]); el contrato JSON está fijado en [[backend-postgres]].
