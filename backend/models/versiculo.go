package models

import "context"

// Versiculo representa un versículo bíblico tal como se almacena en la tabla
// `versiculos` (libro, capitulo, versiculo, texto).
type Versiculo struct {
	Libro     string `json:"libro"`
	Capitulo  int    `json:"capitulo"`
	Versiculo int    `json:"versiculo"`
	Texto     string `json:"texto"`
}

// VerseRepository define el contrato de acceso a datos de versículos
// (MVC: el controlador depende solo de esta interfaz).
type VerseRepository interface {
	// List devuelve hasta `limit` versículos desplazados `offset` posiciones,
	// ordenados por libro, capitulo, versiculo.
	List(ctx context.Context, limit, offset int) ([]Versiculo, error)
	// CountTotal devuelve el total de versículos almacenados.
	CountTotal(ctx context.Context) (int64, error)
	// FindByChapter devuelve los versículos del capítulo indicado, ordenados
	// por versiculo. Devuelve slice nil (o vacío) si el capítulo no existe.
	FindByChapter(ctx context.Context, libro string, capitulo int) ([]Versiculo, error)
	// FindVerse devuelve el versículo identificado por (libro, capitulo,
	// versiculo). Devuelve nil, nil si no existe (FEAT-004).
	FindVerse(ctx context.Context, libro string, capitulo, versiculo int) (*Versiculo, error)
	// DistinctBooks devuelve los nombres canónicos de libro distintos,
	// ordenados (FEAT-004).
	DistinctBooks(ctx context.Context) ([]string, error)
}
