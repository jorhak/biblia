---
title: Guía de Instalación
tags: [instalacion, setup, arranque, puertos]
---

# Guía de Instalación

Guía verificada en vivo el 2026-12-30 (Go `go1.26.5` linux/amd64, Docker 20.10.24, Next.js 15).
Todos los comandos de esta guía son **copiables y ejecutables tal cual** en una terminal.

## Requisitos

| Herramienta | Versión mínima | Uso |
| :--- | :--- | :--- |
| Go | 1.22 | Compilar/ejecutar el API backend |
| Node.js + npm | 20 | Ejecutar el frontend Next.js |
| Docker + Compose | 20.x | Levantar Postgres 16 (`biblia_db`) |
| Python 3 | 3.10 | Scripts de trazabilidad (`trace.py`, `pr_check.py`) |

## Orden de arranque de servicios (no cambiar el orden)

Levantar los servicios **en este orden** evita conflictos de dependencias y de puertos:

| Orden | Servicio | Puerto | Cómo se levanta | Por qué en este orden |
| :---: | :--- | :---: | :--- | :--- |
| 1 | Postgres 16 (`biblia_db`) | 5432 | `cd backend && docker compose up -d` | El backend **falla al arrancar** (fail-fast) si no encuentra la DB: construye el adaptador de libros con `repo.DistinctBooks` en `main.go`. |
| 2 | Backend Go (API) | 8080 | `go build` + ejecutar con `DATABASE_URL` | El frontend consume la API vía `NEXT_PUBLIC_API_URL`; sin API arriba, las vistas fallan. |
| 3 | Frontend Next.js | 3000 | `cd frontend && npm install && npm run dev` | Última capa; solo necesita la API responding en el paso 2. |

### Comprobar y evitar conflictos de puertos

Antes de arrancar, comprueba que los puertos estén libres:

```bash
ss -ltnp | grep -E ':(5432|8080|3000)\b' || echo "puertos libres"
```

Si un puerto está ocupado, **no pares el servicio ajeno**: sobreescribe el puerto por variable de entorno.

| Puerto ocupado | Solución |
| :--- | :--- |
| 5432 (Postgres) | `export POSTGRES_PORT=5433` antes de `docker compose up -d` (el compose lo lee) y ajusta `DATABASE_URL` a `...:5433/...`. |
| 8080 (backend) | `export BACKEND_PORT=8081` antes de ejecutar el binario; actualiza `NEXT_PUBLIC_API_URL=http://localhost:8081` en el frontend. |
| 3000 (frontend) | `npm run dev -- -p 3001` (Next.js acepta `-p`). |

Para detener un proceso huérfano del backend: `pgrep -xf /tmp/opencode/biblia-server` y luego `kill <pid>`.
**No uses `pkill -f`** con patrones que coincidan con tu propia shell (puede matar la terminal que invoca el comando).

## Paso 1 — Base de datos (Postgres 16)

```bash
cd backend
docker compose up -d          # servicio `db` → contenedor `biblia_db`, imagen postgres:16
docker compose ps             # esperar estado `healthy` (healthcheck pg_isready)
```

El initdb monta `backend/initdb/` en `/docker-entrypoint-initdb.d` y carga el schema + seed desde `../biblia_rvr1960.csv`. Verificación de datos (salida esperada `31104|66`):

```bash
docker exec biblia_db psql -U biblia -d biblia -tAc "SELECT COUNT(*), COUNT(DISTINCT libro) FROM versiculos;"
```

## Paso 2 — Backend Go (API, puerto 8080)

```bash
export PATH=/usr/local/go/bin:$PATH   # solo si `go` no está en el PATH
cd backend
go build -o /tmp/opencode/biblia-server .
DATABASE_URL=postgres://biblia:biblia@localhost:5432/biblia?sslmode=disable \
  nohup /tmp/opencode/biblia-server > /tmp/opencode/biblia-server.log 2>&1 &
```

`main.go` lee `DATABASE_URL` y `BACKEND_PORT` del entorno (defaults: DSN local y puerto 8080). Si la DB del paso 1 no está arriba, el binario **aborta al iniciar** (no se queda en bucle): vuelve al paso 1 y reintenta.

> **Nota fail-fast (FEAT-012)**: desde FEAT-012 el backend también aborta al arrancar si la tabla `canciones` contiene **títulos duplicados**, porque el índice único `canciones_titulo_uniq` no puede crearse: `error aplicando el esquema de canciones: ... ERROR: could not create unique index "canciones_titulo_uniq" (SQLSTATE 23505)` y `exit code: 1` (verificado con BD scratch, 2026-12-31). Si ocurre, deduplica y reintenta: `DELETE FROM canciones WHERE id NOT IN (SELECT MIN(id) FROM canciones GROUP BY titulo);` (conserva el id mínimo por título; SQL validado en [[backend-postgres]], sección FEAT-012). La unicidad es exacta byte a byte (D4): `'a'` y `'A'` son títulos distintos.

## Paso 3 — Frontend Next.js (puerto 3000)

```bash
cd frontend
npm install        # la primera vez: genera node_modules/
npm run dev        # http://localhost:3000
```

Las vistas consumen la API vía `NEXT_PUBLIC_API_URL` (ver `.env.example` en la raíz; Next.js lee `frontend/.env.local`).

## Verificación HTTP — comandos curl copiables con salida esperada

Todos los ejemplos se ejecutan contra `http://localhost:8080`. Bodies capturados verbatim de la API real (fuente de verdad: [[backend-postgres]]).

```bash
# 1) Salud → 200
curl -s http://localhost:8080/health
#{"status":"ok","service":"biblia-backend"}

# 2) Lista paginada → 200 (envelope data/limit/offset/total/next_offset)
curl -s "http://localhost:8080/versiculos?limit=1"
#{"data":[{"libro":"1 Corintios","capitulo":1,"versiculo":1,"texto":"Pablo, llamado a ser apóstol de Jesucristo por la voluntad de Dios, y el hermano Sóstenes,"}],"limit":1,"next_offset":1,"offset":0,"total":31104}

# 3) Capítulo completo → 200 (31 versículos, ~5.7 KB; capture completa en [[backend-postgres]])
curl -s http://localhost:8080/versiculos/G%C3%A9nesis/1

# 4) Versículo singular (FEAT-004) → 200; variantes con/sin acentos y mayúsculas resuelven igual
curl -s http://localhost:8080/versiculo/Genesis/1/1
#{"capitulo":1,"libro":"Génesis","texto":"En el principio creó Dios los cielos y la tierra.","versiculo":1}

# 5) Libros con espacio "S." → URL-encoding obligatorio (%20)
curl -s http://localhost:8080/versiculo/S.%20Juan/3/16
#{"capitulo":3,"libro":"S. Juan","texto":"Porque de tal manera amó Dios al mundo, que ha dado a su Hijo unigénito, para que todo aquel que en él cree, no se pierda, mas tenga vida eterna.","versiculo":16}

# 6) Errores → envelope {"error":{"code","message"}}
curl -s "http://localhost:8080/versiculos?limit=abc"
#{"error":{"code":"bad_request","message":"limit debe ser un entero entre 1 y 100"}}
curl -s http://localhost:8080/versiculo/LibroDesconocido/1/1
#{"error":{"code":"not_found","message":"libro no encontrado"}}
curl -s -X POST http://localhost:8080/health   # 405 + cabecera Allow: GET
```

## Pruebas

```bash
cd backend
go test ./controllers/                                       # unitarias (sin DB)
TEST_DATABASE_URL=postgres://biblia:biblia@localhost:5432/biblia?sslmode=disable \
  go test -count=1 -tags integration ./models/                  # integración (requiere `biblia_db` arriba)
```

## Apagado (orden inverso al arranque)

1. Frontend: `Ctrl+C` en `npm run dev` (o `kill` del proceso de Next.js).
2. Backend: `kill $(pgrep -xf /tmp/opencode/biblia-server)`.
3. Postgres: `cd backend && docker compose down` (los datos persisten en el volumen `biblia_pgdata`; usa `down -v` solo si quieres borrarlos).

## Documentación relacionada

- [[manual-usuario]] — uso funcional de la API y de la aplicación.
- [[backend-postgres]] — contrato JSON de la API con capturas verbatim.
- [[arquitectura]] — capas MVC y archivos por responsabilidad.
