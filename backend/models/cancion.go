package models

import (
	"context"
	"errors"
)

// ErrTituloDuplicado señala que el título ya existe en el cancionero
// (FEAT-012). PgxCancionRepo.Create traduce la violación de unicidad del
// driver (SQLSTATE 23505, índice único canciones_titulo_uniq) a este
// sentinela, de modo que el controlador lo mapee a 409 conflict (spec D5)
// sin exponer detalles del driver pgx fuera de la capa de datos (MVC).
var ErrTituloDuplicado = errors.New("ya existe una canción con ese título")

// Cancion representa una canción del cancionero tal como se almacena en la
// tabla `canciones` (FEAT-010). Cantante y Anio son opcionales (NULL en DB);
// el enum cerrado de género se valida en el controlador y se refuerza con un
// CHECK en la tabla (spec D2).
type Cancion struct {
	ID       int64   `json:"id"`
	Titulo   string  `json:"titulo"`
	Cantante *string `json:"cantante"`
	Genero   string  `json:"genero"`
	Anio     *int    `json:"anio"`
	Letra    string  `json:"letra"`
}

// CancionRepository define el contrato de acceso a datos del cancionero
// (MVC: el controlador depende solo de esta interfaz).
type CancionRepository interface {
	// List devuelve hasta `limit` canciones desplazadas `offset` posiciones,
	// ordenadas de forma estable por titulo, id. Genero "" significa sin
	// filtro; un género válido filtra por igualdad.
	List(ctx context.Context, genero string, limit, offset int) ([]Cancion, error)
	// CountTotal devuelve el total de canciones; con genero "" cuenta todas,
	// con género válido cuenta solo ese género.
	CountTotal(ctx context.Context, genero string) (int64, error)
	// GetByID devuelve la canción con el id indicado; nil, nil si no existe.
	GetByID(ctx context.Context, id int64) (*Cancion, error)
	// Create inserta una canción y devuelve la fila persistida con id asignado.
	Create(ctx context.Context, c Cancion) (*Cancion, error)
}
