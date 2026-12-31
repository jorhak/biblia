package controllers

import (
	"net/http"
	"strings"
	"testing"
)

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

// TestCancionesPostTituloDuplicado cubre AC3/AC8 (spec D5): dos altas con el
// mismo título → la segunda devuelve 409 conflict con el envelope estándar
// {"error":{"code":"conflict","message":"ya existe una canción con ese título"}}.
// El fake mimetiza la unicidad byte a byte del título (D4): comparación
// exacta, sin normalización, igual que el índice único de la DB.
func TestCancionesPostTituloDuplicado(t *testing.T) {
	h := newTestCancionController()
	body := `{"titulo":"Duplicada","genero":"pop","letra":"x"}`
	if rec := postJSONCancion(h, body); rec.Code != http.StatusCreated {
		t.Fatalf("primera alta: esperado 201, obtenido %d (body=%q)", rec.Code, rec.Body.String())
	}
	rec := postJSONCancion(h, body)
	if rec.Code != http.StatusConflict {
		t.Fatalf("título repetido: esperado 409, obtenido %d (body=%q)", rec.Code, rec.Body.String())
	}
	err := decodeError(t, rec)
	if err.Error.Code != "conflict" || err.Error.Message != "ya existe una canción con ese título" {
		t.Errorf("envelope esperado {\"error\":{\"code\":\"conflict\",\"message\":\"ya existe una canción con ese título\"}}, obtenido code=%q message=%q", err.Error.Code, err.Error.Message)
	}
	// La guarda de unicidad solo bloquea títulos repetidos: un título nuevo
	// tras el 409 debe seguir creándose (201).
	if rec := postJSONCancion(h, `{"titulo":"Distinta","genero":"pop","letra":"x"}`); rec.Code != http.StatusCreated {
		t.Errorf("título distinto tras 409: esperado 201, obtenido %d", rec.Code)
	}
}
