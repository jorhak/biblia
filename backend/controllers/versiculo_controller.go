package controllers

import (
	"encoding/json"
	"net/http"
	"strconv"
	"strings"

	"github.com/jorhak/biblia/backend/models"
)

// Límites de paginación del listado (CA-4).
const (
	defaultLimit = 20
	maxLimit     = 100
)

// verseController agrupa el repositorio de versículos para los handlers HTTP.
type verseController struct {
	repo models.VerseRepository
}

// NewVerseController devuelve un http.Handler con las rutas de versículos:
//   - GET /versiculos?limit=&offset= (listado paginado, CA-4/CA-6/CA-7)
//   - GET /versiculos/{libro}/{capitulo} (capítulo, CA-5/CA-8)
//
// Los métodos no GET sobre ambas rutas deben responder 405 method_not_allowed.
func NewVerseController(repo models.VerseRepository) http.Handler {
	c := &verseController{repo: repo}
	mux := http.NewServeMux()
	mux.HandleFunc("/versiculos", c.handleList)
	mux.HandleFunc("/versiculos/", c.handleChapter)
	return mux
}

// writeJSON fija Content-Type, escribe el estado y serializa payload como JSON.
func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

// writeError responde el error de API estándar {"error":{"code","message"}} (CA-9).
func writeError(w http.ResponseWriter, status int, code, message string) {
	writeJSON(w, status, map[string]any{
		"error": map[string]string{"code": code, "message": message},
	})
}

// requireGET garantiza que solo GET acceda al handler; responde 405 con Allow (CA-9).
func requireGET(w http.ResponseWriter, r *http.Request) bool {
	if r.Method != http.MethodGet {
		w.Header().Set("Allow", "GET")
		writeError(w, http.StatusMethodNotAllowed, "method_not_allowed", "método no permitido; use GET")
		return false
	}
	return true
}

// handleList sirve GET /versiculos?limit=&offset= con paginación (CA-4, CA-6, CA-7).
func (c *verseController) handleList(w http.ResponseWriter, r *http.Request) {
	if !requireGET(w, r) {
		return
	}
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

	ctx := r.Context()
	total, err := c.repo.CountTotal(ctx)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal", "error interno al obtener el total de versículos")
		return
	}
	data, err := c.repo.List(ctx, limit, offset)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal", "error interno al listar versículos")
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

// handleChapter sirve GET /versiculos/{libro}/{capitulo} (CA-5, CA-8).
func (c *verseController) handleChapter(w http.ResponseWriter, r *http.Request) {
	if !requireGET(w, r) {
		return
	}
	// r.URL.Path llega ya decodificado: no re-decodificar.
	parts := strings.Split(strings.TrimPrefix(r.URL.Path, "/versiculos/"), "/")
	if len(parts) != 2 || parts[0] == "" || parts[1] == "" {
		writeError(w, http.StatusNotFound, "not_found", "ruta no encontrada; use /versiculos/{libro}/{capitulo}")
		return
	}
	libro := parts[0]
	capitulo, err := strconv.Atoi(parts[1])
	if err != nil || capitulo < 1 {
		writeError(w, http.StatusNotFound, "not_found", "capítulo inválido; debe ser un número positivo")
		return
	}

	versiculos, err := c.repo.FindByChapter(r.Context(), libro, capitulo)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal", "error interno al consultar el capítulo")
		return
	}
	if len(versiculos) == 0 {
		writeError(w, http.StatusNotFound, "not_found", "libro o capítulo no encontrados")
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"libro":      libro,
		"capitulo":   capitulo,
		"versiculos": versiculos,
	})
}
