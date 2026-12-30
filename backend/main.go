package main

import (
	"context"
	"log"
	"net/http"
	"os"

	"github.com/jorhak/biblia/backend/models"
	"github.com/jorhak/biblia/backend/routes"
)

func main() {
	port := os.Getenv("BACKEND_PORT")
	if port == "" {
		port = "8080"
	}

	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		dsn = "postgres://biblia:biblia@localhost:5432/biblia?sslmode=disable"
	}

	repo, err := models.NewPgxVerseRepoFromDSN(context.Background(), dsn)
	if err != nil {
		log.Fatalf("error inicializando el repositorio de versículos: %v", err)
	}
	defer repo.Close()

	log.Printf("biblia-backend escuchando en :%s", port)
	if err := http.ListenAndServe(":"+port, routes.NewRouter(repo)); err != nil {
		log.Fatal(err)
	}
}
