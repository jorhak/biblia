---
title: Manual de Usuario
tags: [manual, usuario, api, uso]
---

# Manual de Usuario

La aplicación **biblia** sirve los **31.104 versículos de la Biblia RVR1960 (66 libros)** desde Postgres 16 mediante una API HTTP en Go, con un frontend Next.js como capa de presentación. Desde **FEAT-010** incluye además un **cancionero** (`/canciones`) con registro de canciones, búsqueda difusa y proyección por párrafos. Este manual describe el **uso funcional**; para el arranque de servicios ver [[instalacion]] y para el contrato técnico ver [[backend-postgres]] y [[arquitectura]].

## Puesta en marcha rápida

Levanta los servicios **en este orden** (evita conflictos de dependencias):

1. **Postgres** (puerto 5432): `cd backend && docker compose up -d`
2. **Backend Go** (puerto 8080): compilar y ejecutar con `DATABASE_URL` (ver [[instalacion]])
3. **Frontend** (puerto 3000): `cd frontend && npm install && npm run dev`

Si un puerto está ocupado, sobreescribe el puerto por variable de entorno (`POSTGRES_PORT`, `BACKEND_PORT`, `npm run dev -- -p 3001`); nunca pares servicios ajenos. Detalles en [[instalacion#Comprobar y evitar conflictos de puertos]].

## Uso de la API

Base: `http://localhost:8080`. Todos los ejemplos siguientes son **copiables y ejecutables tal cual** en una terminal; la salida mostrada es la real (capturada el 2026-12-30).

### 1. Comprobar que el servicio está vivo

```bash
curl -s http://localhost:8080/health
#{"status":"ok","service":"biblia-backend"}
```

### 2. Listar versículos paginados

```bash
curl -s "http://localhost:8080/versiculos?limit=1"
#{"data":[{"libro":"1 Corintios","capitulo":1,"versiculo":1,"texto":"Pablo, llamado a ser apóstol de Jesucristo por la voluntad de Dios, y el hermano Sóstenes,"}],"limit":1,"next_offset":1,"offset":0,"total":31104}
```

Parámetros: `limit` (1–100, default 20) y `offset` (paginación). La respuesta incluye `total` (31104) y `next_offset` para continuar.

### 3. Obtener un capítulo completo

```bash
curl -s http://localhost:8080/versiculos/G%C3%A9nesis/1 | head -c 200; echo
#{"capitulo":1,"libro":"Génesis","versiculos":[{"libro":"Génesis","capitulo":1,"versiculo":1,"texto":"En el principio creó Dios los cielos y la tierra."},{"libro":"Génesis","capitulo":1,"versiculo"
```

(Salida recortada a 200 bytes por `head -c`; el body completo del capítulo tiene 31 versículos.)

### 4. Obtener un versículo singular (FEAT-004)

```bash
curl -s http://localhost:8080/versiculo/Genesis/1/1
#{"capitulo":1,"libro":"Génesis","texto":"En el principio creó Dios los cielos y la tierra.","versiculo":1}

curl -s http://localhost:8080/versiculo/S.%20Juan/3/16
#{"capitulo":3,"libro":"S. Juan","texto":"Porque de tal manera amó Dios al mundo, que ha dado a su Hijo unigénito, para que todo aquel que en él cree, no se pierda, mas tenga vida eterna.","versiculo":16}
```

### 5. Canciones: listar, filtrar y crear (FEAT-010 · FEAT-012)

```bash
curl -s "http://localhost:8080/canciones?limit=2"
#{"data":[{"id":2,"titulo":"con-datos-integracion","cantante":"Artista X","genero":"himno","anio":1999,"letra":"letra"},{"id":5,"titulo":"con-datos-integracion","cantante":"Artista X","genero":"himno","anio":1999,"letra":"letra"}],"limit":2,"next_offset":2,"offset":0,"total":34}

curl -s "http://localhost:8080/canciones?genero=cumbia&limit=1"
#{"data":[{"id":31,"titulo":"Revisión FEAT-010","cantante":"Artista","genero":"cumbia","anio":2026,"letra":"párrafo uno\n\npárrafo dos"}],"limit":1,"next_offset":1,"offset":0,"total":7}

curl -s -X POST -H "Content-Type: application/json" -d '{"titulo":"Doc FEAT-010","genero":"himno","letra":"Verso 1\nVerso 2","cantante":"Coro","anio":2001}' http://localhost:8080/canciones
#{"data":{"id":40,"titulo":"Doc FEAT-010","cantante":"Coro","genero":"himno","anio":2001,"letra":"Verso 1\nVerso 2"}}
# HTTP 201 Created + cabecera Location: /canciones/40

# FEAT-012: título EXACTO repetido → 409 Conflict (captura 2026-12-31)
curl -s -i -X POST -H "Content-Type: application/json" -d '{"titulo":"Doc FEAT-010","genero":"himno","letra":"Verso 1\nVerso 2"}' http://localhost:8080/canciones
# HTTP/1.1 409 Conflict
# Content-Type: application/json; charset=utf-8
# Content-Length: 81
# {"error":{"code":"conflict","message":"ya existe una canción con ese título"}}
```

La unicidad es **exacta byte a byte** (FEAT-012, D4): `'a'` y `'A'` son títulos distintos; no se normaliza mayúsculas/acentos en el servidor.

Parámetros del listado: `limit` (1–100), `offset` (≥0) y `genero` (filtro opcional dentro del enum cerrado `{cumbia,pop,himno,alabanzas,adoracion,otros}`). **No existe parámetro `q`**: la búsqueda difusa (acentos, mayúsculas, typos) es una función 100 % del cliente (`frontend/src/lib/busqueda.ts`) — ver más abajo.

```bash
curl -s http://localhost:8080/canciones/1
#{"data":{"id":1,"titulo":"sin-datos-integracion","cantante":null,"genero":"cumbia","anio":null,"letra":"verso 1\nverso 2"}}

curl -s http://localhost:8080/canciones/abc
#{"error":{"code":"bad_request","message":"id debe ser un entero positivo"}}

curl -s -X POST -H "Content-Type: application/json" -d '{"titulo":"X","genero":"reggae","letra":"l"}' http://localhost:8080/canciones
#{"error":{"code":"bad_request","message":"genero fuera del enum cerrado {cumbia,pop,himno,alabanzas,adoracion,otros}"}}

curl -s -X DELETE http://localhost:8080/canciones/1
#{"error":{"code":"method_not_allowed","message":"método no permitido; use GET"}}
# HTTP 405 + cabecera Allow: GET, POST
```

## Nombres de libros

- Los 66 nombres **canónicos** incluyen libros con prefijo "S." (`S. Mateo`, `S. Marcos`, `S. Lucas`, `S. Juan`): el espacio debe ir codificado como `%20` en la URL (`S.%20Juan`).
- El adaptador de libros (`backend/models/books.go`) resuelve **acentos y mayúsculas**: `Genesis`, `génesis`, `GÉNESIS` y `G%C3%A9nesis` devuelven el mismo libro (`Génesis`).
- Un libro inexistente responde `404`: `{"error":{"code":"not_found","message":"libro no encontrado"}}`.

## Manejo de errores

Todas las respuestas de error usan el mismo *envelope*: `{"error":{"code":"...","message":"..."}}`.

| Petición de ejemplo | Código HTTP | `code` | `message` |
| :--- | :---: | :--- | :--- |
| `/versiculos?limit=abc` | 400 | `bad_request` | `limit debe ser un entero entre 1 y 100` |
| `/versiculo/LibroDesconocido/1/1` | 404 | `not_found` | `libro no encontrado` |
| `/versiculo/Genesis/1/999999` | 404 | `not_found` | `versículo no encontrado` |
| `POST /health` | 405 | `method_not_allowed` | `método no permitido; use GET` (cabecera `Allow: GET`) |
| `POST /canciones` con título exacto ya registrado (FEAT-012) | 409 | `conflict` | `ya existe una canción con ese título` |

## Frontend (FEAT-006)

`http://localhost:3000` (Next.js). Consume la API vía `NEXT_PUBLIC_API_URL` (ver `.env.example` en la raíz). Si la API no está arriba, las vistas fallan: arranca primero el backend (paso 2 de [[instalacion#Orden de arranque de servicios (no cambiar el orden)]]). El backend envía `Access-Control-Allow-Origin: *` (solo lectura: los métodos no GET siguen devolviendo 405), por lo que el navegador puede llamarlo directamente desde el frontend sin proxies.

### Pantalla principal `/`

- **Inputs**: libro, capítulo y versículo. El botón *Buscar* (o Enter) pide `GET /versiculo/{libro}/{capitulo}/{versiculo}`.
- **Navegación con flechas**: `↑` muestra el versículo anterior y `↓` el siguiente. En los bordes hay salto entre capítulos: `↑` en el versículo 1 (con capítulo > 1) lleva al último versículo del capítulo anterior; `↓` en el último versículo lleva al versículo 1 del capítulo siguiente (el máximo se obtiene de `GET /versiculos/{libro}/{capitulo}`). Mientras escribes en un input, el navegador conserva su comportamiento nativo (las flechas no navegan).
- **Historial** (columna izquierda): los últimos 20 versículos **buscados**, más reciente primero, sin duplicados consecutivos; la navegación con flechas ↑/↓ **no** registra en el historial (FEAT-007). Se persiste en `localStorage` (`biblia:historial`) y sobrevive a recargas. Clic en una entrada navega a ese versículo. Desde **FEAT-009** cada entrada **expira a las 6 horas** de registrarse (se purga al cargar la página, al buscar y mediante un temporizador de 60 s, así el historial «se borra solo» aunque no recargues) y el panel muestra un botón **«Eliminar historial»** —visible solo cuando hay ≥1 entrada— que pide confirmación (`window.confirm`) y vacía el historial por completo (estado en memoria + `localStorage`). El formato antiguo de almacenamiento (`Versiculo[]`) se migra automáticamente al nuevo (`{v, ts}[]`) sin pérdida al cargar.

### Pantalla de proyección `/proyector`

Segunda pantalla para proyector/monitor externo: muestra el versículo actual en grande (texto + referencia) sobre un lienzo negro con el cursor oculto. Ábrela desde la pantalla principal con el botón «📽 Abrir proyector» (FEAT-007): desde FEAT-008 se abre como **ventana emergente** nombrada `proyectorBiblico` (1280×720) y, si el navegador lo permite (Multi-Screen API), se coloca en el monitor secundario. Se sincroniza **en vivo** con la ventana principal mediante `BroadcastChannel("proyectorBiblico")`, con el evento `storage` de `localStorage` (`biblia:actual`) como respaldo: cada vez que navegas en `/`, el proyector se actualiza sin recargar. En el proyector: `Escape` cierra la ventana, `↑`/`↓` navegan la ventana principal y el doble clic muestra/oculta el cursor. Si el navegador bloquea popups, la pantalla principal lo notifica.

## Canciones (FEAT-010 · FEAT-011 · FEAT-012)

Navbar superior con las secciones **Biblia** (`/`) y **Canciones** (`/canciones`); se renderiza solo en esas dos rutas — no aparece en `/proyector` (AC11).

### Pantalla `/canciones`

- **Búsqueda difusa coherente** (100 % cliente, sin servidor): normaliza acentos y mayúsculas (NFD + strip de diacríticos), busca substrings y tolera typos ligeros (distancia Damerau ≤1, acotado a palabras de ≥4 letras). Con el input en blanco (vacío o solo espacios) **no se muestra nada** (FEAT-017): ni lista ni contador de resultados — solo aparecen al escribir; un typo duro no oculta resultados silenciosamente. El peso por campo prioriza título > cantante > género.
- **Listado paginado**: consume `GET /canciones` (tope de catálogo en cliente: 1000 canciones, páginas de 100).
- **Panel izquierdo «a proyectar»**: cada canción proyectada se añade al panel, con botón de borrado por entrada y **auto-expiración a las 6 horas** (mismo mecanismo TTL que el historial de versículos, pero aislado en su propia clave `localStorage` `biblia:canciones` — no se toca `biblia:historial`, AC8).
- **Proyección**: el botón proyectar divide la letra en **párrafos** (bloques de líneas no vacías separados por al menos una línea en blanco; FEAT-013) y la publica al proyector a través del mismo canal `BroadcastChannel("proyectorBiblico")` de FEAT-008 (con respaldo por evento `storage`); el estado actual se persiste bajo `CANCION_ACTUAL_KEY` + `MODO_PROYECTOR_KEY`, de modo que `/proyector` lo hidrata al montar incluso tras una recarga.
- **Navegación por párrafos**: con el foco adecuado, las flechas `↑`/`↓` navegan los párrafos de la canción proyectada (el proyector publica `navegar_cancion` y la pantalla principal re-emite la canción actual).
- **Caja de vista previa del párrafo (FEAT-015)**: sobre el panel «a proyectar» se muestra una caja que previsualiza en vivo el párrafo que se proyectará en la segunda pantalla (misma fuente de verdad que la línea «Actual:», por lo que la navegación con flechas `↑`/`↓` se refleja al instante). Sin canción seleccionada muestra un hint gris; con una canción cuya letra está vacía, avisa de que no hay párrafos que proyectar. El contenido se anuncia a lectores de pantalla vía `aria-live` y se renderiza con el escaping estándar de React (sin HTML crudo).
- **Alta de canción (FEAT-011)**: el formulario **«Nueva canción»** (columna derecha de `/canciones`) registra canciones desde la UI: título (requerido, ≤200), cantante (opcional, ≤200), género (select cerrado {cumbia, pop, himno, alabanzas, adoracion, otros}), año (opcional, 1000–añoActual+1) y letra (requerida, ≤20000; los párrafos se separan con una línea en blanco; FEAT-013). La validación cliente es mínima (HTML5 `required`/`maxLength`); **el servidor es autoritativo**: los mensajes de error HTTP se muestran íntegros (`role="alert"`). El botón «Guardar» se deshabilita durante el envío (guarda de doble submit) y muestra «Guardando…»; al éxito el formulario se resetea y se confirma con `aria-live`. El envío pasa por el controlador cliente (`useCanciones.crear` → `api.postCancion`, timeout de 10 s), nunca `fetch` directo. Los límites de tamaño siguen siendo **autoritativos en el servidor** (body >64 KiB → 413). Desde **FEAT-012** un título **exactamente** repetido responde **409 `conflict`** y el mensaje llega íntegro a la UI por la misma vía (`role="alert"`). El alta también sigue disponible vía API cruda (`POST /canciones`, sección «Uso de la API» arriba).

## Solución de problemas comunes

| Síntoma | Causa probable | Solución |
| :--- | :--- | :--- |
| El backend aborta al iniciar | Postgres no está arriba | Levanta `biblia_db` primero y verifica: `docker exec biblia_db psql -U biblia -d biblia -tAc "SELECT COUNT(*), COUNT(DISTINCT libro) FROM versiculos;"` → `31104\|66` |
| El backend aborta al iniciar con `SQLSTATE 23505` (FEAT-012) | La tabla `canciones` contiene títulos duplicados y el índice único `canciones_titulo_uniq` no puede crearse (fail-fast D2) | Deduplica conservando el id mínimo por título: `DELETE FROM canciones WHERE id NOT IN (SELECT MIN(id) FROM canciones GROUP BY titulo);` y arranca de nuevo (SQL validado en [[backend-postgres]], sección FEAT-012) |
| `connection refused` en el frontend | API caída | Rearranca el backend (puerto 8080) |
| 404 con nombre de libro válido | Espacio sin codificar | Usa `%20` (p. ej. `S.%20Mateo`) |
| Puerto ocupado | Servicio previo huérfano | `ss -ltnp \| grep -E ':(5432\|8080\|3000)\b'` y sobreescribe el puerto por env var |

## Documentación relacionada

- [[instalacion]] — orden de arranque, puertos y conflictos.
- [[backend-postgres]] — contrato JSON completo con capturas verbatim.
- [[arquitectura]] — capas MVC.
