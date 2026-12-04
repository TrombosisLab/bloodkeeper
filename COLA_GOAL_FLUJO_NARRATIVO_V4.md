# Cola de trabajo — GOAL BloodKeeper Flujo Narrativo V4

Inicio: 2026-12-04 23:52 Europe/Madrid
Servidor: 192.168.1.84 (`trombosis`), repositorio `/home/trombosis/vampiro-v5-revolution`
Rama de trabajo: `feature/narrative-workflow-director-84`
Base verificada: `main` / `origin/main`, commit `0773f942505fb77eb85b59c319273854677e2fc1`

## Reglas y decisiones
- Desarrollo, pruebas y despliegue solo en `.84`; no push, merge ni cambios a `main`.
- Se preservan dos archivos preexistentes sin seguimiento: `CIERRE_INTEGRACION_IA.md.orig` y `COLA_AUDITORIA_BLOODKEEPER.md.orig`; no incluirlos en commits.
- Docker funciona sin sudo para consultas. `sudo -n` requiere contraseña, por lo que cualquier operación que la necesite queda sujeta a un método interactivo autorizado, sin modificar sudoers.
- Se recibió la fuente `RECURSOS_CRONICA_ACTUALIZACION_V3.zip`; verificar hash e integridad antes de modificar agentes.
- El archivo de GOAL no se copia al repositorio porque contiene credenciales de QA.

## Requisitos / estados
| ID | Estado | Evidencia / dependencia |
|---|---|---|
| BASE-01 Baseline, guías, contrato, salud y pruebas existentes | VERIFICADO | `main`/`origin/main`=`0773f94`; API 1177/1177, web 2728/2728; migraciones al día; servicios saludables. |
| DIR-01 Estado manual de escena desde Mesa, contador, persistencia, conflicto y permisos | PENDIENTE | Reutilizar endpoint revisionado y no perder borradores. |
| DIR-02 Ficha narrativa rápida por tipo de recurso, desde Mesa | PENDIENTE | Reutilizar ficha/proyecciones existentes; probar privacidad como Narrador y jugadores. |
| IA-01 Vincular sesión existente a historia existente | PENDIENTE | Parser→preview→aplicador→backend atómico→auditoría/export. |
| IA-02 Actualizar nota de avance de vínculo historia-sesión | PENDIENTE | Conservar null/vacío, audiencia y precondición exacta. |
| IA-03 Actualizar estado de historia según transiciones canónicas | PENDIENTE | No avanzar hitos ni sesiones automáticamente. |
| IA-04 Cobertura de cinco hitos y trasfondo | PENDIENTE | Confirmar contrato y valores antes/después. |
| AG-01..05 Agentes V4 retrospectiva, importaciones guiadas, preparación y cierre | PENDIENTE | Depende del contrato final; integrar todos los 13 archivos V3. |
| QA-01 Flujo real, casos negativos, roles y privacidad | PENDIENTE | Datos sintéticos `QA V4`, browser integrado, API y reexportaciones. |
| DOC-01 Cola, SPEC, validación, resultado y paquete V4 | EN CURSO | Esta cola; no exponer credenciales ni datos privados. |
| DEP-01 Build/test/despliegue verificado de la rama en `.84` | PENDIENTE | Solo tras gates completos y backup si se justifica. |

## Registro incremental
- 2026-12-04: acceso SSH por clave verificado; usuario `trombosis`, host `.84`.
- 2026-12-04: `main` coincide con `origin/main` en `0773f94`; creada rama local nueva desde `main`.
- 2026-12-04: el árbol tenía solo dos `.orig` untracked preexistentes; se conservaron intactos.
- 2026-12-04: API/web/PostgreSQL/servicios auxiliares aparecen saludables; HTTP web=200 y PostgreSQL acepta conexiones. Las imágenes inicialmente activas no coincidían con las reconstruidas desde HEAD.
- 2026-12-04: `docker compose ps` funciona sin sudo; `sudo -n docker compose ps` no (requiere contraseña).
- 2026-12-04: V3 transferida a `/tmp/RECURSOS_CRONICA_ACTUALIZACION_V3.zip`; SHA-256 `c94e3db10be8a6d894018602e2d64f3cdccd2125d4ec5c18ca0826a66c9c7ef8`; `zipfile.testzip()` pasó; 13 nombres revisados y extraídos en `/tmp/bk-agent-resources-v3`.
- 2026-12-04/05: builds API y web desde la rama limpia completados; pruebas API 1177/1177 y web 2728/2728. La primera suite web sin montar API dio seis falsos fallos/ENOENT; la ejecución correcta montó `apps/api` en solo lectura y pasó completa.
- 2026-12-05: Prisma reportó 79 migraciones y esquema actualizado. IDs recién construidos: API `sha256:9700ef1296058a875ad3e9237212350bc168705c51a7282a12024afe8754cef6`, web `sha256:1365a4c0ca9aa0d10ded4b90bd31196cccbbaf0e675821bea42b65656ad68c0b`.
- 2026-12-05: contenedores en ejecución aún usan imágenes anteriores; no reiniciados durante baseline. Se recrearán tras verificar el código de la rama.
