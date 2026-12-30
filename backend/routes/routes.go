package routes

import (
	"net/http"

	"github.com/jorhak/biblia/backend/controllers"
	"github.com/jorhak/biblia/backend/models"
)

// NewRouter registra las rutas HTTP del backend MVC:
//   - GET /health (healthcheck)
//   - GET /versiculos y GET /versiculos/{libro}/{capitulo} (versículos)
//   - GET /versiculo/{libro}/{capitulo}/{versiculo} (singular, FEAT-004)
func NewRouter(repo models.VerseRepository, books *models.BookResolver) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("/health", controllers.HealthHandler)
	mux.Handle("/", controllers.NewVerseController(repo, books))
	// FEAT-006: CORS abierto de solo lectura para el frontend Next.js.
	return withCORS(mux)
}
