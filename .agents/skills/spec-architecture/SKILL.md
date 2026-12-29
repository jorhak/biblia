---
name: spec-architecture
description: >-
  Guía para redactar especificaciones técnicas, contratos e historias atómicas antes de escribir código.
  Úsala al diseñar una nueva funcionalidad, cambio estructural o plan de trabajo con @architect.
---

# Especificación y Arquitectura

## Estructura de una Especificación

1. **Resumen y Objetivo**: 1-2 frases describiendo el problema y el resultado esperado.
2. **Fuera de Alcance**: Qué NO se va a tocar para evitar *scope creep*.
3. **Contratos e Interfaces (MVC)**:
   - **Modelo**: entidades, validaciones de dominio y acceso a datos.
   - **Vista**: componentes/páginas Next.js y estados de UI.
   - **Controlador**: endpoints/handlers Go, entradas, salidas, esquemas JSON o eventos.
4. **Criterios de Aceptación y Seguridad (OWASP Top 10)**:
   - Lista numerada en formato verificable (`Dado / Cuando / Entonces` o condición comprobable).
   - Incluir al menos 2 casos borde/error y requisitos de seguridad aplicables del **OWASP Top 10**.
5. **Descomposición en Tareas Atómicas**:
   - Cada tarea debe ser independiente o tener dependencias explícitas.
   - Indicar responsable (`@research`, `@test`, `@implement`) y archivos afectados.

## Verificación
La especificación está lista cuando `@test` puede derivar casos de prueba directamente de los criterios de aceptación sin preguntar qué significa "funciona".
