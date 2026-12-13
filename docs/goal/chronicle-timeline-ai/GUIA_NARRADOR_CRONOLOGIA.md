# Guía del Narrador — Cronología de BloodKeeper

Esta guía cubre la cronología global de una crónica. Un suceso es un hecho registrado; no conviertas una escena o un movimiento futuro en un evento confirmado hasta que haya ocurrido.

## Crear y mantener sucesos

1. Abre la crónica y entra en **Cronología**.
2. Usa **Crear evento** para registrar título, descripción, referencia temporal y, si procede, fecha real.
3. Selecciona visibilidad antes de guardar:
   - **Solo Narrador**: únicamente el Narrador.
   - **Participantes de la crónica**: los participantes autorizados.
   - **Jugadores seleccionados**: requiere elegir al menos un jugador activo.
4. Añade notas privadas solo en el campo del Narrador. No las copies a la descripción compartida.
5. Reordena los sucesos desde la lista. Si otra persona ha modificado la línea temporal, recarga antes de volver a guardar.
6. Archivar es reversible y no borra el registro. El Narrador puede ver el suceso archivado y restaurarlo; los jugadores no reciben eventos archivados.

## Vincular entidades

Desde la ficha del suceso, vincula únicamente entidades de la misma crónica: personajes, PNJ, lugares, recursos tipados, organizaciones, artefactos, documentos, otros recursos, historias, sesiones y escenas. Los vínculos se mantienen por UUID, no por nombre.

Al quitar un vínculo se elimina solo esa relación: no se borra la entidad ni otros vínculos del suceso. Si la lista cambió en paralelo, recarga y revisa el estado actual antes de repetir la acción.

## Propuestas de IA

La IA puede preparar una propuesta, pero nunca la publica ni la aplica por su cuenta. Flujo recomendado:

1. Exporta el **contexto privado del Narrador** más reciente.
2. Para operaciones nuevas de Cronología, usa exportación `1.9.0` y sobre de propuestas `1.6.0`.
3. La propuesta debe referenciar UUID existentes, indicar las revisiones y valores previos exactos y conservar `sourceExport.generatedAt`.
4. En BloodKeeper, abre **Revisar propuestas IA**, importa el JSON y revisa cada cambio.
5. Selecciona y aplica solo lo aprobado. Vuelve a exportar para verificar el resultado.
6. Si una propuesta queda obsoleta o aparece un conflicto, no la reintentes a ciegas: exporta otra vez y prepara una propuesta nueva.

Operaciones de Cronología disponibles en el contrato 1.6.0: `create_event`, `update_event`, `reorder_event`, `link_event_entities`, `unlink_event_entities`, `link_story_event`, `unlink_story_event`, `update_event_visibility`, `archive_event` y `restore_event`.

Las entidades recién creadas no pueden referenciarse en otra operación del mismo lote; realiza una primera importación, exporta de nuevo y luego crea la propuesta dependiente. Las versiones previas siguen disponibles para las operaciones que ya admitían.

## Privacidad

La exportación privada es material confidencial del Narrador. No la envíes a jugadores ni publiques sus notas, audiencias o enlaces privados. El sistema filtra la proyección de jugador en el servidor; cambiar un evento a otra visibilidad no convierte sus notas privadas en texto compartido.

La aplicación presenta propuestas como cambios pendientes y requiere aprobación manual. No hay borrado definitivo de eventos ni ejecución automática de propuestas.
