package controllers

import (
	"net/http"

	"github.com/jorhak/biblia/backend/models"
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

func (c *verseController) handleList(w http.ResponseWriter, r *http.Request) {
	// TODO(@implement): validación limit/offset, consulta al repo y respuesta
	// {"data","limit","offset","total","next_offset"} (CA-4, CA-6, CA-7).
	http.Error(w, `{"error":{"code":"internal","message":"no implementado"}}`, http.StatusInternalServerError)
}

func (c *verseController) handleChapter(w http.ResponseWriter, r *http.Request) {
	// TODO(@implement): PathValue("libro")/("capitulo"), 404 not_found si no
	// existe (CA-5/CA-8) y 405 para métodos no GET.
	http.Error(w, `{"error":{"code":"internal","message":"no implementado"}}`, http.StatusInternalServerError)
}
