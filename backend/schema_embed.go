package main

import (
	"context"
	_ "embed"
	"fmt"

	"github.com/jackc/pgx/v5/pgxpool"
)

// cancionesSchema empaqueta el DDL idempotente de la tabla `canciones`
// (FEAT-010, spec D1: doble vía initdb + embed). Al ejecutarse el backend
// contra un volumen ya inicializado, initdb no re-corre; el embed cubre ese
// hueco con CREATE TABLE IF NOT EXISTS (fail-fast como el resto del arranque).
//
//go:embed initdb/03_canciones.sql
var cancionesSchema string

// applyCancionesSchema ejecuta el DDL embebido contra la base indicada.
// Es idempotente: puede invocarse en cada arranque sin efecto secundario
// sobre datos existentes.
func applyCancionesSchema(ctx context.Context, dsn string) error {
	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		return fmt.Errorf("abrir pool para DDL embebido: %w", err)
	}
	defer pool.Close()
	if _, err := pool.Exec(ctx, cancionesSchema); err != nil {
		return fmt.Errorf("aplicar DDL embebido de canciones: %w", err)
	}
	return nil
}
