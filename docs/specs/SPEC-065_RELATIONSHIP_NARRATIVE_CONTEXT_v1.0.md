# SPEC-065 — Relaciones narrativas v1

## Alcance
La vista «Relaciones» conecta el mapa ya existente a la Sala de Investigación. No sustituye la Pizarra, Cronología ni Archivo. No requiere migración: los mapas permanecen en los JSON existentes de `ChronicleRelationshipMap`.

## Datos y permisos
El contexto de cada conexión utiliza el campo `narrative` definido en SPEC-075. Es opcional y se guarda exclusivamente en el mapa privado de su propietario; el backend rechaza cualquier metadato narrativo en mapas compartidos. Los mapas de cada persona siguen aislados. Este contrato sustituye la propuesta anterior de `narrativeContext`, que no llegó a implementarse.

## Referencias
Se mantienen PJ y PNJ y se añade `ORGANIZATION`; la autorización de lectura de ficha sigue comprobándose al abrir el recurso. Los datos narrativos no se copian al publicar una tarjeta.

## Perspectiva
La conexión dirigida A→B representa la perspectiva desde A. Para registrar la percepción de B se crea otra conexión B→A; `both` sigue indicando una lectura mutua.

## Compatibilidad y validación
Los campos son opcionales, mapas anteriores siguen aceptándose, límites y claves desconocidas se validan en backend, y no se cambia la Pizarra. Pruebas: `relationship-narrative-context.test.mjs` (API) y `relationship-narrative-navigation.test.mjs` (web).
