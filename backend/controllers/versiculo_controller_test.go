package controllers

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"sort"
	"strings"
	"testing"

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

type errorEnvelope struct {
	Error struct {
		Code    string `json:"code"`
		Message string `json:"message"`
	} `json:"error"`
}

type listResponse struct {
	Data       []models.Versiculo `json:"data"`
	Limit      int                `json:"limit"`
	Offset     int                `json:"offset"`
	Total      int64              `json:"total"`
	NextOffset int                `json:"next_offset"`
}

type chapterResponse struct {
	Libro      string `json:"libro"`
	Capitulo   int    `json:"capitulo"`
	Versiculos []struct {
		Versiculo int    `json:"versiculo"`
		Texto     string `json:"texto"`
	} `json:"versiculos"`
}

func decodeList(t *testing.T, rec *httptest.ResponseRecorder) listResponse {
	t.Helper()
	var got listResponse
	if err := json.NewDecoder(rec.Body).Decode(&got); err != nil {
		t.Fatalf("cuerpo no es JSON válido: %v (body=%q)", err, rec.Body.String())
	}
	return got
}

func decodeError(t *testing.T, rec *httptest.ResponseRecorder) errorEnvelope {
	t.Helper()
	var got errorEnvelope
	if err := json.NewDecoder(rec.Body).Decode(&got); err != nil {
		t.Fatalf("cuerpo de error no es JSON válido: %v (body=%q)", err, rec.Body.String())
	}
	return got
}

func get(handler http.Handler, target string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(http.MethodGet, target, nil)
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	return rec
}

// TestListadoDefaultCA4 cubre CA-4: GET /versiculos por defecto → 200,
// data len 20 (límite por defecto), limit=20, offset=0, next_offset=20,
// total=25 (tamaño del dataset fake) y campos por item presentes.
func TestListadoDefaultCA4(t *testing.T) {
	h := NewVerseController(newFakeRepo())
	rec := get(h, "/versiculos")
	if rec.Code != http.StatusOK {
		t.Fatalf("esperado 200, obtenido %d (body=%q)", rec.Code, rec.Body.String())
	}
	if ct := rec.Header().Get("Content-Type"); !strings.Contains(ct, "application/json") {
		t.Errorf("Content-Type esperado application/json, obtenido %q", ct)
	}
	got := decodeList(t, rec)
	if len(got.Data) != 20 {
		t.Errorf("esperado data len 20, obtenido %d", len(got.Data))
	}
	if got.Limit != 20 {
		t.Errorf("esperado limit 20, obtenido %d", got.Limit)
	}
	if got.Offset != 0 {
		t.Errorf("esperado offset 0, obtenido %d", got.Offset)
	}
	if got.NextOffset != 20 {
		t.Errorf("esperado next_offset 20, obtenido %d", got.NextOffset)
	}
	if got.Total != 25 {
		t.Errorf("esperado total 25, obtenido %d", got.Total)
	}
	for i, item := range got.Data {
		if item.Libro == "" || item.Texto == "" || item.Capitulo <= 0 || item.Versiculo <= 0 {
			t.Errorf("item %d incompleto: %+v", i, item)
		}
	}
	// Ordenación ORDER BY libro, capitulo, versiculo.
	for i := 1; i < len(got.Data); i++ {
		a, b := got.Data[i-1], got.Data[i]
		if a.Libro > b.Libro || (a.Libro == b.Libro && (a.Capitulo > b.Capitulo || (a.Capitulo == b.Capitulo && a.Versiculo > b.Versiculo))) {
			t.Fatalf("orden incorrecto en %d: %+v antes de %+v", i, a, b)
		}
	}
}

// TestListadoLimitExcedeMaximo cubre CA-4: limit=101 (> max 100) → 400
// con envelope {"error":{"code":"bad_request",...}}.
func TestListadoLimitExcedeMaximo(t *testing.T) {
	h := NewVerseController(newFakeRepo())
	rec := get(h, "/versiculos?limit=101")
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("esperado 400, obtenido %d (body=%q)", rec.Code, rec.Body.String())
	}
	err := decodeError(t, rec)
	if err.Error.Code != "bad_request" {
		t.Errorf("esperado code bad_request, obtenido %q (body=%q)", err.Error.Code, rec.Body.String())
	}
	if err.Error.Message == "" {
		t.Errorf("se esperaba message no vacío en el envelope de error")
	}
}

// TestListadoLimitCero cubre CA-4: limit=0 → 400 bad_request.
func TestListadoLimitCero(t *testing.T) {
	h := NewVerseController(newFakeRepo())
	rec := get(h, "/versiculos?limit=0")
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("esperado 400, obtenido %d (body=%q)", rec.Code, rec.Body.String())
	}
	err := decodeError(t, rec)
	if err.Error.Code != "bad_request" {
		t.Errorf("esperado code bad_request, obtenido %q (body=%q)", err.Error.Code, rec.Body.String())
	}
	if err.Error.Message == "" {
		t.Errorf("se esperaba message no vacío en el envelope de error")
	}
}

// TestListadoOffsetNegativo cubre CA-4: offset=-1 → 400 bad_request.
func TestListadoOffsetNegativo(t *testing.T) {
	h := NewVerseController(newFakeRepo())
	rec := get(h, "/versiculos?offset=-1")
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("esperado 400, obtenido %d (body=%q)", rec.Code, rec.Body.String())
	}
	err := decodeError(t, rec)
	if err.Error.Code != "bad_request" {
		t.Errorf("esperado code bad_request, obtenido %q (body=%q)", err.Error.Code, rec.Body.String())
	}
	if err.Error.Message == "" {
		t.Errorf("se esperaba message no vacío en el envelope de error")
	}
}

// TestCapituloNoEncontrado cubre CA-6: capítulo inexistente → 404 not_found.
func TestCapituloNoEncontrado(t *testing.T) {
	h := NewVerseController(newFakeRepo())
	rec := get(h, "/versiculos/LibroInexistente/1")
	if rec.Code != http.StatusNotFound {
		t.Fatalf("esperado 404, obtenido %d (body=%q)", rec.Code, rec.Body.String())
	}
	err := decodeError(t, rec)
	if err.Error.Code != "not_found" {
		t.Errorf("esperado code not_found, obtenido %q (body=%q)", err.Error.Code, rec.Body.String())
	}
	if err.Error.Message == "" {
		t.Errorf("se esperaba message no vacío en el envelope de error")
	}
}

// TestMetodoNoPermitido cubre CA-6: POST /versiculos → 405 con header Allow.
func TestMetodoNoPermitido(t *testing.T) {
	h := NewVerseController(newFakeRepo())
	req := httptest.NewRequest(http.MethodPost, "/versiculos", nil)
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusMethodNotAllowed {
		t.Fatalf("esperado 405, obtenido %d (body=%q)", rec.Code, rec.Body.String())
	}
	if allow := rec.Header().Get("Allow"); !strings.Contains(allow, "GET") {
		t.Errorf("se esperaba header Allow con GET, obtenido %q", allow)
	}
}

// TestCapituloConAcento cubre CA-5: libro acentuado vía URL-encoding
// (G%C3%A9nesis = Génesis) → 200 con los versículos del cap. 1.
func TestCapituloConAcento(t *testing.T) {
	h := NewVerseController(newFakeRepo())
	rec := get(h, "/versiculos/G%C3%A9nesis/1")
	if rec.Code != http.StatusOK {
		t.Fatalf("esperado 200, obtenido %d (body=%q)", rec.Code, rec.Body.String())
	}
	if ct := rec.Header().Get("Content-Type"); !strings.Contains(ct, "application/json") {
		t.Errorf("Content-Type esperado application/json, obtenido %q", ct)
	}
	var got chapterResponse
	if err := json.NewDecoder(rec.Body).Decode(&got); err != nil {
		t.Fatalf("cuerpo no es JSON válido: %v (body=%q)", err, rec.Body.String())
	}
	if got.Libro != "Génesis" {
		t.Errorf("esperado libro Génesis, obtenido %q", got.Libro)
	}
	if got.Capitulo != 1 {
		t.Errorf("esperado capitulo 1, obtenido %d", got.Capitulo)
	}
	if len(got.Versiculos) != 2 {
		t.Fatalf("esperado 2 versículos del cap. 1 de Génesis, obtenido %d (body=%q)", len(got.Versiculos), rec.Body.String())
	}
	if got.Versiculos[0].Versiculo != 1 || got.Versiculos[0].Texto == "" {
		t.Errorf("versículo 1 inválido: %+v", got.Versiculos[0])
	}
}

// TestListadoErrorRepo cubre el mapeo de errores del repositorio: si List
// falla, el controller responde 500 internal con envelope JSON (no debe
// escapar el error crudo ni colgarse).
func TestListadoErrorRepo(t *testing.T) {
	repo := newFakeRepo()
	repo.listErr = errors.New("boom")
	h := NewVerseController(repo)
	rec := get(h, "/versiculos")
	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("esperado 500, obtenido %d (body=%q)", rec.Code, rec.Body.String())
	}
	err := decodeError(t, rec)
	if err.Error.Code != "internal" {
		t.Errorf("esperado code internal, obtenido %q (body=%q)", err.Error.Code, rec.Body.String())
	}
	if err.Error.Message == "" {
		t.Errorf("se esperaba message no vacío en el envelope de error")
	}
}
