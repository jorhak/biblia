---
title: Guía de Instalación
tags: [instalacion, setup]
---

# Guía de Instalación

## Requisitos
- **Go** >= 1.22
- **Node.js** >= 20 y **npm**
- **Python 3** (para scripts de trazabilidad y validación de PRs)

## Configuración Inicial
1. Activar los hooks nativos de Gitflow:
   ```bash
   git config core.hooksPath .githooks
   ```
2. Copiar `.env.example` a `.env` y ajustar variables locales.
3. Consultar [[arquitectura]] y [[manual-usuario]].

## Arranque del Backend Go + Postgres 16 (FEAT-003)

Guía verificada en vivo el 2026-12-30 (Go `go1.26.5` linux/amd64, Docker 20.10.24). Capturas JSON reales de cada endpoint: [[backend-postgres]].

### 1. Base de datos (Postgres 16)

```bash
cd backend
docker compose up -d          # servicio `db` → contenedor `biblia_db`, imagen postgres:16
docker compose ps             # esperar estado `healthy` (healthcheck pg_isready)
```

El initdb monta `backend/initdb/` en `/docker-entrypoint-initdb.d` y carga el schema + seed desde `../biblia_rvr1960.csv` (montado en `/seed/biblia_rvr1960.csv`). Verificación de datos:

```bash
docker exec biblia_db psql -U biblia -d biblia -tAc "SELECT COUNT(*), COUNT(DISTINCT libro) FROM versiculos;"
# salida esperada: 31104|66
```

### 2. Compilar y ejecutar el API

```bash
export PATH=/usr/local/go/bin:$PATH   # solo si `go` no está en el PATH
cd backend
go build -o /tmp/opencode/biblia-server .
DATABASE_URL=postgres://biblia:biblia@localhost:5432/biblia?sslmode=disable \
  nohup /tmp/opencode/biblia-server > /tmp/opencode/biblia-server.log 2>&1 &
```

`main.go` lee `DATABASE_URL` y `BACKEND_PORT` del entorno (defaults: DSN local y puerto 8080). Para detener: `kill <pid>` (el pid aparece en `/tmp/opencode/biblia-server.log` o vía `pgrep -f biblia-server`).

### 3. Verificación HTTP (esperado: ver [[backend-postgres]] con bodies verbatim)

```bash
curl -i http://localhost:8080/health                      # 200 JSON
curl -i "http://localhost:8080/versiculos?limit=3"         # 200, envelope data/limit/offset/total
curl -i http://localhost:8080/versiculos/G%C3%A9nesis/1    # 200, capítulo completo
curl -i "http://localhost:8080/versiculos?limit=abc"        # 400 {"error":{...}}
curl -i http://localhost:8080/versiculos/LibroInexistente/1 # 404 {"error":{...}}
curl -i -X POST http://localhost:8080/health               # 405 + Allow: GET
```

### 4. Pruebas

```bash
cd backend
go test ./controllers/                                       # unitarias (10 tests, sin DB)
TEST_DATABASE_URL=postgres://biblia:biblia@localhost:5432/biblia?sslmode=disable \
  go test -tags integration ./models/ -v                        # integración (3 tests, requiere `biblia_db` arriba)
```
