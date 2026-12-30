package controllers

import (
	"context"
	"fmt"
	"sort"

	"github.com/jorhak/biblia/backend/models"
)

// fakeVerseRepo es un repositorio in-memory que mimetiza el contrato de
// models.VerseRepository (ordenación por libro/capitulo/versiculo y
// paginación LIMIT/OFFSET) sin necesidad de Postgres.
type fakeVerseRepo struct {
	items             []models.Versiculo
	listErr, countErr error
	findErr           error
	lastListLimit     int
	lastListOffset    int
}

func (f *fakeVerseRepo) sorted() []models.Versiculo {
	out := append([]models.Versiculo(nil), f.items...)
	sort.Slice(out, func(i, j int) bool {
		a, b := out[i], out[j]
		if a.Libro != b.Libro {
			return a.Libro < b.Libro
		}
		if a.Capitulo != b.Capitulo {
			return a.Capitulo < b.Capitulo
		}
		return a.Versiculo < b.Versiculo
	})
	return out
}

func (f *fakeVerseRepo) List(_ context.Context, limit, offset int) ([]models.Versiculo, error) {
	if f.listErr != nil {
		return nil, f.listErr
	}
	f.lastListLimit, f.lastListOffset = limit, offset
	all := f.sorted()
	if offset >= len(all) {
		return []models.Versiculo{}, nil
	}
	end := offset + limit
	if end > len(all) {
		end = len(all)
	}
	return all[offset:end], nil
}

func (f *fakeVerseRepo) CountTotal(_ context.Context) (int64, error) {
	if f.countErr != nil {
		return 0, f.countErr
	}
	return int64(len(f.items)), nil
}

func (f *fakeVerseRepo) FindByChapter(_ context.Context, libro string, capitulo int) ([]models.Versiculo, error) {
	if f.findErr != nil {
		return nil, f.findErr
	}
	var out []models.Versiculo
	for _, v := range f.sorted() {
		if v.Libro == libro && v.Capitulo == capitulo {
			out = append(out, v)
		}
	}
	return out, nil
}

// FindVerse mimetiza la búsqueda de un versículo exacto (FEAT-004);
// nil, nil si no existe.
func (f *fakeVerseRepo) FindVerse(_ context.Context, libro string, capitulo, versiculo int) (*models.Versiculo, error) {
	if f.findErr != nil {
		return nil, f.findErr
	}
	for _, v := range f.sorted() {
		if v.Libro == libro && v.Capitulo == capitulo && v.Versiculo == versiculo {
			got := v
			return &got, nil
		}
	}
	return nil, nil
}

// DistinctBooks mimetiza la lista de nombres canónicos de libro ordenados.
func (f *fakeVerseRepo) DistinctBooks(_ context.Context) ([]string, error) {
	seen := map[string]bool{}
	var out []string
	for _, v := range f.items {
		if !seen[v.Libro] {
			seen[v.Libro] = true
			out = append(out, v.Libro)
		}
	}
	sort.Strings(out)
	return out, nil
}

// newFakeResolver construye el adaptador de libros (FEAT-004) a partir de
// los nombres canónicos del dataset del fake.
func newFakeResolver(repo *fakeVerseRepo) *models.BookResolver {
	names, err := repo.DistinctBooks(context.Background())
	if err != nil {
		panic(err)
	}
	return models.NewBookResolver(names)
}

// newFakeRepo construye un dataset pequeño y determinista de 25 versículos
// (mismo tamaño que el límite por defecto de listado) con: libro acentuado
// "Génesis" (cap 1 v1 contiene "Principio"), texto con comas internas y
// ausencias para los casos 404.
func newFakeRepo() *fakeVerseRepo {
	items := []models.Versiculo{
		{Libro: "Génesis", Capitulo: 1, Versiculo: 1, Texto: "En el principio creó Dios los cielos y la tierra."},
		{Libro: "Génesis", Capitulo: 1, Versiculo: 2, Texto: "Y la tierra estaba desordenada y vacía."},
		{Libro: "Génesis", Capitulo: 2, Versiculo: 1, Texto: "texto, con, comas, internas"},
		{Libro: "Génesis", Capitulo: 2, Versiculo: 2, Texto: "Y Jehová Dios bendijo el séptimo día."},
		{Libro: "Éxodo", Capitulo: 1, Versiculo: 1, Texto: "Estos son los nombres."},
		{Libro: "Éxodo", Capitulo: 1, Versiculo: 2, Texto: "De Rubén y de Simeón."},
		{Libro: "Éxodo", Capitulo: 1, Versiculo: 3, Texto: "De Levi y de Judá."},
		{Libro: "Éxodo", Capitulo: 2, Versiculo: 1, Texto: "Uno de los hijos de Levi."},
		{Libro: "Éxodo", Capitulo: 2, Versiculo: 2, Texto: "Su nombre fue Amram."},
		{Libro: "Levítico", Capitulo: 1, Versiculo: 1, Texto: "Habló a los hijos de Israel."},
		{Libro: "Levítico", Capitulo: 1, Versiculo: 2, Texto: "Cuando alguno de vosotros ofriere."},
		{Libro: "Levítico", Capitulo: 1, Versiculo: 3, Texto: "Si su ofrenda fuere."},
		{Libro: "Levítico", Capitulo: 1, Versiculo: 4, Texto: "Cordero, buey, cabra."},
		{Libro: "Números", Capitulo: 1, Versiculo: 1, Texto: "Habló Jehová a Moisés."},
		{Libro: "Números", Capitulo: 1, Versiculo: 2, Texto: "Haced el censo."},
		{Libro: "Números", Capitulo: 1, Versiculo: 3, Texto: "De veinte años arriba."},
		{Libro: "Números", Capitulo: 1, Versiculo: 4, Texto: "De cada tribu un príncipe."},
		{Libro: "Números", Capitulo: 1, Versiculo: 5, Texto: "Con vosotros estará."},
		{Libro: "Deuteronomio", Capitulo: 1, Versiculo: 1, Texto: "Estas son las palabras."},
	}
	// Completar Deuteronomio cap 1 hasta 7 versículos (total 25).
	for i := 2; i <= 7; i++ {
		items = append(items, models.Versiculo{Libro: "Deuteronomio", Capitulo: 1, Versiculo: i, Texto: fmt.Sprintf("Versículo deuteronomio %d.", i)})
	}
	return &fakeVerseRepo{items: items}
}
