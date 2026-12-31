---
title: Backend Go + Postgres 16 — Versículos RVR1960
tags: [backend, go, postgres, api, rvr1960]
---

# Backend Go + Postgres 16 (FEAT-003)

API HTTP en **Go** que sirve los **31.104 versículos RVR1960** desde **Postgres 16** (`biblia_db`), siguiendo el patrón MVC descrito en [[arquitectura]].

> **Resolución de la discrepancia de cifras** (resuelta en el cierre de FEAT-003, 2026-12-30): el CSV de origen (`./biblia_rvr1960.csv`) tiene **31.210 filas de datos** pero solo **31.104 claves únicas** `(libro, capitulo, versiculo)` — hay **106 claves duplicadas**. El seed (`backend/initdb/02_seed.sql`) las resuelve con `DISTINCT ON (libro, capitulo, versiculo) ... ORDER BY texto` (determinista: conserva el texto alfabéticamente menor) **sin modificar el CSV de origen**. Cifra canónica de la base: **31.104 versículos en 66 libros** (verificada en vivo el 2026-12-30: `total_filas`=31210, `claves_unicas`=31104, `claves_duplicadas`=106; `COUNT(*)`=31104, `COUNT(DISTINCT libro)`=66). La respuesta real de la API (`"total":31104`) es la fuente de verdad.

## Endpoints

| Método | Ruta | Descripción |
| :--- | :--- | :--- |
| `GET` | `/health` | Salud del servicio (JSON). |
| `GET` | `/versiculos` | Versículos paginados (parámetros `offset`, `limit` 1–100, default 20). |
| `GET` | `/versiculos/{libro}/{capitulo}` | Todos los versículos de un capítulo. |
| `GET` | `/versiculo/{libro}/{capitulo}/{versiculo}` | Versículo singular (FEAT-004); el adaptador resuelve acentos/mayúsculas y nombres con "S." (`%20`). |
| `GET` | `/canciones` | Canciones paginadas (FEAT-010; parámetros `limit` 1–100, `offset` ≥0, `genero` enum cerrado). |
| `GET` | `/canciones/{id}` | Canción singular (FEAT-010); 400 si el id no es un entero positivo, 404 si no existe. |
| `POST` | `/canciones` | Alta de canción (FEAT-010); 201 + `Location: /canciones/{id}`, 400 validación, 413 si el cuerpo supera 64 KiB, **409 `conflict` si el título exacto ya existe (FEAT-012)**. |
| `OPTIONS` | `/canciones`, `/canciones/{id}` | Preflight CORS → 204 sin cuerpo. |

Todos los endpoints responden `Content-Type: application/json; charset=utf-8` (ver [[instalacion]] para ejecutar).

### Formas de respuesta

- **Lista paginada**: `{"data":[...],"limit":N,"next_offset":N,"offset":N,"total":N}`
- **Capítulo**: `{"capitulo":N,"libro":"...","versiculos":[...]}` (sin *envelope*)
- **Error**: `{"error":{"code":"...","message":"..."}}`

## Verificación HTTP real (capturas verbatim vía curl, 2026-12-30)

### 1) `GET /versiculos?limit=3` → `200 OK`

```
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8
Date: Wed, 30 Dec 2026 04:14:49 GMT
Content-Length: 624
```

```json
{"data":[{"libro":"1 Corintios","capitulo":1,"versiculo":1,"texto":"Pablo, llamado a ser apóstol de Jesucristo por la voluntad de Dios, y el hermano Sóstenes,"},{"libro":"1 Corintios","capitulo":1,"versiculo":2,"texto":"a la iglesia de Dios que está en Corinto, a los santificados en Cristo Jesús, llamados a ser santos con todos los que en cualquier lugar invocan el nombre de nuestro Señor Jesucristo, Señor de ellos y nuestro:"},{"libro":"1 Corintios","capitulo":1,"versiculo":3,"texto":"Gracia y paz a vosotros, de Dios nuestro Padre y del Señor Jesucristo."}],"limit":3,"next_offset":3,"offset":0,"total":31104}
```

### 2) `GET /versiculos/G%C3%A9nesis/1` → `200 OK`

```
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8
Date: Wed, 30 Dec 2026 04:14:49 GMT
Transfer-Encoding: chunked
```

```json
{"capitulo":1,"libro":"Génesis","versiculos":[{"libro":"Génesis","capitulo":1,"versiculo":1,"texto":"En el principio creó Dios los cielos y la tierra."},{"libro":"Génesis","capitulo":1,"versiculo":2,"texto":"Y la tierra estaba desordenada y vacía, y las tinieblas estaban sobre la faz del abismo, y el Espíritu de Dios se movía sobre la faz de las aguas."},{"libro":"Génesis","capitulo":1,"versiculo":3,"texto":"Y dijo Dios: Sea la luz; y fue la luz."},{"libro":"Génesis","capitulo":1,"versiculo":4,"texto":"Y vio Dios que la luz era buena; y separó Dios la luz de las tinieblas."},{"libro":"Génesis","capitulo":1,"versiculo":5,"texto":"Y llamó Dios a la luz Día, y a las tinieblas llamó Noche. Y fue la tarde y la mañana un día."},{"libro":"Génesis","capitulo":1,"versiculo":6,"texto":"Luego dijo Dios: Haya expansión en medio de las aguas, y separe las aguas de las aguas."},{"libro":"Génesis","capitulo":1,"versiculo":7,"texto":"E hizo Dios la expansión, y separó las aguas que estaban debajo de la expansión, de las aguas que estaban sobre la expansión. Y fue así."},{"libro":"Génesis","capitulo":1,"versiculo":8,"texto":"Y llamó Dios a la expansión Cielos. Y fue la tarde y la mañana el día segundo."},{"libro":"Génesis","capitulo":1,"versiculo":9,"texto":"Dijo también Dios: Júntense las aguas que están debajo de los cielos en un lugar, y descúbrase lo seco. Y fue así."},{"libro":"Génesis","capitulo":1,"versiculo":10,"texto":"Y llamó Dios a lo seco Tierra, y a la reunión de las aguas llamó Mares. Y vio Dios que era bueno."},{"libro":"Génesis","capitulo":1,"versiculo":11,"texto":"Después dijo Dios: Produzca la tierra hierba verde, hierba que dé semilla; árbol de fruto que dé fruto según su género, que su semilla esté en él, sobre la tierra. Y fue así."},{"libro":"Génesis","capitulo":1,"versiculo":12,"texto":"Produjo, pues, la tierra hierba verde, hierba que da semilla según su naturaleza, y árbol que da fruto, cuya semilla está en él, según su género. Y vio Dios que era bueno."},{"libro":"Génesis","capitulo":1,"versiculo":13,"texto":"Y fue la tarde y la mañana el día tercero."},{"libro":"Génesis","capitulo":1,"versiculo":14,"texto":"Dijo luego Dios: Haya lumbreras en la expansión de los cielos para separar el día de la noche; y sirvan de señales para las estaciones, para días y años,"},{"libro":"Génesis","capitulo":1,"versiculo":15,"texto":"y sean por lumbreras en la expansión de los cielos para alumbrar sobre la tierra. Y fue así."},{"libro":"Génesis","capitulo":1,"versiculo":16,"texto":"E hizo Dios las dos grandes lumbreras; la lumbrera mayor para que señorease en el día, y la lumbrera menor para que señorease en la noche; hizo también las estrellas."},{"libro":"Génesis","capitulo":1,"versiculo":17,"texto":"Y las puso Dios en la expansión de los cielos para alumbrar sobre la tierra,"},{"libro":"Génesis","capitulo":1,"versiculo":18,"texto":"y para señorear en el día y en la noche, y para separar la luz de las tinieblas. Y vio Dios que era bueno."},{"libro":"Génesis","capitulo":1,"versiculo":19,"texto":"Y fue la tarde y la mañana el día cuarto."},{"libro":"Génesis","capitulo":1,"versiculo":20,"texto":"Dijo Dios: Produzcan las aguas seres vivientes, y aves que vuelen sobre la tierra, en la abierta expansión de los cielos."},{"libro":"Génesis","capitulo":1,"versiculo":21,"texto":"Y creó Dios los grandes monstruos marinos, y todo ser viviente que se mueve, que las aguas produjeron según su género, y toda ave alada según su especie. Y vio Dios que era bueno."},{"libro":"Génesis","capitulo":1,"versiculo":22,"texto":"Y Dios los bendijo, diciendo: Fructificad y multiplicaos, y llenad las aguas en los mares, y multiplíquense las aves en la tierra."},{"libro":"Génesis","capitulo":1,"versiculo":23,"texto":"Y fue la tarde y la mañana el día quinto."},{"libro":"Génesis","capitulo":1,"versiculo":24,"texto":"Luego dijo Dios: Produzca la tierra seres vivientes según su género, bestias y serpientes y animales de la tierra según su especie. Y fue así."},{"libro":"Génesis","capitulo":1,"versiculo":25,"texto":"E hizo Dios animales de la tierra según su género, y ganado según su género, y todo animal que se arrastra sobre la tierra según su especie. Y vio Dios que era bueno."},{"libro":"Génesis","capitulo":1,"versiculo":26,"texto":"Entonces dijo Dios: Hagamos al hombre a nuestra imagen, conforme a nuestra semejanza; y señoree en los peces del mar, en las aves de los cielos, en las bestias, en toda la tierra, y en todo animal que se arrastra sobre la tierra."},{"libro":"Génesis","capitulo":1,"versiculo":27,"texto":"Y creó Dios al hombre a su imagen, a imagen de Dios lo creó; varón y hembra los creó."},{"libro":"Génesis","capitulo":1,"versiculo":28,"texto":"Y los bendijo Dios, y les dijo: Fructificad y multiplicaos; llenad la tierra, y sojuzgadla, y señoread en los peces del mar, en las aves de los cielos, y en todas las bestias que se mueven sobre la tierra."},{"libro":"Génesis","capitulo":1,"versiculo":29,"texto":"Y dijo Dios: He aquí que os he dado toda planta que da semilla, que está sobre toda la tierra, y todo árbol en que hay fruto y que da semilla; os serán para comer."},{"libro":"Génesis","capitulo":1,"versiculo":30,"texto":"Y a toda bestia de la tierra, y a todas las aves de los cielos, y a todo lo que se arrastra sobre la tierra, en que hay vida, toda planta verde les será para comer. Y fue así."},{"libro":"Génesis","capitulo":1,"versiculo":31,"texto":"Y vio Dios todo lo que había hecho, y he aquí que era bueno en gran manera. Y fue la tarde y la mañana el día sexto."}]}
```

(31 versículos; body completo capturado en `/tmp/opencode/genesis1-full.json`, 5.675 bytes, una línea, UTF-8.)

### 3) `GET /versiculos?limit=abc` → `400 Bad Request`

```
HTTP/1.1 400 Bad Request
Content-Type: application/json; charset=utf-8
Content-Length: 84
```

```json
{"error":{"code":"bad_request","message":"limit debe ser un entero entre 1 y 100"}}
```

### 4) `GET /versiculos/LibroInexistente/1` → `404 Not Found`

```
HTTP/1.1 404 Not Found
Content-Type: application/json; charset=utf-8
Content-Length: 76
```

```json
{"error":{"code":"not_found","message":"libro o capítulo no encontrados"}}
```

### 5) `POST /health` → `405 Method Not Allowed`

```
HTTP/1.1 405 Method Not Allowed
Allow: GET
Content-Type: application/json; charset=utf-8
Content-Length: 82
```

```json
{"error":{"code":"method_not_allowed","message":"método no permitido; use GET"}}
```

## FEAT-004 — Endpoint singular `/versiculo` + adaptador de libros (smoke real :8080)

Evidencia capturada el 2026-12-30 con `curl` contra el binario construido de la rama
`feature/FEAT-004-versiculo-singular` (puerto 8080).

### 1) `GET /versiculo/{libro}/{capitulo}/{versiculo}` → `200` (variantes con/sin acentos y mayúsculas)

```
GET /versiculo/Genesis/1/1        → 200
GET /versiculo/Génesis/1/1       → 200
GET /versiculo/GENESIS/1/1       → 200
```

```json
{"capitulo":1,"libro":"Génesis","texto":"En el principio creó Dios los cielos y la tierra.","versiculo":1}
```

Libros con prefijo "S." (URL-encoded): `S.%20Mateo/3/16` y `s.%20juan/3/16` → `200`,
devolviendo el nombre canónico (`S. Mateo`, `S. Juan`).

### 2) El adaptador también resuelve en `/versiculos/{libro}/{capitulo}`

```
GET /versiculos/genesis/1  → 200   (nombre canónico: Génesis)
GET /versiculos/GENESIS/1  → 200
```

### 3) Errores → `404` envelope `{"error":{"code","message"}}`

| Petición | Código | Mensaje |
|---|---|---|
| `/versiculo/Génesis/1/999999` | 404 | `versículo no encontrado` |
| `/versiculo/LibroDesconocido/1/1` | 404 | `libro no encontrado` |
| `/versiculo/Genesis/1/1/extra` (segmentos de sobra) | 404 | `ruta no encontrada; use /versiculo/{libro}/{capitulo}/{versiculo}` |
| `/versiculo/genesis/abc/1` | 404 | `capítulo inválido; debe ser un número positivo` |
| `/versiculo/genesis/0/1` | 404 | `capítulo inválido; debe ser un número positivo` |

### 4) `POST /versiculo` → `405` con `Allow: GET`

```
HTTP/1.1 405 Method Not Allowed
Allow: GET
Content-Type: application/json; charset=utf-8
```

```json
{"error":{"code":"method_not_allowed","message":"método no permitido; use GET"}}
```

## FEAT-010 — Canciones `/canciones` (capturas verbatim vía curl contra :8080, 2026-12-30)

Cancionero: registro de canciones (título, cantante opcional, género enum cerrado, año opcional, letra multi-párrafo) y listado paginado. **La búsqueda difusa es 100 % cliente** (`frontend/src/lib/busqueda.ts`): la API `GET /canciones` **no** tiene parámetro `q`; el filtrado por género sí es servidor (`?genero=`).

### Contrato (verificado en código y en vivo)

| Petición | Éxito | Error |
|---|---|---|
| `GET /canciones?limit=&offset=&genero=` | 200 `{"data":[...],"limit":N,"next_offset":N,"offset":N,"total":N}` | 400 `bad_request` (limit 1–100, offset ≥0, genero enum) |
| `GET /canciones/{id}` | 200 `{"data":{...}}` | 400 id no positivo/no numérico; 404 `not_found` |
| `POST /canciones` | 201 + `Location: /canciones/{id}` | 400 validación; 413 `payload_too_large` si body >64 KiB; **409 `conflict` si el título exacto ya existe (FEAT-012, ver sección propia)** |
| `PUT`/`DELETE /canciones/{id}` | — | 405 `method_not_allowed` con `Allow: GET, POST` |
| `OPTIONS /canciones` | 204 sin cuerpo | — |

Validaciones del `POST` (controlador autoritativo, AC12): título 1–200 caracteres, género dentro del enum cerrado `{cumbia,pop,himno,alabanzas,adoracion,otros}`, letra 1–20000 caracteres, cantante ≤200 caracteres (opcional), año entre 1000 y añoActual+1 (opcional).

### Capturas verbatim

| # | Petición | Código | Cuerpo |
|---|---|---|---|
| 1 | `GET /canciones?limit=2` | 200 | `{"data":[{"id":2,"titulo":"con-datos-integracion","cantante":"Artista X","genero":"himno","anio":1999,"letra":"letra"},{"id":5,...}],"limit":2,"next_offset":2,"offset":0,"total":34}` |
| 2 | `GET /canciones/1` | 200 | `{"data":{"id":1,"titulo":"sin-datos-integracion","cantante":null,"genero":"cumbia","anio":null,"letra":"verso 1\nverso 2"}}` |
| 3 | `GET /canciones/abc` | 400 | `{"error":{"code":"bad_request","message":"id debe ser un entero positivo"}}` |
| 4 | `GET /canciones?genero=noexiste` | 400 | `{"error":{"code":"bad_request","message":"genero fuera del enum cerrado {cumbia,pop,himno,alabanzas,adoracion,otros}"}}` |
| 5 | `DELETE /canciones/1` | 405 | `{"error":{"code":"method_not_allowed","message":"método no permitido; use GET"}}` |
| 6 | `OPTIONS /canciones` | 204 | (sin cuerpo) |
| 7 | `POST /canciones` válido | 201 | `{"data":{"id":40,"titulo":"Doc FEAT-010","cantante":"Coro","genero":"himno","anio":2001,"letra":"Verso 1\nVerso 2"}}` + header `Location: /canciones/40` |
| 8 | `POST` género inválido (`reggae`) | 400 | `{"error":{"code":"bad_request","message":"genero fuera del enum cerrado {cumbia,pop,himno,alabanzas,adoracion,otros}"}}` |
| 9 | `POST` sin título | 400 | `{"error":{"code":"bad_request","message":"titulo es obligatorio y debe tener entre 1 y 200 caracteres"}}` |
| 10 | `POST` letra vacía | 400 | `{"error":{"code":"bad_request","message":"letra es obligatoria y debe tener entre 1 y 20000 caracteres"}}` |
| 11 | `POST` año 999 | 400 | `{"error":{"code":"bad_request","message":"anio debe estar entre 1000 y 2027"}}` |
| 12 | `POST` body >64 KiB (letra 70 000 chars) | 413 | `{"error":{"code":"payload_too_large","message":"el cuerpo supera el límite de 64 KiB"}}` |
| 13 | `PUT /canciones/1` | 405 | `{"error":{"code":"method_not_allowed","message":"método no permitido; use GET"}}` |
| 15 | `GET /canciones?limit=0` | 400 | `{"error":{"code":"bad_request","message":"limit debe ser un entero entre 1 y 100"}}` |
| 16 | `GET /canciones?offset=-1` | 400 | `{"error":{"code":"bad_request","message":"offset debe ser un entero mayor o igual a 0"}}` |
| 17 | `GET /canciones/999999` | 404 | `{"error":{"code":"not_found","message":"canción no encontrada"}}` |
| 18 | `GET /canciones?genero=cumbia&limit=1` | 200 | `{"data":[{"id":31,"titulo":"Revisión FEAT-010","cantante":"Artista","genero":"cumbia","anio":2026,"letra":"párrafo uno\n\npárrafo dos"}],"limit":1,"next_offset":1,"offset":0,"total":7}` |

> Capturas completas en `/tmp/opencode/capturas-feat010.txt` y `/tmp/opencode/capturas-feat010-b.txt` (curl contra el binario de la rama `feature/FEAT-010-canciones`, puerto 8080). Diferencia registrada respecto a versículos: en canciones, un id **no numérico** responde **400** (no 404), decisión de diseño de FEAT-010 revisada y aprobada en el review gate.

## FEAT-012 — UNIQUE en `canciones.titulo`: contrato 409 + deduplicación (2026-12-31)

Unicidad **exacta byte a byte** del título (sin normalizar; colación de la BD `en_US.utf8`). El índice único `canciones_titulo_uniq` (`backend/initdb/03_canciones.sql:18`) hace de fuente de verdad; el repositorio traduce el error de Postgres `23505` a la sentinela de dominio `models.ErrTituloDuplicado` (`backend/models/cancion.go:13`) en `wrapCreateError` (`backend/models/pgx_cancion_repo.go:105-110`), y el controlador responde **409 Conflict** antes del fallback 500 (`backend/controllers/cancion_controller_create.go:50-56`).

### Contrato del duplicado (verificado en vivo contra :8080, 2026-12-31)

| Petición | Código | Cuerpo |
|---|---|---|
| `POST /canciones` válido (título nuevo) | 201 | `{"data":{"id":44,"titulo":"Doc FEAT-012",...}}` + `Location: /canciones/44`, `Content-Length: 106` |
| `POST /canciones` con título **exactamente** repetido | 409 | `{"error":{"code":"conflict","message":"ya existe una canción con ese título"}}` (`Content-Length: 81` + `\n` final del `json.Encoder`) |
| `POST` con `'a'` vs `'A'` (difiere en mayúscula) | 201 | unicidad **case-sensitive** por diseño (D4); no se normaliza el título |

- **D2 (fail-fast)**: si la BD ya contiene duplicados, el arranque del backend aborta — reproducido con BD scratch aislada: `exit code: 1` y `error aplicando el esquema de canciones: aplicar DDL embebido de canciones: ERROR: could not create unique index "canciones_titulo_uniq" (SQLSTATE 23505)` (`backend/main.go:41` `log.Fatalf`). Ver nota en [[instalacion]].
- **D4**: unicidad exacta byte a byte sin normalizar (colación `en_US.utf8`); decisión de diseño aceptada en el review gate.
- **Deduplicación controlada**: SQL `DELETE ... WHERE id NOT IN (SELECT MIN(id) ... GROUP BY titulo)` validado contra tabla scratch (6→3 filas; conserva el id mínimo por título; `'a'` y `'A'` permanecen separadas).
- **Pruebas**: unitario `backend/controllers/cancion_controller_post_test.go:153` (`TestCancionesPostTituloDuplicado`, AC3/AC8) e integración `backend/models/pgx_cancion_repo_crud_integration_test.go:110-128` (AC8). Harness de contrato del POST: **15 casos, exit 0** (`frontend/scripts/test-alta-contrato.ts`, log `/tmp/opencode/harness-feat012-final.log`).

## Componentes

- **Modelo**: `backend/models/pgx_verse_repo.go` — acceso a datos con `pgx` y consultas preparadas; `backend/models/books.go` — adaptador de nombres de libros (`NormalizeBookName` + `BookResolver`, sin dependencias externas). FEAT-010: `backend/models/cancion.go` (tipo `Cancion` + interfaz `CancionRepository`) y `backend/models/pgx_cancion_repo.go` (implementación `pgx/v5`).
- **Controladores**: `backend/controllers/versiculo_controller.go`, `backend/controllers/health_controller.go` — validación de entrada, charset UTF-8 y errores JSON (OWASP Top 10: validación, inyección SQL vía parámetros). FEAT-010: `backend/controllers/cancion_controller.go` (listado/singular/OPTIONS/405) y `cancion_controller_create.go` (validaciones del POST, 64 KiB → 413).
- **Rutas**: `backend/routes/routes.go` — enrutamiento y método permitido; FEAT-010 monta `/canciones` solo cuando existe `cancionRepo`.
- **Diagrama**: `docs/diagramas/backend-postgres.drawio`.

## Documentación Relacionada

- [[arquitectura]]
- [[instalacion]]
- [[manual-usuario]]
