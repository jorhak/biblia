package controllers

import (
	"encoding/json"
	"net/http"

	"github.com/jorhak/biblia/backend/models"
)

// HealthHandler responde el estado del servicio en formato JSON.
func HealthHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	_ = json.NewEncoder(w).Encode(models.GetHealthStatus())
}
