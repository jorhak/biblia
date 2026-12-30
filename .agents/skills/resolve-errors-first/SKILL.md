---
name: resolve-errors-first
description: >-
  Regla de compuerta del orquestador: nunca avanzar de fase, reintentar una tarea ni registrar `passed`
  en `trace.py` con errores abiertos. Úsala en CADA transición de fase del pipeline Software Factory
  (spec → research → test → implement → verify → review) y antes de cualquier `trace.py step`.
---

# Resolver Errores Antes de Continuar (*Resolve Errors First*)

## Principio

Un error observado es una **deuda de corrección**, no un motivo para reiniciar. Si en la fase actual
se detecta un error (build roto, test rojo, `vet` fallando, subagente que devolvió fallo, comando
con salida distinta a la esperada, dependencia ausente), el error **debe resolverse antes** de:

- Avanzar a la siguiente fase del pipeline.
- Reiniciar o reintentar la misma tarea con el mismo estado roto.
- Registrar la fase como `passed` / `approved` en `trace.py`.
- Marcar una tarea (`T1..Tn`) como completada en el plan.

Avanzar con errores abiertos se trata como **defecto de proceso** equivalente a un fallo de `@reviewer`.

## Definición de "Error Abierto"

- **Build / compilación rota** (`go build ./...`, `tsc`, `npm run build`, etc. con salida != 0).
- **Test rojo no declarado como esperado** (rojo *esperado* solo en test-first, listado explícitamente).
- **`go vet`, `lint`, tipo-check** con errores.
- **Subagente reportó fallo** o `idle` sin entregable válido (falta artefacto, salida vacía, error en logs).
- **Falta de dependencias** (`go get` pendiente) o entorno incompleto (servicio no arrancado, credenciales ausentes).
- **Criterio de aceptación fallido** en el test que se acabó de ejecutar.
- **Falla de integración** de una subentrega (ej: 404/500 cuando se esperaba 200).

## Definición de "Error Resuelto"

Un error solo se considera resuelto cuando:

1. La causa raíz fue corregida (no parcheada con `t.Skip`, `TODO` o `// ignore`).
2. La verificación original que falló **ahora pasa** (comando ejecutado de nuevo, salida capturada).
3. El artefacto que faltó fue entregado y es legible (no una reejecución ciega de la misma tarea).
4. Se cita en la respuesta al usuario: *qué* error era, *cómo* se resolvió, *qué* verificación lo confirma.

## Flujo de Trabajo

1. **Inventario de errores**: al terminar una fase o al detectar fallo, listar TODOS los errores abiertos
   con su origen (comando, archivo, línea o subagente) y el texto exacto del fallo.
2. **Clasificar**: `esperado` (test-first, documentado y listado) vs `inesperado` (debe resolverse).
3. **Notificar al usuario en el momento**: reportar el error + fase + evidencia ANTES de resolver o reintentar; nunca avanzar en silencio.
4. **Resolver uno por uno**:
   - Causa raíz → corrección → re-verificación (el mismo comando que falló debe pasar).
   - No abrir un error nuevo para cerrar otro (regresión).
   - Si requiere subagente, esperar el artefacto; si el subagente falla, cambiar la estrategia
     (otra descomposición, fallback manual documentado), **nunca** repetir la misma invocación.
5. **Re-verificar el set completo**: ejecutar la suite / build completo que cubre la fase antes de cerrar.
6. **Registrar** solo entonces `trace.py step --phase <fase> --status passed`.
7. **Reportar** al usuario: errores resueltos + verificación + siguiente fase.

## Antipatrón (prohibido)

| Patrón | Por qué está prohibido |
| :--- | :--- |
| Ver build/test rojo y lanzar @implement "de todas formas" | El error se arrastra a la siguiente fase y se vuelve más costoso. |
| Registrar `passed` porque "los tests deberían pasar" sin ejecutarlos | Violación de trazabilidad; `trace.py` refleja estado real o no refleja nada. |
| Reintentar el mismo subagente 3+ veces con el mismo prompt | Señal de que la descomposición o el prompt es incorrecto; se debe cambiar de estrategia. |
| Mascar el fallo (`t.Skip`, `// nolint`, borrar el test) para que pase el gate | El error no desaparece; regresa en `@reviewer` o en CI con costo mayor. |
| Avanzar a la fase siguiente citando "lo resolvemos después" | La deuda se acumula; el gate de `@reviewer` la detecta tarde. |
| Reintentar una tarea fallida sin notificar al usuario en el momento | El usuario no sabe que hubo fallo; la confianza se rompe y `ERROR.md` queda incompleto. |
| Silencio prolongado durante una fase (minutos sin actualización visible) | El usuario percibe que "no se hace nada". Cada transición actualiza PROGRESS/HISTORY y se reporta al usuario. |

## Interacción con el Pipeline

- **@test (test-first)**: los rojos *esperados* son el único caso donde se permite cerrar con tests rojos,
  y **solo** si se listan uno a uno con el criterio de aceptación que deben cubrir.
- **@implement / @test (verify)**: cualquier rojo inesperado bloquea el paso a la fase siguiente.
- **@reviewer**: si emite `CHANGES_REQUESTED`, el bucle vuelve a @implement **después** de resolver
  cada punto de la lista, no al azar.
- **Cualquier fase**: antes de `trace.py step --status passed`, ejecutar mentalmente (y documentar en la
  respuesta al usuario) el checklist de "Definición de Error Resuelto" para cada error abierto.

## Checklist de Cierre de Fase

Antes de registrar `passed` / `approved`:

- [ ] Todos los errores detectados en la fase están en el inventario.
- [ ] Cada error tiene: causa, corrección, verificación (comando + salida).
- [ ] La suite completa relevante (build + tests + vet/lint) pasa **ahora mismo**.
- [ ] Si hubo subagente fallido, se documentó por qué y qué estrategia sustituta se usó.
- [ ] El usuario ve la lista de errores resueltos en la respuesta, no solo "todo pasó".
- [ ] Cada error se notificó al usuario en el momento en que ocurrió (qué falló, en qué fase, evidencia) antes de resolverlo.
