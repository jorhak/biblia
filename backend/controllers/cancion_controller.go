package controllers

import (
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/jorhak/biblia/backend/models"
)

// maxCancionBody limita el cuerpo de POST /canciones a 64 KiB (spec D4):
// cualquier exceso se rechaza con 413 payload_too_large antes de parsear.
const maxCancionBody = 64 << 10

// cancionGeneros es el enum cerrado de géneros del cancionero (spec D2).
var cancionGeneros = map[string]bool{
	"cumbia": true, "pop": true, "himno": true,
	"alabanzas": true, "adoracion": true, "otros": true,
}

// cancionRequest es el body JSON esperado en POST /canciones.
type cancionRequest struct {
	Titulo   string  `json:"titulo"`
	Cantante *string `json:"cantante"`
	Genero   string  `json:"genero"`
	Anio     *int    `json:"anio"`
	Letra    string  `json:"letra"`
}

// cancionController agrupa el repositorio del cancionero para los handlers HTTP.
type cancionController struct {
	repo models.CancionRepository
}

// NewCancionController devuelve un http.Handler con las rutas del cancionero
// (FEAT-010):
//   - GET /canciones?limit=&offset=&genero= (listado paginado)
//   - POST /canciones (alta; 201 + Location)
//   - GET /canciones/{id} (detalle; 404 si no existe)
//
// OPTIONS /canciones responde 204; PUT/DELETE responden 405 con Allow.
func NewCancionController(repo models.CancionRepository) http.Handler {
	c := &cancionController{repo: repo}
	mux := http.NewServeMux()
	mux.HandleFunc("/canciones", c.handleCollection)
	mux.HandleFunc("/canciones/", c.handleGetByID)
	return mux
}

// handleCollection despacha el método de /canciones (listado/alta/preflight).
func (c *cancionController) handleCollection(w http.ResponseWriter, r *http.Request) {
	switch r.Method {
	case http.MethodGet:
		c.handleList(w, r)
	case http.MethodPost:
		c.handleCreate(w, r)
	case http.MethodOptions:
		w.Header().Set("Allow", "GET, POST, OPTIONS")
		w.WriteHeader(http.StatusNoContent)
	default:
		w.Header().Set("Allow", "GET, POST")
		writeError(w, http.StatusMethodNotAllowed, "method_not_allowed", "método no permitido; use GET o POST")
	}
}

// handleList sirve GET /canciones con paginación y filtro opcional por género.
func (c *cancionController) handleList(w http.ResponseWriter, r *http.Request) {
	query := r.URL.Query()

	limit := defaultLimit
	if raw := query.Get("limit"); raw != "" {
		v, err := strconv.Atoi(raw)
		if err != nil || v < 1 || v > maxLimit {
			writeError(w, http.StatusBadRequest, "bad_request", "limit debe ser un entero entre 1 y 100")
			return
		}
		limit = v
	}

	offset := 0
	if raw := query.Get("offset"); raw != "" {
		v, err := strconv.Atoi(raw)
		if err != nil || v < 0 {
			writeError(w, http.StatusBadRequest, "bad_request", "offset debe ser un entero mayor o igual a 0")
			return
		}
		offset = v
	}

	genero := query.Get("genero")
	if genero != "" && !cancionGeneros[genero] {
		writeError(w, http.StatusBadRequest, "bad_request", "genero fuera del enum cerrado {cumbia,pop,himno,alabanzas,adoracion,otros}")
		return
	}

	total, err := c.repo.CountTotal(r.Context(), genero)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal", "error interno al obtener el total de canciones")
		return
	}
	data, err := c.repo.List(r.Context(), genero, limit, offset)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal", "error interno al listar canciones")
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"data":        data,
		"limit":       limit,
		"offset":      offset,
		"total":       total,
		"next_offset": offset + limit,
	})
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
		writeError(w, http.StatusInternalServerError, "internal", "error interno al crear la canción")
		return
	}
	w.Header().Set("Location", "/canciones/"+strconv.FormatInt(created.ID, 10))
	writeJSON(w, http.StatusCreated, map[string]any{"data": created})
}

// handleGetByID sirve GET /canciones/{id}: id no positivo → 400, inexistente →
// 404 not_found, existente → 200 {data:...}.
func (c *cancionController) handleGetByID(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		w.Header().Set("Allow", "GET")
		writeError(w, http.StatusMethodNotAllowed, "method_not_allowed", "método no permitido; use GET")
		return
	}
	id, err := strconv.ParseInt(strings.TrimPrefix(r.URL.Path, "/canciones/"), 10, 64)
	if err != nil || id < 1 {
		writeError(w, http.StatusBadRequest, "bad_request", "id debe ser un entero positivo")
		return
	}

	cancion, err := c.repo.GetByID(r.Context(), id)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal", "error interno al obtener la canción")
		return
	}
	if cancion == nil {
		writeError(w, http.StatusNotFound, "not_found", "canción no encontrada")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"data": cancion})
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
