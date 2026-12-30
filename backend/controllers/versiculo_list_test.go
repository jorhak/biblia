package controllers

import (
	"net/http"
	"strings"
	"testing"
)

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
