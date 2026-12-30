package controllers

import (
	"net/http"
	"testing"
)

// TestCancionesListadoDefault cubre AC5: GET /canciones → 200 con envelope
// {data,limit,offset,total,next_offset}; default limit=20, orden estable
// titulo,id (dos "Amén" en id creciente).
func TestCancionesListadoDefault(t *testing.T) {
	h := newTestCancionController()
	rec := get(h, "/canciones")
	if rec.Code != http.StatusOK {
		t.Fatalf("esperado 200, obtenido %d (body=%q)", rec.Code, rec.Body.String())
	}
	got := decodeCancionList(t, rec)
	if len(got.Data) != 5 {
		t.Errorf("esperado data len 5, obtenido %d", len(got.Data))
	}
	if got.Limit != 20 || got.Offset != 0 || got.Total != 5 {
		t.Errorf("envelope inesperado: limit=%d offset=%d total=%d", got.Limit, got.Offset, got.Total)
	}
	if got.NextOffset != got.Offset+got.Limit {
		t.Errorf("esperado next_offset=%d, obtenido %d", got.Offset+got.Limit, got.NextOffset)
	}
	// Orden estable titulo,id: títulos ordenados; empates por id ascendente.
	titulos := make([]string, 0, len(got.Data))
	for _, c := range got.Data {
		titulos = append(titulos, c.Titulo)
	}
	esperados := []string{"Amén", "Amén", "Corazón", "Cumbia vieja", "Doxología"}
	for i := range esperados {
		if i >= len(titulos) || titulos[i] != esperados[i] {
			t.Fatalf("orden incorrecto: obtenido %v, esperado %v", titulos, esperados)
		}
	}
	if got.Data[0].ID >= got.Data[1].ID {
		t.Errorf("empate de título no ordenado por id: %d >= %d", got.Data[0].ID, got.Data[1].ID)
	}
}

// TestCancionesListadoPaginacion cubre AC5: limit=2&offset=2 pagina el
// listado filtrado por orden estable.
func TestCancionesListadoPaginacion(t *testing.T) {
	h := newTestCancionController()
	rec := get(h, "/canciones?limit=2&offset=2")
	if rec.Code != http.StatusOK {
		t.Fatalf("esperado 200, obtenido %d (body=%q)", rec.Code, rec.Body.String())
	}
	got := decodeCancionList(t, rec)
	if len(got.Data) != 2 {
		t.Fatalf("esperado data len 2, obtenido %d", len(got.Data))
	}
	if got.Data[0].Titulo != "Corazón" || got.Data[1].Titulo != "Cumbia vieja" {
		t.Errorf("pagina inesperada: %q, %q", got.Data[0].Titulo, got.Data[1].Titulo)
	}
	if got.NextOffset != 4 {
		t.Errorf("esperado next_offset 4, obtenido %d", got.NextOffset)
	}
}

// TestCancionesListadoLimitInvalido cubre AC5: limit 0, 101 y no numérico
// → 400 bad_request.
func TestCancionesListadoLimitInvalido(t *testing.T) {
	for _, raw := range []string{"0", "101", "abc"} {
		h := newTestCancionController()
		rec := get(h, "/canciones?limit="+raw)
		if rec.Code != http.StatusBadRequest {
			t.Errorf("limit=%s: esperado 400, obtenido %d (body=%q)", raw, rec.Code, rec.Body.String())
			continue
		}
		if err := decodeError(t, rec); err.Error.Code != "bad_request" {
			t.Errorf("limit=%s: esperado code bad_request, obtenido %q", raw, err.Error.Code)
		}
	}
}

// TestCancionesListadoOffsetInvalido cubre AC5: offset=-1 (y no numérico)
// → 400 bad_request.
func TestCancionesListadoOffsetInvalido(t *testing.T) {
	for _, raw := range []string{"-1", "abc"} {
		h := newTestCancionController()
		rec := get(h, "/canciones?offset="+raw)
		if rec.Code != http.StatusBadRequest {
			t.Errorf("offset=%s: esperado 400, obtenido %d (body=%q)", raw, rec.Code, rec.Body.String())
			continue
		}
		if err := decodeError(t, rec); err.Error.Code != "bad_request" {
			t.Errorf("offset=%s: esperado code bad_request, obtenido %q", raw, err.Error.Code)
		}
	}
}

// TestCancionesListadoGeneroInvalido cubre AC5: genero fuera del enum cerrado
// → 400 bad_request.
func TestCancionesListadoGeneroInvalido(t *testing.T) {
	h := newTestCancionController()
	rec := get(h, "/canciones?genero=rock")
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("esperado 400, obtenido %d (body=%q)", rec.Code, rec.Body.String())
	}
	if err := decodeError(t, rec); err.Error.Code != "bad_request" {
		t.Errorf("esperado code bad_request, obtenido %q", err.Error.Code)
	}
}

// TestCancionesListadoGeneroFiltra cubre AC5: genero válido filtra por
// equality (total coincide con el filtrado).
func TestCancionesListadoGeneroFiltra(t *testing.T) {
	h := newTestCancionController()
	rec := get(h, "/canciones?genero=cumbia")
	if rec.Code != http.StatusOK {
		t.Fatalf("esperado 200, obtenido %d (body=%q)", rec.Code, rec.Body.String())
	}
	got := decodeCancionList(t, rec)
	if len(got.Data) != 1 || got.Data[0].Genero != "cumbia" || got.Total != 1 {
		t.Errorf("filtrado inesperado: len=%d total=%d data=%+v", len(got.Data), got.Total, got.Data)
	}
}
