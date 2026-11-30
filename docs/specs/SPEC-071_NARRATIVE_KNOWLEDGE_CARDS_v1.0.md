# SPEC-071 — Conocimiento narrativo en pistas y documentos

## Alcance

Amplía las tarjetas privadas existentes del guion de historias. No crea una entidad de pista paralela: conserva identificadores, estado, descripción, nota privada, enlaces a recursos y conexiones del tablero.

## Datos

En `ChronicleStory.narratorGuide.cards[]`, opcionalmente:

| Etiqueta | Identificador | Tipo | Valores | Visibilidad |
| --- | --- | --- | --- | --- |
| Naturaleza | `knowledge.classification` | enum | `confirmed`, `false`, `rumor`, `hypothesis` | Solo Narrador |
| Quién conoce esta información | `knowledge.whoKnows` | texto, máx. 1000 caracteres | libre | Solo Narrador |

Solo se acepta `knowledge` en tarjetas de tipo `clue` o `document`. El campo se omite si está vacío. No requiere migración: `narratorGuide` ya es JSON opcional y las tarjetas antiguas permanecen válidas.

## Semántica

- `state` sigue indicando si la tarjeta está pendiente (`hidden`), descubierta (`discovered`) o resuelta (`resolved`). No implica por sí solo quién conoce el contenido.
- `classification` describe la naturaleza de la información, sin decidir lo que los personajes creen.
- `whoKnows` registra en texto libre quién la conoce, sospecha o desconoce. No crea relaciones automáticas ni representa un registro de auditoría.
- La verdad puede estar confirmada para el Narrador mientras un personaje solo la sospecha; ambos matices se registran separadamente.

## Privacidad y exportación

El guion permanece exclusivo del Narrador mediante las proyecciones actuales. La exportación narrativa privada lo incluye si hay datos; la exportación compartida no incluye `narratorGuide`. Los campos vacíos no generan texto.

## Pendiente

Futuras iteraciones podrían reemplazar el texto libre de conocimiento por vínculos persistentes a actores y registrar cómo/cándo se descubrió cada pista. La fase actual no publica pistas automáticamente ni modifica hechos de sesiones archivadas.
