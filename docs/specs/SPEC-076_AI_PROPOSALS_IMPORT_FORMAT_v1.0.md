# SPEC-076 — Formato de propuestas para una futura importación desde IA

## Alcance

Este documento define **un formato de intercambio, no una función de importación**. BloodKeeper no recibe, valida, previsualiza ni aplica todavía este formato. El narrador continúa trasladando las propuestas manualmente y decide qué pasa a ser canon. No se añaden endpoints, tablas, permisos, credenciales ni llamadas a proveedores de IA.

La entrada de referencia es la exportación privada `bloodkeeper.ai-narrative-context` 1.0.0 descrita en [BLOODKEEPER_AI_SCHEMA.md](../BLOODKEEPER_AI_SCHEMA.md). Sus identificadores de base de datos son referencias persistentes; `S1`, `GN1-T1` y otras etiquetas Markdown son solo referencias locales y no sirven para resolver entidades.

## Sobre de propuesta v1

Un documento futuro usaría `schema: "bloodkeeper.ai-proposals"` y `schemaVersion: "1.0.0"`, con:

| Campo | Tipo | Propósito |
| --- | --- | --- |
| `chronicleId` | UUID | Crónica de destino; debe coincidir con la sesión autenticada del narrador. |
| `sourceExport` | objeto | `schema`, `schemaVersion` y `generatedAt` de la exportación utilizada. Son procedencia, no autorización. |
| `proposals` | lista | Operaciones independientes, inicialmente acotadas a un máximo configurable. |
| `proposals[].clientId` | cadena local única | Permite distinguir propuestas del mismo documento; nunca sustituye un ID de BloodKeeper. |
| `proposals[].operation` | enum | Intención de cambio permitida por el catálogo de operaciones. |
| `proposals[].target` | objeto o `null` | `kind` e `id` persistente para modificar algo existente; `null` para creación. |
| `proposals[].expected` | objeto o `null` | Revisión disponible y/o lista `fields[]` de valores anteriores observados para detectar conflictos; no se usa para forzar una sobrescritura. |
| `proposals[].changes` | lista | Campo interno propuesto y valor nuevo, validados según la operación y la entidad. |
| `proposals[].reason` | texto opcional | Justificación para revisión humana; nunca se ejecuta como instrucción. |
| `proposals[].sourceRefs` | lista opcional | IDs persistentes de entidades que fundamentan la propuesta. |

Ejemplo **ilustrativo, no aceptado por la aplicación actual**:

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

Los UUID del ejemplo son ficticios. El texto es una **propuesta**, no un hecho confirmado ni una orden que BloodKeeper deba ejecutar.

## Catálogo inicial de operaciones

`create_npc`, `update_npc`, `create_story`, `update_story_milestone`, `create_scene`, `link_resources`, `create_event`, `update_npc_motivation`, `record_consequence`, `resolve_clue` y `update_relationship` son nombres reservados para una futura versión. La existencia de un nombre no implica que la operación vaya a estar disponible en el primer importador. Antes de activar cada una habrá que fijar campos admitidos, permisos, reglas de vinculación, semántica del estado y pruebas de privacidad.

No se admiten operaciones genéricas de borrado, cambio de propietario, publicación, modificación de permisos, ejecución de migraciones ni sustitución completa de una entidad. Un cambio a un campo compartido requeriría una aprobación explícita que indique su audiencia. Los campos privados se proponen privados por defecto.

## Flujo de revisión requerido antes de implementar escritura

1. Analizar el archivo como **datos no fiables**. Rechazar esquema o versión desconocidos, tamaño excesivo, operaciones repetidas y claves no permitidas; nunca interpretar texto narrativo como instrucciones.
2. Autenticar al narrador y comprobar en el servidor que puede editar la crónica y cada entidad referenciada. El `chronicleId` y los IDs de origen no conceden permisos.
3. Resolver los IDs contra el estado actual de BloodKeeper. Señalar entidades ausentes, duplicados probables, referencias entre crónicas, exportaciones obsoletas y discrepancias de revisión o valor anterior.
4. Validar por operación y por campo con las reglas existentes de la API. No basta con validar que el JSON tenga la forma correcta.
5. Mostrar una vista previa **campo por campo**: valor actual, valor propuesto, procedencia, privacidad prevista y conflictos. Distinguir creación de actualización y planificación de hechos confirmados.
6. Permitir aprobar o rechazar cada propuesta individualmente. Ninguna se aplica al abrir el archivo ni al aprobar otra. Una aprobación conjunta debe enumerar exactamente las propuestas que se van a aplicar.
7. Volver a validar permisos, revisiones, conflictos y referencias justo antes de escribir. Ejecutar cambios aprobados con transacción cuando afecten a varias entidades; fallar sin sobrescritura silenciosa.
8. Registrar quién aprobó, cuándo, qué campos cambiaron y el resultado, sin copiar secretos a registros accesibles a jugadores. Definir antes de desarrollar cómo revertir cambios recuperables.

Una exportación privada puede contener información secreta. El archivo de propuestas y la vista previa deben tratarse como privados del narrador; nunca se entregan a endpoints ni exportaciones de jugadores. No hay envío automático a terceros.

## Compatibilidad y límites de esta fase

- El esquema de exportación `bloodkeeper.ai-narrative-context` 1.0.0 permanece de solo lectura y no cambia por definir estas propuestas.
- `whoKnows` de pistas es texto libre en v1; no se puede inferir de ahí un ID de personaje ni una revelación confirmada.
- Los movimientos del mundo propuestos o planificados y las escenas pendientes no se convierten automáticamente en sucesos realizados.
- `sourceExport.generatedAt` ayuda a advertir obsolescencia, pero la comparación de revisiones/valores actuales es obligatoria para evitar pisar cambios posteriores.
- El catálogo y los límites deberán versionarse cuando exista un importador real. No se promete compatibilidad de ejecución con este borrador sin una revisión de seguridad y pruebas integradas.

## Pruebas exigidas para la futura implementación

Casos mínimos: narrador autorizado y jugador rechazado; crónica y entidad ajenas rechazadas; secreto nunca proyectado a jugadores; versión desconocida; claves extra; campos no permitidos; IDs inexistentes; duplicados; exportación obsoleta; conflicto de revisión; aprobación parcial; operación múltiple que falla a mitad; reintento idempotente; archivos grandes; texto con instrucciones maliciosas; ninguna escritura antes de la aprobación; auditoría y recuperación. Se comprobará en base existente, escritorio y móvil.
