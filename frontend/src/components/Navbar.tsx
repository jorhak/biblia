"use client";

// FEAT-010/D9/AC11: navegación entre las dos secciones (Biblia / Canciones).
// Se renderiza SOLO desde las páginas `/` y `/canciones` — NO en el layout
// raíz — para no inyectarla en `/proyector` (AC11). Cliente: usa usePathname
// para marcar la sección activa.
import Link from "next/link";
import { usePathname } from "next/navigation";

const SECCIONES = [
  { href: "/", label: "Biblia" },
  { href: "/canciones", label: "Canciones" },
] as const;

export default function Navbar() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Secciones"
      style={{
        display: "flex",
        gap: "0.25rem",
        padding: "0.5rem 1rem",
        borderBottom: "1px solid #ccc",
        background: "#fafafa",
      }}
    >
      {SECCIONES.map((s) => {
        // «/» solo es activa en la raíz exacta; el resto por prefijo.
        const activo = s.href === "/" ? pathname === "/" : pathname.startsWith(s.href);
        return (
          <Link
            key={s.href}
            href={s.href}
            aria-current={activo ? "page" : undefined}
            style={{
              padding: "0.35rem 0.9rem",
              borderRadius: 4,
              textDecoration: "none",
              fontSize: "0.95rem",
              color: activo ? "#1a3d8f" : "#444",
              background: activo ? "#e8f0fe" : "transparent",
              border: activo ? "1px solid #4a7cf7" : "1px solid transparent",
            }}
          >
            {s.label}
          </Link>
        );
      })}
    </nav>
  );
}