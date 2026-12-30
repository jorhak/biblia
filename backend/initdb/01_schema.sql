CREATE TABLE IF NOT EXISTS versiculos (
  libro     TEXT      NOT NULL,
  capitulo  INTEGER   NOT NULL,
  versiculo INTEGER   NOT NULL,
  texto     TEXT      NOT NULL,
  PRIMARY KEY (libro, capitulo, versiculo),
  CONSTRAINT versiculos_cap_ver_pos CHECK (capitulo > 0 AND versiculo > 0)
);
