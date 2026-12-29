package models

// HealthStatus representa el estado de salud del servicio backend.
type HealthStatus struct {
	Status  string `json:"status"`
	Service string `json:"service"`
}

// GetHealthStatus devuelve el estado operativo actual del backend.
func GetHealthStatus() HealthStatus {
	return HealthStatus{
		Status:  "ok",
		Service: "biblia-backend",
	}
}
