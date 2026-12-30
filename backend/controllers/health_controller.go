package controllers

import (
	"encoding/json"
	"net/http"

	"github.com/jorhak/biblia/backend/models"
)

// HealthHandler responde el estado del servicio en formato JSON.
func HealthHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		w.Header().Set("Allow", http.MethodGet)
		writeError(w, http.StatusMethodNotAllowed, "method_not_allowed", "método no permitido; use GET")
		return
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	_ = json.NewEncoder(w).Encode(models.GetHealthStatus())
}
