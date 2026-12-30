//go:build integration

package models

import (
	"testing"
)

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
