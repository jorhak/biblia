-- FEAT-010: tabla `canciones` con enum cerrado de género (spec D2).
-- DDL idempotente: se aplica por doble vía (spec D1) — docker-entrypoint-initdb.d
-- en volúmenes nuevos (orden alfabético 01→03) y el backend al arrancar vía
-- go:embed (schema_embed.go). CREATE IF NOT EXISTS garantiza que un volumen ya
-- inicializado no se rompa al reiniciar.
CREATE TABLE IF NOT EXISTS canciones (
  id       BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  titulo   TEXT NOT NULL CHECK (char_length(titulo) BETWEEN 1 AND 200),
  cantante TEXT CHECK (cantante IS NULL OR char_length(cantante) <= 200),
  genero   TEXT NOT NULL CHECK (genero IN ('cumbia','pop','himno','alabanzas','adoracion','otros')),
  anio     INTEGER CHECK (anio IS NULL OR (anio >= 1000 AND anio <= 2999)),
  letra    TEXT NOT NULL CHECK (char_length(letra) BETWEEN 1 AND 20000)
);
CREATE INDEX IF NOT EXISTS canciones_genero_idx ON canciones(genero);
-- FEAT-012 (spec D2/D4): unicidad EXACTA byte a byte del título; la DB es la
-- autoridad (D1). Doble vía ya establecida: initdb (volúmenes nuevos) y el
-- mismo archivo embebido con go:embed en cada arranque (schema_embed.go).
CREATE UNIQUE INDEX IF NOT EXISTS canciones_titulo_uniq ON canciones(titulo);