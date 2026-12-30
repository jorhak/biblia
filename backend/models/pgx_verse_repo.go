package models

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// PgxVerseRepo implementa VerseRepository sobre pgx (pgxpool) (T2, CA-9).
type PgxVerseRepo struct {
	pool *pgxpool.Pool
}

// NewPgxVerseRepo crea el repositorio con el pool de conexiones indicado.
func NewPgxVerseRepo(pool *pgxpool.Pool) *PgxVerseRepo {
	return &PgxVerseRepo{pool: pool}
}

// NewPgxVerseRepoFromDSN abre el pool (MaxConns=4, MaxConnLifetime=1h,
// MaxConnIdleTime=30m) y devuelve el repositorio listo para usar.
func NewPgxVerseRepoFromDSN(ctx context.Context, dsn string) (*PgxVerseRepo, error) {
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
	return &PgxVerseRepo{pool: pool}, nil
}

// Close libera el pool de conexiones.
func (r *PgxVerseRepo) Close() {
	r.pool.Close()
}

// List devuelve hasta `limit` versículos desplazados `offset` posiciones,
// ordenados por libro, capitulo, versiculo (CA-4, CA-9).
func (r *PgxVerseRepo) List(ctx context.Context, limit, offset int) ([]Versiculo, error) {
	rows, err := r.pool.Query(ctx,
		`SELECT libro, capitulo, versiculo, texto
		   FROM versiculos
		  ORDER BY libro, capitulo, versiculo
		  LIMIT $1 OFFSET $2`, limit, offset)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	return scanVersiculos(rows)
}

// CountTotal devuelve el total de versículos almacenados (CA-4).
func (r *PgxVerseRepo) CountTotal(ctx context.Context) (int64, error) {
	var n int64
	err := r.pool.QueryRow(ctx, `SELECT COUNT(*) FROM versiculos`).Scan(&n)
	return n, err
}

// FindByChapter devuelve los versículos del capítulo indicado ordenados por
// versiculo; slice nil si el capítulo no existe (CA-5, CA-6).
func (r *PgxVerseRepo) FindByChapter(ctx context.Context, libro string, capitulo int) ([]Versiculo, error) {
	rows, err := r.pool.Query(ctx,
		`SELECT libro, capitulo, versiculo, texto
		   FROM versiculos
		  WHERE libro = $1 AND capitulo = $2
		  ORDER BY versiculo`, libro, capitulo)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	return scanVersiculos(rows)
}

// FindVerse devuelve el versículo identificado por (libro, capitulo,
// versiculo); nil, nil si no existe (FEAT-004).
func (r *PgxVerseRepo) FindVerse(ctx context.Context, libro string, capitulo, versiculo int) (*Versiculo, error) {
	var v Versiculo
	err := r.pool.QueryRow(ctx,
		`SELECT libro, capitulo, versiculo, texto
		   FROM versiculos
		  WHERE libro = $1 AND capitulo = $2 AND versiculo = $3`,
		libro, capitulo, versiculo).Scan(&v.Libro, &v.Capitulo, &v.Versiculo, &v.Texto)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &v, nil
}

// DistinctBooks devuelve los nombres de libro distintos almacenados,
// ordenados alfabéticamente (FEAT-004).
func (r *PgxVerseRepo) DistinctBooks(ctx context.Context) ([]string, error) {
	rows, err := r.pool.Query(ctx, `SELECT DISTINCT libro FROM versiculos ORDER BY libro`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []string
	for rows.Next() {
		var name string
		if err := rows.Scan(&name); err != nil {
			return nil, err
		}
		out = append(out, name)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return out, nil
}

// scanVersiculos convierte filas en []Versiculo; nil si no hay filas.
func scanVersiculos(rows interface {
	Next() bool
	Scan(dest ...any) error
	Err() error
	Close()
}) ([]Versiculo, error) {
	var out []Versiculo
	for rows.Next() {
		var v Versiculo
		if err := rows.Scan(&v.Libro, &v.Capitulo, &v.Versiculo, &v.Texto); err != nil {
			return nil, err
		}
		out = append(out, v)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return out, nil
}
