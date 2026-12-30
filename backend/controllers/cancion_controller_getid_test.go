package controllers

import (
	"net/http"
	"strings"
	"testing"
)

// TestCancionesGetPorID cubre el contrato GET /canciones/{id}: existente →
// 200; inexistente → 404 not_found; id no numérico → 400 (documentado en la
// spec: "id no entero positivo → 400").
func TestCancionesGetPorID(t *testing.T) {
	h := newTestCancionController()
	rec := get(h, "/canciones/1")
	if rec.Code != http.StatusOK {
		t.Fatalf("esperado 200, obtenido %d (body=%q)", rec.Code, rec.Body.String())
	}
	got := decodeCancionData(t, rec)
	if got.Data.ID != 1 || got.Data.Titulo != "Amén" || got.Data.Genero != "himno" {
		t.Errorf("canción inesperada: %+v", got.Data)
	}
	if got.Data.Letra != "verso uno\nverso dos" {
		t.Errorf("letra no íntegra: %q", got.Data.Letra)
	}

	h2 := newTestCancionController()
	rec2 := get(h2, "/canciones/999")
	if rec2.Code != http.StatusNotFound {
		t.Errorf("esperado 404, obtenido %d", rec2.Code)
	}
	if err := decodeError(t, rec2); err.Error.Code != "not_found" {
		t.Errorf("esperado code not_found, obtenido %q", err.Error.Code)
	}

	h3 := newTestCancionController()
	rec3 := get(h3, "/canciones/abc")
	if rec3.Code != http.StatusBadRequest {
		t.Errorf("id no numérico: esperado 400, obtenido %d", rec3.Code)
	}

	h4 := newTestCancionController()
	rec4 := get(h4, "/canciones/-1")
	if rec4.Code != http.StatusBadRequest {
		t.Errorf("id negativo: esperado 400, obtenido %d", rec4.Code)
	}
}

// TestCancionesMetodosNoPermitidos cubre AC4: PUT/DELETE → 405 con Allow;
// OPTIONS → 204 (el middleware CORS extenderá Allow-Methods; aquí se fija el
// contrato a nivel de controlador).
func TestCancionesMetodosNoPermitidos(t *testing.T) {
	for _, method := range []string{http.MethodPut, http.MethodDelete} {
		h := newTestCancionController()
		rec := doCancion(h, method, "/canciones", "")
		if rec.Code != http.StatusMethodNotAllowed {
			t.Errorf("%s /canciones: esperado 405, obtenido %d", method, rec.Code)
			continue
		}
		allow := rec.Header().Get("Allow")
		if !strings.Contains(allow, "GET") || !strings.Contains(allow, "POST") {
			t.Errorf("%s: Allow debería listar GET y POST, obtenido %q", method, allow)
		}
	}
	h := newTestCancionController()
	rec := doCancion(h, http.MethodPut, "/canciones/1", "")
	if rec.Code != http.StatusMethodNotAllowed {
		t.Errorf("PUT /canciones/1: esperado 405, obtenido %d", rec.Code)
	}
	h2 := newTestCancionController()
	rec2 := doCancion(h2, http.MethodOptions, "/canciones", "")
	if rec2.Code != http.StatusNoContent {
		t.Errorf("OPTIONS /canciones: esperado 204, obtenido %d", rec2.Code)
	}
}
