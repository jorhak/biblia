package routes

import (
	"net/http"

	"github.com/jorhak/biblia/backend/controllers"
)

// NewRouter registra las rutas HTTP del backend MVC.
func NewRouter() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("/health", controllers.HealthHandler)
	return mux
}
