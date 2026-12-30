//go:build integration

package models

import (
	"testing"
)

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
