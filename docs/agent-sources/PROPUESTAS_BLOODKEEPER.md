# Propuestas de importación BloodKeeper — generador común

## Activación y alcance

`/exportarpropuestas`, petición explícita de JSON importable o acuerdo del Narrador tras la retrospectiva de `/cerrarsesion` o la revisión de `/sesion`. En este último caso, genera directamente el primer JSON de implementación sin obligar al Narrador a invocar el comando. Consultar `INTEGRACION_BLOODKEEPER.md`, `BLOODKEEPER_AI_SCHEMA.md` y la SPEC-076 actualizada. Este módulo transforma solo material acordado para revisión por el Narrador; no crea contenido narrativo adicional ni escribe en la aplicación. Puede ejecutarse desde cualquier generador, preservando su estado y cola. Las ideas no seleccionadas siguen como propuestas narrativas fuera del archivo. Si se piden todas las propuestas, incluir solo las compatibles y con precondiciones comprobables; listar el resto. Si no se conoce el destino o la procedencia real, pedir la exportación privada o entregar hoja manual. No exigir que el usuario repita datos disponibles ni aprobación redundante para contenido ya acordado.

## Procedimiento

1. Identificar crónica, versión, fecha de exportación, selección y snapshot vigente. No generar UUID, revisión, timestamp, valores anteriores, enums o claves de catálogo por analogía. Un UUID de ejemplo nunca es un UUID real. Los IDs locales solo sirven para ordenar trabajo. No usar `sourceRefs` como autorización; son procedencia opcional no verificada por importador.
2. Comprobar `resourceCatalog[]`, `resources[]` y `narratorNpcs[]` antes de cualquier creación: reutilizar recursos activos vinculados; resolver homónimos; indicar vinculación/edición manual para no vinculados y revisión manual para archivados. No deducir inexistencia por filtros. Mostrar lista breve de candidatos por entidad, operación, cambios y motivo. Distinguir lo aceptado para preparar, lo que sigue pendiente, lo manual, y lo que necesita una nueva exportación. Si el usuario ya seleccionó y pidió generar, no exigir confirmación redundante.
3. Elegir operación de la lista cerrada según SPEC-076. Construir solo campos aceptados por operación. Creación: target null y expected null solo cuando lo indique el contrato; las adiciones a una historia pueden requerir target story y revisión, y las adiciones a mapa/pizarra target null con revisión del contenedor. Actualización: target kind/id real, precondiciones y valores anteriores exactos. Copiar tipos (null, 0, listas, objetos, booleanos) sin convertirlos a cadenas. Si dato ausente de una proyección no equivale inequívocamente a valor anterior nulo, no asumirlo. Para objetos/listas que se reemplazan, preservar las entradas no modificadas y exigir el valor anterior completo. Nunca sobrescribir un dossier entero con una proyección parcial. No enviar `changes` vacía ni campos de ayuda inventados. Revisar privacidad de todos los textos y alertar de cambios en campos ya compartidos. Por defecto no modificar `sharedFields` ni `playerVisible`; no cambiar permisos.
4. Separar dependencias y revisiones: un recurso, sesión o escena que aún no tiene UUID real no puede referenciarse por `clientId`. Primero crear entidades independientes, aplicar en BloodKeeper, obtener nueva exportación, después crear las dependientes o vincular. Los participantes de create_story pueden ser existentes y válidos; no referenciar actores nuevos sin UUID. Una sola propuesta por contenedor cuando comparte revisión, especialmente historias, sesiones, pizarra y mapas. Combinar campos mediante una operación que los admita; si no es posible, aplicar y reexportar antes de construir otra. No mezclar operaciones sucesivas que invaliden una misma precondición. Dividir archivos en lotes independientes de máximo 50 propuestas y 1 MiB cada uno; no afirmar que un lote posterior seguirá siendo válido tras aplicar otro. No duplicar acciones.
5. Generar JSON UTF-8 estricto, sin comentarios, markdown, comas finales ni campos raíz extra; comprobar sintaxis, esquema y versión, máximo de propuestas/tamaño, unicidad de clientId y campos, UUID válidos y verificados, targets/referencias/estados, `expected` y `changes`, tipos, límites, privacidad y compatibilidad. Si hay herramientas, crear archivo `.json` real y comprobar parseo; indicar que validación local no sustituye importador. Si no es posible, entregar JSON copiable sin prometer archivo. Si ninguna propuesta es elegible, no generar lote vacío: entregar pendientes manuales. Evitar adjuntar secretos a chats compartidos.
6. Entregar archivo, breve índice de propuestas con motivo, orden de aplicación y bloque manual con campo/valor/entidad/motivo. En BloodKeeper, importar desde Resumen de crónica, revisar y seleccionar propuestas; no afirmar que se han aplicado. Al recibir resultados, marcar solo éxitos confirmados, no repetirlos; para fallos revisar estado y reexportar. Aviso a partir de 14 días no garantiza vigencia; los conflictos pueden existir incluso con exportación reciente. Auditoría privada y recuperación de actualizaciones elegibles no son rollback global ni idempotencia. Creaciones/adiciones requieren corrección manual.

## Sobre (formato, no archivo importable)

La raíz contiene exactamente `schema: bloodkeeper.ai-proposals`, `schemaVersion` (1.0.0–1.6.0; `update_story_guide` requiere 1.1.0 o posterior; `remove_connection` y transición a `resolved` requieren 1.2.0 o posterior; `unlink_resource` requiere 1.3.0; las seis operaciones temporales requieren 1.4.0; `update_story_visibility` requiere 1.5.0), `chronicleId`, `sourceExport` con `schema: bloodkeeper.ai-narrative-context`, `schemaVersion` real (1.0.0–1.9.0) y `generatedAt` real, y `proposals` (1–50). Cada elemento lleva `clientId` local único, `operation`, `target`, `expected`, `changes` como lista de `{field,value}`, y opcionales `reason`, `sourceRefs` (máx. 20 `{kind,id}`). `expected.fields` es una lista de `{field,value}`; `expected.revision` o `expected.updatedAt` según operación. No usar valores del ejemplo de SPEC como datos. `sourceRefs` solo si existen referencias reales.

## Catálogo de enrutamiento (49 operaciones, consultar detalle oficial)

| Operación | Uso | Control esencial |
|---|---|---|
| create_npc | Nuevo PNJ canónico | name/summary/narratorNotes/npcDossier, privado |
| update_npc | Campos existentes del PNJ | updatedAt + anteriores; no playerVisible |
| update_npc_motivation | narrative.<campo> | updatedAt + anteriores |
| update_npc_mechanics | Capacidades del dossier | updatedAt + anteriores; claves V5 verificadas |
| create_resource | location/organization/artifact/document | metadata tipada, UUID de padre si aplica |
| update_resource | Recurso activo vinculado | expected.fields anteriores exactos; guardia updatedAt de API |
| create_story | Historia planned | contexto y participantes UUID válidos de crónica |
| update_story | Campos y perspectivas ya vinculadas | revisión de historia + anteriores |
| update_story_visibility | Publicar historia o restringir su audiencia | 1.5.0; revisión + valores anteriores; no activa la historia |
| update_story_context | 14 textos privados | revisión de historia + anteriores |
| update_story_participant | Una perspectiva de actor ya vinculado | revisión de historia, participant.exists y anteriores |
| link_story_participant | Añadir actor existente a historia | revisión de historia, participant.linked=false; perspectiva en otra importación |
| link_story_session | Añadir sesión existente a historia | revisión + lista actual sessionIds; conserva otros vínculos |
| update_story_session_progress | Actualizar avance vinculado | revisión + UUID vinculado y nota anterior exacta; solo escribe progressNotes |
| update_story_status | Transición canónica de historia | revisión + estado anterior; resolución confirmada para completar |
| update_story_guide | Acciones incrementales sobre el guion existente | schemaVersion 1.1.0+; revisión; UUID previos y referencias persistentes; 1–30 acciones. 1.2 añade retirar una conexión coincidente y marcar una tarjeta como `resolved`; 1.3 añade `unlink_resource`; etiquetas vacías válidas; no borra tarjetas/páginas ni desvincula historias |
| update_story_milestone | Hito existente | revisión de historia contenedora; status o completed, no ambos |
| record_consequence | Anexar consecuencia confirmada | revisión + texto anterior exacto |
| create_session | Sesión en preparation | no status ni summary realizado |
| update_session | Campos editables | revisión + anteriores; no estado ni relaciones |
| create_scene | Escena pendiente | sesión UUID existente en preparación |
| update_scene | Escena existente | sesión en preparación, revisión escena + anteriores; completed solo explícito |
| link_resources | Vínculo a escena | sesión, escena y recurso persistentes y activos |
| create_event | Suceso de crónica confirmado | confirmed true, no planificación |
| resolve_clue | Tarjeta discovered a resolved | revisión historia + anteriores e identificación de tarjeta verificada |
| update_knowledge_card | Clasificación y conocimiento privado | expected.fields card.id, revisión historia + anteriores |
| create_knowledge_card | Nueva pista/documento de guía | revisión historia, card.kind y card.title; nace hidden |
| update_relationship | Relación privada existente | revisión mapa + anteriores |
| create_relationship | Conexión nueva entre tarjetas privadas existentes | target null, revisión mapa, dos card IDs y tipo de relación |
| update_world_move | Movimiento existente de nota | revisión pizarra + anteriores anidados worldMove.*; clock completo |
| create_world_move | Movimiento nuevo privado | target null, worldMoveBoardRevision, title obligatorio |
| create_global_history_entry | Entrada global | borrador narrators_only, sin enlaces ni medios |
| update_global_history_entry | Entrada global existente | updatedAt + anteriores, sin publicación ni vínculos |

| create_temporary_resource_slot | Nuevo espacio libre | kind + label; target/expected null |
| update_temporary_resource_slot | Renombrar espacio | UUID espacio + etiqueta anterior |
| instantiate_temporary_resource | Nueva identidad | UUID espacio, kind y activeInstanceId null |
| attach_temporary_resource | Agregar vínculos | UUID instancia, IN_USE, sesiones/escenas existentes |
| release_temporary_resource | Liberar identidad | UUID instancia, IN_USE, sin sesiones en preparación |
| promote_temporary_resource | Promoción | UUID instancia, IN_USE, conserva UUID recurso y vínculos |

## Operaciones de ciclo temporal — propuestas 1.4.0

Aplicar la clasificación y comprobaciones de `INTEGRACION_BLOODKEEPER.md`. Usar exclusivamente los UUID y valores de la exportación privada 1.9.0 vigente, y `schemaVersion: "1.4.0"` en el sobre. `sourceExport` conserva versión y fecha reales. No usar `clientId` como referencia. Las seis operaciones se validan así (cada campo de `changes` y `expected.fields` se expresa como `{field,value}`):

| Operación | target | expected | changes |
|---|---|---|---|
| `create_temporary_resource_slot` | null | null | `kind`, `label` (máx. 120 caracteres) |
| `update_temporary_resource_slot` | `temporary_resource_slot`, UUID espacio | `fields`: `slot.label` anterior exacto | `label` (máx. 120) |
| `instantiate_temporary_resource` | `temporary_resource_slot`, UUID espacio | `fields`: `slot.kind` real y `slot.activeInstanceId:null` | `name` obligatorio (máx. 160); opcionales `summary` (5000), `narratorNotes` (12000), `metadata`, `sessionIds`, `sceneIds`, `visibility`, `audienceUserIds` |
| `attach_temporary_resource` | `temporary_resource_instance`, UUID instancia | `fields`: `instance.state:IN_USE` | `sessionIds` y/o `sceneIds` con vínculos nuevos; si hay escenas, incluir sus sesiones |
| `release_temporary_resource` | `temporary_resource_instance`, UUID instancia | `fields`: `instance.state:IN_USE` | `state:RELEASED` |
| `promote_temporary_resource` | `temporary_resource_instance`, UUID instancia | `fields`: `instance.state:IN_USE` | `state:PROMOTED` |

`target` no nulo es `{kind,id}`. Para instanciar PNJ, usar `metadata: {npcDossier: {...}}`, no `npcDossier` como campo raíz de cambios; para los demás tipos, usar su metadata tipada habitual. Aplicar las allowlists del contrato y del parser; no inventar campos mecánicos. `visibility` admite `narrator_only`, `chronicle_participants`, `selected_players`; por defecto `narrator_only`. Solo `selected_players` admite audiencia no vacía, con UUID de usuarios jugadores activos y autorización explícita. No usar UUID de PJ como UUID de audiencia. Mantener las listas de campos compartidos vacías por defecto.

Orden: crear los espacios que falten y las sesiones/escenas necesarias según dependencias, aplicar y reexportar; instanciar en espacios libres con sus vínculos existentes, aplicar y reexportar; añadir vínculos pendientes mediante attach con IDs de instancia reales. No combinar acciones de ciclo sobre el mismo espacio/instancia ni operaciones dependientes en un lote. Para liberar, comprobar que no queden sesiones en preparación; para promocionar, comprobar estado `IN_USE`. Verificar tras aplicación que el UUID histórico, notas, dossier, vínculos y visibilidad se mantienen y que las nuevas identidades tienen UUID distintos. Las imágenes se suben manualmente, no como campo JSON. No emitir transiciones no aprobadas. Si falta un campo exportado o no se puede comprobar el estado, dejar la acción pendiente/manual.

Para ciclo temporal, usar las seis operaciones 1.4.0 del catálogo y parser comprobados, siempre con selección y aprobación humana. Confirmar despliegue antes de usarlas.

## Visibilidad de historias — propuestas 1.5.0

Usar `update_story_visibility` solo con una exportación privada 1.9.0 actual y después de confirmar que el servidor de destino tiene desplegado un importador compatible. El Narrador debe decidir expresamente la audiencia. `target` identifica una historia existente (`kind:"story"`, UUID real); `expected.revision` es la revisión de esa historia y `expected.fields` debe contener exactamente los valores anteriores de todos los campos indicados en `changes`.

`changes` requiere ambos campos: `visibility` y `audienceUserIds`; admite además `sharedSummary`. `visibility` solo puede ser `narrator_only`, `chronicle_participants` o `selected_players`. La lista debe contener UUID únicos de usuarios activos que sean jugadores de esa crónica; para `selected_players` debe ser no vacía, y para las otras dos opciones debe ser `[]`. No usar el UUID del personaje como UUID de usuario. BloodKeeper vuelve a validar la autorización al aplicar la propuesta.

Esta operación solo cambia la visibilidad/audiencia y, opcionalmente, el resumen compartido. No activa ni completa la historia, no cambia sus hitos ni revela `narratorNotes`, contexto narrativo privado o guía. No añadir secretos a `sharedSummary`. La interfaz debe destacar el cambio de audiencia para que el Narrador lo apruebe explícitamente. No inferir publicación a partir del estado `active` ni inferir activación a partir de la visibilidad.

## Casos que requieren atención

- El importador actualizado acepta propuestas 1.0.0, 1.1.0, 1.2.0, 1.3.0, 1.4.0 y 1.5.0, y exportaciones origen 1.0.0–1.9.0; `update_story_guide` requiere envelope 1.1.0 o posterior y revisión de historia. Acepta 1–30 acciones allowlisted, preserva los datos no mencionados y exige valores previos exactos; las tarjetas nuevas quedan `hidden`. Desde 1.2.0 puede retirar una conexión presente en la exportación si coinciden UUID y valores anteriores exactos de `from`, `to`, `label` y `color`, sin afectar las tarjetas; también puede marcar una tarjeta existente `resolved` solo con una nota privada no vacía que explique qué rama la sustituye. Las etiquetas de conexión pueden ser `""`. Las precondiciones se comparan literalmente; las etiquetas nuevas se recortan al guardar. Desde 1.3.0 admite `unlink_resource` con `cardId`, `resourceId` y `expected:{linked:true}`. No puede descubrir ni reabrir tarjetas, borrar páginas/tarjetas, desvincular historias, reemplazar la guía ni usar referencias temporales. `update_knowledge_card`: `target` historia, `expected.revision` y `expected.fields` con `{field:"card.id",value: UUID}` más un valor previo exacto por cada `knowledge.*` cambiado. `resolve_clue`: `target` historia, revisión, expected.fields con `card.id` y `card.state: discovered` (como par field/value), changes exclusivamente `{field:"state",value:"resolved"}`. No inventar UUID ni otros enums/paths no verificables. Para hitos, revisión de historia contenedora.
- `update_resource`: `expected.fields` exige exactamente los mismos nombres que `changes`, con valores anteriores; el endpoint aplica `expectedUpdatedAt` atómicamente. No es requisito del parser que `expected.updatedAt` acompañe a esta operación, a diferencia de `update_npc*` y `update_global_history_entry` que sí lo exigen. No inventar marca temporal; usar la exportación actual y la revisión del importador. No actualizar recursos no vinculados ni archivados.
- `update_scene`: `target` escena, `expected.revision` de escena; `changes` incluye `sessionId` persistente y campos modificados; los anteriores exactos no incluyen `sessionId` (referencia funcional). `intensity` entero 0–5 o null; `completed` booleano y solo cuando el Narrador decide el estado operativo. No es un hecho narrativo. `create_session` nunca crea una sesión jugada; `update_session` no cambia `status` ni relaciones. Para enlazar una escena creada, reexportar y recuperar UUID; no repetir los `resourceIds` ya presentes.
- Los campos mecánicos de PJ son de lectura, no de escritura. No crear un evento por cada escena planificada; no registrar rumores como hechos. El estado general de sesiones no se modifica mediante este JSON; el de historias sí puede transicionar únicamente con `update_story_status` y las precondiciones canónicas documentadas, sin cerrar automáticamente ni publicar. No crear tarjetas del mapa privado, reactivar recursos, editar recursos no vinculados ni añadir vínculos no admitidos.
- Si falta acceso a una entrada global existente, pedir UUID, marca temporal y valor previo real o dejar manual. Nunca usar create_event en sustitución de archivo global. La creación global es privada aunque el contenido esté destinado a jugadores.
- Las modificaciones de `sharedSummary`, datos mecánicos previamente compartidos o `sharedFields` pueden afectar a lo que ven jugadores; separar y señalar antes de entregar propuestas. No filtrar `narrative` ni notas privadas a resumen público. La aprobación de una modificación no autoriza ampliar audiencia.

## Acciones de limpieza de guiones — propuestas 1.3.0

Antes de usar 1.3.0, confirmar que el servidor de destino tiene el importador desplegado y compatible; una fusión Git no basta. Usar `operation: update_story_guide`, `target:{kind:"story",id: UUID existente}`, `expected:{revision: revisión actual}` y `changes:[{field:"guide.actions",value:[acciones]}]`. Los ejemplos siguientes describen la forma de una acción, no un archivo importable; sustituir todos los marcadores por valores exportados reales.

- `remove_connection`: `{type:"remove_connection",connectionId: UUID,expected:{from: UUID,to: UUID,label:"",color: valor exportado}}`. El ejemplo muestra una etiqueta vacía; copiar los cuatro anteriores exactos de la conexión, sin normalización. Eliminar únicamente la arista, nunca las tarjetas. No retirar conexiones solo por tener etiqueta vacía.
- `update_connection`: `{type:"update_connection",connectionId: UUID,expected:{label:""},changes:{label:"Nueva etiqueta"}}`. Copiar solo los anteriores de los campos cambiados. Si se cambia otro campo, no inventar una etiqueta. Las etiquetas nuevas de `add_connection` y `update_connection` se recortan al guardar; los anteriores no se recortan.
- `unlink_resource`: `{type:"unlink_resource",cardId: UUID,resourceId: UUID,expected:{linked:true}}`. Comprobar que la tarjeta existe y contiene ese UUID en sus `resourceIds` originales. No exige que el recurso histórico esté activo o presente en el catálogo activo; no reactivar ni modificar el recurso. Solo retirar la asociación solicitada, preservar los otros UUID y verificar que el recurso y sus demás enlaces siguen intactos. `expected` no admite otras claves ni `false`.
- No repetir ni oponer `link_resource` y `unlink_resource` para la misma pareja tarjeta-recurso. No crear referencias temporales. Mantener una propuesta por historia, 1–30 acciones, con revisión vigente; un conflicto bloquea toda la propuesta de guía. El archivo completo sigue sin ser una transacción global.
- Tras aplicar, reexportar y comparar toda la guía y los demás datos relevantes con el snapshot inicial más los cambios previstos. Conservar las notas históricas, estados de tarjetas/escenas, recursos, vínculos y visibilidad no afectados. No volver a emitir operaciones ya verificadas.

## Operaciones aditivas y dependencias (verificadas en main)

**`link_story_participant`**: `target` = historia existente (`kind: story`, UUID); `expected.revision` = revisión de historia; `expected.fields` exactamente `[{"field":"participant.linked","value":false}]`. `changes` incluye `participant.id` y `participant.kind` (`character`, `npc`, `organization`). Actor existente, activo y de la crónica. No adjuntar su perspectiva a esta operación. Aplicar, reexportar y usar `update_story_participant` con revisión nueva, `participant.exists` booleano y valores anteriores exactos. En `changes` van `participant.id`, `participant.kind` y los campos de perspectiva; en `expected.fields`, existencia de la perspectiva y solo los anteriores de los campos que cambian (no id/kind). En `create_story` sí se admiten participantes persistentes en el contexto según SPEC.

**`create_world_move`**: `target: null`; `expected.revision` = `worldMoveBoardRevision`, incluida revisión 0. `changes`: título obligatorio (`title`), opcionales `text`, `knownBy`, `worldMove.actor`, `worldMove.objective`, `worldMove.motivation`, `worldMove.plannedAction`, `worldMove.activationCondition`, `worldMove.trigger`, `worldMove.potentialConsequences`, `worldMove.status`, `worldMove.clock`. Usar actor existente y referencia permitida por SPEC, o no indicar actor. El parser permite `actor` null u objeto `{kind,id,cardId?}` con kind `story`, `card`, `library` o `resource`; la pertenencia y validez contextual deben verificarse y el backend puede bloquear una referencia no permitida. `title` hasta 160 caracteres, `text` hasta 5000; los demás textos hasta 2000, etiqueta de reloj hasta 120. Para planes nuevos usar estado `proposed` o `planned`, no `realized` sin hecho confirmado. Reloj opcional `{label,current,total}` con total entero 1–12, current entero 0–total. No registrar acontecimientos ni avanzar relojes automáticamente. Reexportar tras modificar la pizarra.

**`create_relationship`**: `target: null`; `expected.revision` = `privateRelationships.revision`. Campos `fromCardId`, `toCardId` y `relationType` obligatorios; opcionales `direction`, `label`, `customColor`, campos narrativos permitidos `narrative.<campo>`. Usar UUID de dos tarjetas existentes distintas del mapa privado, no UUID de recursos o personajes como sustituto. Tipos permitidos: `family`, `sire`, `mentor`, `friendship`, `alliance`, `love`, `rivalry`, `enemy`, `authority`, `debt`, `blood`, `manipulation`, `suspicion`, `custom`. Dirección: `forward`, `both`, `none`. `narrative.trustLevel` entero 0–5 o null. La operación no crea tarjetas del mapa ni publica la relación; si faltan tarjetas, pedir su creación manual y reexportación. Una modificación por revisión de mapa; volver a exportar entre operaciones.

**`create_knowledge_card`**: `target` = historia (`kind: story`, UUID), `expected.revision` = revisión de historia. `changes`: `card.kind` (`clue` o `document`), `card.title` obligatorio (hasta 140); opcionales `card.summary` (1200), `card.narratorNote` (4000), `card.resourceIds` (hasta 12 UUID existentes y distintos), `knowledge.classification`, `knowledge.whoKnows`, `knowledge.knownBy`, `knowledge.references` según SPEC. Siempre nace `hidden`, sin publicar automáticamente. Clasificación `confirmed`, `false`, `rumor`, `hypothesis` (o null cuando el contrato lo permita); conocimiento y descubrimiento son independientes. No confundir una tarjeta documental con el recurso documento: si el recurso aún no existe, crearlo primero y reexportar. Una propuesta por revisión de historia.

## Hoja de incorporación manual

Por cada acción no representable: entidad y UUID si consta; acción; nombre del campo visible; valor exacto para copiar (o pendiente si no decidido); dependencia; motivo (no soportado, falta revisión/ID, clave sin verificar, adjunto, etc.). No confundir material preparado con cambios aplicados. Tras aplicación, pedir solo resultados necesarios o nueva exportación actualizada. El objetivo es ahorrar tiempo, no forzar automatización.

## Continuidad historia-sesión V4

Al cerrar juego, usa el resumen narrativo y el resultado real para proponer el estado de escena y de historia. `progressNotes` pertenece al vínculo historia-sesión, no al resumen ni a las notas de la sesión. Si la sesión aún no está vinculada: primero `link_story_session`, aplicar y obtener una exportación nueva; después proponer `update_story_session_progress`. Nunca actualices una sesión no vinculada. Completar una historia exige texto de resolución y `confirmed: true`; no derives la finalización solo de alcanzar un hito.

## Entrega y protocolo sucesivo obligatorio

Antes de construir el archivo, confirma que el Narrador ya acordó el contenido que se propone; la conversación conserva la decisión de canon y BloodKeeper conserva la aprobación de escritura. Mantén la cola de `INTEGRACION_BLOODKEEPER.md` con lote, operaciones, dependencias, resultados y estados. Revisa las tareas anteriores para no repetir propuestas aplicadas, fallidas sin resolver o ya descartadas. Si una propuesta depende de UUID o revisión aún no exportados, no la incluyas como si existieran: entrega el lote elegible actual y espera.

Con cada JSON real, comprueba el sobre y entrega nombre/índice, operaciones, motivo, dependencias y pendientes manuales. Da estos tres pasos: (1) importar el archivo en BloodKeeper; (2) revisar y seleccionar/aprobar manualmente las propuestas; (3) exportar de nuevo el JSON privado actualizado y adjuntarlo aquí. Inmediatamente después de la entrega escribe exactamente:

ESPERANDO NUEVA IMPORTACIÓN PARA CONTINUAR CON LA IMPLEMENTACIÓN

Al recibir el nuevo export, verifica crónica, alcance y fecha; compara cada valor esperado, revisión y resultado; actualiza la cola y continúa automáticamente con el siguiente lote elegible ya acordado. No generes antes un JSON dependiente, no adivines si una operación fue aplicada y no prometas sincronización automática.

Solo cuando todas las modificaciones acordadas estén verificadas y no queden tareas manuales, fallidas, rechazadas pendientes ni decisiones abiertas, cierra con estas líneas exactas:

IMPLEMENTACIÓN FINALIZADA

No quedan archivos JSON pendientes de importar.

Si queda cualquier bloqueo o paso manual, no uses esas frases como cierre completo: informa `No quedan JSON generables en este momento` y enumera lo que sigue pendiente o lo que el Narrador descartó expresamente.

Para una operación de escena, puedes proponer tiradas ejecutables en `narrativeContext.suggestedRolls` como un string JSON con hasta ocho objetos. Mantén compatible el formato estático `{title,pool,hunger,difficulty?,description?,visibility?}` (pool 1–30, Hunger 0–5 y no mayor que pool). Para estadísticas que deben actualizarse con la ficha actual, usa `{title,actorKind,actorId,attributeKey,skillKey?,disciplineKey?,specialty?,modifier?,reserveHint?,difficulty?,description?,visibility?}`. `actorKind` es `npc` o `character`, `actorId` debe ser el UUID exportado, `attributeKey` y `skillKey` son claves canónicas inglesas y solo se permite `skillKey` o `disciplineKey`. `specialty` es información descriptiva; `modifier` predeterminado 0; `reserveHint` solo contexto y no se utiliza para calcular la reserva. Ejemplo: `[{"title":"Descubrir la trampa","actorKind":"npc","actorId":"<UUID_EXPORTADO>","attributeKey":"wits","skillKey":"investigation","specialty":"Archivos municipales","modifier":1,"reserveHint":4,"difficulty":3,"visibility":"private"}]`. Al seleccionarla, BloodKeeper vuelve a consultar la ficha vigente y deriva pool y Hunger; si falta un dato lo comunica en vez de asumir cero. La reserva/Hambre se puede ajustar manualmente antes de tirar. Esto solo precarga el lanzador V5 existente: no ejecuta tiradas automáticamente ni sustituye aprobación manual. El registro y dados animados 3D existentes se conservan.

An `update_npc` operation may combine identity and several dossier fields. Include `expected.updatedAt` and one exact previous value per changed field. Compound JSON is compared by structural content, not object identity, at review and again before write; object key order is irrelevant. `playerVisible` cannot be changed and is preserved.

## Cronología de crónica (proposal 1.6.0 / export 1.9.0)

Usa solo IDs de `events[]` y `relations` de una exportación privada reciente. Conserva el `schemaVersion` y `generatedAt` de `sourceExport`. Un evento nuevo necesita `confirmed:true`. Para `selected_players` incluye 1–100 UUID de participantes jugadores activos; de otro modo deja `audienceUserIds:[]`. Nunca conviertas planes de escenas/movimientos del mundo en hechos.

Operaciones 1.6.0: `create_event`; `update_event` para campos textuales/fecha; `reorder_event` con `expected.fields` exactos para `timelineOrder` y `timelineRevision`; `link_event_entities`/`unlink_event_entities` para cambios parciales mediante `add.<kind>`/`remove.<kind>` y listas previas completas `relations.<kind>`; `link_story_event`/`unlink_story_event` para `storyId`; `update_event_visibility` con visibilidad y audiencia conjuntamente; `archive_event`/`restore_event` con estado previo y revisión. El servidor comprueba de nuevo propiedad, permisos, audiencia, tipo y crónica; 409 significa reexportar y rehacer, no reintentar el mismo JSON.

En `link_event_entities`, usa `characterIds`, `npcIds`, `locationIds`, `organizationIds`, `artifactIds`, `documentIds`, `otherResourceIds`, `storyIds`, `sessionIds` o `sceneIds`. `resourceIds` es la unión derivada de las categorías de recursos y no se modifica directamente en la API. Por compatibilidad, el importador acepta propuestas antiguas con `add.resourceIds` o `remove.resourceIds` únicamente cuando incluyen la lista anterior completa `relations.resourceIds` y la revisión vigente. Las altas se clasifican mediante el catálogo de recursos y las bajas mediante los vínculos existentes, incluso si el recurso está archivado. Los recursos desconocidos y las categorías ambiguas se bloquean. Las propuestas nuevas deben utilizar siempre las categorías específicas. Las localizaciones legadas de la cronología van en `locationIds`; las fichas `location` de la biblioteca van en `otherResourceIds` (el importador también normaliza propuestas antiguas que las pusieron en `locationIds`).

Ejemplo de actualización (reemplazar todos los marcadores por valores copiados del JSON privado actual):

```json
{"schema":"bloodkeeper.ai-proposals","schemaVersion":"1.6.0","chronicleId":"UUID_CRONICA","sourceExport":{"schema":"bloodkeeper.ai-narrative-context","schemaVersion":"1.9.0","generatedAt":"FECHA_ISO_REAL"},"proposals":[{"clientId":"actualizar-suceso-1","operation":"update_event","target":{"kind":"event","id":"UUID_EVENTO"},"expected":{"revision":1,"fields":[{"field":"title","value":"TITULO_ACTUAL"}]},"changes":[{"field":"title","value":"TITULO_PROPUESTO"}],"reason":"Cambio propuesto para revisión del Narrador."}]}
```

Probar primero con un evento sintético. La exportación del Narrador es sensible y no debe compartirse con jugadores; las respuestas de jugador solo incluyen eventos permitidos y omiten notas/audiencia privadas. Para más campos, audience rules, límites y listas de tipos, seguir la adenda vigente de SPEC-076. Las versiones anteriores siguen siendo compatibles para sus operaciones originales; las operaciones de esta sección no funcionan con exportaciones anteriores a 1.9.0.
