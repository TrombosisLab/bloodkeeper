# SPEC-076 — Formato y revisión de propuestas narrativas de IA

## Alcance

Este documento define el formato de intercambio para propuestas narrativas. La aplicación valida, previsualiza y permite aprobar por separado las operaciones habilitadas; no se conecta a proveedores de IA. La IA propone datos; BloodKeeper conserva la autoridad canónica y el narrador decide qué se escribe.

La entrada de referencia es la exportación privada `bloodkeeper.ai-narrative-context` 1.2.0 descrita en [BLOODKEEPER_AI_SCHEMA.md](../BLOODKEEPER_AI_SCHEMA.md); se mantiene lectura compatible de 1.0.0 y 1.1.0. Sus identificadores de base de datos son referencias persistentes; `S1`, `GN1-T1` y otras etiquetas Markdown son solo referencias locales y no sirven para resolver entidades. Con selección completa, el JSON privado enumera en `resources[]` todas las fichas activas vinculadas a la crónica —PNJ, localizaciones, organizaciones, artefactos y documentos—, aunque no estén citadas en un guion o movimiento del mundo. Una selección parcial registra su alcance y opciones en la raíz `selection`; una entidad omitida por filtro no debe interpretarse como inexistente. Cada ficha incluida conserva su UUID para permitir propuestas posteriores dirigidas a esa entidad; los PNJ también aparecen en `narratorNpcs[]` con el mismo UUID y su proyección narrativa permitida. `sessions[]` incluye el UUID y revisión actual de cada sesión incluida para propuestas revisionadas. Si se activan capacidades mecánicas de PJ, `playerCharacters[]` contiene la proyección privada descrita en el contrato 1.2; el importador no permite modificar fichas de PJ.

## Sobre de propuesta v1

El archivo de propuestas usa `schema: "bloodkeeper.ai-proposals"` y `schemaVersion: "1.0.0"`, con:

| Campo | Tipo | Propósito |
| --- | --- | --- |
| `schema` | literal | Debe ser `bloodkeeper.ai-proposals`. |
| `schemaVersion` | literal | Debe ser `1.0.0`. |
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

- El esquema de exportación `bloodkeeper.ai-narrative-context` 1.0.0 permanece de solo lectura y no cambia por definir estas propuestas.
- `whoKnows` de pistas es texto libre en v1; no se puede inferir de ahí un ID de personaje ni una revelación confirmada.
- Los movimientos del mundo propuestos o planificados y las escenas pendientes no se convierten automáticamente en sucesos realizados.
- `sourceExport.generatedAt` solo activa un aviso visual a partir de 14 días; no prueba que el contenido siga vigente. La comparación de revisión/valores anteriores solo está disponible y es obligatoria en las operaciones cuyo contrato la exige; no todas las propuestas llevan esos datos.
- El catálogo y los límites de esta sección describen el importador implementado. Cualquier ampliación o cambio incompatible deberá revisarse, versionarse y cubrirse con pruebas de permisos, privacidad e integración antes de declararse soportado.

## Alcance implementado del importador

La interfaz está disponible únicamente para el narrador desde el Resumen de la crónica. El archivo se lee localmente en el navegador; BloodKeeper no almacena el archivo ni lo envía a un servicio externo. El límite es 1 MiB y 50 propuestas. Cada propuesta comienza sin aprobar. La vista previa muestra el cambio y el motivo proporcionado, tratado siempre como texto no fiable.

| Operación habilitada | Target | Campos admitidos en `changes` | Salvaguardas |
| --- | --- | --- | --- |
| `create_scene` | `null` | `sessionId`, `title`, `purpose`, `narrativePhase`, `intensity`, `narrativeContext` | Solo sesión de esta crónica en preparación; título duplicado en la sesión bloquea la propuesta; escena nueva queda pendiente. |
| `update_scene` | `{ kind: "scene", id }` | `sessionId`, `title`, `purpose`, `narrativePhase`, `intensity`, `narrativeContext.<campo>` | Solo escena de una sesión de esta crónica en preparación. Exige revisión y valor anterior exacto de cada campo modificado; preserva campos no modificados y estado pendiente/completado. El servidor aplica la revisión de escena y bloquea conflictos. |
| `create_session` | `null` | `sessionNumber`, `title`, `realDate`, `narratorNotes`, `objective`, `plannedSummary`, `narrativeContext` | Crea siempre en `preparation`; no admite `status` ni `summary` realizado. Comprueba número duplicado. La planificación se conserva en `objective`, `plannedSummary` y contexto; no registra una sesión jugada. |
| `update_session` | `{ kind: "session", id }` | `sessionNumber`, `title`, `realDate`, `summary`, `narratorNotes`, `objective`, `plannedSummary`, `narrativeContext.<campo>` | Exige revisión de sesión y valor anterior exacto para cada campo modificado. `summary` es registro de lo sucedido; `plannedSummary`, `confirmedEvents`, `consequences` y `openThreads` mantienen sus significados separados. No permite cambiar `status` ni relaciones. El endpoint aplica `expectedRevision` atómicamente; ante conflicto hay que volver a exportar. Solo una propuesta por sesión por lote. |
| `update_world_move` | `{ kind: "world_move", id }` | Campos permitidos bajo `worldMove.*`, incluido `status` y `clock` | `expected.revision` es la revisión de toda la pizarra privada exportada; exige valor previo exacto por campo. Solo actualiza el movimiento de una nota existente. El guardado de pizarra es atómico y revisionado; no crea sucesos ni avanza relojes automáticamente. Solo una propuesta por pizarra/lote. |
| `link_resources` | `{ kind: "scene", id }` | `sessionId`, `resourceId`, `resourceKind` | Comprueba sesión y escena; requiere recurso activo vinculado a la crónica y evita vínculo duplicado. El servidor vuelve a validar propietario, pertenencia y estado al guardar. |
| `update_story_milestone` | `{ kind: "story", id }` | `milestone.key`, `milestone.status` (`planned`, `achieved`, `discarded`, `modified`) o `milestone.completed` (compatibilidad antigua), `milestone.note` | Exige revisión esperada del hito y comprueba valores esperados opcionales; el endpoint vuelve a validar narrador y revisión. No permite combinar `status` con `completed` ni borrar una nota mediante `null`. Solo `achieved` representa que el hito ocurrió. |
| `update_story_context` | `{ kind: "story", id }` | `narrativeContext.<campo>` para los 14 campos de contexto de historia | Requiere revisión de historia y valor anterior exacto para cada campo cambiado. Conserva participantes y resto del contexto; el servidor vuelve a validar revisión y vínculos. Los campos siguen privados del narrador. Solo una propuesta por historia puede aplicarse por lote para evitar conflictos de revisión. |
| `update_story` | `{ kind: "story", id }` | `title`, `type`, `premise`, `stakes`, `narratorNotes`, `sharedSummary`, `narrativeContext.<campo>` y `narrativeContext.participants` | Requiere `expected.revision` y valor previo exacto de todos los campos modificados. Los participantes deben permanecer vinculados a la historia; API comprueba vínculos y revisión al escribir. No cambia estado, visibilidad, guion del narrador ni relaciones. El resumen compartido respeta la visibilidad existente y se señala en la vista previa. Una actualización por historia/lote. |
| `update_story_participant` | `{ kind: "story", id }` | `participant.id`, `participant.kind` (`character`, `npc`, `organization`) y uno o más de los ocho campos `participant.*` | Requiere revisión de historia, `participant.exists` y valores anteriores exactos. El actor debe seguir vinculado a la historia; hace upsert de su perspectiva privada, conserva otras perspectivas y el resto del contexto. Solo una propuesta por historia por lote. No crea ni vincula actores. |
| `create_npc` | `null` | `name`, `summary`, `narratorNotes`, `npcDossier` completo | Crea el recurso canónico y el vínculo privado en una transacción; solo narrador; detecta nombre duplicado; sin modelo PNJ antiguo; `playerVisible` vacío por defecto. |
| `create_resource` | `null` | `kind`, `name`, `summary`, `narratorNotes`, `metadata` | Crea `location`, `organization`, `artifact` o `document` y lo vincula privado al narrador; valida campos por tipo, evita duplicados activos del propietario y comprueba la localización superior. Los PNJ se crean con `create_npc`. |
| `update_resource` | `{ kind: "location" | "organization" | "artifact" | "document", id }` | `name`, `summary`, `narratorNotes` y campos tipados bajo `metadata.<dossier>.publicProfile`, `metadata.<dossier>.narrative`, `metadata.<dossier>.sharedFields`; las localizaciones también admiten `metadata.parentLocationId` | El UUID debe resolver a un recurso activo vinculado a esta crónica. Cada campo cambiado requiere su valor anterior en `expected.fields`. La interfaz vuelve a leerlo y muestra antes/después; el servidor compara `expectedUpdatedAt` de forma atómica y devuelve conflicto si hubo una edición concurrente. No cambia visibilidad, audiencia, propietario ni tipo. Para PNJ se usan las operaciones específicas. |
| `update_npc` | `{ kind: "npc", id }` | nombre, resumen, notas privadas, campos `narrative.<campo>` y campos individuales permitidos `npcDossier.<campo>` (salvo `playerVisible` y dossier completo) | Requiere `expected.updatedAt` más valor anterior exacto por cambio. PNJ activo y vinculado; escritura atómica por endpoint de crónica y validación canónica. Mantiene inalterada la lista `playerVisible`; la vista previa advierte si un campo mecánico modificado ya se comparte. |
| `update_npc_motivation` | `{ kind: "npc", id }` | solo `narrative.<campo>` | Exige igualmente `expected.updatedAt` y valores anteriores; limita el cambio a narrativa privada del PNJ. |
| `update_npc_mechanics` | `{ kind: "npc", id }` | `npcDossier.attributes`, `skills`, `disciplines`, `disciplineDetails`, `influence`, `resources` | Exige `expected.updatedAt` y valor previo exacto de cada campo. La API vuelve a validar el recurso activo y la edición atómica; no cambia `playerVisible`, pero la revisión avisa si un campo actualizado está marcado para compartir con jugadores. |
| `create_story` | `null` | `title`, `type`, `premise`, `stakes`, `narratorNotes`, `narrativeContext` | Crea historia `planned`, privada del narrador, con contexto en la misma escritura; detecta título duplicado. `narrativeContext.participants[]` es opcional, máx. 100, y admite UUID persistentes de personajes, PNJ u organizaciones. El servidor verifica en la misma transacción que cada referencia es de esta crónica, está activa y pertenece/está vinculada según las reglas existentes; si una falla, no crea historia ni vínculos. |
| `create_event` | `null` | `title`, `description`, `narratorNotes`, `narrativeTimeLabel`, `realDate`, `confirmed` | Exige `confirmed: true`; detecta título duplicado. No convierte planificación en cronología. |
| `record_consequence` | `{ kind: "story", id }` | `consequence` | Añade al campo de consecuencias confirmadas solo si coinciden revisión y contenido anterior; no sobrescribe la historia completa. |
| `resolve_clue` | `{ kind: "story", id }` | `state: "resolved"` | Exige tarjeta identificada y en estado `discovered`; preserva el resto del guion y comprueba revisión de la historia. |
| `update_knowledge_card` | `{ kind: "story", id }` | `knowledge.classification`, `knowledge.whoKnows`, `knowledge.knownBy`, `knowledge.references` | Requiere UUID de tarjeta, revisión de historia y valor anterior exacto de cada campo. Solo actualiza el conocimiento privado de una tarjeta `clue` o `document`; el servidor valida IDs vinculados a la crónica y preserva el resto del guion. Una propuesta por historia por lote. |
| `update_relationship` | `{ kind: "relationship", id }` | `label`, `relationType`, `direction`, `narrative.<campo>` | Escribe únicamente en el mapa privado del narrador y exige revisión más valores anteriores por campo. |
| `create_global_history_entry` | `null` | título, período, fechas estructuradas, categoría, resumen, contenido, procedencia y etiquetas | Crea borrador `narrators_only`, sin vínculos a crónicas, referencias, imagen ni adjuntos. Fechas y contenido comparten validadores y límites con la historia global. No crea un suceso de crónica. |
| `update_global_history_entry` | `{ kind: "global_history_entry", id }` | mismos campos narrativos/fechas que creación | Requiere `expected.updatedAt` y valor anterior exacto de cada campo. Guardado atómico; conflicto devuelve 409. No admite `status`, `visibility`, `chronicleIds`, `references`, medios ni adjuntos. No edita sucesos de crónica. |

Los campos narrativos de PNJ admitidos son `personality`, `valuesPrinciples`, `knownInformation`, `falseBeliefs`, `unknownInformation`, `ambition`, `currentDesire`, `deeperMotivation`, `internalConflict`, `interests`, `hiddenInterests`, `fears`, `loyalties`, `personalLimits`, `vulnerabilities`, `currentPlan`, `nextMove`, `actionConditions`, `threatResponse`, `speakingStyle`, `mannerisms`, `attitudeToPlayers`, `canOffer` y `asksInReturn`. Son datos del dossier privado y no se incluyen en proyecciones de jugador.

`create_npc.npcDossier` admite los campos del formulario canónico: `alias`, `clan`, `generation`, `sire`, `sect`, `title`, `territory`, `domain`, `faction`, `influence`, `resources`, `traits[]`, `disciplines[]`, `disciplineDetails[]` (`name`, `rating`, `powers[]`), `allies[]`, `rivals[]`, `history`, `attributes`, `skills`, `narrative` y `playerVisible[]`. Los valores mecánicos se validan de 0 a 5 (rating de disciplina de 1 a 5); atributos y habilidades aceptan únicamente las claves V5 usadas por el formulario. El importador admite asimismo los 24 campos narrativos indicados arriba dentro de `npcDossier.narrative`. La lista `playerVisible` solo admite campos públicos permitidos y, si se omite, queda vacía.

En `create_story.narrativeContext`, se aceptan estos campos opcionales de texto (cada uno nulo o de hasta 4000 caracteres): `apparentObjective`, `hiddenTruth`, `conflictOrigin`, `conflictMotivation`, `opposingInterests`, `hiddenIntentions`, `beneficiaries`, `atRisk`, `inactionConsequences`, `pendingRevelations`, `resolutionConditions`, `currentState`, `plannedNextMoves` y `confirmedConsequences`. Puede incluir `participants[]` de hasta 100 elementos `{kind,id,role,objective,motivation,hiddenInterest,knownInformation,hiddenInformation,willingness,participationStatus}`; `kind` es `character`, `npc` u `organization`, `id` UUID persistente, cada texto opcional admite hasta 4000 caracteres, y no se permiten IDs repetidos. La transacción del servidor comprueba todos los actores y crea los enlaces; no los resuelve por nombre. Para actualizar participantes dentro de una historia existente use `update_story` solo con actores ya enlazados, o `update_story_participant` para cambiar una perspectiva individual con `participant.exists` y valores previos. Los ocho campos permanecen privados.

`update_story` exige `expected.revision` y `expected.fields` uno por cada `changes[].field`. `sharedSummary` puede ser visible según la visibilidad vigente de la historia; la propuesta no puede cambiar esa visibilidad. El conjunto permitido no incluye `status`, `visibility`, `narratorGuide` ni relaciones de la historia.

`create_session` acepta número de sesión (entero no negativo o `null`), título, fecha real, notas privadas, objetivo, resumen planificado y contexto de sesión. El contexto permite `openingHook`, `startingSituation`, `plannedRevelations`, `keyConflicts`, `importantDecisions`, `possibleClosures`, `confirmedEvents`, `consequences` y `openThreads` (texto nulo u opcional hasta 4000 caracteres). La sesión creada siempre queda en preparación, con `summary: null`; `status` y resumen de resultados no son admitidos en creación. `update_session` sí puede cambiar `summary` con revisión y valores previos, pero no cambia estado de sesión.

Las operaciones de historia global admiten `title` (1–160), `periodLabel` (máx. 120), `startYear`/`endYear` (entero entre −100000 y 100000 o `null`), mes (1–12), día (1–31), categorías `event|era|person|organization|place|other`, `summary` (máx. 1000), `content` (máx. 20000), `sourceKind` `canon|custom|alternate`, y hasta 20 etiquetas de 1–40 caracteres. Año es obligatorio para mes/día; mes y día se indican juntos; se valida calendario, intervalo y fechas bisiestas. Al crear, la interfaz fuerza borrador/solo narradores y listas vacías de relaciones y medios. Al actualizar, `expected.updatedAt` debe acompañar valores anteriores exactos; nunca se pueden alterar publicación, visibilidad o vínculos mediante el importador.

`create_resource` admite estos metadatos: para `location`, `metadata.parentLocationId` opcional (nulo o UUID de una localización activa ya vinculada a esta crónica) y `metadata.locationDossier`; para `organization`, `metadata.organizationDossier`; para `artifact`, `metadata.artifactDossier`; y para `document`, `metadata.documentDossier`. Cada dossier tiene `publicProfile`, `narrative` y `sharedFields[]`. Las listas cerradas de campos exactos están en la sección «Dossiers de localización, artefacto y documento» de `BLOODKEEPER_AI_SCHEMA.md`, junto a la sección de organizaciones. `sharedFields` solo admite claves de `publicProfile` para el tipo y, si se omite, queda vacío; `narrative` nunca se puede compartir. El importador rechaza metadatos desconocidos o de otro tipo. Los archivos adjuntos e imágenes se gestionan por separado y no forman parte del JSON de propuestas.

`update_resource` usa el UUID del elemento `resources[]` de la exportación privada. Los campos de dossier se expresan como rutas completas, por ejemplo `metadata.locationDossier.narrative.trueHistory` o `metadata.documentDossier.publicProfile.attributedAuthor`; el valor esperado usa la misma ruta. `sharedFields` se cambia como lista completa y solo puede incluir campos `publicProfile` del tipo correspondiente. La revisión advierte claramente que esto modifica qué campos públicos ven los jugadores; los campos narrativos nunca se comparten por esta operación. Se bloquean campos desconocidos, campos cruzados entre tipos, cambios de audiencia/permisos del vínculo y cambios de tipo. La API exige que la edición siga vinculada a la crónica y aplica control optimista por `updatedAt`; ante conflicto el narrador debe volver a exportar y revisar.

`record_consequence`, `resolve_clue`, `update_knowledge_card`, `update_story`, `update_story_context`, `update_story_participant` y `update_relationship` requieren `expected.revision` y valores exactos en `expected.fields`; una revisión obsoleta bloquea la propuesta. `update_global_history_entry` usa `expected.updatedAt` además de los valores previos; la API hace el compare-and-update atómico. `update_story_context` solo modifica campos privados de trasfondo y conserva participantes. `update_story_participant` conserva otras perspectivas. `update_knowledge_card` conserva el resto del conocimiento y guion. `update_relationship` solo modifica el mapa privado propio. Las propuestas que comparten revisión de historia/mapa deben aplicarse y revisarse de una en una.

Los campos de escena usan los límites y la lista permitida del endpoint actual. Un recurso o entidad inaccesible se bloquea, no se crea ni se resuelve por nombre automáticamente. No se escribe nada al abrir o validar el archivo; solo las propuestas seleccionadas y aprobadas por el narrador se envían a los endpoints existentes. Si se seleccionan varias y alguna falla, cada resultado se informa por separado; los éxitos anteriores no se revierten automáticamente.

La aplicación registra cada lote seleccionado y el resultado individual en una auditoría privada del narrador. Los errores se registran como códigos, no se conserva el mensaje libre del servidor. Para actualizaciones con precondición `updatedAt`, la auditoría guarda también la marca de tiempo devuelta por el servidor tras la escritura. Puede descargarse una propuesta de recuperación para actualizaciones aplicadas con valores anteriores completos y una revisión posterior; esta propuesta debe revisarse y aprobarse como cualquier otra. No hay rollback automático. Creaciones y operaciones aditivas requieren corrección manual; un cambio posterior del recurso bloquea la recuperación para evitar sobrescrituras.

Tampoco se fusionan propuestas por nombre ni se crean recursos no solicitados al vincular: referencias ausentes o ambiguas se bloquean. Las tarjetas de pista/documento pueden guardar `knowledge.knownBy[]` con referencias a actores vinculados (`kind`, UUID `id`, `state`); los estados son `knows`, `suspects`, `misled` y `unaware`. También admiten `knowledge.references[]` (`kind`, UUID `id`) para personajes, PNJ, lugares, sucesos, otras historias, sesiones y escenas; el servidor comprueba que cada ID pertenece al contexto narrativo de la misma crónica. Los recursos, documentos y artefactos continúan usando `resourceIds`, y las tarjetas pueden cruzar historias con `storyLinks`. Se conserva `whoKnows` como texto libre legado y no se convierte automáticamente a referencias estructuradas.

## Cobertura y límites de verificación

Hay pruebas de contrato/parser y de las rutas de importación implementadas; esto no equivale a una prueba end-to-end exhaustiva de todas las operaciones, permisos, conflictos y tamaños de pantalla. La auditoría persiste el lote y los resultados de forma privada, pero no ofrece idempotencia global ni rollback del lote. La recuperación se propone como una nueva escritura revisionada y puede ser rechazada ante cambios concurrentes.

### Concurrencia de hitos narrativos

En `update_story_milestone`, `expected.revision` identifica la revisión de la historia contenedora (`stories[].revision`), no la revisión propia del hito (`milestones[].revision`). El JSON privado exporta esa revisión de historia. El importador la compara al presentar la propuesta y vuelve a comprobarla inmediatamente antes de guardar; la API recibe `expectedRevision` de la historia. Los valores del hito que deban seguir intactos se expresan por separado en `expected.fields`.
