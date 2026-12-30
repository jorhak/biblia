package routes

import (
	"net/http"

	"github.com/jorhak/biblia/backend/controllers"
	"github.com/jorhak/biblia/backend/models"
)

// NewRouter registra las rutas HTTP del backend MVC:
//   - GET /health (healthcheck)
//   - GET /versiculos y GET /versiculos/{libro}/{capitulo} (versículos)
func NewRouter(repo models.VerseRepository) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("/health", controllers.HealthHandler)
	mux.Handle("/", controllers.NewVerseController(repo))
	return mux
}
