package controllers

import (
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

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
