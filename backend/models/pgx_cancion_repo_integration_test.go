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
			letra    TEXT NOT NULL CHECK (char_length(letra) >= 1)
		)`,
		`CREATE INDEX IF NOT EXISTS canciones_genero_idx ON canciones(genero)`,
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

// AC2: Create + GetByID round-trip íntegro, con cantante/año NULL y con valor;
// id inexistente devuelve nil sin error; género fuera del enum es rechazado.
func TestPgxCancionRepo_CreateGetByID(t *testing.T) {
	repo, ctx := testCancionRepo(t)

	t.Run("cantante NULL y año NULL", func(t *testing.T) {
		in := Cancion{Titulo: "sin-datos-integracion", Genero: "cumbia", Letra: "verso 1\nverso 2"}
		created, err := repo.Create(ctx, in)
		if err != nil {
			t.Fatalf("Create: %v", err)
		}
		if created.ID <= 0 {
			t.Fatalf("ID asignado = %d, quiero > 0", created.ID)
		}
		got, err := repo.GetByID(ctx, created.ID)
		if err != nil {
			t.Fatalf("GetByID(%d): %v", created.ID, err)
		}
		if got == nil {
			t.Fatal("GetByID = nil, quiero la canción")
		}
		if got.Titulo != in.Titulo || got.Genero != in.Genero || got.Letra != in.Letra {
			t.Fatalf("round-trip divergente: %+v", *got)
		}
		if got.Cantante != nil {
			t.Fatalf("cantante esperado NULL, obtenido %q", *got.Cantante)
		}
		if got.Anio != nil {
			t.Fatalf("año esperado NULL, obtenido %d", *got.Anio)
		}
	})

	t.Run("cantante y año con valor", func(t *testing.T) {
		cantante, anio := "Artista X", 1999
		in := Cancion{Titulo: "con-datos-integracion", Cantante: &cantante, Genero: "himno", Anio: &anio, Letra: "letra"}
		created, err := repo.Create(ctx, in)
		if err != nil {
			t.Fatalf("Create: %v", err)
		}
		got, err := repo.GetByID(ctx, created.ID)
		if err != nil {
			t.Fatalf("GetByID(%d): %v", created.ID, err)
		}
		if got == nil || got.Cantante == nil || *got.Cantante != cantante ||
			got.Anio == nil || *got.Anio != anio {
			t.Fatalf("round-trip divergente: %+v", got)
		}
	})

	t.Run("id inexistente devuelve nil sin error", func(t *testing.T) {
		got, err := repo.GetByID(ctx, 9223372036854775807)
		if err != nil {
			t.Fatalf("GetByID(id inexistente): %v", err)
		}
		if got != nil {
			t.Fatalf("esperado nil, obtenido %+v", *got)
		}
	})

	t.Run("género fuera del enum es rechazado por el CHECK", func(t *testing.T) {
		if _, err := repo.Create(ctx, Cancion{Titulo: "invalida", Genero: "rock", Letra: "x"}); err == nil {
			t.Fatal("Create con género fuera del enum debería fallar (CHECK constraint)")
		}
	})
}

// AC5: List paginado devuelve total correcto, aplica el límite con orden
// estable (titulo, id), las páginas no se solapan y offset>=total da 0 filas.
func TestPgxCancionRepo_ListPaginado(t *testing.T) {
	repo, ctx := testCancionRepo(t)

	// Fixtures propios: el test debe ser autónomo y no depender de residuos de
	// otros tests sobre la misma tabla real (idempotente entre ejecuciones).
	fixtures := []string{"fixture-pagina-1", "fixture-pagina-2", "fixture-pagina-3"}
	for i, titulo := range fixtures {
		if _, err := repo.Create(ctx, Cancion{Titulo: titulo, Genero: "otros", Letra: "fixture"}); err != nil {
			t.Fatalf("Create fixture %d: %v", i+1, err)
		}
	}

	rows, err := repo.List(ctx, "", 3, 0)
	if err != nil {
		t.Fatalf("List(genero='',3,0): %v", err)
	}
	total, err := repo.CountTotal(ctx, "")
	if err != nil {
		t.Fatalf("CountTotal(género=''): %v", err)
	}
	if total < 3 {
		t.Fatalf("Total = %d, quiero >= 3 tras los Create del round-trip", total)
	}
	if len(rows) != 3 {
		t.Fatalf("limit=3 devolvió %d filas, quiero 3", len(rows))
	}
	// Orden estable titulo,id: cada fila >= anterior.
	for i := 1; i < len(rows); i++ {
		prev, cur := rows[i-1], rows[i]
		if prev.Titulo > cur.Titulo || (prev.Titulo == cur.Titulo && prev.ID >= cur.ID) {
			t.Fatalf("orden inválido en i=%d: %+v luego %+v", i, prev, cur)
		}
	}
	// Página 2 con el mismo total y sin solapar identidades con la página 1.
	rows2, err := repo.List(ctx, "", 3, 3)
	if err != nil {
		t.Fatalf("List(3,3): %v", err)
	}
	total2, err := repo.CountTotal(ctx, "")
	if err != nil {
		t.Fatalf("CountTotal(página 2): %v", err)
	}
	if total2 != total {
		t.Fatalf("Total cambió entre páginas: %d vs %d", total2, total)
	}
	seen := map[int64]bool{}
	for _, row := range rows {
		seen[row.ID] = true
	}
	for _, row := range rows2 {
		if seen[row.ID] {
			t.Fatalf("offset 3 solapa la página 1: id=%d", row.ID)
		}
	}
	// Offset fuera de rango: 0 filas, sin error.
	tail, err := repo.List(ctx, "", 20, int(total+1000))
	if err != nil {
		t.Fatalf("List(offset grande): %v", err)
	}
	if len(tail) != 0 {
		t.Fatalf("offset fuera de rango devolvió %d filas, quiero 0", len(tail))
	}
}

// AC5: filtro por género (equality) devuelve solo el género pedido.
func TestPgxCancionRepo_ListFiltroGenero(t *testing.T) {
	repo, ctx := testCancionRepo(t)

	rows, err := repo.List(ctx, "pop", 100, 0)
	if err != nil {
		t.Fatalf("List(género=pop): %v", err)
	}
	for _, row := range rows {
		if row.Genero != "pop" {
			t.Fatalf("filtro género=pop devolvió género %q (%+v)", row.Genero, row)
		}
	}
	// Invariantes del total: CountTotal(género) cubre las filas devueltas y
	// nunca supera al total general.
	popTotal, err := repo.CountTotal(ctx, "pop")
	if err != nil {
		t.Fatalf("CountTotal(género=pop): %v", err)
	}
	if popTotal < int64(len(rows)) {
		t.Fatalf("CountTotal(pop)=%d < filas devueltas por List=%d", popTotal, len(rows))
	}
	allTotal, err := repo.CountTotal(ctx, "")
	if err != nil {
		t.Fatalf("CountTotal(sin filtro): %v", err)
	}
	if popTotal > allTotal {
		t.Fatalf("total filtrado %d > total general %d", popTotal, allTotal)
	}
}
