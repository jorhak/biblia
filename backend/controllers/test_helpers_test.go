package controllers

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/jorhak/biblia/backend/models"
)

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

// post realiza una petición POST al handler (casos 405).
func post(handler http.Handler, target string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(http.MethodPost, target, nil)
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	return rec
}

// decodeJSON decodifica el cuerpo de la respuesta en got.
func decodeJSON(t *testing.T, rec *httptest.ResponseRecorder, got any) error {
	t.Helper()
	if err := json.NewDecoder(rec.Body).Decode(got); err != nil {
		return err
	}
	return nil
}

// newTestController devuelve el controlador de versículos con el adaptador
// de libros construido sobre el dataset del fake (FEAT-004).
func newTestController() http.Handler {
	repo := newFakeRepo()
	return NewVerseController(repo, newFakeResolver(repo))
}
