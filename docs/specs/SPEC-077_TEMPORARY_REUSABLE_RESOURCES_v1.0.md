# SPEC-077 — Recursos temporales reutilizables v1.0

## Propósito

Permitir que el Narrador reutilice un espacio conceptual —por ejemplo, un PNJ recurrente, una localización, una organización, un artefacto o un documento— sin reciclar la identidad canónica usada en sesiones anteriores. Cada aparición puede conservar identidad, dossier, notas, imagen y vínculos propios.

## Modelo

- `TemporaryResourceSlot` pertenece a una crónica y a su Narrador. Conserva tipo (`npc`, `location`, `organization`, `artifact`, `document`) y etiqueta estable del espacio.
- Cada uso se representa con un `TemporaryResourceInstance` y un `LibraryResource` canónico nuevo. El UUID del recurso es único por aparición; el slot no es una entidad que se adjunte a la partida.
- El uso contiene dossier/metadatos, notas privadas del Narrador, estado y marcas de tiempo. Puede vincularse a sesiones en preparación, escenas de esas sesiones y a una política de visibilidad/audiencia.
- Los vínculos a sesiones y escenas apuntan al UUID canónico de esa aparición. Las relaciones históricas no se reescriben al reutilizar el slot.

## Ciclo de vida

`IN_USE` puede editarse, adjuntarse a sesiones/escenas abiertas, liberarse o promoverse. La liberación se rechaza mientras exista una sesión en preparación vinculada. La transición usa una transacción serializable y comparación de estado para evitar liberaciones concurrentes.

`RELEASED` es histórico e inmutable: el servidor rechaza cambios o eliminación del recurso, dossier, vínculo e imagen; además, las restricciones de base de datos bloquean esas escrituras aunque se omita el controlador. El contenido histórico no se elimina al liberar.

`PROMOTED` conserva el mismo UUID y pasa a ser un recurso permanente de biblioteca. Crear otro uso del mismo slot siempre produce otro UUID y no copia datos automáticamente. La acción explícita «Duplicar» crea otro slot/identidad y copia los campos compatibles; la copia no comparte UUID ni binario.

## Seguridad y visibilidad

Todas las rutas de gestión requieren membresía activa del Narrador de esa crónica y ownership del slot/recurso. Los jugadores no pueden listar slots ni leer notas privadas de gestión. La lectura compartida del recurso respeta `narrator_only`, `chronicle_participants` o `selected_players`; la última exige audiencia de jugadores activos de la crónica.

Las instancias y slots no crean un permiso nuevo ni hacen públicas notas privadas. Los controles existentes de recurso compartido gobiernan la proyección visible a jugadores. No se incluyen bytes de imagen en exportaciones JSON.

## Integración IA y compatibilidad

La exportación privada 1.7.0 incluye `temporaryResources[]`: slot/instancia/recurso, UUID, tipo, estado, marcas de tiempo, descripción, notas, metadatos/dossier/mecánicas, vínculos y visibilidad/audiencia. Los formatos previos siguen aceptándose. El inventario global `resourceCatalog[]` sigue siendo informativo para recursos sin vínculo a la crónica.

La IA no puede crear slots ni cambiar lifecycle. Puede proponer, mediante operaciones de recursos ya existentes, actualizaciones allowlisted a un recurso temporal vigente y autorizado; el servidor rechaza recursos liberados y no vinculados. Liberar, reutilizar y promover son operaciones manuales aprobadas por el Narrador.

## Persistencia y migraciones

Las migraciones `20261209110000_add_temporary_resource_slots` y `20261209120000_freeze_released_temporary_resources` añaden las tablas/índices/relaciones del ciclo y las protecciones de inmutabilidad. No convierten ni modifican recursos existentes; la adopción es explícita creando un slot y una nueva aparición. Se requiere respaldo y `prisma migrate deploy` antes de iniciar una versión que use el nuevo modelo.

## Verificación

La cobertura incluye permisos/validaciones de API, transacciones y restricciones ante cambios, parser/exportación de IA, contrato de UI y E2E Playwright en `.84` con datos sintéticos. El E2E verifica tipos, campos, archivo de imagen, visibilidad, vinculaciones, exportación, bloqueo de liberación, preservación histórica, reutilización y rechazo de acceso de jugador; elimina sus cuentas y crónica QA al finalizar.

## Límites

El ciclo es de una aparición vigente por slot; no hay referencias temporales entre propuestas ni conversiones automáticas desde recursos históricos. Los archivos binarios permanecen en la API y no salen en JSON. La promoción no fusiona duplicados ni reescribe vínculos existentes.
