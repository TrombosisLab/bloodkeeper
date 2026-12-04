# Matriz parcial de privacidad API — 2026-12-04

## Alcance

Comprobación de solo lectura y dos intentos de escritura no autorizada contra la API de `.84`, con las tres cuentas de prueba autorizadas y una crónica compartida por los dos jugadores. Las credenciales, cookies, identificadores y contenidos privados no se incluyeron en este informe.

## Resultados

Las tres cuentas iniciaron sesión (HTTP 200). En la crónica QA compartida:

| Endpoint/operación | Narrador | Jugador 1 | Jugador 2 |
|---|---:|---:|---:|
| GET auditoría de importaciones IA | 200 | 403 | 403 |
| GET dossiers de guía | 200 | 403 | 403 |
| GET biblioteca vinculada a crónica | 200 | 403 | 403 |
| GET notas privadas del participante | 200 | 403 | 403 |
| GET contexto del cuaderno | 200 | 200 | 200 |
| GET notas visibles del cuaderno | 200 (`canManage=true`) | 200 (`canManage=false`) | 200 (`canManage=false`) |
| GET sesiones | 200 (4 sesiones) | 200 (4 sesiones) | 200 (4 sesiones) |
| GET historias compartidas | 200 (0 en esta crónica) | 200 (0) | 200 (0) |

En el contexto del cuaderno, el Narrador recibió 33 recursos privados; ambos jugadores recibieron cero recursos con visibilidad `narrator_only`. La respuesta de contexto de jugador no incluyó claves de notas del Narrador, notas secretas, pistas ocultas ni notas privadas. No se copiaron ni imprimieron valores narrativos.

También se probó una crónica del Narrador de la que ninguno de los jugadores era miembro: ambos recibieron HTTP 403 al consultar el contexto del cuaderno, la auditoría IA y los dossiers de guía.

## Protección de escrituras

Cada jugador intentó crear un registro de auditoría IA y modificar notas privadas de participante. Las cuatro operaciones recibieron HTTP 403. El número de lotes de auditoría se mantuvo en 20 y las notas privadas se compararon en memoria antes y después: no cambiaron.

## Conclusión y límites

Esta evidencia confirma separación efectiva en las rutas probadas, incluyendo denegación de lecturas y escrituras privadas para jugadores y aislamiento de una crónica ajena. No equivale a una matriz exhaustiva de todos los endpoints, tipos de visibilidad (por ejemplo, jugador seleccionado), rutas de imágenes/archivos, sesión visual completa ni prueba de penetración. La auditoría general continúa abierta. No se modificaron datos de aplicación, no se desplegó y no se hizo commit, push ni merge.
