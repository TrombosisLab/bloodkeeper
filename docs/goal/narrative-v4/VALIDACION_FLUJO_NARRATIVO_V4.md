# Validación — GOAL Flujo Narrativo V4

Servidor de pruebas: `.84` (`192.168.1.84`). Crónica sintética: `QA E2E · 2026-12-01 · Narrativa IA`. No se usaron datos de campaña real para modificar estado.

## Builds y pruebas automatizadas

| Componente | Resultado | Evidencia |
|---|---:|---|
| API — build + suite completa | 1183/1183, 0 fallos | `/tmp/bk-goal-v4-api-suite-20261205.log` |
| Web — build + suite completa | 2747/2747, 0 fallos | `/tmp/bk-goal-v4-web-suite-mounted-api-20261205.log` |
| Integración HTTP API | 36/36 aprobadas; el ensayo aislado se ejecutó por separado | `/tmp/bk-goal-v4-api-integration-final-20261205.log` |
| Director Desk PostgreSQL aislado | 1/1 aprobada en contenedor efímero; eliminado tras la prueba | `/tmp/bk-goal-v4-director-isolated-20261205.log` |
| Prisma | 79 migraciones, esquema al día | `npx prisma migrate status` |
| Formato de cambios | limpio | `git diff --check` |

Los builds incluyen typecheck; Vite puede mostrar su advertencia existente de chunk grande. La suite web necesita montar `apps/api` porque algunos contratos leen fuentes API; la ejecución final montó ese árbol y pasó completa. La suite HTTP creó una crónica aislada por IDs aleatorios. Se corrigió su fixture: la escena negativa debe pertenecer a una sesión realmente no vinculada; el cleanup borra primero escenas y luego sesiones. El ensayo PostgreSQL aislado se ejecutó aparte en un contenedor sin puertos ni volumen persistente, con las 79 migraciones; pasó 1/1 y el contenedor se retiró. No se alteró la base principal.

## Validación de aceptación

| Área | Método y evidencia | Resultado |
|---|---|---|
| DIR-01 estado y contador | UI Narrador: 1/4; escena sintética marcada y estado confirmado tras recarga. Pruebas de revisión/conflicto. | VERIFICADO |
| DIR-02 ficha narrativa | UI Narrador: ficha de PNJ QA alterna entre ficha e interpretación; 19 datos narrativos, etiquetas en español, sin mecánicas mezcladas. Pruebas automatizadas de allowlist/tipos. | VERIFICADO |
| DIR-02 móvil | Viewport CSS 390×844; `director-reading-sheet` 351 px, document width 375/viewport 390 (sin desbordamiento horizontal). | VERIFICADO |
| IA-01 vínculo | JSON propuesto e importado manualmente; sesión QA aparece vinculada a historia tras reexportar. | VERIFICADO |
| IA-02 progreso | JSON actualizado con valor anterior `null`; export posterior muestra nota sintética y revisión nueva. | VERIFICADO |
| IA-03 estado | JSON `planned`→`active`; export posterior confirma `active`, revisión 8. | VERIFICADO |
| Conflicto | Propuesta con revisión obsoleta bloqueada en previsualización, 0 operaciones aplicables; no se repitió la escritura. | VERIFICADO |
| Estado de historia | Importación UI: `planned → active`, completar con resolución y confirmación; `active → planned` y completar sin resolución rechazados. Propuesta obsoleta tras completar no fue aplicable. Prueba HTTP recorre activación, finalización, archivo y verifica que se conservan hitos, resolución y vínculos; escritura concurrente obsoleta devuelve 409 sin mutación. | VERIFICADO |
| Privacidad Chuela | Inicio real como cuenta jugadora QA; sesiones indican que preparación/notas/asistencia están protegidas. Inspección de DOM: sin marcador privado, ficha de interpretación, exportación privada o importador. | VERIFICADO |
| Privacidad Flukke | Misma comprobación en sesión independiente y crónica QA. | VERIFICADO |
| Cinco hitos, trasfondo y progreso | Importación aprobada y reexportación privada de historia QA, revisión 22→23. Los cinco hitos tienen notas; dos están `achieved` y tres `planned` (40 %). El trasfondo se conserva; el diff confirma que no se perdieron el contexto narrativo ni los detalles/estados de hitos previos. Los estados solo son fixtures sintéticos y no hechos de partida. | VERIFICADO |
| Notas por historia-sesión | La nota de la sesión archivada se conservó; se añadió una nota independiente a una sesión que permanece en preparación y explícitamente no registra juego. Una misma sesión archivada tiene notas distintas en dos historias. Importación UI: 1/1 aplicada, 0 fallos; exportación posterior `2026-12-05T12:02:52.092Z`. | VERIFICADO |
| Escenas/recursos | Mesa QA muestra 4 escenas, recursos de localización y PNJ enlazados, selección y control de estado. | VERIFICADO |
| Categorías IA anteriores | El informe `CIERRE_INTEGRACION_IA.md` registra importaciones aprobadas reales de recursos y capacidades PNJ, historias y participantes/perspectivas, relaciones, movimientos, tarjetas de conocimiento, sesiones, escenas y vínculos de recursos, con reexportación y revisión. | VERIFICADO POR CATEGORÍA; no se probaron todas las permutaciones de payload |
| Alcance total del contrato | Suites completas actuales y previas cubren parser/API/web; las categorías funcionales se ensayaron mediante propuestas reales entre ambas revisiones. El catálogo actual tiene 32 operaciones; no se ejecutaron 32 casos manuales independientes. | VERIFICADO EN ALCANCE; variantes exhaustivas no probadas |
| Agente externo y protocolo V4 | Los 13 archivos del ZIP conservan los módulos V3; los requisitos de §§15–19 están integrados. Los tres mensajes exactos obligatorios aparecen en las instrucciones de sesión, propuestas e integración; se eliminó la prohibición contradictoria de `update_story_status`. Se verificó el protocolo mediante simulación con artefactos y estados reales; no se afirma ejecución en otra conversación/agente. | SIMULADO, NO EJECUCIÓN EXTERNA |

## Despliegue

La API y web se reconstruyeron y desplegaron; contenedores saludables, HTTP 200. Imágenes activas API `sha256:82537f363e663edde05f1ce7b5ad1d2e7ace3fbd8820faadbdf8b02c2f64dcdf`, web `sha256:cd032e08de7928534a6dc81d4efd2bf4d8e07725e336fc1b17202566a2a8d325`. No se aplicaron migraciones nuevas.

## Limitaciones

- La ejecución del agente conversacional de terceros se simuló; no había una sesión externa de agente disponible para ejecutar todo el protocolo de fases A/B.
- La importación real en navegador cubrió las tres operaciones nuevas y un conflicto obsoleto. Las categorías anteriores de aceptación se probaron con importaciones reales en la revisión documentada en `CIERRE_INTEGRACION_IA.md`; no se ensayaron todas las combinaciones posibles de payload ni 31 casos manuales independientes.
- En la revisión del 2026-12-05 se hicieron dos tiradas de humo con Chuela y Flukke y se comprobó su registro en el historial QA; no se probó la concesión de experiencia.
- El solapamiento inicial de las pestañas de Administración en tablet quedó corregido. Revisión final en escritorio (1440 px), tablet (1024×768) y móvil (390×844): layouts sin solapamientos, sin etiquetas cortadas y sin desbordamiento horizontal del documento.
- La inspección se hizo en navegador integrado con viewports emulados, no en dispositivos físicos ni en todos los navegadores.

## Pruebas adicionales — 2026-12-05

| Área | Método y evidencia | Resultado |
|---|---|---|
| Escena realizada/pendiente | En crónica QA se marcó una escena, se recargó y se confirmó realizada; después se desmarcó, se recargó y se confirmó pendiente. Otra escena previamente realizada conservó el estado. | VERIFICADO |
| Tirada Chuela | Tirada de prueba, reserva 2 (Fuerza 2; 2 dados normales, 0 Hambre); 1 éxito. Se confirmó una nueva entrada en el historial de la crónica QA. Sin gasto ni cambio de ficha. | VERIFICADO |
| Tirada Flukke | Tirada de prueba, reserva 3 (2 dados normales, 1 de Hambre); 3 éxitos. Se confirmó una nueva entrada en el historial de la crónica QA. Sin gasto ni cambio de ficha. | VERIFICADO |
| Responsive — escritorio | Administración: seis pestañas en una fila, sin solapes. | VERIFICADO |
| Responsive — tablet | 1024×768: seis pestañas en disposición 3×2, sin solapes; ancho de documento 1009 px (viewport 1024 px). | VERIFICADO; hallazgo anterior resuelto |
| Responsive — móvil | 390×844: pestañas en una columna; ancho de documento 375 px (viewport 390 px), sin corte ni overflow. | VERIFICADO |

## Cierre final — 2026-12-05

La suite HTTP añadió datos sintéticos desechables de narrador/crónica/historia/sesión, validó transiciones permitidas y prohibidas, revisión concurrente, conservación de hitos/resolución/vínculos y limpieza de los registros creados por la prueba. En el navegador se aprobaron propuestas de vinculación, progreso y estado con reexportación tras cada cambio; se rechazaron payloads incompletos y se bloqueó una revisión obsoleta. La crónica de navegador usada para QA es sintética; no se modificó una campaña real.

### Último ciclo de importación/reexportación

Se aprobó en el navegador la actualización de la nota de avance de la sesión de preparación vinculada a `QA E2E · La voz en el cristal`. El historial de importación mostró 1/1 aplicada y 0 fallos; el panel quedó sin propuestas cargadas pendientes. La exportación privada posterior (`2026-12-05T12:02:52.092Z`) verifica la revisión 23, cinco hitos con notas, 2/5 alcanzados y 3/5 planificados (40 %), trasfondo/contexto preservados y notas distintas por historia-sesión. Los archivos JSON QA permanecen fuera del repositorio/ZIP.

El paquete V4 contiene exactamente 13 fuentes de agente; se verificaron integridad ZIP, ausencia de datos QA/credenciales y presencia exacta de los mensajes obligatorios de espera y finalización en las tres instrucciones operativas. La integración de agente externo se simuló; no se ejecutó ChatGPT externo.

## Prueba visual de la mesa — 2026-12-06

Entorno: `.84`, cuenta Narrador, ventana de navegador integrada. Se creó una crónica de QA nueva para aislar la prueba, una sesión, una escena y dos recursos sintéticos del Narrador. No se alteró una partida real ni se aplicaron migraciones.

| Comprobación | Resultado |
|---|---|
| Entrada «Dirigir sesión» conserva la lista/selector y el resumen compacto de escena | VERIFICADO |
| «Dirigir escena» presenta las ocho pestañas y el título/estado de la escena seleccionada | VERIFICADO |
| Lectura en mesa distingue claramente el texto destinado a jugadores | VERIFICADO |
| Localizaciones y PNJ muestran los recursos sintéticos enlazados | VERIFICADO |
| Recursos abre la ficha del PNJ, muestra datos privados en modo Narrador y ofrece retorno a la escena | VERIFICADO |
| Escape cierra el detalle, vuelve a la escena seleccionada y restaura el foco al botón de apertura | VERIFICADO |
| API, base de datos o contrato IA modificados en este ajuste | NO; cambio web solamente |
| Build y suite web sobre el árbol desplegado | 2753/2753; 0 fallos |
| Build y suite API tras reconstruir imagen de prueba desde la rama | 1183/1183; 0 fallos |
| Salud de web y respuesta HTTP | Healthy; HTTP 200 |

El primer intento de suite API se ejecutó sobre una imagen anterior y reportó una aserción estática de test desfasada. Se comparó el test dentro de la imagen con el archivo versionado, se reconstruyó la imagen desde la rama y se repitió la suite completa: 1183/1183. No se modificó ni reinició el servicio API en ejecución.

La captura visual de escritorio mostró el diálogo centrado, controles legibles y pestañas en una fila. Esta comprobación no incluye una nueva inspección visual de dispositivo móvil para el diálogo; permanecen vigentes las pruebas responsive y la revisión de viewports registradas en el cierre del 2026-12-05. Los registros QA sintéticos quedan en `.84` para revisión y no forman parte del ZIP de agente.

## Cierre de importación de guion V4/V5 — 2026-12-06

| Comprobación | Método y evidencia | Resultado |
|---|---|---|
| Coherencia código–SPEC–esquema–fuentes del agente | Revisados el contrato ejecutable en `.84`, SPEC-076, `BLOODKEEPER_AI_SCHEMA.md` y los 13 archivos fuente. El ZIP anterior omitía la versión 1.2.0 en algunas instrucciones aunque la SPEC/código ya la admitían; sincronizadas y reempaquetadas las fuentes. | CORREGIDO Y VERIFICADO |
| Acciones de `update_story_guide` en flujo real | Dos importaciones sintéticas aprobadas por Narrador y reexportadas. Fase A: páginas, tarjetas, actualización, posición, conexiones, apariencia/continuación y vínculos a recurso/historia. Fase B: retirada de conexión y clasificación de rama superada. | APLICADO; las dos fases figuran correctas |
| Retirada segura de conexión | Propuesta identificó conexión existente por UUID y `expected:{from,to,label,color}` exactos. El resultado mantuvo ambas tarjetas y su contenido, retirando solo el enlace solicitado; las conexiones ajenas se conservaron. | VERIFICADO |
| Clasificación de rama superada | Tarjeta permaneció en guía, estado `resolved`, con nota privada de sustitución. La importación no descubre pistas ni elimina la rama. | VERIFICADO |
| Conflicto/entrada inválida | Revisión y proyección anterior se comprobaron; una aparición en página principal fue rechazada sin mutación. El payload ajustado, usando una página distinta existente, se aprobó. | VERIFICADO |
| Vista previa de `link_resource` | Importador actualizado para cargar los cinco catálogos de recursos privados activos; se preservan la aprobación manual y revisión del servidor. Pruebas de contrato incluidas en la suite web completa. | CORREGIDO Y VERIFICADO |
| Mesa de dirección de sesión/escena | En navegador integrado `.84` como Narrador: sesión nueva en preparación → selector compacto «Dirigir sesión» → panel de escena. Se inspeccionaron las ocho pestañas; artefacto sintético visible en Pistas/Recursos, contenido de lectura rotulado, consecuencias y campos de dirección legibles. | VERIFICADO VISUALMENTE EN ESCRITORIO |
| Estado de juego | Escena permaneció pendiente; no se pulsó «Marcar como realizada» ni se generó una tirada/hecho. Fixtures QA sintéticos; no canon. | SIN MUTACIÓN DE JUEGO |
| Suites completas con build/typecheck | Web: 2761/2761. API: 1183/1183. | 0 FALLOS |
| Reexportación y privacidad | Preview privado 1.6.0 tras fase B: guía y conexiones finales, referencias a escenas y notas de historia-sesión. Las vistas de Chuela/Flukke siguen sin exponer proyección privada según comprobación previa. | VERIFICADO EN QA |

La comprobación responsive de este addendum fue solo de escritorio; para tablet/móvil siguen vigentes las verificaciones de viewport anteriores (390×844 y 1024×768). No se repitió esa captura en esta última revisión. No se probaron todas las permutaciones manuales de las 32 operaciones ni una conversación con un agente externo real. Rama `.84`: `feature/narrative-workflow-v5-84`, HEAD antes del cierre `32b4c11`; no se hizo push ni merge y no se tocó producción.

El ZIP final contiene exactamente las 13 fuentes del agente, sin archivos de QA ni credenciales. SHA-256: `05290A11CA1A4419B98EBC18D4E35566AC269FC31EF93B69456612AD3065F128`. La especificación de operaciones y el esquema incluidos son los canónicos de la misma revisión de `.84`.
