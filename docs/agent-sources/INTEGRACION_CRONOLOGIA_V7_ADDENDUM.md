# Adenda de integración de Cronología sobre BloodKeeper V7

## Propósito y regla de compatibilidad

Este documento es una ampliación para integrar Cronología en el proyecto de agentes V7. **No sustituye V7, no reemplaza sus fuentes por Recursos Crónica V3 y no autoriza a eliminar o renombrar funciones existentes.** Incorpora las capacidades de Cronología a las instrucciones, contratos y ejemplos que ya tenga V7, conservando intactas las 13 fuentes existentes salvo las adiciones explícitas que cada fuente necesite.

El ZIP/manifest fuente V7 no estaba disponible en el repositorio inspeccionado en `.84`; esta adenda es una especificación de portabilidad, no una edición del paquete V7 original. Al aplicarla sobre el ZIP V7 del propietario, conservar su manifiesto, nombres, orden y contenido previo y documentar cada sección añadida.

## Contrato de BloodKeeper

- Contexto privado del Narrador: `bloodkeeper.ai-narrative-context` **1.9.0**.
- Propuestas: `bloodkeeper.ai-proposals` **1.6.0** para operaciones nuevas de Cronología.
- Las exportaciones 1.0.0–1.8.0 y sobres 1.0.0–1.5.0 mantienen su uso anterior; no los transformes silenciosamente ni afirmes que permiten operaciones nuevas.
- La exportación privada contiene `events[]`, revisiones, orden temporal, visibilidad, audiencias y `relations` con UUID persistentes. Se usa solo para preparar contexto del Narrador.

## Capacidades que se añaden a los flujos V7

Añade estas operaciones al catálogo de propuestas del agente:

| Operación | Uso |
|---|---|
| `create_event` | Registrar un hecho confirmado (`confirmed:true`), no un plan futuro. |
| `update_event` | Cambiar texto, fecha real o etiqueta temporal con revisión y valores previos exactos. |
| `reorder_event` | Cambiar `timelineOrder` usando también la precondición `timelineRevision`. |
| `link_event_entities` / `unlink_event_entities` | Añadir o retirar relaciones por grupo, conservando las relaciones no mencionadas. |
| `link_story_event` / `unlink_story_event` | Relacionar el evento con una historia existente de la misma crónica. |
| `update_event_visibility` | Cambiar conjuntamente visibilidad y audiencia, con precondiciones exactas. |
| `archive_event` / `restore_event` | Archivado reversible; nunca borrar el evento. |

Los grupos de relaciones admitidos son `characterIds`, `npcIds`, `locationIds`, `resourceIds`, `organizationIds`, `artifactIds`, `documentIds`, `otherResourceIds`, `storyIds`, `sessionIds` y `sceneIds`. Los nombres sirven solo para lectura humana; el agente debe usar UUID del snapshot actual.

## Flujo aditivo recomendado en V7

1. Mantén todas las instrucciones, herramientas, salidas y validaciones actuales de V7.
2. Añade una sección de Cronología al contrato de entrada para `events[]`, estado, visibilidad, relaciones y revisiones.
3. Añade las diez operaciones anteriores al catálogo, con precondiciones, ejemplos sintéticos y límites.
4. Amplía el formato de salida para incluir propuestas, no escrituras directas; conserva el procedimiento V7 de revisión y presentación.
5. Indica expresamente que la aprobación manual del Narrador es obligatoria y que la exportación privada no se comparte con jugadores ni se envía automáticamente a un servicio de IA desde BloodKeeper.
6. En caso de conflicto, vuelve a exportar y reconstruye la propuesta. No reintentes la misma revisión obsoleta.
7. No uses referencias temporales entre entidades creadas dentro del mismo lote: importa, vuelve a exportar y crea después la propuesta dependiente.
8. Genera el ZIP V7 desde el árbol V7 actualizado, no desde un paquete V3 ni desde esta adenda aislada. Verifica que las 13 fuentes previas siguen presentes y que sus bloques existentes no desaparecieron.

## Ejemplo mínimo de actualización

Los marcadores deben sustituirse por valores reales copiados de la exportación privada vigente; nunca inventar revisiones o UUID.

```json
{
  "schema": "bloodkeeper.ai-proposals",
  "schemaVersion": "1.6.0",
  "chronicleId": "UUID_CRONICA",
  "sourceExport": {
    "schema": "bloodkeeper.ai-narrative-context",
    "schemaVersion": "1.9.0",
    "generatedAt": "FECHA_ISO_DE_LA_EXPORTACION"
  },
  "proposals": [{
    "clientId": "timeline-update-01",
    "operation": "update_event",
    "target": { "kind": "event", "id": "UUID_EVENTO" },
    "expected": {
      "revision": 1,
      "fields": [{ "field": "title", "value": "TITULO_ACTUAL" }]
    },
    "changes": [{ "field": "title", "value": "TITULO_PROPUESTO" }],
    "reason": "Propuesta para revisión del Narrador."
  }]
}
```

## Seguridad y preservación de funciones

- Nunca copies notas privadas o audiencias a una salida para jugadores.
- `narrator_only`, `chronicle_participants` y `selected_players` tienen reglas de audiencia distintas; la última necesita jugadores activos seleccionados.
- No conviertas escenas o movimientos planeados en sucesos confirmados.
- No inventes eventos, relaciones, revisiones ni UUID para completar el formato.
- No añadas borrado definitivo, publicación automática ni aprobación por el agente.
- La integración debe probar en conjunto todos los flujos V7 preexistentes y estas operaciones nuevas antes de regenerar su ZIP.

## Referencias oficiales del repositorio

- `docs/BLOODKEEPER_AI_SCHEMA.md`
- `docs/specs/SPEC-076_AI_PROPOSALS_IMPORT_FORMAT_v1.0.md`
- `docs/GUIA_AGENTE_BLOODKEEPER.md`
- `docs/agent-sources/PROPUESTAS_BLOODKEEPER.md`
