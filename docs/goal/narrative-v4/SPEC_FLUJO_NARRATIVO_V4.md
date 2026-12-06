# Especificación de cierre — Flujo Narrativo BloodKeeper V4

## Alcance

Completar el flujo ya existente de preparación y dirección, y cubrir por propuestas aprobadas la continuidad entre una historia y sus sesiones. No se añade un proveedor IA ni una capa narrativa paralela. BloodKeeper conserva el canon; la conversación del agente no escribe ni aprueba cambios por sí sola.

## Contratos de intercambio

- Exportación privada del Narrador: `bloodkeeper.ai-narrative-context` **1.6.0**. Conserva los vínculos historia-sesión de 1.5 y añade el campo de lectura en voz alta (`readAloud`) en contexto de escena, manteniendo las proyecciones privadas.
- Propuesta importable: `bloodkeeper.ai-proposals` **1.0.0, 1.1.0 y 1.2.0**. El parser admite fuentes de exportación 1.0.0–1.6.0; `update_story_guide` requiere envelope 1.1.0 o posterior. En 1.2.0 se habilita retirar una conexión no modificada y clasificar una tarjeta existente como `resolved` con nota privada. El lote se previsualiza y cada propuesta requiere aprobación explícita en la app.
- Hay **32 operaciones** admitidas según el esquema y SPEC-076 canónicos. V4 añade continuidad historia-sesión y estado, y conserva `update_story_guide` como operación incremental de guía.
- Para seguimiento, `update_story_session_progress` tiene como destino una historia existente y cambia solo `progressNotes` del vínculo existente. Exige revisión de historia, UUID de sesión y valor anterior exacto (incluido `null`). No cambia resumen, notas, estado ni campos propios de la sesión.
- `link_story_session` vincula una sesión existente; tras aplicarla hay que reexportar y usar la revisión nueva para escribir el progreso. No se admiten UUID temporales ni dependencias resueltas dentro del mismo lote.
- `update_story_status` usa exclusivamente estas transiciones canónicas y no altera hitos: `planned → active`, `planned|active|completed → archived` y `active → completed`. No se permiten retrocesos ni otras transiciones. Completar requiere una resolución no vacía y `confirmed: true`; archivar no equivale a completar.
- Las revisiones compartidas se consumen operación por operación: aplicar, comprobar resultado, reexportar y preparar la siguiente propuesta con valores actuales.
- `update_story_guide` aplica de 1 a 30 acciones allowlisted sobre una historia existente, preserva los datos no mencionados y requiere revisión actual. `remove_connection` solo retira una conexión del snapshot inicial si UUID, extremos, etiqueta y color coinciden exactamente, sin borrar tarjetas. Una rama superada puede conservarse con una tarjeta `resolved` y explicación privada; no se puede descubrir/reabrir tarjetas, borrar páginas/tarjetas, desvincular recursos/historias ni usar referencias temporales. Las tarjetas añadidas nacen ocultas.

## Mesa de dirección

- DIR-01: el Narrador marca/desmarca la escena seleccionada como realizada desde la Mesa. La lista muestra estados y el contador `X de Y`; la escritura usa la revisión vigente y no convierte el estado operativo en un suceso narrativo. Debe conservar borradores y presentar conflictos si la revisión cambia.
- DIR-02: desde cada recurso vinculado a la escena se abre una ficha de lectura rápida con dos modos: ficha original e interpretación narrativa. Los campos se presentan mediante allowlist por tipo, traducidos a castellano, y se mantienen fuera de la vista de jugadores y de las proyecciones compartidas. Los valores mecánicos no se presentan como dossier de interpretación.

### Entrada y detalle de escena

- Al entrar en «Dirigir sesión» se conserva la lista/selector existente de escenas y la vista compacta de la escena activa. No se convierte la vista de entrada en una pantalla de detalle interminable.
- «Dirigir escena» abre un diálogo amplio con ocho apartados: Dirección, Lectura en mesa, Localizaciones, Pistas, PNJ, Tiradas, Consecuencias y Recursos. Se reutilizan los datos narrativos y operativos de la escena; no se crea un sistema narrativo paralelo.
- El texto para leer a jugadores se presenta en un bloque claramente rotulado y separado de notas/dossiers privados del Narrador. Los recursos vinculados se consultan desde la escena y su ficha permite regresar sin perder escena seleccionada.
- Cerrar mediante Escape o el control visible restaura el foco a «Dirigir escena» y mantiene la selección. El cambio no altera las reglas de escritura, aprobación de propuestas, exportación ni privacidad.

## Agentes V4

Los 13 archivos V3 conservan nombre y función creativa. El paquete V4 actualiza instrucciones generales, sesiones, propuestas, integración común, esquema y SPEC-076. El ciclo es retrospectiva de hechos reales → acuerdo del Narrador → propuesta → aprobación individual en BloodKeeper → verificación → nueva exportación → siguiente lote dependiente. En preparación, el agente usa la exportación más reciente para no repetir preguntas, identificar UUID reales y diferenciar tareas automáticas compatibles de las manuales.

La simulación de protocolo no equivale a afirmar que se ejecutó un agente externo en otro chat. Ningún JSON se declara aplicado hasta confirmar la respuesta de BloodKeeper o la nueva exportación.

## Privacidad y límites

- Notas, preparación, dossiers privados y exportación privada pertenecen al Narrador. Para jugadores solo se proyecta contenido compartido según el contrato existente.
- La aprobación de ideas por el Narrador y la aprobación técnica de cada propuesta en la interfaz son controles separados.
- El cambio de escena realizada es operativo; no registra por sí mismo un acontecimiento.
- No se añadió esquema de datos ni migración. No hay referencias temporales entre entidades creadas dentro de un lote. No vinculados/archivados no se editan por estas propuestas.
- Fuera de alcance: rediseño, cambios de reglas V5, sincronización entre chats y nuevas operaciones no verificadas.

## Verificación de cierre — 2026-12-05

La transición `active → archived` forma parte de la allowlist y cuenta con cobertura de dominio e integración HTTP, incluida la comprobación de que el archivo conserva resolución, hitos y vínculos narrativos. Recuentos finales: API 1183/1183, web 2747/2747; integración HTTP 36/36 y ensayo Director Desk en PostgreSQL aislado 1/1; 0 fallos en 37 casos distintos. Los builds incluyen typecheck. No se hicieron push ni merge.

El ciclo final de QA de hitos y notas por historia-sesión se completó mediante aprobación manual en la interfaz y reexportación privada. La historia sintética avanzó de revisión 22 a 23; exportación generada `2026-12-05T12:02:52.092Z`. Los cinco hitos conservan su nota y estado, con dos alcanzados y tres planificados (40 %); el contexto/trasfondo existentes y la nota archivada se preservan. Se agregó una nota específica a una sesión que sigue en preparación, sin representarla como jugada. La misma sesión archivada mantiene textos de avance distintos en dos historias. La importación se aplicó 1/1; el panel IA no conserva propuestas pendientes.

Las instrucciones fuente V4 se contrastaron directamente con los apartados 15–19 del GOAL: contienen el proceso retrospectivo, fases A/B, cola recuperable y mensajes exactos de espera/cierre; la prohibición heredada de modificar el estado general de historias mediante JSON fue eliminada. Las instrucciones conservan los módulos V3. El agente de ChatGPT externo no se ejecutó; su secuencia se verificó mediante simulación documentada, sin atribuirla a una ejecución real.

### Verificación visual adicional — 2026-12-06

En `.84`, con datos QA sintéticos, se confirmó el flujo de entrada de la mesa y las ocho pestañas del diálogo de escena. Se enlazaron un PNJ y una localización de prueba; ambos aparecen en sus apartados y sus fichas abren desde Recursos. La ficha privada se mostró en sesión Narrador y su botón de retorno restauró la escena. La lectura en mesa tiene un rótulo explícito de audiencia. Escape cerró el diálogo y devolvió el foco a la acción de apertura. Sin cambios en API, Prisma ni contrato de agente. Suite web desplegada: 2753/2753; suite API reconstruida desde la rama: 1183/1183.

### Cierre de contrato del guion — 2026-12-06

El importador de guía requiere propuestas 1.1.0 o posteriores. En formato 1.2.0 admite `remove_connection` con UUID y valores anteriores exactos (`from`, `to`, `label`, `color`), retirando solo el enlace y manteniendo las tarjetas. También admite clasificar una tarjeta ya existente como `resolved` con una nota privada no vacía que explique la rama sustituta. Se prohíbe descubrir/reabrir mediante esta acción, borrar páginas/tarjetas, desvincular recursos/historias, reemplazar la guía entera o usar referencias temporales. Las acciones 1.1 y exportaciones privadas 1.0–1.6 conservan compatibilidad.

Validación sintética real: fase A importó cambios de estructura, textos, posiciones, conexiones, apariciones y vínculos; fase B retiró una conexión obsoleta y conservó la rama como resuelta. Reexportación privada confirmó el resultado y los datos no mencionados. La lista de recursos de previsualización del importador se completó para las cinco categorías activas; la comprobación de aparición en la página primaria se alinea ahora con el rechazo del servidor. Suites finales de esta revisión: web 2761/2761 y API 1183/1183. No se ensayaron manualmente todas las permutaciones de las 32 operaciones ni una conversación de agente externo; no hubo push, merge ni cambios en producción.
