-- Seed vía COPY CSV (RFC-4180): nunca split por coma en Go/SQL.
-- El CSV de origen tiene 31.210 filas pero solo 31.104 claves únicas
-- (libro, capitulo, versiculo): 106 duplicados (p.ej. Nehemías 7:73,
-- Salmos 57:3, Abdías 1:1-18). Se descarta un duplicado por clave
-- conservando el texto ordenado alfabéticamente (determinista),
-- SIN modificar el CSV original.
CREATE TEMP TABLE _staging (
    libro TEXT NOT NULL,
    capitulo INT NOT NULL,
    versiculo INT NOT NULL,
    texto TEXT NOT NULL
);
COPY _staging (libro, capitulo, versiculo, texto)
    FROM '/seed/biblia_rvr1960.csv'
    WITH (FORMAT csv, HEADER true);
INSERT INTO versiculos (libro, capitulo, versiculo, texto)
    SELECT DISTINCT ON (libro, capitulo, versiculo)
           libro, capitulo, versiculo, texto
    FROM _staging
    ORDER BY libro, capitulo, versiculo, texto;
DROP TABLE _staging;
-- Verificación esperada: SELECT count(*) FROM versiculos; -> 31104
--                         SELECT count(DISTINCT libro) FROM versiculos; -> 66
