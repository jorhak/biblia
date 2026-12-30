//go:build integration

package models

import (
	"context"
	"os"
	"testing"
	"time"
)

// testRepo construye el repositorio contra TEST_DATABASE_URL.
// Sin la variable el test se omite (skip limpio).
func testRepo(t *testing.T) (*PgxVerseRepo, context.Context) {
	t.Helper()
	dsn := os.Getenv("TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("TEST_DATABASE_URL no definida; omitiendo prueba de integración")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	t.Cleanup(cancel)
	repo, err := NewPgxVerseRepoFromDSN(ctx, dsn)
	if err != nil {
		t.Fatalf("NewPgxVerseRepoFromDSN: %v", err)
	}
	t.Cleanup(func() { repo.Close() })
	return repo, ctx
}

// CA-10/CA-11: List respeta limit/offset, orden y la primera fila
// es 1 Corintios 1:1 (orden alfabético por libro); offset >= total devuelve 0 filas sin error.
func TestPgxVerseRepo_List(t *testing.T) {
	repo, ctx := testRepo(t)

	rows, err := repo.List(ctx, 5, 0)
	if err != nil {
		t.Fatalf("List(5,0): %v", err)
	}
	if len(rows) != 5 {
		t.Fatalf("List(5,0) = %d filas, quiero 5", len(rows))
	}
	if rows[0].Libro != "1 Corintios" || rows[0].Capitulo != 1 || rows[0].Versiculo != 1 {
		t.Fatalf("primera fila = %+v, quiero 1 Corintios 1:1", rows[0])
	}
	if rows[0].Texto == "" {
		t.Fatal("primera fila con texto vacío")
	}

	// Orden: cada fila debe ser >= anterior en (libro, capitulo, versiculo).
	for i := 1; i < len(rows); i++ {
		prev, cur := rows[i-1], rows[i]
		if prev.Libro > cur.Libro ||
			(prev.Libro == cur.Libro && prev.Capitulo > cur.Capitulo) ||
			(prev.Libro == cur.Libro && prev.Capitulo == cur.Capitulo && prev.Versiculo >= cur.Versiculo) {
			t.Fatalf("orden inválido en i=%d: %+v luego %+v", i, prev, cur)
		}
	}

	// Page 2 sigue a page 1 sin solaparse.
	page2, err := repo.List(ctx, 5, 5)
	if err != nil {
		t.Fatalf("List(5,5): %v", err)
	}
	if len(page2) != 5 {
		t.Fatalf("List(5,5) = %d filas, quiero 5", len(page2))
	}
	if page2[0].Libro == rows[4].Libro && page2[0].Capitulo == rows[4].Capitulo &&
		page2[0].Versiculo == rows[4].Versiculo {
		t.Fatalf("offset 5 solapa la última fila de offset 0: %+v", page2[0])
	}

	// Offset >= total: 0 filas, sin error.
	tail, err := repo.List(ctx, 20, 999999999)
	if err != nil {
		t.Fatalf("List(20,999999999): %v", err)
	}
	if len(tail) != 0 {
		t.Fatalf("List(20,999999999) = %d filas, quiero 0", len(tail))
	}
}

// CA-9: CountTotal devuelve 31104 (dato real de la DB, verificado por psql).
func TestPgxVerseRepo_CountTotal(t *testing.T) {
	repo, ctx := testRepo(t)

	total, err := repo.CountTotal(ctx)
	if err != nil {
		t.Fatalf("CountTotal: %v", err)
	}
	if total != 31104 {
		t.Fatalf("CountTotal = %d, quiero 31104", total)
	}
}

// CA-10: FindByChapter devuelve todos los versículos del capítulo en orden;
// capítulo inexistente devuelve slice vacío/nil sin error.
func TestPgxVerseRepo_FindByChapter(t *testing.T) {
	repo, ctx := testRepo(t)

	t.Run("Génesis capitulo 1 = 31 versículos", func(t *testing.T) {
		rows, err := repo.FindByChapter(ctx, "Génesis", 1)
		if err != nil {
			t.Fatalf("FindByChapter(Génesis,1): %v", err)
		}
		if len(rows) != 31 {
			t.Fatalf("Génesis 1 = %d versículos, quiero 31", len(rows))
		}
		for i := 1; i < len(rows); i++ {
			if rows[i].Capitulo != 1 || rows[i].Versiculo <= rows[i-1].Versiculo {
				t.Fatalf("orden inválido en i=%d: %+v", i, rows[i])
			}
		}
		if rows[0].Versiculo != 1 {
			t.Fatalf("primer versículo = %d, quiero 1", rows[0].Versiculo)
		}
	})

	t.Run("S. Juan capitulo 3 = 36 versículos", func(t *testing.T) {
		rows, err := repo.FindByChapter(ctx, "S. Juan", 3)
		if err != nil {
			t.Fatalf("FindByChapter(S. Juan,3): %v", err)
		}
		if len(rows) != 36 {
			t.Fatalf("S. Juan 3 = %d versículos, quiero 36", len(rows))
		}
	})

	t.Run("libro inexistente Juan devuelve 0 filas sin error", func(t *testing.T) {
		rows, err := repo.FindByChapter(ctx, "Juan", 3)
		if err != nil {
			t.Fatalf("FindByChapter(Juan,3): %v", err)
		}
		if len(rows) != 0 {
			t.Fatalf("Juan 3 = %d filas, quiero 0 (slice vacío/nil)", len(rows))
		}
	})
}

// FEAT-004: FindVerse devuelve el versículo exacto identificado por
// (libro, capitulo, versiculo); nil, nil si no existe, sin error.
func TestPgxVerseRepo_FindVerse(t *testing.T) {
	repo, ctx := testRepo(t)

	t.Run("Génesis 1:1 existe", func(t *testing.T) {
		v, err := repo.FindVerse(ctx, "Génesis", 1, 1)
		if err != nil {
			t.Fatalf("FindVerse(Génesis,1,1): %v", err)
		}
		if v == nil {
			t.Fatal("FindVerse(Génesis,1,1) = nil, quiero el versículo")
		}
		if v.Libro != "Génesis" || v.Capitulo != 1 || v.Versiculo != 1 {
			t.Fatalf("coordenadas inesperadas: %+v", *v)
		}
		if v.Texto != "En el principio creó Dios los cielos y la tierra." {
			t.Fatalf("texto inesperado: %q", v.Texto)
		}
	})

	t.Run("S. Juan 3:16 existe", func(t *testing.T) {
		v, err := repo.FindVerse(ctx, "S. Juan", 3, 16)
		if err != nil {
			t.Fatalf("FindVerse(S. Juan,3,16): %v", err)
		}
		if v == nil {
			t.Fatal("FindVerse(S. Juan,3,16) = nil, quiero el versículo")
		}
		if v.Versiculo != 16 || v.Texto == "" {
			t.Fatalf("versículo inesperado: %+v", *v)
		}
	})

	t.Run("versículo inexistente devuelve nil sin error", func(t *testing.T) {
		v, err := repo.FindVerse(ctx, "Génesis", 1, 999999)
		if err != nil {
			t.Fatalf("FindVerse(Génesis,1,999999): %v", err)
		}
		if v != nil {
			t.Fatalf("esperado nil, obtenido %+v", *v)
		}
	})

	t.Run("libro inexistente devuelve nil sin error", func(t *testing.T) {
		v, err := repo.FindVerse(ctx, "Juan", 3, 16)
		if err != nil {
			t.Fatalf("FindVerse(Juan,3,16): %v", err)
		}
		if v != nil {
			t.Fatalf("esperado nil, obtenido %+v", *v)
		}
	})
}

// FEAT-004: DistinctBooks devuelve los 66 nombres de libro distintos, sin
// duplicados e incluyendo los nombres con prefijo "S." y acentuados.
func TestPgxVerseRepo_DistinctBooks(t *testing.T) {
	repo, ctx := testRepo(t)

	names, err := repo.DistinctBooks(ctx)
	if err != nil {
		t.Fatalf("DistinctBooks: %v", err)
	}
	if len(names) != 66 {
		t.Fatalf("DistinctBooks = %d nombres, quiero 66", len(names))
	}
	seen := map[string]bool{}
	for _, name := range names {
		if seen[name] {
			t.Fatalf("nombre duplicado en DistinctBooks: %q", name)
		}
		seen[name] = true
	}
	for _, want := range []string{"Génesis", "Éxodo", "Números", "S. Mateo", "Apocalipsis"} {
		if !seen[want] {
			t.Errorf("falta el nombre canónico %q en DistinctBooks", want)
		}
	}
}
