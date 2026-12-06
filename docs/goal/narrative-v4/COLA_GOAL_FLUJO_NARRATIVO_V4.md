# Cola — GOAL BloodKeeper Flujo Narrativo V4

Fecha de cierre de esta revisión: 2026-12-06 (Europe/Madrid). Servidor: `.84` de pruebas. No se trabajó en producción.

Rama activa en `.84`: `feature/narrative-workflow-v5-84`, creada desde `origin/main` verificada en `0773f942505fb77eb85b59c319273854677e2fc1`. Código de implementación `1bb3743`; corrección de fixture/limpieza de integración `df2094e`. Los cuatro informes y el paquete actualizado están incluidos en el cierre documental local de esta rama. `main` no se modificó; no se hizo push ni merge. La rama de trabajo y el despliegue corresponden a `.84`, no a producción.

## Estado por requisito

| ID | Estado | Evidencia |
|---|---|---|
| BASE-01 | VERIFICADO | Rama de pruebas `.84` derivada de `main`; API y web saludables; 79 migraciones y esquema Prisma al día. Validación final: API 1183/1183; web 2761/2761; integración previa: 36/36 HTTP y 1/1 PostgreSQL aislado, 0 fallos en 37 casos distintos. |
| DIR-01 | VERIFICADO | Se conserva la entrada existente a «Dirigir sesión», con su lista/selector de escenas y resumen compacto; «Dirigir escena» abre el detalle amplio por pestañas. El estado realizado/pendiente sigue siendo operativo y persistente; foco y selección se recuperan al cerrar. |
| DIR-02 | VERIFICADO | Ficha rápida separa “Ver ficha” de “Interpretación”; incluye etiquetas castellanas, vista narrativa allowlisted y no mezcla mecánicas. Vista verificada con PNJ QA; el diálogo mide 351 px en viewport CSS de 390 px sin desbordamiento horizontal. |
| IA-01 | VERIFICADO | Propuesta real aprobada vinculó una sesión QA existente a una historia; reexportación mostró vínculo y revisión nuevos. |
| IA-02 | VERIFICADO | Propuesta real cambió `progressNotes` de `null` a nota sintética del vínculo historia-sesión; reexportación confirmó persistencia y revisión 7. |
| IA-03 | VERIFICADO | Propuesta real movió la historia QA de `planned` a `active`; reexportación confirmó estado y revisión 8. |
| IA-04 | VERIFICADO EN QA SINTÉTICA | Ciclo real de importación/aprobación/reexportación: cinco hitos con notas, 2 `achieved` y 3 `planned` (40 %), trasfondo oculto preservado, dos sesiones vinculadas con notas propias y diferentes para la misma sesión en otra historia. La segunda nota se añadió a una sesión todavía en preparación y declara expresamente que no hubo avance jugado. Comparación de exportaciones 1.5.0 confirma que los hitos, contexto previo y nota archivada no se perdieron. No representa canon ni hechos de partida. |
| AG-01..05 | VERIFICADO CON ALCANCE | Los 13 archivos fuente conservan los módulos V3 e integran los apartados 15–19: retrospectiva, fases A/B, cola recuperable, importación sucesiva, límites de UUID/revisión y cierres exactos de espera/finalización. Se retiró la contradicción antigua sobre `update_story_status`. El protocolo se simuló rigurosamente; no se afirma ejecución de ChatGPT externo. |
| QA-01 | VERIFICADO | La revisión IA anterior ejercitó propuestas reales para recursos/capacidades PNJ, historias/participantes, relaciones, movimientos, tarjetas, sesiones, escenas y vínculos. Esta pasada añadió vínculo historia-sesión, avances independientes, estado, hitos y conflicto obsoleto. Chuela y Flukke no vieron datos privados. No se probaron manualmente todas las permutaciones de payload de las 32 operaciones. |
| DEP-01 | VERIFICADO | API y web saludables; reconstruidas y recreadas después del último ajuste. HTTP web/API 200. PostgreSQL saludable; sin migraciones pendientes ni cambio de esquema en esta rama. |
| DOC-01 | VERIFICADO CON CIERRE FINAL | SPEC-076, esquema y fuentes operativas del ZIP alineados con propuestas 1.0.0/1.1.0/1.2.0; ZIP final conserva exactamente las 13 fuentes, sin QA/credenciales. Integridad/hash verificados después de regenerarlo. |

## Registro de ejecución

- 2026-12-04: base `main` verificada en `0773f94`; rama local nueva creada para este objetivo; se conservaron archivos no versionados previos.
- 2026-12-04/05: suites baseline API 1177/1177 y web 2728/2728; migraciones al día.
- 2026-12-05: exportación privada 1.5.0; importaciones aprobadas de vínculo sesión-historia, nota de avance y estado de historia; reexportación tras cada escritura; propuesta con revisión antigua bloqueada.
- 2026-12-05: Director Desk probada en UI; una escena marcada y persistida tras recarga; ficha narrativa de PNJ QA verificada en escritorio y viewport de 390 px.
- 2026-12-05: cuentas de Chuela y Flukke iniciadas por separado en la crónica QA. Ambas mostraron el mensaje de información protegida en sesiones. La inspección del DOM no encontró marcador privado, panel de interpretación, exportación privada ni importador IA.
- Evidencia complementaria: `CIERRE_INTEGRACION_IA.md` documenta importaciones aprobadas reales de recursos/capacidades, historias y participantes, relaciones, movimientos, tarjetas de conocimiento, sesiones, escenas y enlaces; su exportación privada y pruebas de privacidad. V4 añade las tres operaciones de continuidad y la mesa de dirección.
- 2026-12-05: suites completas en la imagen desplegada: API 1183/1183 (`/tmp/bk-goal-v4-api-suite-20261205.log`), web 2747/2747 con las fuentes API montadas (`/tmp/bk-goal-v4-web-suite-mounted-api-20261205.log`); ambas incluyen build/typecheck.
- 2026-12-05: suite de integración API: 36/36 aprobadas (`/tmp/bk-goal-v4-api-integration-final-20261205.log`); ensayo aislado Director Desk: 1/1 aprobada contra PostgreSQL efímero (`/tmp/bk-goal-v4-director-isolated-20261205.log`). Total: 37 casos distintos verificados, 0 fallos. El contenedor temporal se retiró al terminar.
- 2026-12-05: API y web saludables y HTTP 200; imágenes activas API `sha256:82537f363e663edde05f1ce7b5ad1d2e7ace3fbd8820faadbdf8b02c2f64dcdf`, web `sha256:cd032e08de7928534a6dc81d4efd2bf4d8e07725e336fc1b17202566a2a8d325`.
- 2026-12-05: `git diff --check` limpio; `npm run build` integrado en ambas suites; Prisma 79 migraciones y estado actualizado.
- V3 fuente: SHA-256 `c94e3db10be8a6d894018602e2d64f3cdccd2125d4ec5c18ca0826a66c9c7ef8`; ZIP V4 definitivo: 13 fuentes, íntegro y sin datos de QA/credenciales; SHA-256 `05290A11CA1A4419B98EBC18D4E35566AC269FC31EF93B69456612AD3065F128`.
- 2026-12-05: escena QA marcada realizada y luego pendiente; ambos estados persistieron tras recargar, sin alterar el estado de otra escena.
- 2026-12-05: tiradas de humo Chuela (reserva 2, 1 éxito) y Flukke (reserva 3, 3 éxitos) registradas en historial QA; sin gasto ni cambios de ficha.
- 2026-12-05: recorrido responsive en escritorio 1440 px, tablet 1024×768 y móvil 390×844. Pestañas de Administración sin solapamiento: 6 en una fila en escritorio, 3×2 en tablet y una columna en móvil; sin desbordamiento horizontal.
- 2026-12-05: importación manual aprobada de la nota de avance de la segunda sesión vinculada; historial privado mostró 1/1 aplicada y 0 fallos. Exportación privada posterior `2026-12-05T12:02:52.092Z`, historia QA revisión 22→23. La comparación verificó cinco hitos sin cambios respecto al baseline (2 alcanzados/3 planificados, 40 %), trasfondo/contexto conservados, nota archivada intacta y nota nueva específica para sesión en preparación. No hay propuestas cargadas pendientes en el panel IA.

## Estado de publicación y cierre

La implementación está en `feature/narrative-workflow-v5-84`, rama local de `.84` nacida de `main`. No se hizo push ni merge. El flujo real cubrió vínculo de sesión, nota por historia-sesión, estados, hitos y conflicto obsoleto; la suite HTTP completa cubre también archivo y conservación de datos. No se probaron todas las permutaciones de payload de las 32 operaciones ni se ejecutó un agente externo en otro chat. La integración con el agente externo se simuló y se documenta como tal.

La revisión visual responsive quedó cerrada: el solapamiento observado inicialmente en tablet está corregido y verificado, no queda como pendiente.

## Addendum de mesa de dirección — 2026-12-06

- Confirmado en `.84` que al entrar en «Dirigir sesión» se muestra la lista/selector habitual de escenas. No se sustituye ese flujo: el detalle de la escena seleccionada permanece compacto y el botón «Dirigir escena» abre una ventana amplia con ocho pestañas: Dirección, Lectura en mesa, Localizaciones, Pistas, PNJ, Tiradas, Consecuencias y Recursos.
- La lectura destinada a jugadores aparece separada y rotulada como «LECTURA EN MESA · PARA LEER A LOS JUGADORES». La ficha rápida del recurso se abre encima del flujo de escena y vuelve a la escena sin perder la selección. Escape cierra la ventana y devuelve el foco al botón de apertura.
- Prueba visual con crónica, sesión y escena QA nuevas, y dos recursos sintéticos del Narrador (PNJ y localización) enlazados a la escena. Se verificó su presencia en las pestañas correspondientes y la apertura de su ficha privada en la sesión del Narrador. No se cambió una crónica real ni se tocaron API, esquema o migraciones; los fixtures QA permanecen en `.84` para revisión.
- En aquella revisión de interfaz, build y suite web: 2753/2753, 0 fallos; API: 1183/1183, 0 fallos. El addendum de cierre posterior registra la actualización del contrato y el ZIP sincronizado.

## Addendum de cierre de integración IA — 2026-12-06

- La comparación de `.84` encontró que el código y SPEC-076 ya admitían `bloodkeeper.ai-proposals` 1.2.0, pero varias instrucciones fuente del ZIP seguían en 1.1.0. Se corrigieron las fuentes que describían el formato y se sincronizaron con la SPEC-076 y el esquema canónicos. Esto sustituye la conclusión documental del addendum anterior de que el ZIP no requería cambios.
- Importación aprobada en UI del Narrador y reexportación: fase A de operaciones de guía (páginas, tarjetas, actualización/movimiento, conexión/actualización, aparición/continuación, recursos e historia) y fase B con `remove_connection` más tarjeta `resolved`. Resultado: conexión obsoleta retirada de forma aislada; tarjetas preservadas; rama superada conservada con nota privada. Un caso inválido que intentaba crear aparición en la página principal se rechazó antes de mutar; el payload corregido se aplicó.
- Validación de escena importada: sesión en preparación y escena sintética de ocho apartados inspeccionados visualmente; ficha de dirección, lectura para jugadores, pistas/recursos con artefacto sintético, consecuencias y campos operativos presentes. No se marcó realizada ni se registró juego.
- Revisión privada posterior: exportación 1.6.0 muestra el estado final del guion y de sus conexiones, notas por historia-sesión y referencias a escenas. La matriz de privacidad previa de Chuela y Flukke sigue siendo válida; no se incluyó su información privada en el ZIP.
- Build y suites completas actuales: web 2761/2761 y API 1183/1183, sin fallos. No se ejecutaron manualmente todas las permutaciones de las 32 operaciones ni un agente en otro chat. El paquete se rezipó con 13 fuentes, sin datos QA/credenciales; SHA-256 final: `05290A11CA1A4419B98EBC18D4E35566AC269FC31EF93B69456612AD3065F128`.
- La rama sigue siendo `feature/narrative-workflow-v5-84` en `.84`; no se hizo push/merge ni se tocó producción.
