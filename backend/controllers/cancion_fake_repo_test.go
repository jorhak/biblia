package controllers

import (
	"context"
	"sort"

	"github.com/jorhak/biblia/backend/models"
)

// fakeCancionRepo es un repositorio in-memory que mimetiza el contrato de
// models.CancionRepository (FEAT-010 T2/T3) sin necesidad de Postgres.
// Sigue el patrón de fakeVerseRepo (fake_repo_test.go).
type fakeCancionRepo struct {
	items     []models.Cancion
	nextID    int64
	listErr   error
	countErr  error
	getErr    error
	createErr error
	// lastListGenero registra el último genero consultado en List (aserciones).
	lastListGenero string
}

// Comprobación en tiempo de compilación: el fake satisface el contrato real.
var _ models.CancionRepository = (*fakeCancionRepo)(nil)

// sorted devuelve los ítems en orden estable titulo,id (orden del contrato).
func (f *fakeCancionRepo) sorted() []models.Cancion {
	out := append([]models.Cancion(nil), f.items...)
	sort.Slice(out, func(i, j int) bool {
		a, b := out[i], out[j]
		if a.Titulo != b.Titulo {
			return a.Titulo < b.Titulo
		}
		return a.ID < b.ID
	})
	return out
}

// filtered aplica el filtro equality por genero ("" = sin filtro).
func (f *fakeCancionRepo) filtered(genero string) []models.Cancion {
	var out []models.Cancion
	for _, c := range f.sorted() {
		if genero == "" || c.Genero == genero {
			out = append(out, c)
		}
	}
	return out
}

func (f *fakeCancionRepo) List(_ context.Context, genero string, limit, offset int) ([]models.Cancion, error) {
	if f.listErr != nil {
		return nil, f.listErr
	}
	f.lastListGenero = genero
	all := f.filtered(genero)
	if offset >= len(all) {
		return []models.Cancion{}, nil
	}
	end := offset + limit
	if end > len(all) {
		end = len(all)
	}
	return all[offset:end], nil
}

func (f *fakeCancionRepo) CountTotal(_ context.Context, genero string) (int64, error) {
	if f.countErr != nil {
		return 0, f.countErr
	}
	return int64(len(f.filtered(genero))), nil
}

// GetByID mimetiza la búsqueda por id; nil, nil si no existe.
func (f *fakeCancionRepo) GetByID(_ context.Context, id int64) (*models.Cancion, error) {
	if f.getErr != nil {
		return nil, f.getErr
	}
	for _, c := range f.items {
		if c.ID == id {
			got := c
			return &got, nil
		}
	}
	return nil, nil
}

// Create asigna id incremental y persiste en memoria (sin escrituras parciales:
// solo añade si no hay error inyectado). Mimetiza la unicidad exacta del título
// (FEAT-012 spec D4): un título ya existente devuelve el sentinela
// models.ErrTituloDuplicado, igual que la DB con canciones_titulo_uniq.
func (f *fakeCancionRepo) Create(_ context.Context, c models.Cancion) (*models.Cancion, error) {
	if f.createErr != nil {
		return nil, f.createErr
	}
	for _, existing := range f.items {
		if existing.Titulo == c.Titulo {
			return nil, models.ErrTituloDuplicado
		}
	}
	f.nextID++
	c.ID = f.nextID
	f.items = append(f.items, c)
	got := c
	return &got, nil
}

// newFakeCancionRepo construye un dataset determinista de 5 canciones que cubre
// el enum cerrado, títulos duplicados (orden estable por id) y géneros distintos.
func newFakeCancionRepo() *fakeCancionRepo {
	return &fakeCancionRepo{items: []models.Cancion{
		{ID: 1, Titulo: "Amén", Genero: "himno", Letra: "verso uno\nverso dos"},
		{ID: 2, Titulo: "Cumbia vieja", Genero: "cumbia", Letra: "letra 2"},
		{ID: 3, Titulo: "Corazón", Genero: "pop", Letra: "letra 3"},
		{ID: 4, Titulo: "Doxología", Genero: "alabanzas", Letra: "letra 4"},
		{ID: 5, Titulo: "Amén", Genero: "otros", Letra: "letra 5"},
	}}
}
