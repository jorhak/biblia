package routes

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/jorhak/biblia/backend/models"
)

// fakeRepo implementa models.VerseRepository en memoria para probar el
// router HTTP sin Postgres (mismo patrón que controllers/fake_repo_test.go).
type fakeRepo struct{ items []models.Versiculo }

func (f *fakeRepo) List(_ context.Context, limit, offset int) ([]models.Versiculo, error) {
	if offset >= len(f.items) {
		return nil, nil
	}
	end := offset + limit
	if end > len(f.items) {
		end = len(f.items)
	}
	return append([]models.Versiculo(nil), f.items[offset:end]...), nil
}
func (f *fakeRepo) CountTotal(_ context.Context) (int64, error) { return int64(len(f.items)), nil }
func (f *fakeRepo) FindByChapter(_ context.Context, libro string, capitulo int) ([]models.Versiculo, error) {
	var out []models.Versiculo
	for _, v := range f.items {
		if v.Libro == libro && v.Capitulo == capitulo {
			out = append(out, v)
		}
	}
	return out, nil
}
func (f *fakeRepo) FindVerse(_ context.Context, libro string, capitulo, versiculo int) (*models.Versiculo, error) {
	for i := range f.items {
		if f.items[i].Libro == libro && f.items[i].Capitulo == capitulo && f.items[i].Versiculo == versiculo {
			v := f.items[i]
			return &v, nil
		}
	}
	return nil, nil
}
func (f *fakeRepo) DistinctBooks(_ context.Context) ([]string, error) {
	return []string{"S. Juan"}, nil
}

func newTestRouter(t *testing.T) http.Handler {
	t.Helper()
	repo := &fakeRepo{items: []models.Versiculo{
		{Libro: "S. Juan", Capitulo: 3, Versiculo: 16, Texto: "Porque esto..."},
	}}
	books := models.NewBookResolver([]string{"S. Juan"})
	return NewRouter(repo, books)
}

// FEAT-006 AC6: toda respuesta GET del backend debe incluir el encabezado
// Access-Control-Allow-Origin: * para que el frontend (otro origen/puerto)
// pueda consumirla desde el navegador.
func TestCORSHeaderEnRespuestasGET(t *testing.T) {
	h := newTestRouter(t)
	cases := []struct {
		name       string
		target     string
		wantStatus int
	}{
		{"health", "/health", http.StatusOK},
		{"versiculo singular", "/versiculo/S.%20Juan/3/16", http.StatusOK},
		{"capitulo", "/versiculos/S.%20Juan/3", http.StatusOK},
		{"error 404 envelope", "/versiculo/Inexistente/1/1", http.StatusNotFound},
		{"metodo no permitido", "/versiculo/S.%20Juan/3/16", http.StatusMethodNotAllowed},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			method := http.MethodGet
			if tc.wantStatus == http.StatusMethodNotAllowed {
				method = http.MethodPost
			}
			req := httptest.NewRequest(method, tc.target, nil)
			rr := httptest.NewRecorder()
			h.ServeHTTP(rr, req)
			if rr.Code != tc.wantStatus {
				t.Fatalf("status = %d, esperado %d", rr.Code, tc.wantStatus)
			}
			if got := rr.Header().Get("Access-Control-Allow-Origin"); got != "*" {
				t.Fatalf("Access-Control-Allow-Origin = %q, esperado %q", got, "*")
			}
		})
	}
}
