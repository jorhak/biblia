package models

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

// PgxCancionRepo implementa CancionRepository sobre pgx (pgxpool), con el
// mismo ajuste de pool que PgxVerseRepo (FEAT-010 T2).
type PgxCancionRepo struct {
	pool *pgxpool.Pool
}

// NewPgxCancionRepoFromDSN abre el pool (MaxConns=4, MaxConnLifetime=1h,
// MaxConnIdleTime=30m) y devuelve el repositorio listo para usar.
func NewPgxCancionRepoFromDSN(ctx context.Context, dsn string) (*PgxCancionRepo, error) {
	cfg, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		return nil, fmt.Errorf("parse DATABASE_URL: %w", err)
	}
	cfg.MaxConns = 4
	cfg.MaxConnLifetime = time.Hour
	cfg.MaxConnIdleTime = 30 * time.Minute
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		return nil, fmt.Errorf("pgxpool: %w", err)
	}
	return &PgxCancionRepo{pool: pool}, nil
}

// Close libera el pool de conexiones.
func (r *PgxCancionRepo) Close() {
	r.pool.Close()
}

// List devuelve hasta `limit` canciones desplazadas `offset` posiciones, en
// orden estable titulo,id. Genero "" no filtra; un género válido filtra por
// igualdad (parámetros siempre en $n: sin concatenación de SQL).
func (r *PgxCancionRepo) List(ctx context.Context, genero string, limit, offset int) ([]Cancion, error) {
	rows, err := r.pool.Query(ctx,
		`SELECT id, titulo, cantante, genero, anio, letra
		   FROM canciones
		  WHERE ($1 = '' OR genero = $1)
		  ORDER BY titulo, id
		  LIMIT $2 OFFSET $3`, genero, limit, offset)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	return scanCanciones(rows)
}

// CountTotal devuelve el total de canciones; genera "" cuenta todas.
func (r *PgxCancionRepo) CountTotal(ctx context.Context, genero string) (int64, error) {
	var n int64
	err := r.pool.QueryRow(ctx,
		`SELECT COUNT(*) FROM canciones WHERE ($1 = '' OR genero = $1)`, genero).Scan(&n)
	return n, err
}

// GetByID devuelve la canción con el id indicado; nil, nil si no existe.
func (r *PgxCancionRepo) GetByID(ctx context.Context, id int64) (*Cancion, error) {
	var c Cancion
	err := r.pool.QueryRow(ctx,
		`SELECT id, titulo, cantante, genero, anio, letra
		   FROM canciones
		  WHERE id = $1`, id).Scan(&c.ID, &c.Titulo, &c.Cantante, &c.Genero, &c.Anio, &c.Letra)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &c, nil
}

// Create inserta una canción y devuelve la fila persistida con id asignado.
// Los CHECK de la tabla (enum de género, longitudes, rango de año) son la
// última línea de defensa; el controlador valida antes (spec D3/D4). La
// unicidad de titulo la garantiza el índice único de la DB (FEAT-012 D1);
// aquí solo se traduce la violación 23505 al sentinela de dominio (D5).
func (r *PgxCancionRepo) Create(ctx context.Context, c Cancion) (*Cancion, error) {
	err := r.pool.QueryRow(ctx,
		`INSERT INTO canciones (titulo, cantante, genero, anio, letra)
		 VALUES ($1, $2, $3, $4, $5)
		 RETURNING id, titulo, cantante, genero, anio, letra`,
		c.Titulo, c.Cantante, c.Genero, c.Anio, c.Letra).
		Scan(&c.ID, &c.Titulo, &c.Cantante, &c.Genero, &c.Anio, &c.Letra)
	if err != nil {
		return nil, wrapCreateError(err)
	}
	return &c, nil
}

// wrapCreateError traduce la violación de unicidad del driver (SQLSTATE
// 23505, índice único canciones_titulo_uniq) al sentinela ErrTituloDuplicado,
// envuelto con %w para que errors.Is lo reconozca (spec D5). Cualquier otro
// error del driver se propaga sin cambios.
func wrapCreateError(err error) error {
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.Code == "23505" {
		return fmt.Errorf("%w: %v", ErrTituloDuplicado, err)
	}
	return err
}

// scanCanciones convierte filas en []Cancion; nil si no hay filas.
func scanCanciones(rows interface {
	Next() bool
	Scan(dest ...any) error
	Err() error
	Close()
}) ([]Cancion, error) {
	var out []Cancion
	for rows.Next() {
		var c Cancion
		if err := rows.Scan(&c.ID, &c.Titulo, &c.Cantante, &c.Genero, &c.Anio, &c.Letra); err != nil {
			return nil, err
		}
		out = append(out, c)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return out, nil
}
