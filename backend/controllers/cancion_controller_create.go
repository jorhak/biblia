package controllers

import (
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"time"
	"unicode/utf8"

	"github.com/jorhak/biblia/backend/models"
)

// maxCancionBody limita el cuerpo de POST /canciones a 64 KiB (spec D4):
// cualquier exceso se rechaza con 413 payload_too_large antes de parsear.
const maxCancionBody = 64 << 10

// cancionRequest es el body JSON esperado en POST /canciones.
type cancionRequest struct {
	Titulo   string  `json:"titulo"`
	Cantante *string `json:"cantante"`
	Genero   string  `json:"genero"`
	Anio     *int    `json:"anio"`
	Letra    string  `json:"letra"`
}

// handleCreate sirve POST /canciones: limitación de tamaño, parseo estricto,
// validación de dominio y 201 + Location (spec D3/D4).
func (c *cancionController) handleCreate(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, maxCancionBody)
	var req cancionRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		var maxErr *http.MaxBytesError
		if errors.As(err, &maxErr) {
			writeError(w, http.StatusRequestEntityTooLarge, "payload_too_large", "el cuerpo supera el límite de 64 KiB")
			return
		}
		writeError(w, http.StatusBadRequest, "bad_request", "JSON malformado")
		return
	}

	cancion, errMsg := validateCancionRequest(req)
	if errMsg != "" {
		writeError(w, http.StatusBadRequest, "bad_request", errMsg)
		return
	}

	created, err := c.repo.Create(r.Context(), cancion)
	if err != nil {
		// FEAT-012 (spec D5): el repositorio traduce SQLSTATE 23505 al
		// sentinela ErrTituloDuplicado; aquí se mapea a 409 conflict con el
		// envelope estándar, ANTES del fallback 500 genérico.
		if errors.Is(err, models.ErrTituloDuplicado) {
			writeError(w, http.StatusConflict, "conflict", "ya existe una canción con ese título")
			return
		}
		writeError(w, http.StatusInternalServerError, "internal", "error interno al crear la canción")
		return
	}
	w.Header().Set("Location", "/canciones/"+strconv.FormatInt(created.ID, 10))
	writeJSON(w, http.StatusCreated, map[string]any{"data": created})
}

// validateCancionRequest valida el body del alta (spec D3) y devuelve la
// canción lista para persistir; el segundo valor es el mensaje de error o "".
func validateCancionRequest(req cancionRequest) (models.Cancion, string) {
	if n := utf8.RuneCountInString(req.Titulo); n < 1 || n > 200 {
		return models.Cancion{}, "titulo es obligatorio y debe tener entre 1 y 200 caracteres"
	}
	if !cancionGeneros[req.Genero] {
		return models.Cancion{}, "genero fuera del enum cerrado {cumbia,pop,himno,alabanzas,adoracion,otros}"
	}
	if n := utf8.RuneCountInString(req.Letra); n < 1 || n > 20000 {
		return models.Cancion{}, "letra es obligatoria y debe tener entre 1 y 20000 caracteres"
	}
	if req.Cantante != nil && utf8.RuneCountInString(*req.Cantante) > 200 {
		return models.Cancion{}, "cantante debe tener como máximo 200 caracteres"
	}
	if req.Anio != nil {
		maxAnio := time.Now().Year() + 1
		if *req.Anio < 1000 || *req.Anio > maxAnio {
			return models.Cancion{}, "anio debe estar entre 1000 y " + strconv.Itoa(maxAnio)
		}
	}
	return models.Cancion{
		Titulo:   req.Titulo,
		Cantante: req.Cantante,
		Genero:   req.Genero,
		Anio:     req.Anio,
		Letra:    req.Letra,
	}, ""
}
