# SPEC-076 — Formato y revisión de propuestas narrativas de IA

## Alcance

Este documento define el formato de intercambio para propuestas narrativas. La aplicación valida, previsualiza y permite aprobar por separado las operaciones habilitadas; no se conecta a proveedores de IA. La IA propone datos; BloodKeeper conserva la autoridad canónica y el narrador decide qué se escribe.

La entrada de referencia es la exportación privada `bloodkeeper.ai-narrative-context` 1.9.0 descrita en [BLOODKEEPER_AI_SCHEMA.md](../BLOODKEEPER_AI_SCHEMA.md); se mantiene lectura compatible de todas las versiones 1.0.0–1.9.0. `resourceCatalog[]` lista, de forma completa y paginada, los recursos activos y archivados propiedad del narrador autenticado, estén o no vinculados a la crónica. El catálogo conserva solo identificadores, tipo, nombre, resumen, estado y fechas; omite dossiers, notas privadas, visibilidad e imágenes. Es informativo para recursos no vinculados: el importador bloquea propuestas para modificarlos y deben editarse manualmente en la biblioteca. El inventario no se recorta por la selección de historias/sesiones. `resources[]` conserva fichas vinculadas y `narratorNpcs[]` los PNJ relacionados, con UUID, revisión temporal, campos editables y dossier allowlisted. `sessions[]` incluye UUID, revisión y recursos vinculados a escenas; cada `stories[]` incluye sesiones con UUID y `progressNotes` exacto. Las revisiones de pizarra y relaciones se exportan incluso si valen cero. La versión 1.6 añadió contexto de escena, incluido `readAloud` (máx. 6.000 caracteres). La versión 1.7 añade `temporaryResources[]`: espacios reutilizables de esta crónica, cada uso con UUID de instancia y recurso, estado, marcas de tiempo, descripción, notas privadas, metadatos/dossier/mecánicas, visibilidad y audiencia. Reutilizar un espacio crea una identidad canónica nueva; los usos `RELEASED` permanecen históricos e inmutables. El ciclo de vida (crear, asignar, adjuntar, liberar, reutilizar o promover) puede proponerse con las seis operaciones de ciclo 1.4.0 y requiere aprobación explícita del Narrador. El importador puede actualizar recursos temporales vinculados y vigentes con operaciones ya existentes, pero rechaza cambios a usos liberados. El JSON no incrusta imágenes ni adjuntos binarios. Si se activan capacidades mecánicas de PJ, `playerCharacters[]` contiene la proyección privada descrita en el contrato 1.2; el importador no permite modificar fichas de PJ.

En `worldMoves[]`, `status` conserva el estado de la tarjeta de la pizarra por compatibilidad y `worldMove.status` es el estado propio del movimiento; las expectativas `worldMove.*` se comparan con esta proyección anidada.

## Sobre de propuesta
## Adenda vigente: visibilidad de historias (propuestas 1.5.0)

Esta adenda prevalece sobre rangos históricos que aún aparezcan en tablas o ejemplos de esta SPEC. BloodKeeper acepta propuestas 1.0.0–1.6.0 y exportaciones privadas 1.0.0–1.9.0; se mantienen compatibles las versiones anteriores. La exportación privada 1.9.0 incluye `visibility` y `audienceUserIds` en cada historia, además de revisión e identificadores persistentes.

`update_story_visibility` requiere la versión de propuestas `1.5.0`, un destino `{ "kind": "story", "id": "<UUID>" }`, `expected.revision` y un `expected.fields[]` exacto para cada campo modificado. Admite `visibility` (`narrator_only`, `chronicle_participants`, `selected_players`), `audienceUserIds` (UUID únicos de participantes activos con rol de jugador en esa crónica), y `sharedSummary` opcional. Para `selected_players` se requiere al menos un destinatario; para los otros modos, la lista debe estar vacía. La API vuelve a comprobar pertenencia/estado y aplica la escritura con revisión atómica. La operación no activa la historia ni revela el trasfondo, las notas o el guion privado. La previsualización indica explícitamente el cambio de audiencia y solo el Narrador puede aprobarlo.

Ejemplo válido (identificadores ficticios; reemplázalos por los de la exportación privada actual):

```json
{
  "schema": "bloodkeeper.ai-proposals",
  "schemaVersion": "1.5.0",
  "chronicleId": "11111111-1111-4111-8111-111111111111",
  "sourceExport": {
    "schema": "bloodkeeper.ai-narrative-context",
    "schemaVersion": "1.9.0",
    "generatedAt": "2026-12-10T12:00:00.000Z"
  },
  "proposals": [{
    "clientId": "story-audience-1",
    "operation": "update_story_visibility",
    "target": { "kind": "story", "id": "22222222-2222-4222-8222-222222222222" },
    "expected": {
      "revision": 4,
      "fields": [
        { "field": "visibility", "value": "narrator_only" },
        { "field": "audienceUserIds", "value": [] }
      ]
    },
    "changes": [
      { "field": "visibility", "value": "selected_players" },
      { "field": "audienceUserIds", "value": ["33333333-3333-4333-8333-333333333333"] }
    ],
    "reason": "Audiencia acordada explícitamente con el Narrador."
  }]
}
```

El archivo de propuestas usa `schema: "bloodkeeper.ai-proposals"` y admite `schemaVersion: "1.0.0"`–`"1.6.0"`. `update_story_guide` requiere 1.1.0 o posterior. Las acciones `remove_connection` y el cambio de estado de tarjeta a `resolved` requieren 1.2.0 o posterior. `unlink_resource` requiere 1.3.0. El ciclo de vida de recursos temporales descrito aquí requiere 1.4.0. Las etiquetas de conexión pueden ser `""`; las precondiciones siguen comparándose literalmente, sin normalización. Los formatos anteriores y sus acciones siguen siendo válidos. El campo `sourceExport.schemaVersion` acepta exportaciones 1.0.0–1.9.0. Sobre:

| Campo | Tipo | Propósito |
| --- | --- | --- |
| `schema` | literal | Debe ser `bloodkeeper.ai-proposals`. |
| `schemaVersion` | literal | `1.0.0`–`1.6.0`; `update_story_guide` requiere `1.1.0` o posterior; las operaciones de cronología requieren `1.6.0`; las operaciones temporales requieren `1.4.0`. |
| `chronicleId` | UUID | Crónica de destino; debe coincidir con la sesión autenticada del narrador. |
| `sourceExport` | objeto | `schema`, `schemaVersion` y `generatedAt` de la exportación utilizada. Son procedencia, no autorización. |
| `proposals` | lista de 1 a 50 elementos | Operaciones independientes, con el límite vigente del importador. |
| `proposals[].clientId` | cadena local única | Permite distinguir propuestas del mismo documento; nunca sustituye un ID de BloodKeeper. |
| `proposals[].operation` | enum | Intención de cambio permitida por el catálogo de operaciones. |
| `proposals[].target` | objeto o `null` | `kind` e `id` persistente para modificar algo existente; `null` para creación. |
| `proposals[].expected` | objeto o `null` | Revisión disponible (`revision` o `updatedAt`) y/o lista `fields[]` de valores anteriores observados para detectar conflictos; no se usa para forzar una sobrescritura. |
| `proposals[].changes` | lista | Campo interno propuesto y valor nuevo, validados según la operación y la entidad. |
| `proposals[].reason` | texto opcional | Justificación para revisión humana; nunca se ejecuta como instrucción. |
| `proposals[].sourceRefs` | lista opcional (máx. 20) | Referencias de procedencia `{kind,id}`. Se valida su forma y UUID, pero no se comprueba que la entidad exista ni que pertenezca a esta crónica. |

El objeto raíz solo admite `schema`, `schemaVersion`, `chronicleId`, `sourceExport` y `proposals`; las propuestas y `sourceExport` también tienen listas cerradas de campos. Las claves adicionales se rechazan.

Ejemplo **ilustrativo**:

```json
{
  "schema": "bloodkeeper.ai-proposals",
  "schemaVersion": "1.0.0",
  "chronicleId": "00000000-0000-4000-8000-000000000001",
  "sourceExport": {
    "schema": "bloodkeeper.ai-narrative-context",
    "schemaVersion": "1.0.0",
    "generatedAt": "2026-11-30T12:00:00.000Z"
  },
  "proposals": [{
    "clientId": "sugerencia-1",
    "operation": "update_npc_motivation",
    "target": { "kind": "npc", "id": "00000000-0000-4000-8000-000000000002" },
    "expected": { "fields": [{ "field": "narrative.currentPlan", "value": null }] },
    "changes": [{ "field": "narrative.currentPlan", "value": "Buscar una copia del expediente." }],
    "reason": "Posible reacción al último acontecimiento; pendiente de decisión del narrador.",
    "sourceRefs": [{ "kind": "session", "id": "00000000-0000-4000-8000-000000000003" }]
  }]
}
```

Los UUID del ejemplo son ficticios. El texto es una **propuesta**, no un hecho confirmado ni una orden que BloodKeeper deba ejecutar. El importador admite esta forma de propuesta cuando sus campos cumplen las reglas y la operación está habilitada.

## Catálogo de operaciones

Están implementadas las operaciones de la tabla de alcance al final de este documento. El parser rechaza claves desconocidas y valida cada operación contra una lista explícita de campos. Una operación futura no debe marcarse como soportada antes de definir sus permisos, semántica y pruebas de privacidad.

No se admiten operaciones genéricas de borrado, cambio de propietario, publicación, modificación de permisos, ejecución de migraciones ni sustitución completa de una entidad. Un cambio a un campo compartido requeriría una aprobación explícita que indique su audiencia. Los campos privados se proponen privados por defecto.

## Salvaguardas de la implementación

1. Analizar el archivo como **datos no fiables**. Rechazar esquema o versión desconocidos, tamaño excesivo y claves no permitidas; nunca interpretar texto narrativo como instrucciones. Se rechazan `clientId` repetidos y campos repetidos dentro de una misma propuesta. Las propuestas distintas que apuntan a la misma acción/entidad se bloquean en la revisión, no durante el parseo.
2. La crónica seleccionada en la interfaz debe coincidir con `chronicleId`; las operaciones usan endpoints autenticados que verifican permisos y pertenencia. Ni `chronicleId` ni `sourceRefs` conceden permisos.
3. La interfaz resuelve `target` y referencias funcionales de cada operación (por ejemplo, sesión, escena o recurso) consultando datos de la crónica. `sourceRefs` solo se valida por forma y se muestra como procedencia: no se comprueba su existencia, pertenencia ni propiedad. Los duplicados activos se detectan solo en los casos cubiertos por cada operación. `generatedAt` genera un aviso visual si el contexto tiene más de 14 días; no bloquea la importación por sí solo.
4. Validar por operación y por campo con las reglas existentes de la API. No basta con validar que el JSON tenga la forma correcta.
5. Mostrar el estado, el motivo y el antes/después que la revisión puede calcular para cada propuesta. El detalle desplegable enumera los campos propuestos incluso si una propuesta está bloqueada, y separa el valor previo esperado (si viene en el archivo) del valor nuevo. `sourceRefs` se muestran expresamente como referencias no verificadas; no se presentan como evidencia comprobada. La revisión no ofrece un diff universal del estado completo ni una resolución de `sourceRefs`.
6. Permitir aprobar o rechazar cada propuesta individualmente. Ninguna se aplica al abrir el archivo ni al aprobar otra. Una aprobación conjunta debe enumerar exactamente las propuestas que se van a aplicar.
7. Antes de cada escritura, la interfaz vuelve a cargar los datos relevantes para escenas, historias, PNJ, recursos, sucesos y relaciones; las operaciones con revisión/valores esperados los vuelven a comparar y los endpoints revalidan permisos, pertenencia y restricciones según su contrato. Esto reduce la ventana de obsolescencia, pero no crea una transacción del lote y no todas las rutas tienen control optimista de concurrencia de campo. Las creaciones que requieren varias filas usan las transacciones de sus endpoints.
8. Mostrar el resultado por propuesta en la interfaz. Las escrituras confirmadas antes de un fallo posterior no se revierten automáticamente; el narrador debe revisar el estado indicado antes de reintentar.

Una exportación privada puede contener información secreta. El archivo de propuestas y la vista previa deben tratarse como privados del narrador; nunca se entregan a endpoints ni exportaciones de jugadores. No hay envío automático a terceros.

## Compatibilidad y límites de esta fase

- El importador acepta sobres `bloodkeeper.ai-proposals` 1.0.0–1.6.0; `update_story_guide` exige 1.1.0 o posterior, `remove_connection`/marcar una tarjeta como `resolved` exige 1.2.0 o posterior y `unlink_resource` exige 1.3.0. El ciclo de vida de recursos temporales requiere 1.4.0. Las etiquetas de conexión admiten cadena vacía y sus precondiciones mantienen comparación exacta. `unlink_resource` retira un vínculo concreto de una tarjeta; no elimina ni modifica el recurso ni sus demás vínculos. La exportación privada es 1.9.0: conserva los contratos 1.5–1.6, añade `readAloud` y `temporaryResources[]`, con la historia de identidades reutilizables, estado, marcas de tiempo, dossiers, notas y visibilidad. El importador acepta versiones de exportación 1.0.0–1.9.0. Las propuestas temporales crean/configuran espacios, crean identidades nuevas solo en espacios libres, agregan vínculos a sesiones/escenas en preparación y liberan o promueven identidades activas. Toda acción requiere aprobación explícita; la API vuelve a comprobar estado, permisos y referencias. Las identidades liberadas no se actualizan ni se vuelven a vincular; la promoción conserva UUID y vínculos. El catálogo no autoriza editar recursos no vinculados: siguen siendo informativos y cualquier modificación debe hacerse manualmente en la biblioteca.
- `whoKnows` de pistas es texto libre en v1; no se puede inferir de ahí un ID de personaje ni una revelación confirmada.
- Los movimientos del mundo propuestos o planificados y las escenas pendientes no se convierten automáticamente en sucesos realizados.
- `sourceExport.generatedAt` solo activa un aviso visual a partir de 14 días; no prueba que el contenido siga vigente. Las propuestas nuevas de mapa, pizarra, escenas e historias requieren las revisiones exportadas y vuelven a verificarlas antes de escribir.
- La asociación de un participante y la escritura de su perspectiva son operaciones sucesivas: tras aplicar `link_story_participant`, se vuelve a exportar y se propone `update_story_participant` con la nueva revisión de historia.
- Las operaciones que comparten revisión de historia, mapa privado o pizarra se aplican en importaciones sucesivas. `link_story_session` añade una sesión persistida de la misma crónica sin sustituir otros vínculos; espera el conjunto actual `sessionIds` y la revisión de historia. `update_story_session_progress` escribe solo `progressNotes` de un vínculo existente y compara el valor anterior exacto (incluido null); la API normaliza texto vacío a null. `update_story_status` solo permite planned→active, planned/active/completed→archived o active→completed; completar requiere resolución y confirmación y usa el endpoint canónico de cierre. Estas escrituras deben reexportarse entre sí; no se admiten referencias temporales a entidades que aún no existen ni se hace rollback de lotes.
- El catálogo y los límites de esta sección describen el importador implementado. Cualquier ampliación o cambio incompatible deberá revisarse, versionarse y cubrirse con pruebas de permisos, privacidad e integración antes de declararse soportado.

## Alcance implementado del importador

La interfaz está disponible únicamente para el narrador desde el Resumen de la crónica. El archivo se lee localmente en el navegador; BloodKeeper no almacena el archivo ni lo envía a un servicio externo. El límite es 1 MiB y 50 propuestas. Cada propuesta comienza sin aprobar. La vista previa muestra el cambio y el motivo proporcionado, tratado siempre como texto no fiable.

| Operación habilitada | Target | Campos admitidos en `changes` | Salvaguardas |
| --- | --- | --- | --- |
| `create_scene` | `null` | `sessionId`, `title`, `purpose`, `narrativePhase`, `intensity`, `narrativeContext` | Solo sesión de esta crónica en preparación; título duplicado en la sesión bloquea la propuesta; escena nueva queda pendiente. |
| `update_scene` | `{ kind: "scene", id }` | `sessionId`, `title`, `purpose`, `narrativePhase`, `intensity`, `completed`, `narrativeContext.<campo>` | Solo escena de una sesión de esta crónica en preparación. Exige revisión y valor anterior exacto de cada campo modificado; preserva campos no modificados. `completed` cambia solo si se propone expresamente; no convierte la escena en hecho de cronología. El servidor aplica la revisión de escena y bloquea conflictos. |
| `create_session` | `null` | `sessionNumber`, `title`, `realDate`, `narratorNotes`, `objective`, `plannedSummary`, `narrativeContext` | Crea siempre en `preparation`; no admite `status` ni `summary` realizado. Comprueba número duplicado. La planificación se conserva en `objective`, `plannedSummary` y contexto; no registra una sesión jugada. |
| `update_session` | `{ kind: "session", id }` | `sessionNumber`, `title`, `realDate`, `summary`, `narratorNotes`, `objective`, `plannedSummary`, `narrativeContext.<campo>` | Exige revisión de sesión y valor anterior exacto para cada campo modificado. `summary` es registro de lo sucedido; `plannedSummary`, `confirmedEvents`, `consequences` y `openThreads` mantienen sus significados separados. No permite cambiar `status` ni relaciones. El endpoint aplica `expectedRevision` atómicamente; ante conflicto hay que volver a exportar. Solo una propuesta por sesión por lote. |
| `update_world_move` | `{ kind: "world_move", id }` | Campos permitidos bajo `worldMove.*`, incluido `status` y `clock` | `expected.revision` es la revisión de toda la pizarra privada exportada; exige valor previo exacto por campo. Solo actualiza el movimiento de una nota existente. El guardado de pizarra es atómico y revisionado; no crea sucesos ni avanza relojes automáticamente. Solo una propuesta por pizarra/lote. |
| `create_world_move` | `null` | `title`, `text`, `knownBy`, `worldMove.actor`, `worldMove.objective`, `worldMove.motivation`, `worldMove.plannedAction`, `worldMove.activationCondition`, `worldMove.trigger`, `worldMove.potentialConsequences`, `worldMove.status`, `worldMove.clock` | Requiere `expected.revision` de la pizarra (también `0` si está vacía). Crea una nota privada como posibilidad futura; actor solo mediante referencia persistente ya existente. Comprueba duplicados y vuelve a guardar con revisión atómica. No registra hechos ni activa relojes. |
| `link_resources` | `{ kind: "scene", id }` | `sessionId`, `resourceId`, `resourceKind` | Comprueba sesión y escena; requiere recurso activo vinculado a la crónica y evita vínculo duplicado. El servidor vuelve a validar propietario, pertenencia y estado al guardar. |
| `update_story_milestone` | `{ kind: "story", id }` | `milestone.key`, `milestone.status` (`planned`, `achieved`, `discarded`, `modified`) o `milestone.completed` (compatibilidad antigua), `milestone.note` | Exige revisión esperada del hito y comprueba valores esperados opcionales; el endpoint vuelve a validar narrador y revisión. No permite combinar `status` con `completed` ni borrar una nota mediante `null`. Solo `achieved` representa que el hito ocurrió. |
| `update_story_context` | `{ kind: "story", id }` | `narrativeContext.<campo>` para los 14 campos de contexto de historia | Requiere revisión de historia y valor anterior exacto para cada campo cambiado. Conserva participantes y resto del contexto; el servidor vuelve a validar revisión y vínculos. Los campos siguen privados del narrador. Solo una propuesta por historia puede aplicarse por lote para evitar conflictos de revisión. |
| `update_story` | `{ kind: "story", id }` | `title`, `type`, `premise`, `stakes`, `narratorNotes`, `sharedSummary`, `narrativeContext.<campo>` y `narrativeContext.participants` | Requiere `expected.revision` y valor previo exacto de todos los campos modificados. Los participantes deben permanecer vinculados a la historia; API comprueba vínculos y revisión al escribir. No cambia estado, visibilidad, guion del narrador ni relaciones. El resumen compartido respeta la visibilidad existente y se señala en la vista previa. Una actualización por historia/lote. |
| `link_story_session` | `{ kind: "story", id }` | `sessionId` | Añade una sesión existente de esta crónica, con `expected.revision` y `expected.fields.sessionIds` exactos. Rechaza duplicados y conserva los demás vínculos; una sola escritura por revisión de historia. |
| `update_story_session_progress` | `{ kind: "story", id }` | `sessionId`, `progressNotes` | Solo altera la nota de progreso del vínculo ya existente. Exige revisión de historia y valores anteriores exactos de UUID/nota (incluido null). No cambia resumen, notas, estado ni relaciones de la sesión. |
| `update_story_status` | `{ kind: "story", id }` | `status`; además `resolution` y `confirmed: true` solo para completar | Usa transiciones de dominio: planned→active, planned/active/completed→archived, active→completed. Completar requiere resolución confirmada; no avanza hitos ni altera vínculos. |
| `update_story_participant` | `{ kind: "story", id }` | `participant.id`, `participant.kind` (`character`, `npc`, `organization`) y uno o más de los ocho campos `participant.*` | Requiere revisión de historia, `participant.exists` y valores anteriores exactos. El actor debe seguir vinculado a la historia; hace upsert de su perspectiva privada, conserva otras perspectivas y el resto del contexto. Solo una propuesta por historia por lote. No crea ni vincula actores. |
| `link_story_participant` | `{ kind: "story", id }` | `participant.id`, `participant.kind` (`character`, `npc`, `organization`) | Requiere revisión de historia y `expected.fields: [{field:"participant.linked",value:false}]`. El actor debe ser una entidad persistente activa de esta crónica. Conserva todas las demás relaciones de contexto y solo añade el vínculo; en una importación posterior se puede crear su perspectiva. |
| `create_npc` | `null` | `name`, `summary`, `narratorNotes`, `npcDossier` completo | Crea el recurso canónico y el vínculo privado en una transacción; solo narrador; detecta nombre duplicado; sin modelo PNJ antiguo; `playerVisible` vacío por defecto. |
| `create_resource` | `null` | `kind`, `name`, `summary`, `narratorNotes`, `metadata` | Crea `location`, `organization`, `artifact` o `document` y lo vincula privado al narrador; valida campos por tipo, evita duplicados activos del propietario y comprueba la localización superior. Los PNJ se crean con `create_npc`. |
| `update_resource` | `{ kind: "location" | "organization" | "artifact" | "document", id }` | `name`, `summary`, `narratorNotes` y campos tipados bajo `metadata.<dossier>.publicProfile`, `metadata.<dossier>.narrative`, `metadata.<dossier>.sharedFields`; las localizaciones también admiten `metadata.parentLocationId` | El UUID debe resolver a un recurso activo vinculado a esta crónica. Cada campo cambiado requiere su valor anterior en `expected.fields`. La interfaz vuelve a leerlo y muestra antes/después; el servidor compara `expectedUpdatedAt` de forma atómica y devuelve conflicto si hubo una edición concurrente. No cambia visibilidad, audiencia, propietario ni tipo. Para PNJ se usan las operaciones específicas. |
| `create_temporary_resource_slot` | `null` | `kind`, `label` | Requiere formato 1.4.0. Crea espacio reutilizable privado para uno de los tipos canónicos. No crea una identidad. Revisa duplicados por tipo/nombre. |
| `update_temporary_resource_slot` | `{ kind: "temporary_resource_slot", id }` | `label` | Requiere `expected.fields: [{field:"slot.label",value:<etiqueta actual>}]`; la API compara la etiqueta anterior atómicamente. No altera instancias ni recursos. |
| `instantiate_temporary_resource` | `{ kind: "temporary_resource_slot", id }` | `name`, `summary`, `narratorNotes`, `metadata`, `sessionIds`, `sceneIds`, `visibility`, `audienceUserIds` | Requiere valores esperados exactos `slot.kind` y `slot.activeInstanceId:null`. Solo crea en un espacio libre, con UUID canónico nuevo; valida sesiones/escenas en preparación y audiencia activa. La API vuelve a comprobar exclusión mutua y permisos. El JSON no crea/sube imágenes. Si se propone una escena, deben indicarse también sus sesiones. |
| `attach_temporary_resource` | `{ kind: "temporary_resource_instance", id }` | `sessionIds`, `sceneIds` | Requiere `expected.fields` con `instance.state:"IN_USE"`. Solo añade vínculos; no sustituye los ya existentes. La API valida pertenencia a crónica, estado de sesión y pertenencia de escenas. Para referenciar IDs nuevos, reexportar e importar en otro lote. |
| `release_temporary_resource` | `{ kind: "temporary_resource_instance", id }` | `state:"RELEASED"` | Requiere estado esperado `IN_USE`. La API impide liberar mientras haya sesiones en preparación. La instancia y su recurso quedan como historial inmutable; reutilizar el espacio crea otro UUID. |
| `promote_temporary_resource` | `{ kind: "temporary_resource_instance", id }` | `state:"PROMOTED"` | Requiere estado esperado `IN_USE`. Mantiene UUID, contenido y vínculos; pasa a recurso permanente. La API aplica transición condicional para que una acción concurrente no sobrescriba el estado. |
| `update_npc` | `{ kind: "npc", id }` | nombre, resumen, notas privadas, campos `narrative.<campo>` y campos individuales permitidos `npcDossier.<campo>` (salvo `playerVisible` y dossier completo) | Requiere `expected.updatedAt` más valor anterior exacto por cambio; la exportación 1.3.0 proporciona los valores de ficha editables, pero excluye `playerVisible` y metadatos desconocidos. PNJ activo y vinculado; escritura atómica por endpoint de crónica y validación canónica. Mantiene inalterada la lista `playerVisible`; la vista previa advierte si un campo mecánico modificado ya se comparte. |
| `update_npc_motivation` | `{ kind: "npc", id }` | solo `narrative.<campo>` | Exige igualmente `expected.updatedAt` y valores anteriores; limita el cambio a narrativa privada del PNJ. |
| `update_npc_mechanics` | `{ kind: "npc", id }` | `npcDossier.attributes`, `skills`, `disciplines`, `disciplineDetails`, `disciplineEntries`, `nature`, `vampiricState`, `skillSpecialties`, `advantages`, `rituals`, `influence`, `resources` | Exige `expected.updatedAt` y valor previo exacto de cada campo. La API vuelve a validar el recurso activo y la edición atómica; no cambia `playerVisible`, pero la revisión avisa si un campo actualizado está marcado para compartir con jugadores. Las puntuaciones NPC admiten escala estructural 0–10 sin aplicar el presupuesto de creación PJ. |
| `create_story` | `null` | `title`, `type`, `premise`, `stakes`, `narratorNotes`, `narrativeContext` | Crea historia `planned`, privada del narrador, con contexto en la misma escritura; detecta título duplicado. `narrativeContext.participants[]` es opcional, máx. 100, y admite UUID persistentes de personajes, PNJ u organizaciones. El servidor verifica en la misma transacción que cada referencia es de esta crónica, está activa y pertenece/está vinculada según las reglas existentes; si una falla, no crea historia ni vínculos. |
| `create_event` | `null` | `title`, `description`, `narratorNotes`, `narrativeTimeLabel`, `realDate`, `confirmed` | Exige `confirmed: true`; detecta título duplicado. No convierte planificación en cronología. |
| `record_consequence` | `{ kind: "story", id }` | `consequence` | Añade al campo de consecuencias confirmadas solo si coinciden revisión y contenido anterior; no sobrescribe la historia completa. |
| `resolve_clue` | `{ kind: "story", id }` | `state: "resolved"` | Exige tarjeta identificada y en estado `discovered`; preserva el resto del guion y comprueba revisión de la historia. |
| `update_knowledge_card` | `{ kind: "story", id }` | `knowledge.classification`, `knowledge.whoKnows`, `knowledge.knownBy`, `knowledge.references` | Requiere UUID de tarjeta, revisión de historia y valor anterior exacto de cada campo. Solo actualiza el conocimiento privado de una tarjeta `clue` o `document`; el servidor valida IDs vinculados a la crónica y preserva el resto del guion. Una propuesta por historia por lote. |
| `create_knowledge_card` | `{ kind: "story", id }` | `card.kind` (`clue` o `document`), `card.title`, `card.summary`, `card.narratorNote`, `card.resourceIds`, y campos `knowledge.*` permitidos | Requiere revisión de historia. Crea una tarjeta nueva en la guía existente (o una guía vacía), siempre `hidden`; conserva páginas, tarjetas y conexiones y admite vínculos a recursos/entidades ya existentes. Una propuesta por historia por lote. |
| `update_relationship` | `{ kind: "relationship", id }` | `label`, `relationType`, `direction`, `narrative.<campo>` | Escribe únicamente en el mapa privado del narrador y exige revisión más valores anteriores por campo. |
| `create_relationship` | `null` | `fromCardId`, `toCardId`, `relationType`, `direction`, `label`, `customColor`, `narrative.<campo>` | Requiere revisión del mapa privado y dos tarjetas preexistentes identificadas por UUID. Añade solo una conexión privada y vuelve a guardar con revisión atómica; no crea tarjetas ni publica al mapa compartido. |
| `create_global_history_entry` | `null` | título, período, fechas estructuradas, categoría, resumen, contenido, procedencia y etiquetas | Crea borrador `narrators_only`, sin vínculos a crónicas, referencias, imagen ni adjuntos. Fechas y contenido comparten validadores y límites con la historia global. No crea un suceso de crónica. |
| `update_global_history_entry` | `{ kind: "global_history_entry", id }` | mismos campos narrativos/fechas que creación | Requiere `expected.updatedAt` y valor anterior exacto de cada campo. Guardado atómico; conflicto devuelve 409. No admite `status`, `visibility`, `chronicleIds`, `references`, medios ni adjuntos. No edita sucesos de crónica. |
| `update_story_guide` | `{ kind: "story", id }` | `guide.actions` (1–30 acciones tipadas) | Requiere revisión actual de historia. Acciones 1.1: `add_page`, `update_page`, `add_card`, `update_card`, `move_card`, `add_connection`, `update_connection`, `add_appearance`, `move_appearance`, `link_resource`, `link_story`. Acciones 1.2: además `remove_connection` y `update_card.changes.state="resolved"`. Acciones 1.3: además `unlink_resource`. Conserva datos no mencionados; las expectativas comparan valores exactos. Las etiquetas de conexión pueden ser `""`; sus precondiciones conservan el valor literal exportado. Solo se puede retirar una conexión ya exportada si coinciden UUID, extremos, etiqueta y color; las tarjetas permanecen. `unlink_resource` retira solo la asociación indicada de una tarjeta existente que ya contiene ese UUID; el recurso canónico, sus notas/visibilidad y sus demás asociaciones permanecen intactos. Una rama superada se conserva marcando su tarjeta `resolved` y explicando el reemplazo en `narratorNote`; no se puede descubrir una tarjeta ni reabrir una resuelta mediante esta operación. Las tarjetas nuevas empiezan `hidden` y no aceptan dossier `knowledge`. No admite borrar páginas/tarjetas, desvincular historias ni reemplazar la guía completa. Cada referencia debe apuntar a entidades existentes en la exportación inicial; una página/tarjeta creada en la lista no puede ser referenciada por otra acción del mismo lote. Reexportar para continuar. Una propuesta de guion por historia/lote. |

### Ejemplos de ciclo temporal (propuestas 1.4.0)

Los UUID de ejemplo son ficticios: para un espacio o instancia existente deben copiarse de `temporaryResources[]` de la exportación privada 1.7.0. No se admiten nombres como sustituto de identificadores. Estas operaciones son independientes y requieren exportar/revisar/aprobar cada paso; no se pueden enlazar entidades creadas dentro del mismo lote.

Crear un espacio vacío:

```json
{
  "schema": "bloodkeeper.ai-proposals",
  "schemaVersion": "1.4.0",
  "chronicleId": "11111111-1111-4111-8111-111111111111",
  "sourceExport": { "schema": "bloodkeeper.ai-narrative-context", "schemaVersion": "1.7.0", "generatedAt": "2026-12-09T12:00:00.000Z" },
  "proposals": [{
    "clientId": "slot-1", "operation": "create_temporary_resource_slot", "target": null, "expected": null,
    "changes": [{ "field": "kind", "value": "npc" }, { "field": "label", "value": "TEMP — PNJ testigo" }]
  }]
}
```

Instanciar requiere el UUID del espacio y la precondición exacta de que está libre. Las sesiones y escenas deben existir en la crónica y seguir en preparación:

```json
{
  "schema": "bloodkeeper.ai-proposals", "schemaVersion": "1.4.0",
  "chronicleId": "11111111-1111-4111-8111-111111111111",
  "sourceExport": { "schema": "bloodkeeper.ai-narrative-context", "schemaVersion": "1.7.0", "generatedAt": "2026-12-09T12:00:00.000Z" },
  "proposals": [{
    "clientId": "identity-1", "operation": "instantiate_temporary_resource",
    "target": { "kind": "temporary_resource_slot", "id": "22222222-2222-4222-8222-222222222222" },
    "expected": { "fields": [{ "field": "slot.kind", "value": "npc" }, { "field": "slot.activeInstanceId", "value": null }] },
    "changes": [
      { "field": "name", "value": "Irene, testigo ficticia" },
      { "field": "summary", "value": "Identidad sintética para una escena de prueba." },
      { "field": "metadata", "value": { "npcDossier": { "playerVisible": [], "narrative": { "currentDesire": "Proteger un secreto inventado." } } } },
      { "field": "sessionIds", "value": ["33333333-3333-4333-8333-333333333333"] },
      { "field": "sceneIds", "value": ["44444444-4444-4444-8444-444444444444"] },
      { "field": "visibility", "value": "narrator_only" }
    ]
  }]
}
```

`attach_temporary_resource` apunta a `{kind:"temporary_resource_instance",id:<UUID de instancia>}`, espera `instance.state:"IN_USE"` y añade `sessionIds`/`sceneIds` existentes. Para terminar el uso, `release_temporary_resource` propone `{field:"state",value:"RELEASED"}`; la API lo bloquea si quedan sesiones abiertas. `promote_temporary_resource` cambia ese mismo campo a `PROMOTED` y conserva la identidad y los vínculos. Una etiqueta se cambia mediante `update_temporary_resource_slot`, con `expected.fields` igual a `[{"field":"slot.label","value":"etiqueta exportada"}]`; el endpoint compara el valor anterior atómicamente.

### Acciones de `update_story_guide`

Todas las acciones se aplican sobre una copia de la guía exportada y se guardan juntas con `expected.revision` de la historia. `expected` de una actualización debe contener exactamente los campos indicados y sus valores observados, incluidos `null` o cadena vacía cuando corresponda.

| Acción | Campos | Condición y efecto |
| --- | --- | --- |
| `add_page` | `page:{id,title}` | ID UUID nuevo; título 1–120 caracteres. Añade página. |
| `update_page` | `pageId, expected:{title}, changes:{title}` | Página preexistente; compara título exacto y lo cambia. |
| `add_card` | `card:{id,kind,title,summary?,narratorNote?,x,y,pageId?}` | UUID nuevo, tipo canónico, límites de texto/coordenadas; opcionalmente página ya exportada. Se crea `hidden`. |
| `update_card` | `cardId, expected:{campos cambiados}, changes:{title?,summary?,narratorNote?,pageId?}` | Cambios ordinarios 1.1. En 1.2 admite además `expected.state` y `changes.state:"resolved"` para cerrar una rama conservada, pero exige cambiar `narratorNote` por una explicación privada no vacía de qué alternativa la sustituye. No acepta `hidden` ni `discovered` como nuevo estado. |
| `move_card` | `cardId, expected:{x,y}, x,y` | Tarjeta preexistente; compara ambas coordenadas y aplica posición entre 0–5000. |
| `add_connection` | `connection:{id,from,to,label,color}` | UUID nuevo, extremos preexistentes distintos, etiqueta de hasta 120 caracteres (incluida `""`) y color canónico. |
| `update_connection` | `connectionId, expected:{campos cambiados}, changes:{from?,to?,label?,color?}` | Conexión preexistente; extremos resultantes deben ser tarjetas existentes y no duplicar otra conexión. Una etiqueta nueva modificada admite `""` y se recorta con `trim`; `expected` compara literalmente solo los campos cambiados y no se normaliza. Por tanto, `expected.label:" "` no coincide con una etiqueta exportada como `""`. |
| `remove_connection` | `connectionId, expected:{from,to,label,color}` | 1.2 o posterior. Elimina una conexión concreta si coincide toda su proyección exportada, incluso `label:""`; no elimina ni modifica las tarjetas. |
| `add_appearance` | `cardId, appearance:{pageId,sourcePageId,x,y}` | Tarjeta y páginas preexistentes; agrega una aparición/continuación sin duplicar la misma pareja de páginas. |
| `move_appearance` | `cardId,pageId,sourcePageId,expected:{x,y},x,y` | Aparición existente; comparación exacta y nueva posición acotada. |
| `link_resource` | `cardId,resourceId` | Tarjeta preexistente y recurso activo ya vinculado a la crónica; no crea ni resuelve recursos. |
| `unlink_resource` | `cardId,resourceId,expected:{linked:true}` | Solo 1.3. Requiere la asociación exacta en la guía exportada. También permite quitar un vínculo histórico cuyo recurso esté archivado o ya no aparezca en el catálogo activo, porque valida el UUID contra la tarjeta exportada, no contra el inventario activo. Quita únicamente ese UUID de `resourceIds` de esa tarjeta; no borra/reactiva el recurso ni cambia notas, visibilidad, asociaciones de otras tarjetas/escenas o metadatos. `expected` solo admite `{ "linked": true }`. No combinar con `link_resource`/`unlink_resource` repetido para la misma pareja tarjeta-recurso en una propuesta. |
| `link_story` | `cardId,storyLink:{id,storyId,cardId?,label}` | Tarjeta e historia destino existentes; tarjeta destino opcional también preexistente. |

No se permiten referencias a IDs de páginas/tarjetas añadidas dentro del mismo `guide.actions`, ni dependencias entre propuestas del mismo lote. Tras crear, hay que reexportar antes de vincular o añadir apariciones/conexiones. El importador presenta la acción y su resultado para aprobación manual; un conflicto bloquea toda la actualización de esa historia.

Ejemplo válido (los UUID y valores de `expected` deben copiarse de la exportación privada; no se deben reutilizar estos identificadores de muestra):

<!-- ai-proposal-example: guide-v1.3 -->

```json
{
  "schema": "bloodkeeper.ai-proposals",
  "schemaVersion": "1.3.0",
  "chronicleId": "11111111-1111-4111-8111-111111111111",
  "sourceExport": {
    "schema": "bloodkeeper.ai-narrative-context",
    "schemaVersion": "1.6.0",
    "generatedAt": "2026-12-06T12:00:00.000Z"
  },
  "proposals": [
    {
      "clientId": "guide-close-superseded-branch",
      "operation": "update_story_guide",
      "target": { "kind": "story", "id": "22222222-2222-4222-8222-222222222222" },
      "expected": { "revision": 12 },
      "changes": [
        {
          "field": "guide.actions",
          "value": [
            {
              "type": "update_card",
              "cardId": "33333333-3333-4333-8333-333333333333",
              "expected": { "state": "discovered", "narratorNote": "" },
              "changes": { "state": "resolved", "narratorNote": "Rama superada por la alternativa documentada en la historia." }
            },
            {
              "type": "remove_connection",
              "connectionId": "55555555-5555-4555-8555-555555555555",
              "expected": {
                "from": "33333333-3333-4333-8333-333333333333",
                "to": "44444444-4444-4444-8444-444444444444",
                "label": "conduce a",
                "color": "rose"
              }
            },
            {
              "type": "unlink_resource",
              "cardId": "33333333-3333-4333-8333-333333333333",
              "resourceId": "77777777-7777-4777-8777-777777777777",
              "expected": { "linked": true }
            }
          ]
        }
      ]
    }
  ]
}
```

Una tarjeta de conocimiento que referencia una escena se crea en una importación sucesiva, usando un UUID de escena ya exportado y perteneciente a una sesión vinculada a la historia:

<!-- ai-proposal-example: knowledge-scene-reference -->

```json
{
  "schema": "bloodkeeper.ai-proposals",
  "schemaVersion": "1.0.0",
  "chronicleId": "11111111-1111-4111-8111-111111111111",
  "sourceExport": {
    "schema": "bloodkeeper.ai-narrative-context",
    "schemaVersion": "1.6.0",
    "generatedAt": "2026-12-06T12:05:00.000Z"
  },
  "proposals": [
    {
      "clientId": "knowledge-card-for-existing-scene",
      "operation": "create_knowledge_card",
      "target": { "kind": "story", "id": "22222222-2222-4222-8222-222222222222" },
      "expected": { "revision": 13 },
      "changes": [
        { "field": "card.kind", "value": "clue" },
        { "field": "card.title", "value": "La marca en el umbral" },
        { "field": "knowledge.references", "value": [
          { "kind": "scene", "id": "66666666-6666-4666-8666-666666666666" }
        ] }
      ]
    }
  ]
}
```

La referencia a `scene` se prevalida contra escenas cargadas de sesiones que ya pertenecen a la historia; la API vuelve a comprobar pertenencia a la crónica. Escenas no vinculadas o UUIDs inválidos bloquean la propuesta sin escribir.

Los campos narrativos de PNJ admitidos son `personality`, `valuesPrinciples`, `knownInformation`, `falseBeliefs`, `unknownInformation`, `ambition`, `currentDesire`, `deeperMotivation`, `internalConflict`, `interests`, `hiddenInterests`, `fears`, `loyalties`, `personalLimits`, `vulnerabilities`, `currentPlan`, `nextMove`, `actionConditions`, `threatResponse`, `speakingStyle`, `mannerisms`, `attitudeToPlayers`, `canOffer` y `asksInReturn`. Son datos del dossier privado y no se incluyen en proyecciones de jugador.

`create_npc.npcDossier` admite los campos del formulario canónico: `alias`, `clan`, `generation`, `sire`, `sect`, `title`, `territory`, `domain`, `faction`, `influence`, `resources`, `traits[]`, `disciplines[]`, `disciplineDetails[]` (`name`, nullable `rating` 1–10, `powers[]`), `disciplineEntries[]`, `allies[]`, `rivals[]`, `history`, `attributes`, `skills`, `nature`, `vampiricState`, `skillSpecialties[]`, `advantages[]`, `rituals[]`, `narrative` y `playerVisible[]`. NPC attributes and skills use a structural 0–10 range and all 27 canonical skills; this is intentionally independent of player-character creation budgets. `influence`, `resources`, advantage ratings and other mechanical maxima follow their field-specific validators. The importer accepts the 24 narrative fields in `npcDossier.narrative`. `playerVisible` only accepts allowlisted public fields and defaults to empty.

En `create_story.narrativeContext`, se aceptan estos campos opcionales de texto (cada uno nulo o de hasta 4000 caracteres): `apparentObjective`, `hiddenTruth`, `conflictOrigin`, `conflictMotivation`, `opposingInterests`, `hiddenIntentions`, `beneficiaries`, `atRisk`, `inactionConsequences`, `pendingRevelations`, `resolutionConditions`, `currentState`, `plannedNextMoves` y `confirmedConsequences`. Puede incluir `participants[]` de hasta 100 elementos `{kind,id,role,objective,motivation,hiddenInterest,knownInformation,hiddenInformation,willingness,participationStatus}`; `kind` es `character`, `npc` u `organization`, `id` UUID persistente, cada texto opcional admite hasta 4000 caracteres, y no se permiten IDs repetidos. La transacción del servidor comprueba todos los actores y crea los enlaces; no los resuelve por nombre. Para actualizar participantes dentro de una historia existente use `update_story` solo con actores ya enlazados, o `update_story_participant` para cambiar una perspectiva individual con `participant.exists` y valores previos. Los ocho campos permanecen privados.

`update_story` exige `expected.revision` y `expected.fields` uno por cada `changes[].field`. `sharedSummary` puede ser visible según la visibilidad vigente de la historia; la propuesta no puede cambiar esa visibilidad. El conjunto permitido no incluye `status`, `visibility`, `narratorGuide` ni relaciones de la historia.

`create_session` acepta número de sesión (entero no negativo o `null`), título, fecha real, notas privadas, objetivo, resumen planificado y contexto de sesión. El contexto permite `openingHook`, `startingSituation`, `plannedRevelations`, `keyConflicts`, `importantDecisions`, `possibleClosures`, `confirmedEvents`, `consequences` y `openThreads` (texto nulo u opcional hasta 4000 caracteres). La sesión creada siempre queda en preparación, con `summary: null`; `status` y resumen de resultados no son admitidos en creación. `update_session` sí puede cambiar `summary` con revisión y valores previos, pero no cambia estado de sesión.

Las operaciones de historia global admiten `title` (1–160), `periodLabel` (máx. 120), `startYear`/`endYear` (entero entre −100000 y 100000 o `null`), mes (1–12), día (1–31), categorías `event|era|person|organization|place|other`, `summary` (máx. 1000), `content` (máx. 20000), `sourceKind` `canon|custom|alternate`, y hasta 20 etiquetas de 1–40 caracteres. Año es obligatorio para mes/día; mes y día se indican juntos; se valida calendario, intervalo y fechas bisiestas. Al crear, la interfaz fuerza borrador/solo narradores y listas vacías de relaciones y medios. Al actualizar, `expected.updatedAt` debe acompañar valores anteriores exactos; nunca se pueden alterar publicación, visibilidad o vínculos mediante el importador.

`create_resource` admite estos metadatos: para `location`, `metadata.parentLocationId` opcional (nulo o UUID de una localización activa ya vinculada a esta crónica) y `metadata.locationDossier`; para `organization`, `metadata.organizationDossier`; para `artifact`, `metadata.artifactDossier`; y para `document`, `metadata.documentDossier`. Cada dossier tiene `publicProfile`, `narrative` y `sharedFields[]`. Las listas cerradas de campos exactos están en la sección «Dossiers de localización, artefacto y documento» de `BLOODKEEPER_AI_SCHEMA.md`, junto a la sección de organizaciones. `sharedFields` solo admite claves de `publicProfile` para el tipo y, si se omite, queda vacío; `narrative` nunca se puede compartir. El importador rechaza metadatos desconocidos o de otro tipo. Los archivos adjuntos e imágenes se gestionan por separado y no forman parte del JSON de propuestas.

`update_resource` usa el UUID del elemento `resources[]` de la exportación privada. Los campos de dossier se expresan como rutas completas, por ejemplo `metadata.locationDossier.narrative.trueHistory` o `metadata.documentDossier.publicProfile.attributedAuthor`; el valor esperado usa la misma ruta. `sharedFields` se cambia como lista completa y solo puede incluir campos `publicProfile` del tipo correspondiente. La revisión advierte claramente que esto modifica qué campos públicos ven los jugadores; los campos narrativos nunca se comparten por esta operación. Se bloquean campos desconocidos, campos cruzados entre tipos, cambios de audiencia/permisos del vínculo y cambios de tipo. La API exige que la edición siga vinculada a la crónica y aplica control optimista por `updatedAt`; ante conflicto el narrador debe volver a exportar y revisar.

`record_consequence`, `resolve_clue`, `update_knowledge_card`, `update_story`, `update_story_context`, `update_story_participant` y `update_relationship` requieren `expected.revision` y valores exactos en `expected.fields`; una revisión obsoleta bloquea la propuesta. Las operaciones de creación aditivas (`create_knowledge_card`, `link_story_participant`, `create_world_move`, `create_relationship`) también requieren revisión de su contenedor; la escritura se vuelve a guardar con esa revisión. `update_global_history_entry` usa `expected.updatedAt` además de los valores previos; la API hace el compare-and-update atómico. `update_story_context` solo modifica campos privados de trasfondo y conserva participantes. `update_story_participant` conserva otras perspectivas. `link_story_session` agrega con revision-guard y comprobación de lista actual; `update_story_session_progress` conserva la sesión y modifica solo `progressNotes`; `update_story_status` invoca las transiciones/endpoints de dominio y no altera hitos. `update_knowledge_card` conserva el resto del conocimiento y guion. `update_relationship` solo modifica el mapa privado propio. Las propuestas que comparten revisión de historia/mapa/pizarra deben aplicarse y revisarse de una en una; los lotes no son transacciones y no se permiten referencias temporales a IDs aún no creados.

Las escenas admiten `create_scene` con sus campos narrativos y operativos (`purpose`, `narrativePhase`, `intensity` y `narrativeContext`, incluido `readAloud` hasta 6.000 caracteres; los demás textos, hasta 2.000 y con límite total del objeto de 20.000). `update_scene` permite además proponer `completed` de forma explícita. En Director Desk existe también un control manual de escena realizada/pendiente con contador; usa actualización revisionada, conserva todos los demás campos y recarga ante conflicto. Los UUID de los recursos ya vinculados se exportan para `link_resources`; como no se admiten referencias temporales dentro del mismo lote, para vincular una escena recién creada hay que volver a exportar y proponer el vínculo en una importación sucesiva. Un recurso o entidad inaccesible se bloquea, no se crea ni se resuelve por nombre automáticamente. No se escribe nada al abrir o validar el archivo; solo las propuestas seleccionadas y aprobadas por el narrador se envían a los endpoints existentes. Si se seleccionan varias y alguna falla, cada resultado se informa por separado; los éxitos anteriores no se revierten automáticamente.

La aplicación registra cada lote seleccionado y el resultado individual en una auditoría privada del narrador. Los errores se registran como códigos, no se conserva el mensaje libre del servidor. Para actualizaciones con precondición `updatedAt`, la auditoría guarda también la marca de tiempo devuelta por el servidor tras la escritura. Puede descargarse una propuesta de recuperación para actualizaciones aplicadas con valores anteriores completos y una revisión posterior; esta propuesta debe revisarse y aprobarse como cualquier otra. No hay rollback automático. Creaciones y operaciones aditivas requieren corrección manual; un cambio posterior del recurso bloquea la recuperación para evitar sobrescrituras.

Tampoco se fusionan propuestas por nombre ni se crean recursos no solicitados al vincular: referencias ausentes o ambiguas se bloquean. Las tarjetas de pista/documento pueden guardar `knowledge.knownBy[]` con referencias a actores vinculados (`kind`, UUID `id`, `state`); los estados son `knows`, `suspects`, `misled` y `unaware`. También admiten `knowledge.references[]` (`kind`, UUID `id`) para personajes, PNJ, lugares, sucesos, otras historias, sesiones y escenas; el servidor comprueba que cada ID pertenece al contexto narrativo de la misma crónica. Los recursos, documentos y artefactos continúan usando `resourceIds`, y las tarjetas pueden cruzar historias con `storyLinks`. Se conserva `whoKnows` como texto libre legado y no se convierte automáticamente a referencias estructuradas.

## Cobertura y límites de verificación

Hay pruebas de contrato/parser y de las rutas de importación implementadas; esto no equivale a una prueba end-to-end exhaustiva de todas las operaciones, permisos, conflictos y tamaños de pantalla. La auditoría persiste el lote y los resultados de forma privada, pero no ofrece idempotencia global ni rollback del lote. La recuperación se propone como una nueva escritura revisionada y puede ser rechazada ante cambios concurrentes.

### Concurrencia de hitos narrativos

En `update_story_milestone`, `expected.revision` identifica la revisión de la historia contenedora (`stories[].revision`), no la revisión propia del hito (`milestones[].revision`). El JSON privado exporta esa revisión de historia. El importador la compara al presentar la propuesta y vuelve a comprobarla inmediatamente antes de guardar; la API recibe `expectedRevision` de la historia. Los valores del hito que deban seguir intactos se expresan por separado en `expected.fields`.

### Structured scene roll suggestions

For `create_scene` and `update_scene`, `narrativeContext.suggestedRolls` remains a bounded string for compatibility with existing exports and proposals. Agents may encode up to eight executable suggestions as a JSON array inside that string. Legacy items retain `title`, `pool` (1–30), `hunger` (0–5 and no greater than pool), optional `difficulty` (1–10), optional `description` (max 160 characters), and optional `visibility` (`private` or `contextual`; defaults to private). Alternatively, an actor-linked item has `title`, `actorKind` (`npc` or `character`), `actorId` (exported UUID), canonical `attributeKey`, and optionally one of `skillKey` or `disciplineKey`, plus optional `specialty` (descriptive only), `modifier` (−20…20), `reserveHint` (informational only), `difficulty`, `description`, and `visibility`. Example:

```json
[{"title":"Seguir el rastro","actorKind":"npc","actorId":"<NPC_UUID_FROM_EXPORT>","attributeKey":"wits","skillKey":"investigation","specialty":"Archivos portuarios","modifier":1,"reserveHint":4,"difficulty":3,"visibility":"private"}]
```

When selected, BloodKeeper re-reads the current linked NPC or character and calculates the pool from the current attribute plus skill or discipline and modifier. Missing scores or unresolved nature stop preparation with an explicit message; specialty and reserveHint never create automatic bonuses. The Narrator can adjust pool/Hunger in the existing manual 3D dice panel. Import never rolls dice. Old JSON arrays and legacy free-text suggestions remain compatible.

```json
[{"title":"Descubrir la trampa","pool":4,"hunger":2,"difficulty":3,"description":"Astucia + Investigación"}]
```

The UI only exposes valid structures as actions. Importing or opening a scene never rolls dice automatically; the narrator explicitly launches each action through the existing DiceRollPanel and reviews its prepared pool first. Plain-text legacy values stay reference-only. Do not infer missing scores or convert invalid text to a roll.

For `update_npc`, one proposal may combine identity fields (`name`, `summary`, `narratorNotes`) with multiple individual `npcDossier.*` fields. `expected.updatedAt` remains exact; `expected.fields` contains one exact previous value for each changed field. Compound JSON values are compared structurally with key-order-independent object comparison in both review and write-time revalidation. `playerVisible` is not writable and is preserved.

## Adenda vigente: cronología de crónica (propuestas 1.6.0 / exportación 1.9.0)

Esta adenda prevalece sobre las descripciones históricas de acontecimientos. Se aceptan propuestas 1.0.0–1.6.0 y exportaciones 1.0.0–1.9.0; las operaciones nuevas requieren sobre 1.6.0 y origen 1.9.0. Solo el Narrador puede aprobarlas. La API vuelve a comprobar autorización, pertenencia a crónica, privacidad, referencias y revisiones. No se admiten referencias a entidades creadas dentro del mismo lote.

La exportación privada 1.9.0 contiene `events[]` con los campos del suceso, estado, visibilidad, audiencia, `revision` y `timelineRevision`. Cada `relations` contiene UUID lists para `characterIds`, `npcIds`, `locationIds`, `resourceIds`, `organizationIds`, `artifactIds`, `documentIds`, `otherResourceIds`, `storyIds`, `sessionIds`, `sceneIds` y `revision`; esta revisión debe coincidir con la del evento. Solo se usan IDs persistentes, no nombres.

| Operación | Precondición y cambios |
|---|---|
| `create_event` | `target:null` y `expected:null`. Campos: `title`, `description`, `narratorNotes`, `narrativeTimeLabel`, `realDate`, `confirmed:true`, `visibility`, `audienceUserIds`. Solo sucesos confirmados. `selected_players` requiere 1–100 UUID distintos de jugadores activos; las demás visibilidades requieren audiencia vacía. |
| `update_event` | Target evento existente; `expected.revision` y valor previo exacto de cada cambio. Solo texto, fecha y etiqueta temporal. Conflicto si cambió el evento. |
| `reorder_event` | `timelineOrder` entero válido en la lista activa; revisión del evento y valores previos de `timelineOrder` y `timelineRevision`. La API reordena atómicamente y rechaza el estado concurrente obsoleto. |
| `link_event_entities` / `unlink_event_entities` | Campos `add.<kind>` / `remove.<kind>`, con listas UUID; `expected.fields` contiene las listas completas actuales `relations.<kind>`. Tipos admitidos: personajes, PNJ, lugares, recursos tipados, sesiones y escenas. Se conserva lo no mencionado; la API valida mismo propietario/crónica, estado y tipo. |
| `link_story_event` / `unlink_story_event` | `changes:[{field:"storyId",value:"UUID"}]` y lista anterior exacta `relations.storyIds`. Solo historias existentes de la misma crónica. |
| `update_event_visibility` | Actualiza conjuntamente `visibility` y `audienceUserIds`, con valores anteriores exactos. `selected_players` exige audiencia no vacía; otros modos, audiencia vacía. No hace públicas las notas del Narrador. |
| `archive_event` / `restore_event` | Transición esperada `active`↔`archived` con revisión actual. Es archivado reversible, no borrado; se preservan los UUID y vínculos. |

El importador recarga evento y relaciones antes de escribir; las relaciones completas usan una revisión condicional del evento y se vuelven a leer después. El reordenamiento compara `timelineRevision` global para detectar cambios en otros acontecimientos. Las respuestas HTTP privadas usan `Cache-Control: private, no-store`. El jugador solo recibe sucesos permitidos, sin notas privadas ni audiencia; sucesos no autorizados no se revelan.

Las versiones anteriores siguen siendo válidas para sus operaciones originales. Para una operación de cronología nueva: reexportar, conservar `sourceExport.schemaVersion` y `generatedAt` reales, crear un sobre 1.6.0, revisar y aprobar. Si hay conflicto, no reintentar a ciegas: exportar de nuevo y reconstruir la propuesta.
