# SPEC-063 — Contexto narrativo privado de historias

## Alcance

Extiende las historias existentes sin sustituir `premise`, `stakes`, `narratorNotes`, `sharedSummary`, hitos, reparto ni tablero `narratorGuide`. Añade contexto estructurado y privado del Narrador y perspectivas particulares de los PJ/PNJ vinculados.

## Persistencia

- Modelo: `ChronicleStory`
- Campo: `narrativeContext`
- Tipo: `Json?` de Prisma, columna PostgreSQL `JSONB` nullable.
- Migración: `20261130120000_add_chronicle_story_narrative_context`.
- Las filas existentes siguen con `NULL`; no se convierten ni sobrescriben datos.
- Actualizarlo usa la revisión de historia existente (`expectedRevision`).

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

`participants` es una lista opcional. Cada entrada identifica un actor vinculado a la historia por su `kind` (`character` o `npc`) y UUID `id`. Sus campos de texto, todos opcionales y con máximo de 4000 caracteres, son:

- `role`: papel en esta historia.
- `objective`: objetivo particular en este conflicto.
- `motivation`: motivación en este conflicto.
- `hiddenInterest`: interés oculto.
- `knownInformation`: información que conoce.
- `hiddenInformation`: información que oculta.
- `willingness`: qué está dispuesto a hacer.
- `participationStatus`: estado de su participación.

El backend limita el contexto a 100 participantes y 250 000 caracteres JSON, rechaza UUIDs inválidos/duplicados y comprueba que cada actor esté vinculado a esa historia. Los PNJ de las dos representaciones existentes se reconocen a través del reparto que ya devuelve la historia.

## Privacidad y API

- Solo el Narrador contextual puede actualizar el contexto, aplicando los permisos existentes de historia.
- La respuesta privada del Narrador puede incluir `narrativeContext`.
- `toSharedChronicleStoryResponse` no lo incluye, con independencia de la visibilidad de la historia.
- La UI lo presenta como «Solo Narrador» y dentro de apartados plegables.
- No se añade contenido a la exportación pública ni a la vista de participantes.

## Pendiente para fases posteriores

La exportación privada de contexto para IA y el esquema narrativo consolidado se documentarán en `BLOODKEEPER_AI_SCHEMA.md` al cerrar el conjunto de fases. Esta fase no crea escenas, pistas ni movimientos de mundo autónomos.
