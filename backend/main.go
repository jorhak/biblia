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

	// FEAT-004: el adaptador de nombres de libros se construye al arrancar
	// con los nombres canónicos almacenados (fail-fast como el repositorio).
	bookNames, err := repo.DistinctBooks(context.Background())
	if err != nil {
		log.Fatalf("error cargando los nombres de libros: %v", err)
	}
	books := models.NewBookResolver(bookNames)

	log.Printf("biblia-backend escuchando en :%s (%d libros)", port, len(bookNames))
	if err := http.ListenAndServe(":"+port, routes.NewRouter(repo, books)); err != nil {
		log.Fatal(err)
	}
}
