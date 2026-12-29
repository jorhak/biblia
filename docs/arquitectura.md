---
title: Arquitectura del Sistema (MVC)
tags: [arquitectura, mvc, golang, nextjs]
---

# Arquitectura del Sistema

Este proyecto sigue el patrón **MVC (Modelo-Vista-Controlador)**:

- **Modelo (`backend/models/`)**: Entidades de dominio, validaciones y acceso a datos en Go.
- **Controlador (`backend/controllers/` y `backend/routes/`)**: Handlers HTTP en Go, validación de entrada (OWASP Top 10) y orquestación.
- **Vista (`frontend/`)**: Interfaz de usuario en Next.js (React/TypeScript).

## Documentación Relacionada
- [[instalacion]]
- [[manual-usuario]]
- Diagramas en `docs/diagramas/` (`.drawio`).
