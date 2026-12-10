# ADR-001: identidad independiente para cada uso de un recurso temporal

- Estado: Aceptado
- Fecha: 2026-12-09
- Alcance: recursos narrativos reutilizables por crónica

## Contexto

Un mismo concepto narrativo puede reaparecer con diferente dossier, mecánicas, notas, imagen o relación con el mundo. Reutilizar el mismo `LibraryResource` sobrescribiría la ficha que necesitan sesiones históricas; copiar solo el texto sin identidad estable rompería vínculos de escenas y exportaciones.

## Decisión

Representar el concepto reutilizable como un slot de Narrador/Crónica y crear un `LibraryResource` canónico distinto para cada uso. Las escenas, sesiones, visibilidad y exportación continúan usando las relaciones existentes con el UUID de esa aparición. Una aparición liberada se conserva como historial inmutable; la siguiente se instancia con UUID nuevo. La promoción mantiene el UUID actual.

La gestión de slots es exclusiva del Narrador. Las restricciones se hacen cumplir tanto en controladores como en base de datos para impedir que una ruta alternativa sobrescriba una aparición liberada.

## Alternativas descartadas

1. Sobrescribir un recurso canónico existente: mezcla estados de épocas y altera la historia.
2. Crear solo snapshots JSON sin recurso canónico: requiere duplicar vínculos, permisos, imagen y exportación en numerosos consumidores.
3. Archivar el mismo recurso al terminar: no permite reutilizarlo sin perder el snapshot anterior.

## Consecuencias

- Cada aparición consume un UUID de recurso y conserva relaciones propias.
- La liberación exige que no existan sesiones en preparación vinculadas.
- Los formatos de exportación incorporan `temporaryResources[]` en 1.7.0 sin quitar campos anteriores.
- El ciclo de vida permanece manual; la IA solo actualiza recursos vigentes bajo las reglas ya existentes.
- Las migraciones son aditivas y no reescriben datos existentes.
