package routes

import (
	"net/http"
	"strings"
)

// withCORS añade Access-Control-Allow-Origin: * a todas las respuestas
// (FEAT-006). Los métodos de escritura se controlan por validación estricta
// en el controlador (FEAT-010: POST /canciones con enum cerrado, longitudes,
// rango de año y límite de 64 KiB), no por CORS.
func withCORS(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		// FEAT-010: preflight del navegador para el cancionero escribible.
		if r.Method == http.MethodOptions && isCancionesPath(r.URL.Path) {
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
			w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

// isCancionesPath indica si la ruta pertenece al cancionero (FEAT-010):
// /canciones o /canciones/{id}.
func isCancionesPath(path string) bool {
	return path == "/canciones" || strings.HasPrefix(path, "/canciones/")
}
