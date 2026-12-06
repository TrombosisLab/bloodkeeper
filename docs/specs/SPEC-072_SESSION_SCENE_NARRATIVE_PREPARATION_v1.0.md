# SPEC-072 — Preparación narrativa de sesiones y escenas

## Alcance

Amplía las escenas existentes de una sesión. Conserva título, propósito, fase, intensidad, estado de realización y los vínculos de recursos existentes. No duplica PNJ, localizaciones, documentos ni artefactos.

La sesión conserva y complementa `objective`, `plannedSummary`, `summary` y `narratorNotes`; los nuevos campos no sustituyen esos contenidos.

## Datos privados de sesión

Campo nullable `ChronicleSession.narrativeContext` (JSONB). Las claves son opcionales, texto con límite de 4000 caracteres:

| Etiqueta | Clave |
| --- | --- |
| Gancho inicial | `openingHook` |
| Situación de partida | `startingSituation` |
| Revelaciones previstas | `plannedRevelations` |
| Conflictos y decisiones importantes | `keyConflicts` |
| Decisiones que podrían cambiar el rumbo | `importantDecisions` |
| Posibles cierres | `possibleClosures` |
| Acontecimientos confirmados | `confirmedEvents` |
| Consecuencias | `consequences` |
| Cabos pendientes | `openThreads` |

`confirmedEvents`, `consequences` y `openThreads` se rellenan al registrar lo que realmente ocurrió. Las escenas previstas no pasan a ser acontecimientos confirmados automáticamente.

## Datos privados de escena

Campo nullable `ChronicleSessionScene.narrativeContext` (JSONB). Los valores son texto opcional: hasta 2000 caracteres por campo y 20 000 en total; la excepción `readAloud` admite hasta 6000 caracteres y el validador mantiene el límite total del objeto.

| Etiqueta | Clave |
| --- | --- |
| Condición de activación | `activationCondition` |
| Referencias sensoriales | `sensoryReferences` |
| Elementos interactivos | `interactiveElements` |
| Pistas disponibles | `clueAvailability` |
| Tiradas sugeridas | `suggestedRolls` |
| Consecuencias del éxito | `successConsequences` |
| Consecuencias del fallo | `failureConsequences` |
| Complicaciones | `complications` |
| Alternativas y transiciones | `alternativesAndTransitions` |
| Texto para leer en voz alta | `readAloud` |

Los campos vacíos se eliminan al guardar. La ficha de edición se presenta plegada y se puede editar en preparación; el estado de escena existente distingue planificada y realizada. `readAloud` es texto de lectura literal, separado de las notas de dirección; no se interpreta ni ejecuta.

## Mesa de dirección

La Mesa muestra la escena seleccionada en una ficha de consulta con propósito, fase, intensidad y todos los campos de `narrativeContext`. La selección y la navegación anterior/siguiente no escriben datos. La acción de copiar copia únicamente `readAloud` al portapapeles. El control de estado Pendiente/Realizada es independiente y reutiliza la actualización de escena con revisión esperada; preserva el resto de campos y recursos, y no completa hitos ni registra acontecimientos. La selección se conserva localmente por crónica y sesión para restaurarla al volver a abrir esa mesa.

## Privacidad y compatibilidad

Migración aditiva `20261130130000_add_session_scene_narrative_context`. Las columnas son nullable y no transforman ni sobrescriben datos existentes. Las cargas de sesiones y escenas devuelven estos JSON únicamente a membresías Narrador; la proyección de jugador los omite/establece a `null`. Los recursos por escena siguen vinculándose mediante `DirectorSceneResource`.

## Contexto pendiente

La ficha narrativa de cada PNJ se consulta desde su dossier o desde el lector de recursos de la escena; no se duplica en la sesión.
