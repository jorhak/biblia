//go:build integration

package models

import (
	"context"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// Comprobación en tiempo de compilación: el repo pgx satisface el contrato
// CancionRepository (FEAT-010 T2; espejo de fakeCancionRepo en controllers).
var _ CancionRepository = (*PgxCancionRepo)(nil)

// testCancionRepo construye el repositorio de canciones contra TEST_DATABASE_URL.
// Sin la variable el test se omite (skip limpio), igual que testRepo.
// Aísla la tabla `canciones` al inicio (TRUNCATE ... RESTART IDENTITY) para que
// cada prueba sea autónoma e idempotente entre ejecuciones: no depende de
// residuos de otras pruebas ni de corridas previas (p. ej. ListPaginado compara
// el orden como strings Go —byte ASCII— mientras la BD ordena con la colación
// en_US.utf8, y los títulos fijos de CreateGetByID colisionarían al reejecutar).
func testCancionRepo(t *testing.T) (*PgxCancionRepo, context.Context) {
	t.Helper()
	dsn := os.Getenv("TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("TEST_DATABASE_URL no definida; omitiendo prueba de integración")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	t.Cleanup(cancel)
	repo, err := NewPgxCancionRepoFromDSN(ctx, dsn)
	if err != nil {
		t.Fatalf("NewPgxCancionRepoFromDSN: %v", err)
	}
	t.Cleanup(func() { repo.Close() })
	if _, err := repo.pool.Exec(ctx, "TRUNCATE TABLE canciones RESTART IDENTITY"); err != nil {
		t.Fatalf("TRUNCATE canciones (aislamiento): %v", err)
	}
	return repo, ctx
}

// AC1: el setup DDL (CREATE TABLE IF NOT EXISTS + índice) es idempotente:
// ejecutarlo dos veces seguidas no falla (volumen ya inicializado + reinicio).
func TestPgxCancionRepo_SetupIdempotente(t *testing.T) {
	dsn := os.Getenv("TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("TEST_DATABASE_URL no definida; omitiendo prueba de integración")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	t.Cleanup(cancel)
	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		t.Fatalf("pgxpool.New: %v", err)
	}
	t.Cleanup(pool.Close)
	ddl := []string{
		`CREATE TABLE IF NOT EXISTS canciones (
			id       BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
			titulo   TEXT NOT NULL CHECK (char_length(titulo) BETWEEN 1 AND 200),
			cantante TEXT CHECK (cantante IS NULL OR char_length(cantante) <= 200),
			genero   TEXT NOT NULL CHECK (genero IN ('cumbia','pop','himno','alabanzas','adoracion','otros')),
			anio     INTEGER CHECK (anio IS NULL OR (anio >= 1000 AND anio <= 2999)),
			letra    TEXT NOT NULL CHECK (char_length(letra) BETWEEN 1 AND 20000)
		)`,
		`CREATE INDEX IF NOT EXISTS canciones_genero_idx ON canciones(genero)`,
		`CREATE UNIQUE INDEX IF NOT EXISTS canciones_titulo_uniq ON canciones(titulo)`,
	}
	// Llamada doble del setup: el segundo CREATE IF NOT EXISTS no debe fallar.
	for i := 1; i <= 2; i++ {
		for _, stmt := range ddl {
			if _, err := pool.Exec(ctx, stmt); err != nil {
				t.Fatalf("setup DDL llamada %d: %v", i, err)
			}
		}
	}
}
