# SPEC-063 — Contexto narrativo privado de historias

## Alcance

Extiende las historias existentes sin sustituir `premise`, `stakes`, `narratorNotes`, `sharedSummary`, hitos, reparto ni tablero `narratorGuide`. Añade contexto estructurado y privado del Narrador y perspectivas particulares de PJ, PNJ y organizaciones vinculados.

## Persistencia

- Modelo: `ChronicleStory`
- Campo: `narrativeContext`
- Tipo: `Json?` de Prisma, columna PostgreSQL `JSONB` nullable.
- Migración: `20261130120000_add_chronicle_story_narrative_context`.
- Las filas existentes siguen con `NULL`; no se convierten ni sobrescriben datos.
- Actualizarlo usa la revisión de historia existente (`expectedRevision`).

## Estado de hitos narrativos

Los hitos conservan su identidad y revisión, y añaden `status`: `planned`, `achieved`, `discarded` o `modified`. Solo `achieved` mantiene `completedAt`/`completedById` y cuenta para el progreso; planear, descartar o modificar un giro no afirma que haya ocurrido. La migración aditiva `20261202120000_add_story_milestone_status` asigna `achieved` a las filas históricas con `completedAt` y `planned` al resto. Los clientes antiguos pueden seguir usando `completed`; los nuevos usan `status`, nunca ambos en la misma petición. El estado detallado solo aparece en la respuesta privada del narrador.

## Campos de historia

Todos son texto opcional, normalizado a `string | null`, con máximo de 4000 caracteres:

| Etiqueta visible | Identificador | Significado |
| --- | --- | --- |
| Objetivo aparente | `apparentObjective` | Qué creen los personajes que deben conseguir. |
| Verdad oculta | `hiddenTruth` | Qué ocurre realmente; privado del Narrador. |
| Origen del conflicto | `conflictOrigin` | Hechos que originaron la situación. |
| Motivo del conflicto | `conflictMotivation` | Por qué continúa el conflicto. |
| Intereses enfrentados | `opposingInterests` | Objetivos incompatibles de sus partes. |
| Intenciones ocultas | `hiddenIntentions` | Planes aún no revelados. |
| Quién se beneficia | `beneficiaries` | Beneficiarios potenciales de la evolución. |
| Qué está en riesgo | `atRisk` | Personas, recursos o principios amenazados. |
| Si nadie interviene | `inactionConsequences` | Consecuencias posibles, no hechos confirmados. |
| Revelaciones pendientes | `pendingRevelations` | Verdades aún por descubrir. |
| Condiciones de resolución | `resolutionConditions` | Circunstancias para resolver el conflicto. |
| Estado actual | `currentState` | Situación confirmada en este momento. |
| Próximos movimientos planificados | `plannedNextMoves` | Planes futuros; no se consideran realizados. |
| Consecuencias confirmadas | `confirmedConsequences` | Resultados que ya ocurrieron. |

## Perspectiva de cada participante

`participants` es una lista opcional. Cada entrada identifica un actor vinculado a la historia por su `kind` (`character`, `npc` u `organization`) y UUID `id`. La organización debe ser un recurso canónico activo, propiedad del narrador y vinculado a la crónica y a la historia. Sus campos de texto, todos opcionales y con máximo de 4000 caracteres, son:

- `role`: papel en esta historia.
- `objective`: objetivo particular en este conflicto.
- `motivation`: motivación en este conflicto.
- `hiddenInterest`: interés oculto.
- `knownInformation`: información que conoce.
- `hiddenInformation`: información que oculta.
- `willingness`: qué está dispuesto a hacer.
- `participationStatus`: estado de su participación.

El backend limita el contexto a 100 participantes y 250 000 caracteres JSON, rechaza UUIDs inválidos/duplicados y comprueba que cada actor esté vinculado a esa historia. Los PNJ de las dos representaciones existentes se reconocen a través del reparto que ya devuelve la historia. Las organizaciones reutilizan `ChronicleStoryResource` y `LibraryResource`; no se añade una tabla de organizaciones paralela.

## Privacidad y API

- Solo el Narrador contextual puede actualizar el contexto, aplicando los permisos existentes de historia.
- La respuesta privada del Narrador puede incluir `narrativeContext`.
- `toSharedChronicleStoryResponse` no lo incluye, con independencia de la visibilidad de la historia.
- La UI lo presenta como «Solo Narrador» y dentro de apartados plegables.
- No se añade contenido a la exportación pública ni a la vista de participantes.

## Exportación privada y propuestas

El exportador privado incorpora el contexto de historia y las perspectivas de participantes con sus UUID estables; la exportación compartible no los incluye. La importación `update_story_context` y `update_story_participant` exige la revisión de historia y valores previos exactos, y solo actualiza actores ya vinculados. Las tarjetas de conocimiento se especifican en SPEC-071. El contrato completo de exportación e importación está en `SPEC-074`, `SPEC-076` y `BLOODKEEPER_AI_SCHEMA.md`.

La importación no crea enlaces de reparto ni cambia permisos. El registro de importación conserva propuestas y resultados de forma privada; la recuperación, cuando hay valores previos y una revisión utilizable, se descarga como una nueva propuesta que debe aprobarse. No hay rollback automático.
