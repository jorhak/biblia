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

## Componentes

- **Modelo**: `backend/models/pgx_verse_repo.go` — acceso a datos con `pgx` y consultas preparadas; `backend/models/books.go` — adaptador de nombres de libros (`NormalizeBookName` + `BookResolver`, sin dependencias externas).
- **Controladores**: `backend/controllers/versiculo_controller.go`, `backend/controllers/health_controller.go` — validación de entrada, charset UTF-8 y errores JSON (OWASP Top 10: validación, inyección SQL vía parámetros).
- **Rutas**: `backend/routes/routes.go` — enrutamiento y método permitido.
- **Diagrama**: `docs/diagramas/backend-postgres.drawio`.

## Documentación Relacionada

- [[arquitectura]]
- [[instalacion]]
- [[manual-usuario]]
