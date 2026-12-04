# Cierre de integración con agentes externos de IA

Fecha de verificación: 2026-12-04. Entorno: `192.168.1.84`, rama `feature/character-advantages-catalog-84`, HEAD observado `1997094` al iniciar la revisión. Documento de QA; no implica commit ni publicación.

## Resultado

Los criterios funcionales enumerados abajo se ejercitaron con propuestas aprobadas manualmente en una crónica sintética de QA. La aplicación conserva la aprobación del narrador y el control de revisiones. El resultado respalda el cierre funcional del conjunto de operaciones probado, pero no afirma que todas las combinaciones de payload o todos los permisos de API se hayan auditado.

## Operaciones verificadas

- Exportación privada y reexportación de IDs/revisiones tras cambios.
- Creación/actualización de recursos narrativos y capacidades mecánicas de PNJ.
- Participante de historia existente: vinculación y actualización de perspectiva.
- Conflicto de revisión: propuesta obsoleta bloqueada por el importador, sin aplicarse.
- Creación de relación entre entidades existentes; queda en mapa/exportación privados.
- Creación y actualización de movimiento del mundo con historial de transición.
- Creación y actualización de historia.
- Creación/actualización de sesión, escena detallada y vínculo de recurso a escena.
- Tarjeta de conocimiento: persistencia y presencia en exportación privada. Se observó un primer fallo de aplicación y un reintento satisfactorio; no se conoce ni se infiere la causa del fallo inicial.
- Recursos/PNJ: las pruebas automatizadas cubren `updatedAt`, valores necesarios para update y NPC referenciado desde historia en `narratorNpcs`.

## Privacidad y aprobación

Con las cuentas de jugador Chuela y Flukke, la interfaz probada no mostró la exportación privada del narrador ni la revisión de propuestas. Las sesiones mostraron la indicación de información protegida; las exportaciones compartidas inspeccionadas no contenían dossiers, notas o contexto privado. Las propuestas de prueba se aprobaron únicamente como narrador.

La evidencia de privacidad es de UI, exportación compartida, inspección de controladores y una prueba directa autenticada: como Chuela, jugador activo de otra crónica, `GET` a la auditoría IA devolvió `CHRONICLE_NARRATOR_REQUIRED`; sin autenticación respondió HTTP 401. `/notebook/context` del jugador devolvió solo el contexto visible; no aparecieron notas de narrador, información oculta, mapa privado ni dossier completo. No se realizó matriz exhaustiva de todos los endpoints ni pruebas de penetración; no declarar esas capas completamente auditadas.

## María de los Santos y `narratorNpcs`

No se localizó un registro real con ese nombre en la base de datos de `.84`, por lo que la observación original no se pudo reproducir sobre el mismo dato. La prueba automatizada de exportación sí construye el caso de un PNJ referenciado por una historia y verifica su presencia en `narratorNpcs`, incluido `updatedAt`. Con esa limitación, la cobertura de código confirma la ruta, pero la fila original requiere volver a localizarse si se quiere validar ese caso de datos concreto.

## Compatibilidad y límites

- Se conserva la aprobación manual y el control de conflictos.
- Se mantiene la compatibilidad con propuestas previas según las pruebas del repositorio.
- No se añadió resolución de referencias temporales entre nuevas entidades del mismo lote; hacer importaciones sucesivas sigue siendo el procedimiento.
- No se implementó conexión directa a proveedores de IA ni se amplió la interfaz.
- El registro de importación mostró un intento `APPLY_FAILED` en la creación de una tarjeta seguido de un reintento exitoso. Revisar el detalle técnico del intento si hace falta determinar la causa; no afecta al resultado persistido.

## Evidencia técnica disponible

- API: compilación y suite completas, 1175/1175; log `/tmp/bk-audit-api-current-20261204.log`.
- Web: compilación y suite completas, 2727/2727 tras el arreglo independiente de máximos de Salud/Voluntad en Dashboard; log de esa ejecución `/tmp/bk-dashboard-maxima-web-20261204.log`. La ejecución IA anterior fue 2726/2726; ambos resultados pasaron.
- Pruebas de la rama cubren world-move audit/revision, UUID fallback, recursos, exportación, participantes, escenas y contratos de propuestas. También se probó visualmente el flujo del narrador desde crónica hasta sesión, escena detallada y enlace de recurso.
- Otros logs en el servidor (no versionados): `/tmp/bk-ai-world-move-audit-revision-84-final.log` y `/tmp/bk-guide-resource-updated-at-20261203-223331.log`.

## Conclusión

Las carencias funcionales de contrato identificadas en el alcance IA se ejercitaron y quedaron cubiertas por el código y las pruebas presentes en el árbol inspeccionado. El caso real de María no pudo reproducirse por falta de ese registro en la base consultada. El flujo UI QA desde crónica hasta primera sesión preparada también quedó verificado, pero no incluyó jugadores ni una partida real. No se debe promover el código basándose solo en este documento: conservar la revisión de los cambios locales preexistentes y completar las comprobaciones amplias pendientes que aparecen en `AUDITORIA_BLOODKEEPER.md`.

## Evidencia adicional — 2026-12-04

- La vista previa privada generada como Narrador para `QA E2E · 2026-12-01 · Narrativa IA` incluyó 5/5 historias y 3/3 sesiones, identificadores y revisiones, `updatedAt` en recursos/PNJ, perspectivas de participantes, escenas con recursos enlazados, movimientos del mundo y capacidades mecánicas de PNJ. La tarjeta QA cuyo JSON se indicó para la prueba aparece en el export actual.
- El historial de importación registra para ese `clientId` un intento `APPLY_FAILED` a las 23:18:34 UTC y un reintento posterior `APPLIED` a las 23:30 UTC. No se conoce la causa del intento inicial. No se volvió a importar la propuesta durante esta revisión para evitar una creación duplicada.
- Como Flukke, jugador, la crónica QA no mostró historias compartidas ni controles de exportación privada/revisión IA. El archivo compartido mostró únicamente fichas consultables; la ficha abierta no expuso el dossier privado del Narrador. El mapa compartido y el privado se contrastaron; la vista privada se restauró al terminar.
- Los archivos de exportación advierten que contienen secretos, no se mandan a ningún proveedor de IA y deben mantenerse fuera del alcance de jugadores. Esta comprobación fue visual y no sustituye la matriz completa de endpoints autenticados.
- Tras actualizar dependencias compatibles, API y web compilaron; suites completas: API 1175/1175 y web 2727/2727. API de producción y auditoría de web quedaron sin vulnerabilidades reportadas; permanecen 3 moderadas en dependencias de desarrollo de `@nestjs/cli`, cuya corrección disponible requiere una actualización mayor a Nest CLI 12. No se forzó esa actualización.
- API/web quedaron saludables en `.84`; health API/DB `ok`; 79 migraciones al día, sin migración aplicada. Rama/HEAD se conservaron y no hubo commit, push ni merge.

El caso original de María de los Santos no aparece en los datos revisados de `.84`; por tanto, sigue siendo una limitación de datos y no una incidencia de código reproducida. Tampoco se validaron todas las combinaciones de payload, todos los endpoints de permisos ni referencias temporales entre entidades nuevas en el mismo lote.

## Verificación complementaria — 2026-12-04

- El JSON de creación de tarjeta indicado por el propietario pasa el parser 1.0 y la auditoría registra su única aplicación exitosa. Se verificó correspondencia de campos, enlace al recurso, estado oculto y revisión de historia 2→3; no se reimportó.
- Chuela y Flukke reciben 403 al solicitar directamente esa historia privada. En una fixture sintética de sesión, el Narrador conserva los campos privados y los jugadores solo reciben la escena pública actual; no se filtran contexto de escena ni elementos de preparación.
- El libro de auditoría contiene 28 resultados (27 aplicados y un intento fallido histórico). El registro no contiene causa del fallo inicial. No hay referencias temporales entre propuestas nuevas en un mismo lote, conforme al límite establecido.
- Suites completas pasan: API 1175/1175, web 2727/2727. La restauración aislada de PostgreSQL y el estado de despliegue se documentan en `AUDITORIA_BLOODKEEPER.md`.

Este complemento añade evidencia del árbol y despliegue actuales, pero no declara completa la auditoría global; ver pendientes en `COLA_AUDITORIA_BLOODKEEPER.md`.

- En la crónica QA, 8/8 PNJ devuelven `updatedAt` y 6/8 incluyen dossier mecánico. Una actualización efectiva `update_npc` se aplicó y auditó con control de revisión; el campo alterado se restauró y se verificó contra el original.
- Una escritura con revisión obsoleta sobre un recurso recibió 409 y el servidor mantuvo intactos el resumen y `updatedAt` actuales.
- La auditoría API del libro QA agrupó 28 propuestas en 20 lotes: 27 `APPLIED`, 1 `APPLY_FAILED`. Constan éxitos en create/update de recursos, PNJ, historias, perspectivas, relaciones, tarjetas, movimientos, sesiones y escenas. Las dos escenas creadas contienen las nueve claves de contexto admitidas (`activationCondition`, `sensoryReferences`, `interactiveElements`, `clueAvailability`, `suggestedRolls`, `successConsequences`, `failureConsequences`, `complications`, `alternativesAndTransitions`); la ruta de recursos de escena devolvió un PNJ vinculado. El fallo de la segunda tarjeta sigue sin causa atribuible.

## Cierre verificado — 2026-12-04

- La exportación privada 1.4.0 incluye el catálogo global del Narrador para las cinco clases de recurso, vinculadas o no a la crónica. La muestra inspeccionada contenía 112 entradas (104 activas y 8 archivadas) sin dossier, notas, privacidad ni imágenes. Los recursos no vinculados se mantienen como solo consulta para el agente; su modificación requiere edición manual.
- En el importador, `update_resource` exige que el UUID corresponda a un recurso activo y editable de la crónica actual. Se conserva la aprobación explícita, el `updatedAt` esperado y el bloqueo por conflicto; no se habilita edición IA de recursos ajenos a la crónica.
- Como comprobación visual complementaria, el Narrador guardó y volvió a abrir una escena QA con propósito, fase, intensidad y los nueve campos de dirección existentes. Se verificaron los valores persistidos; no se cerró la sesión.
- Build y suites completas actuales: API 1177/1177 y web 2728/2728, logs `/tmp/bk-full-api-current.log` y `/tmp/bk-full-web-current.log`. No se detectó una carencia adicional de código en este alcance.
- Siguen explícitos los límites: no hay referencias temporales entre propuestas nuevas del mismo lote; María de los Santos no se encontró en los datos revisados; el fallo histórico genérico de una tarjeta no permite atribuir causa. La auditoría general ajena al cierre IA conserva sus pendientes en `AUDITORIA_BLOODKEEPER.md` y `COLA_AUDITORIA_BLOODKEEPER.md`.
