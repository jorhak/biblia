package models

import "strings"

// diacritics mapea los caracteres diacríticos del español a su letra base.
// Se usa en NormalizeBookName para permitir resolver nombres de libros
// con o sin acentos (FEAT-004). El conjunto de libros es finito y conocido;
// si se incorporaran libros con otros diacríticos, ampliar el mapa.
// NormalizeBookName aplica strings.ToLower antes de consultar el mapa,
// por lo que solo se listan claves minúsculas.
var diacritics = map[rune]rune{
	'é': 'e', 'í': 'i', 'ó': 'o', 'ú': 'u', 'ü': 'u', 'ñ': 'n',
	'à': 'a', 'è': 'e', 'ì': 'i', 'ò': 'o', 'ù': 'u',
}

// NormalizeBookName devuelve una forma canónica insensible a mayúsculas y
// diacríticos del nombre de un libro: pasa a minúsculas y elimina los
// acentos (p. ej. "Génesis" y "GENESIS" → "genesis").
func NormalizeBookName(s string) string {
	var b strings.Builder
	b.Grow(len(s))
	for _, r := range strings.ToLower(s) {
		if base, ok := diacritics[r]; ok {
			r = base
		}
		b.WriteRune(r)
	}
	return b.String()
}

// BookResolver resuelve nombres de libros introducidos por el usuario
// (con o sin acentos, cualquier caso) al nombre canónico almacenado en la DB.
type BookResolver struct {
	byNormalized map[string]string
}

// NewBookResolver construye el resolver a partir de los nombres canónicos
// de libros (p. ej. el resultado de VerseRepository.DistinctBooks).
func NewBookResolver(canonical []string) *BookResolver {
	by := make(map[string]string, len(canonical))
	for _, name := range canonical {
		by[NormalizeBookName(name)] = name
	}
	return &BookResolver{byNormalized: by}
}

// Resolve devuelve el nombre canónico correspondiente a input.
// Si el nombre no corresponde a un libro conocido, devuelve ok=false.
func (r *BookResolver) Resolve(input string) (string, bool) {
	name, ok := r.byNormalized[NormalizeBookName(input)]
	return name, ok
}
