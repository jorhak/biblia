package main

import (
	"log"
	"net/http"
	"os"

	"github.com/jorhak/biblia/backend/routes"
)

func main() {
	port := os.Getenv("BACKEND_PORT")
	if port == "" {
		port = "8080"
	}
	log.Printf("biblia-backend escuchando en :%s", port)
	if err := http.ListenAndServe(":"+port, routes.NewRouter()); err != nil {
		log.Fatal(err)
	}
}
