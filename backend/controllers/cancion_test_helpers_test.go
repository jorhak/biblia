package controllers

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

// newTestCancionController devuelve el controlador de canciones (FEAT-010 T3)
// con el repositorio fake. Símbolos esperados de producción:
// models.Cancion, models.CancionRepository y controllers.NewCancionController.
func newTestCancionController() http.Handler {
	return NewCancionController(newFakeCancionRepo())
}

// --- structs de decodificación JSON (contrato REST FEAT-010) ---

type cancionItem struct {
	ID       int64   `json:"id"`
	Titulo   string  `json:"titulo"`
	Cantante *string `json:"cantante"`
	Genero   string  `json:"genero"`
	Anio     *int    `json:"anio"`
	Letra    string  `json:"letra"`
}

type cancionListResponse struct {
	Data       []cancionItem `json:"data"`
	Limit      int           `json:"limit"`
	Offset     int           `json:"offset"`
	Total      int64         `json:"total"`
	NextOffset int           `json:"next_offset"`
}

type cancionDataResponse struct {
	Data cancionItem `json:"data"`
}

func decodeCancionList(t *testing.T, rec *httptest.ResponseRecorder) cancionListResponse {
	t.Helper()
	var got cancionListResponse
	if err := decodeJSON(t, rec, &got); err != nil {
		t.Fatalf("cuerpo no es JSON válido: %v (body=%q)", err, rec.Body.String())
	}
	return got
}

func decodeCancionData(t *testing.T, rec *httptest.ResponseRecorder) cancionDataResponse {
	t.Helper()
	var got cancionDataResponse
	if err := decodeJSON(t, rec, &got); err != nil {
		t.Fatalf("cuerpo no es JSON válido: %v (body=%q)", err, rec.Body.String())
	}
	return got
}

// doCancion realiza una petición con método y cuerpo personalizados.
func doCancion(handler http.Handler, method, target, body string) *httptest.ResponseRecorder {
	var rdr *strings.Reader
	if body != "" {
		rdr = strings.NewReader(body)
	} else {
		rdr = strings.NewReader("")
	}
	req := httptest.NewRequest(method, target, rdr)
	if body != "" {
		req.Header.Set("Content-Type", "application/json")
	}
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	return rec
}

// postJSONCancion realiza POST /canciones con el body dado.
func postJSONCancion(handler http.Handler, body string) *httptest.ResponseRecorder {
	return doCancion(handler, http.MethodPost, "/canciones", body)
}
