# SPEC-076 — Formato de propuestas para una futura importación desde IA

## Alcance

Este documento define el formato de intercambio y el alcance acotado del primer importador. La aplicación puede validar, previsualizar y aplicar, con aprobación expresa, tres operaciones: `create_scene`, `link_resources` y `update_story_milestone`. El resto del catálogo se reconoce como no disponible y no se ejecuta. No hay integración directa con proveedores de IA.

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

Los UUID del ejemplo son ficticios. El texto es una **propuesta**, no un hecho confirmado ni una orden que BloodKeeper deba ejecutar. El importador admite esta forma de propuesta cuando sus campos cumplen las reglas y la operación está habilitada.

## Catálogo inicial de operaciones

`create_scene`, `link_resources` y `update_story_milestone` están habilitadas en el primer alcance implementado. `create_npc`, `update_npc`, `create_story`, `create_event`, `update_npc_motivation`, `record_consequence`, `resolve_clue` y `update_relationship` se reconocen en el formato, pero permanecen sin aplicación hasta definir sus campos admitidos, permisos, reglas de vinculación, semántica del estado y pruebas de privacidad.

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

## Alcance implementado del primer importador

La interfaz está disponible únicamente para el narrador desde el Resumen de la crónica. El archivo se lee localmente en el navegador; BloodKeeper no almacena el archivo ni lo envía a un servicio externo. El límite es 1 MiB y 50 propuestas. Cada propuesta comienza sin aprobar. La vista previa muestra el cambio y el motivo proporcionado, tratado siempre como texto no fiable.

| Operación habilitada | Target | Campos admitidos en `changes` | Salvaguardas |
| --- | --- | --- | --- |
| `create_scene` | `null` | `sessionId`, `title`, `purpose`, `narrativePhase`, `intensity`, `narrativeContext` | Solo sesión de esta crónica en preparación; título duplicado en la sesión bloquea la propuesta; escena nueva queda pendiente. |
| `link_resources` | `{ kind: "scene", id }` | `sessionId`, `resourceId`, `resourceKind` | Comprueba sesión y escena; requiere recurso activo vinculado a la crónica y evita vínculo duplicado. El servidor vuelve a validar propietario, pertenencia y estado al guardar. |
| `update_story_milestone` | `{ kind: "story", id }` | `milestone.key`, `milestone.completed`, `milestone.note` | Exige revisión esperada del hito y comprueba valores esperados opcionales; usa el endpoint existente, que vuelve a validar narrador y revisión. No permite borrar una nota mediante `null`. |

Los campos de escena usan los límites y la lista permitida del endpoint actual. Un recurso o entidad inaccesible se bloquea, no se crea ni se resuelve por nombre automáticamente. No se escribe nada al abrir o validar el archivo; solo las propuestas seleccionadas y aprobadas por el narrador se envían a los endpoints existentes. Si se seleccionan varias y alguna falla, cada resultado se informa por separado; los éxitos anteriores no se revierten automáticamente.

**Pendiente de ampliar:** operaciones para crear/actualizar PNJ e historias, sucesos, consecuencias, pistas, relaciones y otras vinculaciones; auditoría consolidada del lote; mejor detección de duplicados por contenido; y una experiencia de revisión completa para propuestas no soportadas. Los endpoints usados conservan sus propios controles de autorización y revisión, pero esta primera fase no introduce un endpoint de importación ni un registro de auditoría específico del lote.

## Pruebas exigidas para la futura implementación

Casos mínimos: narrador autorizado y jugador rechazado; crónica y entidad ajenas rechazadas; secreto nunca proyectado a jugadores; versión desconocida; claves extra; campos no permitidos; IDs inexistentes; duplicados; exportación obsoleta; conflicto de revisión; aprobación parcial; operación múltiple que falla a mitad; reintento idempotente; archivos grandes; texto con instrucciones maliciosas; ninguna escritura antes de la aprobación; auditoría y recuperación. Se comprobará en base existente, escritorio y móvil.
