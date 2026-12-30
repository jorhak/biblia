package models

import "testing"

// TestNormalizeBookName cubre CA-2 (FEAT-004): minúsculas y eliminación de
// diacríticos del español para nombres de libros reales de la DB.
func TestNormalizeBookName(t *testing.T) {
	cases := []struct{ in, want string }{
		{"Génesis", "genesis"},
		{"genesis", "genesis"},
		{"GENESIS", "genesis"},
		{"Éxodo", "exodo"},
		{"Números", "numeros"},
		{"Eclesiastés", "eclesiastes"},
		{"1 Corintios", "1 corintios"},
		{"S. Mateo", "s. mateo"},
		{"Apocalipsis", "apocalipsis"},
		{"", ""},
	}
	for _, c := range cases {
		if got := NormalizeBookName(c.in); got != c.want {
			t.Errorf("NormalizeBookName(%q) = %q, quiero %q", c.in, got, c.want)
		}
	}
}

// TestBookResolverResuelveVariantes cubre CA-2: cualquier variante con o sin
// acentos e independientemente del caso resuelve al nombre canónico; lo
// desconocido no resuelve.
func TestBookResolverResuelveVariantes(t *testing.T) {
	r := NewBookResolver([]string{"Génesis", "Éxodo", "Números", "1 Corintios", "S. Mateo"})
	cases := []struct{ in, want string }{
		{"Génesis", "Génesis"},
		{"genesis", "Génesis"},
		{"GENESIS", "Génesis"},
		{"génesis", "Génesis"},
		{"Éxodo", "Éxodo"},
		{"exodo", "Éxodo"},
		{"NUMEROS", "Números"},
		{"1 corintios", "1 Corintios"},
		{"S. MATEO", "S. Mateo"},
	}
	for _, c := range cases {
		got, ok := r.Resolve(c.in)
		if !ok || got != c.want {
			t.Errorf("Resolve(%q) = (%q, %v), quiero (%q, true)", c.in, got, ok, c.want)
		}
	}
	if _, ok := r.Resolve("Apocalipsis"); ok {
		t.Error("Resolve(Apocalipsis) debe fallar: libro no registrado en el resolver")
	}
}
