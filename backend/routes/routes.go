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
//   - FEAT-010: /canciones (listado, alta, detalle) cuando se pasa cancionRepo.
//
// cancionRepo es variadic para preservar la llamada de dos argumentos fijada
// por routes_cors_test.go; si se omite, el backend sirve solo versículos.
func NewRouter(repo models.VerseRepository, books *models.BookResolver, cancionRepo ...models.CancionRepository) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("/health", controllers.HealthHandler)
	// FEAT-010: el cancionero se monta antes del catch-all "/" (el ServeMux
	// de Go 1.22+ prioriza el patrón más específico, pero el orden explícito
	// documenta la intención y protege ante regresiones de precedencia).
	if len(cancionRepo) > 0 && cancionRepo[0] != nil {
		canciones := controllers.NewCancionController(cancionRepo[0])
		mux.Handle("/canciones", canciones)
		mux.Handle("/canciones/", canciones)
	}
	mux.Handle("/", controllers.NewVerseController(repo, books))
	// FEAT-006: CORS abierto de solo lectura para el frontend Next.js.
	return withCORS(mux)
}
