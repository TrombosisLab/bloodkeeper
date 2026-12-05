# Cola — GOAL BloodKeeper Flujo Narrativo V4

Fecha de cierre de esta revisión: 2026-12-05 (Europe/Madrid). Servidor: `.84` de pruebas. No se trabajó en producción.

Rama `feature/narrative-workflow-director-84`; base verificada `main` = `0773f942505fb77eb85b59c319273854677e2fc1`; HEAD de partida `7a4c44b13d94783412b8d300b6c59fb879d478ac`. Implementación registrada en commit local `650ab1c9b9116a1148b4ffe221e0df777af74384`. La rama `main` no se modificó. No se hizo push ni merge. Los `.orig` y el fichero preexistente `" 2"` se conservaron y quedaron fuera del conjunto de cambios.

## Estado por requisito

| ID | Estado | Evidencia |
|---|---|---|
| BASE-01 | VERIFICADO | SSH como `trombosis`; rama/base y servicios confirmados; 79 migraciones, esquema Prisma actualizado; baseline API 1177/1177 y web 2728/2728. |
| DIR-01 | VERIFICADO | Mesa del Narrador permite cambiar manualmente escena realizada/pendiente; contador 1/4; el estado sintético persistió tras recargar y volver a abrir. Revisiones/conflictos cubiertos por pruebas. |
| DIR-02 | VERIFICADO | Ficha rápida separa “Ver ficha” de “Interpretación”; incluye etiquetas castellanas, vista narrativa allowlisted y no mezcla mecánicas. Vista verificada con PNJ QA; el diálogo mide 351 px en viewport CSS de 390 px sin desbordamiento horizontal. |
| IA-01 | VERIFICADO | Propuesta real aprobada vinculó una sesión QA existente a una historia; reexportación mostró vínculo y revisión nuevos. |
| IA-02 | VERIFICADO | Propuesta real cambió `progressNotes` de `null` a nota sintética del vínculo historia-sesión; reexportación confirmó persistencia y revisión 7. |
| IA-03 | VERIFICADO | Propuesta real movió la historia QA de `planned` a `active`; reexportación confirmó estado y revisión 8. |
| IA-04 | VERIFICADO | Se preservan los cinco hitos, contexto y trasfondo existentes; ficha visual mostró cinco hitos y sección privada de trasfondo. Exportación/esquema mantienen UUID y revisión de historia. No se cambió canon de hitos en esta pasada. |
| AG-01..05 | VERIFICADO CON ALCANCE | Los 13 archivos de agentes se consolidaron en V4; contrato y flujo sucesivo documentados. La integración externa de otro chat/agente no está conectada a `.84`; se validaron sus artefactos y se simuló el protocolo con propuestas reales, sin afirmar ejecución de un agente externo. |
| QA-01 | PARCIAL | Importaciones reales de vínculo, avance y estado; conflicto obsoleto bloqueado sin escritura; Chuela y Flukke confirmados como jugadores QA y ambos vieron el estado protegido, sin notas privadas, intérprete ni importador. La suite cubre las demás operaciones. No se ejecutó en navegador una importación manual independiente de cada una de las 31 operaciones. |
| DEP-01 | VERIFICADO | API y web saludables; web reconstruida/recreada después del último ajuste. HTTP web/API 200. PostgreSQL saludable; sin migraciones pendientes ni cambio de esquema en esta rama. |
| DOC-01 | VERIFICADO | SPEC y esquema canónicos sincronizados con los informes y paquete V4; fuente V3 verificada por SHA-256 e integridad ZIP. |

## Registro de ejecución

- 2026-12-04: base `main` verificada en `0773f94`; rama local nueva creada para este objetivo; se conservaron archivos no versionados previos.
- 2026-12-04/05: suites baseline API 1177/1177 y web 2728/2728; migraciones al día.
- 2026-12-05: exportación privada 1.5.0; importaciones aprobadas de vínculo sesión-historia, nota de avance y estado de historia; reexportación tras cada escritura; propuesta con revisión antigua bloqueada.
- 2026-12-05: Director Desk probada en UI; una escena marcada y persistida tras recarga; ficha narrativa de PNJ QA verificada en escritorio y viewport de 390 px.
- 2026-12-05: cuentas de Chuela y Flukke iniciadas por separado en la crónica QA. Ambas mostraron el mensaje de información protegida en sesiones. La inspección del DOM no encontró marcador privado, panel de interpretación, exportación privada ni importador IA.
- 2026-12-05: suite API completa: 1177/1177; registro `/tmp/bk-v4-api-final-current.log` en `.84`.
- 2026-12-05: suite web completa: 2735/2735; registro `/tmp/bk-v4-web-final-current.log` en `.84`.
- 2026-12-05: web reconstruida con cambios finales, contenedor recreado saludable; imagen `sha256:d09dc826d255fa59cc4d54410e4b3cff33e1611b37ced9018ebf023cbd88f946`; API activa `sha256:98f35fbb99c208c2655285cf6e837c3814e8f07c2c04812602f7200655507be4`.
- 2026-12-05: `git diff --check` limpio; `npm run build` integrado en ambas suites; Prisma 79 migraciones y estado actualizado.
- V3 fuente: SHA-256 `c94e3db10be8a6d894018602e2d64f3cdccd2125d4ec5c18ca0826a66c9c7ef8`; V4 empaquetado con 13 archivos y sin datos privados/credenciales.

## Decisión pendiente de publicación

La implementación está comprometida localmente en `.84` (`650ab1c`); informes, cola y paquete V4 también están comprometidos (`80d8d31`), pero nada se publicó. No fusionar hasta que el propietario revise los entregables y decida. La validación IA end-to-end de navegador fue integral para las tres operaciones nuevas; el resto de operaciones existentes se apoya en la suite completa, no en 31 importaciones manuales separadas.
