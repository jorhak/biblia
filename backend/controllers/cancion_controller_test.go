package controllers

import (
	"net/http"
	"strings"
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
	esperados := []string{"Amén", "Amén", "Cumbia vieja", "Corazón", "Doxología"}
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
	if got.Data[0].Titulo != "Cumbia vieja" || got.Data[1].Titulo != "Corazón" {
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

// TestCancionesPostValido cubre AC2/AC3: alta válida → 201 {data:<cancion>}
// con id asignado; cantante vacío y año ausente son aceptados; letra con
// saltos de línea se preserva.
func TestCancionesPostValido(t *testing.T) {
	casos := []string{
		`{"titulo":"Nueva","cantante":"Artista","genero":"cumbia","anio":2001,"letra":"verso uno\nverso dos"}`,
		`{"titulo":"Nueva","cantante":"","genero":"pop","letra":"solo verso"}`,
	}
	for i, body := range casos {
		h := newTestCancionController()
		rec := postJSONCancion(h, body)
		if rec.Code != http.StatusCreated {
			t.Errorf("caso %d: esperado 201, obtenido %d (body=%q)", i, rec.Code, rec.Body.String())
			continue
		}
		got := decodeCancionData(t, rec)
		if got.Data.ID <= 0 {
			t.Errorf("caso %d: id no asignado: %d", i, got.Data.ID)
		}
		if got.Data.Titulo != "Nueva" || got.Data.Genero != "pop" && i == 1 || got.Data.Genero != "cumbia" && i == 0 {
			t.Errorf("caso %d: campos eco inesperados: %+v", i, got.Data)
		}
	}
	// Preservación byte a byte de saltos de línea en letra (AC2).
	h := newTestCancionController()
	rec := postJSONCancion(h, `{"titulo":"Doble","genero":"himno","letra":"a\nb\nc"}`)
	if rec.Code != http.StatusCreated {
		t.Fatalf("esperado 201, obtenido %d", rec.Code)
	}
	got := decodeCancionData(t, rec)
	if got.Data.Letra != "a\nb\nc" {
		t.Errorf("letra no preservada: %q", got.Data.Letra)
	}
}

// TestCancionesPostTituloVacio cubre AC3: titulo vacío → 400.
func TestCancionesPostTituloVacio(t *testing.T) {
	h := newTestCancionController()
	rec := postJSONCancion(h, `{"titulo":"","genero":"pop","letra":"x"}`)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("esperado 400, obtenido %d (body=%q)", rec.Code, rec.Body.String())
	}
	if err := decodeError(t, rec); err.Error.Code != "bad_request" {
		t.Errorf("esperado code bad_request, obtenido %q", err.Error.Code)
	}
}

// TestCancionesPostGeneroInvalido cubre AC3: género fuera del enum cerrado
// {cumbia,pop,himno,alabanzas,adoracion,otros} o ausente → 400.
func TestCancionesPostGeneroInvalido(t *testing.T) {
	for _, body := range []string{
		`{"titulo":"X","genero":"rock","letra":"x"}`,
		`{"titulo":"X","letra":"x"}`,
	} {
		h := newTestCancionController()
		rec := postJSONCancion(h, body)
		if rec.Code != http.StatusBadRequest {
			t.Errorf("body=%s: esperado 400, obtenido %d", body, rec.Code)
		}
	}
	// Los 6 géneros válidos deben aceptarse.
	for _, g := range []string{"cumbia", "pop", "himno", "alabanzas", "adoracion", "otros"} {
		h := newTestCancionController()
		rec := postJSONCancion(h, `{"titulo":"X","genero":"`+g+`","letra":"x"}`)
		if rec.Code != http.StatusCreated {
			t.Errorf("genero=%s válido: esperado 201, obtenido %d", g, rec.Code)
		}
	}
}

// TestCancionesPostAnioInvalido cubre AC3: año 999, 3000 y no numérico → 400;
// año ausente/null → 201 (ya cubierto en TestCancionesPostValido).
func TestCancionesPostAnioInvalido(t *testing.T) {
	for _, body := range []string{
		`{"titulo":"X","genero":"pop","anio":999,"letra":"x"}`,
		`{"titulo":"X","genero":"pop","anio":3000,"letra":"x"}`,
		`{"titulo":"X","genero":"pop","anio":"abc","letra":"x"}`,
	} {
		h := newTestCancionController()
		rec := postJSONCancion(h, body)
		if rec.Code != http.StatusBadRequest {
			t.Errorf("body=%s: esperado 400, obtenido %d", body, rec.Code)
		}
	}
}

// TestCancionesPostTituloLargo cubre AC12: titulo >200 → 400; exactamente
// 200 → 201 (frontera inclusiva).
func TestCancionesPostTituloLargo(t *testing.T) {
	h := newTestCancionController()
	rec := postJSONCancion(h, `{"titulo":"`+strings.Repeat("a", 201)+`","genero":"pop","letra":"x"}`)
	if rec.Code != http.StatusBadRequest {
		t.Errorf("titulo 201: esperado 400, obtenido %d", rec.Code)
	}
	h2 := newTestCancionController()
	rec2 := postJSONCancion(h2, `{"titulo":"`+strings.Repeat("a", 200)+`","genero":"pop","letra":"x"}`)
	if rec2.Code != http.StatusCreated {
		t.Errorf("titulo 200 (frontera): esperado 201, obtenido %d (body=%q)", rec2.Code, rec2.Body.String())
	}
}

// TestCancionesPostLetraInvalida cubre AC3/AC12: letra >20000 → 400; letra
// vacía → 400.
func TestCancionesPostLetraInvalida(t *testing.T) {
	h := newTestCancionController()
	rec := postJSONCancion(h, `{"titulo":"X","genero":"pop","letra":"`+strings.Repeat("a", 20001)+`"}`)
	if rec.Code != http.StatusBadRequest {
		t.Errorf("letra 20001: esperado 400, obtenido %d", rec.Code)
	}
	h2 := newTestCancionController()
	rec2 := postJSONCancion(h2, `{"titulo":"X","genero":"pop","letra":""}`)
	if rec2.Code != http.StatusBadRequest {
		t.Errorf("letra vacía: esperado 400, obtenido %d", rec2.Code)
	}
}

// TestCancionesPostBodyGrande cubre AC12: body >64 KiB → 413
// payload_too_large (vía http.MaxBytesReader, antes de parsear).
func TestCancionesPostBodyGrande(t *testing.T) {
	h := newTestCancionController()
	body := `{"titulo":"X","genero":"pop","letra":"` + strings.Repeat("a", 70000) + `"}`
	rec := postJSONCancion(h, body)
	if rec.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("esperado 413, obtenido %d", rec.Code)
	}
	if err := decodeError(t, rec); err.Error.Code != "payload_too_large" {
		t.Errorf("esperado code payload_too_large, obtenido %q", err.Error.Code)
	}
}

// TestCancionesPostJSONMalformado cubre AC3: JSON malformado → 400.
func TestCancionesPostJSONMalformado(t *testing.T) {
	h := newTestCancionController()
	rec := postJSONCancion(h, `{"titulo": `)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("esperado 400, obtenido %d (body=%q)", rec.Code, rec.Body.String())
	}
}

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
