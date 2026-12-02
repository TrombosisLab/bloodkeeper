# SPEC-071 — Conocimiento narrativo en pistas y documentos

## Alcance

Amplía las tarjetas privadas existentes del guion de historias. No crea una entidad de pista paralela: conserva identificadores, estado, descripción, nota privada, enlaces a recursos y conexiones del tablero.

## Datos

En `ChronicleStory.narratorGuide.cards[]`, opcionalmente:

| Etiqueta | Identificador | Tipo | Valores | Visibilidad |
| --- | --- | --- | --- | --- |
| Naturaleza | `knowledge.classification` | enum | `confirmed`, `false`, `rumor`, `hypothesis` | Solo Narrador |
| Quién conoce esta información (legado) | `knowledge.whoKnows` | texto, máx. 1000 caracteres | libre | Solo Narrador |
| Conocimiento por actor | `knowledge.knownBy[]` | lista de `{kind,id,state}` | `kind`: `character`/`npc`; `state`: `knows`, `suspects`, `misled`, `unaware` | Solo Narrador |
| Entidades relacionadas | `knowledge.references[]` | lista de `{kind,id}`; máx. 24 | `kind`: `character`, `npc`, `location`, `event`, `story`, `session`, `scene` | Solo Narrador |

Solo se acepta `knowledge` en tarjetas de tipo `clue` o `document`. `knownBy` admite hasta 50 actores únicos y `references` hasta 24 entidades únicas por tarjeta. Cada UUID debe identificar una entidad vinculada a la historia actual, una escena de una sesión vinculada o, para `story`, otra historia de la misma crónica. Los recursos (incluidos documentos y artefactos) siguen usando `resourceIds`; los enlaces entre guiones siguen usando `storyLinks`. El API rechaza tipos desconocidos, duplicados y referencias ausentes o ajenas a la crónica. Los campos ausentes siguen siendo válidos. No requiere migración: `narratorGuide` ya es JSON opcional y las tarjetas antiguas permanecen válidas.

## Semántica

- `state` sigue indicando si la tarjeta está pendiente (`hidden`), descubierta (`discovered`) o resuelta (`resolved`). No implica por sí solo quién conoce el contenido.
- `classification` describe la naturaleza de la información, sin decidir lo que los personajes creen.
- `knownBy` conserva identidad y estado de conocimiento por actor. No crea vínculos de reparto ni representa un registro de auditoría.
- `references` enlaza una pista con IDs canónicos verificables de personajes, PNJ, lugares, sucesos, historias, sesiones y escenas. El editor solo ofrece entidades de la crónica; la importación debe respetar la misma validación del servidor.
- `whoKnows` se conserva por compatibilidad para textos anteriores; no sustituye las referencias estructuradas.
- La verdad puede estar confirmada para el Narrador mientras un personaje solo la sospecha; ambos matices se registran separadamente.

## Privacidad y exportación

El guion permanece exclusivo del Narrador mediante las proyecciones actuales. La exportación narrativa privada incluye clasificación, estados de conocimiento y los IDs de las entidades relacionadas si están presentes; la exportación compartida no incluye `narratorGuide`. Los campos vacíos no generan texto.

## Límites

No se guarda todavía quién descubrió la pista, cuándo la descubrió ni la procedencia temporal de cada cambio. La fase actual no publica pistas automáticamente ni modifica hechos de sesiones archivadas.
