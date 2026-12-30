package controllers

import (
	"errors"
	"net/http"
	"testing"
)

// TestVerseSingularCanonico cubre el 200 JSON del GET /versiculo/{libro}/{capitulo}/{versiculo}.
func TestVerseSingularCanonico(t *testing.T) {
	h := newTestController()
	rec := get(h, "/versiculo/Génesis/1/1")
	if rec.Code != http.StatusOK {
		t.Fatalf("esperado 200, obtenido %d (body=%q)", rec.Code, rec.Body.String())
	}
	var got struct {
		Libro     string `json:"libro"`
		Capitulo  int    `json:"capitulo"`
		Versiculo int    `json:"versiculo"`
		Texto     string `json:"texto"`
	}
	if err := decodeJSON(t, rec, &got); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if got.Libro != "Génesis" || got.Capitulo != 1 || got.Versiculo != 1 || got.Texto == "" {
		t.Errorf("respuesta inesperada: %+v", got)
	}
}

// TestVerseSingularVariantesLibro cubre CA-2: acentos y mayúsculas resuelven al mismo versículo.
func TestVerseSingularVariantesLibro(t *testing.T) {
	h := newTestController()
	targets := []string{
		"/versiculo/Génesis/1/1",
		"/versiculo/genesis/1/1",
		"/versiculo/GENESIS/1/1",
		"/versiculo/GéNESIS/1/1",
	}
	for _, target := range targets {
		rec := get(h, target)
		if rec.Code != http.StatusOK {
			t.Fatalf("GET %s: esperado 200, obtenido %d (body=%q)", target, rec.Code, rec.Body.String())
		}
	}
}

// TestVerseSingularLibroDesconocido cubre el 404 not_found con libro inexistente.
func TestVerseSingularLibroDesconocido(t *testing.T) {
	h := newTestController()
	rec := get(h, "/versiculo/Apocalipsis/1/1")
	if rec.Code != http.StatusNotFound {
		t.Fatalf("esperado 404, obtenido %d (body=%q)", rec.Code, rec.Body.String())
	}
	err := decodeError(t, rec)
	if err.Error.Code != "not_found" {
		t.Errorf("esperado code not_found, obtenido %q", err.Error.Code)
	}
}

// TestVerseSingularVersiculoInexistente cubre el 404 con versículo inexistente.
func TestVerseSingularVersiculoInexistente(t *testing.T) {
	h := newTestController()
	rec := get(h, "/versiculo/Génesis/1/99")
	if rec.Code != http.StatusNotFound {
		t.Fatalf("esperado 404, obtenido %d (body=%q)", rec.Code, rec.Body.String())
	}
	err := decodeError(t, rec)
	if err.Error.Code != "not_found" {
		t.Errorf("esperado code not_found, obtenido %q", err.Error.Code)
	}
}

// TestVerseSingularMalformado cubre rutas malformadas: segmentos de más/faltantes
// y capítulo/versículo no numérico o no positivo → 404 con envelope JSON.
func TestVerseSingularMalformado(t *testing.T) {
	h := newTestController()
	targets := []string{
		"/versiculo/",
		"/versiculo/Génesis",
		"/versiculo/Génesis/1",
		"/versiculo/Génesis/1/1/extra",
		"/versiculo/Génesis/abc/1",
		"/versiculo/Génesis/1/abc",
		"/versiculo/Génesis/0/1",
		"/versiculo/Génesis/1/0",
		"/versiculo/Génesis/-1/1",
	}
	for _, target := range targets {
		rec := get(h, target)
		if rec.Code != http.StatusNotFound {
			t.Fatalf("GET %s: esperado 404, obtenido %d (body=%q)", target, rec.Code, rec.Body.String())
		}
		if err := decodeError(t, rec); err.Error.Code != "not_found" {
			t.Errorf("GET %s: code esperado not_found, obtenido %q", target, err.Error.Code)
		}
	}
}

// TestVerseSingularPOST405 cubre el rechazo de métodos no GET con 405.
func TestVerseSingularPOST405(t *testing.T) {
	h := newTestController()
	rec := post(h, "/versiculo/Génesis/1/1")
	if rec.Code != http.StatusMethodNotAllowed {
		t.Fatalf("esperado 405, obtenido %d (body=%q)", rec.Code, rec.Body.String())
	}
	if allow := rec.Header().Get("Allow"); allow != "GET" {
		t.Errorf("Allow esperado GET, obtenido %q", allow)
	}
	err := decodeError(t, rec)
	if err.Error.Code != "method_not_allowed" {
		t.Errorf("esperado code method_not_allowed, obtenido %q", err.Error.Code)
	}
}

// TestVerseSingularErrorRepo cubre el 500 internal con envelope JSON si FindVerse falla.
func TestVerseSingularErrorRepo(t *testing.T) {
	repo := newFakeRepo()
	repo.findErr = errors.New("boom")
	h := NewVerseController(repo, newFakeResolver(repo))
	rec := get(h, "/versiculo/Génesis/1/1")
	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("esperado 500, obtenido %d (body=%q)", rec.Code, rec.Body.String())
	}
	err := decodeError(t, rec)
	if err.Error.Code != "internal" {
		t.Errorf("esperado code internal, obtenido %q", err.Error.Code)
	}
}

// TestChapterEndpointAceptaSinAcentos: GET /versiculos/genesis/1 resuelve a Génesis.
func TestChapterEndpointAceptaSinAcentos(t *testing.T) {
	h := newTestController()
	rec := get(h, "/versiculos/genesis/1")
	if rec.Code != http.StatusOK {
		t.Fatalf("esperado 200, obtenido %d (body=%q)", rec.Code, rec.Body.String())
	}
	var got chapterResponse
	if err := decodeJSON(t, rec, &got); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if got.Libro != "Génesis" {
		t.Errorf("libro esperado Génesis (canónico), obtenido %q", got.Libro)
	}
}
