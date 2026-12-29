---
name: parallel-quality-audits
description: >-
  Ejecuta las 6 auditorías en paralelo después de implementar (Seguridad, UX, UI, Arquitectura, System Design y Patrones de Diseño).
  Úsala en la fase de test/verificación antes de pasar a @reviewer.
---

# Auditorías Paralelas de Calidad (Post-Implementación)

Tras completar la implementación y correr la suite funcional, ejecuta estas **6 evaluaciones en paralelo** (como sub-tareas independientes o ramas de análisis concurrentes):

1. **Seguridad (OWASP Top 10)**
   - Validar explícitamente contra el **OWASP Top 10**:
     - *A01 Broken Access Control*: autorización en controladores/rutas, sin escalación de privilegios.
     - *A02 Cryptographic Failures*: sin secretos en código, hashing/TLS adecuado.
     - *A03 Injection*: consultas parametrizadas, sanitización de entradas y prevención de XSS/SQLi/Command Injection.
     - *A04 Insecure Design*: validación de reglas de negocio y límites en el Modelo.
     - *A05 Security Misconfiguration*: cabeceras, CORS, permisos y configuraciones seguras por defecto.
     - *A06 Vulnerable and Outdated Components*: sin dependencias innecesarias o riesgosas.
     - *A07 Identification and Authentication Failures*: sesiones/tokens seguros cuando aplique.
     - *A08 Software and Data Integrity Failures*: validación de integridad de payloads/archivos.
     - *A09 Security Logging and Monitoring Failures*: logs útiles sin exponer datos sensibles.
     - *A10 Server-Side Request Forgery (SSRF)*: validación de URLs/orígenes externos cuando aplique.
2. **UX (Experiencia de Usuario)**
   - Flujos claros, mensajes de error útiles, estados vacíos/carga, atajos/navegación coherentes y accesibilidad básica (teclado, foco, contraste lógico).
3. **UI (Interfaz de Usuario)**
   - Consistencia visual, jerarquía tipográfica, espaciado, responsividad, ausencia de desbordamientos y reutilización de componentes registrados en `frontend/src/components/REGISTRY.md`.
4. **Arquitectura (MVC — Modelo-Vista-Controlador)**
   - Separación estricta **MVC**:
     - **Modelo**: entidades, persistencia y reglas de negocio (sin dependencias de UI ni HTTP).
     - **Vista**: componentes Next.js / UI (sin lógica de negocio ni acceso directo a datos).
     - **Controlador**: handlers/endpoints Go que validan entrada, invocan al Modelo y devuelven respuesta.
5. **System Design**
   - Rendimiento, tamaño de datos, manejo de estado, concurrencia, tolerancia a fallos y latencia percibida.
6. **Patrones de Diseño**
   - Uso consistente de patrones del proyecto, ausencia de código duplicado, anti-patrones o sobre-ingeniería innecesaria.

## Formato de Salida Consolidado

Para cada una de las 6 dimensiones reporta:
- **Estado**: `PASS` | `FAIL` | `N/A` (con justificación si no aplica).
- **Evidencia**: `archivo:línea` o comando/prueba ejecutada.
- **Hallazgos**: Lista concreta si es `FAIL` para alimentar a `@reviewer` o devolver a `@implement`.
