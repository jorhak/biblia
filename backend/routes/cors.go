package routes

import "net/http"

// withCORS añade Access-Control-Allow-Origin: * a todas las respuestas
// (FEAT-006). La API del backend es de solo lectura (GET), por lo que un
// origen abierto no introduce superficie de riesgo de Escritura (CORS de
// escritura seguiría rechazado: los métodos no GET devuelven 405).
func withCORS(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		next.ServeHTTP(w, r)
	})
}
