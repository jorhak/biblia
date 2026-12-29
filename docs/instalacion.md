---
title: Guía de Instalación
tags: [instalacion, setup]
---

# Guía de Instalación

## Requisitos
- **Go** >= 1.22
- **Node.js** >= 20 y **npm**
- **Python 3** (para scripts de trazabilidad y validación de PRs)

## Configuración Inicial
1. Activar los hooks nativos de Gitflow:
   ```bash
   git config core.hooksPath .githooks
   ```
2. Copiar `.env.example` a `.env` y ajustar variables locales.
3. Consultar [[arquitectura]] y [[manual-usuario]].
