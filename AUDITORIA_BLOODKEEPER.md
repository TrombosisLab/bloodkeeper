# Auditoría BloodKeeper — Registro continuo

Última actualización: 2026-12-04 (UTC).

## Alcance y seguridad

- Entorno autorizado: servidor de pruebas `192.168.1.84`, repositorio `/home/trombosis/vampiro-v5-revolution`.
- Rama observada: `feature/character-advantages-catalog-84`, HEAD `1997094` al inicio de esta revisión; coincide con `origin`.
- Se usó el navegador integrado y la conexión SSH autorizada. No se trabajó en `.123`, no se cambió de rama, no se hizo pull, push, fusión, commit ni migración. Tras compilar y pasar la suite, se reconstruyó/reinició únicamente `v5r-web`; la API no se reinició.
- Se preservaron los cambios preexistentes. La única fuente de producción nueva de esta continuación es el panel de Inicio; se añadió una prueba de contrato y se actualizaron los informes. Los datos creados para el E2E son datos sintéticos del servidor de pruebas.
- El usuario confirmó que `.84` es el servidor correcto y que cualquier bloqueo de seguridad real debe respetarse. No apareció ningún aviso de seguridad en la comprobación visual descrita aquí; no se intentó eludir ninguno.

## Estado técnico inicial observado

- Servicios Docker de API, web, PostgreSQL, backup scheduler y backup worker: saludables.
- `/health`: API y base de datos `ok`. Frontend y API respondieron HTTP 200.
- `git diff --check`: limpio.
- Suite API: 1175/1175; suite web: 2726/2726 en el árbol de partida.
- Árbol remoto ya contenía cambios locales ajenos a esta auditoría: 21 archivos modificados y 10 sin seguimiento en la última lectura. No se descartó ni sobrescribió ninguno.
- Espacio en `/home`: 33 GB totales, 23 GB usados (74 %), 8,3 GB libres en la lectura tomada.
- Backup más reciente localizado: `bk-before-audit-20261203-233257.dump`, 193 MB, 2026-12-03 23:33 CET. `pg_restore -l` lo validó y se completó una restauración en PostgreSQL temporal con `--network none`: 89 tablas y 79 migraciones finalizadas. El contenedor temporal se retiró; la base activa no se modificó.

## Cola de trabajo vigente

| ID | Módulo / prioridad | Tarea | Estado | Resultado o bloqueo |
|---|---|---|---|---|
| IA-01 | Integración IA / P1 | Exportar-importar-reexportar recursos, PNJ, historias, participantes, relaciones, conocimiento, movimientos, sesiones, escenas y vínculos | Completada para el alcance solicitado | Ciclos QA, revisión de conflicto, privacidad y sesión/escena detallada documentados en `CIERRE_INTEGRACION_IA.md`; API 1177/1177 y web 2728/2728. La matriz exhaustiva de todos los endpoints permanece como tarea general PRIV-02, no como carencia confirmada de este contrato IA. |
| IA-02 | Datos IA / P1 | Localizar el registro original de María de los Santos y verificar crónica/export | Bloqueada por dato ausente | No se halló fila con ese nombre en la base de `.84`; prueba sintética cubre el camino de PNJ referenciado. |
| PRIV-02 | Privacidad / P0 | Ejecutar matriz visual/API de compartición privada, compartida con todos y solo con jugador elegido | Parcial reforzada | API comprobada con Narrador y ambos jugadores: 403 para auditoría, dossiers, biblioteca vinculada y notas privadas; contexto del cuaderno omite recursos `narrator_only`; lecturas de crónica ajena denegadas. Falta cobertura completa de endpoints y visibilidad por jugador. Ver `MATRIZ_PRIVACIDAD_API_20261204.md`. |
| PLAYER-04 | Experiencia de juego / P1 | Ciclo de partida enlazada con tirada, consecuencia, daño/recuperación, evolución y cierre | Parcialmente completada | Tirada privada de personaje comprobada sin mutación; falta ciclo completo con consecuencias y ambos jugadores. |
| RULES-02 | Reglas/catálogos V5 / P1 | Comparar catálogos y cálculos contra especificaciones/fuentes canónicas | Parcialmente completada | Se inspeccionaron 163 definiciones compartidas (11 trasfondos, 71 méritos y 81 defectos); Enemigo está activo y cubierto por vínculos opcionales con Aliados. 108 pruebas enfocadas pasan y Enemigo se ve en una ficha real. Falta comparar exhaustivamente con fuentes canónicas y verificar el catálogo durante la creación. |
| ADMIN-02 | Administración / P2 | Probar flujos administrativos mutantes en usuarios/datos/backup/restore | Parcialmente completada | Paneles inspeccionados en lectura; no se ejecutaron operaciones mutantes. |
| UI-02 | Visual/accesibilidad / P2 | Matriz escritorio/tablet/móvil, teclado y lector de pantalla | Parcialmente completada | La visual móvil no pudo verificarse con el viewport anterior; hace falta una prueba de viewport fiable y barrido de pantallas. |
| PERF-01 | Rendimiento / P2 | Medir carga y escenarios representativos de datos, localizar optimizaciones justificables | Parcialmente completada | Solo hay mediciones puntuales de HTML y consumo Docker; no hay benchmark ni prueba de carga. |
| DASH-01 | Dashboard / P2 | Corregir máximos de Salud/Voluntad | Completada y desplegada | Prueba 2727/2727; Chuela confirmó Xoán 6/6 y Mara 7/7, ambos con máximos dinámicos; web saludable. |

## Integración IA — comprobaciones E2E

Los datos son sintéticos y privados para QA. Los ciclos de importación IA se probaron en `QA E2E · 2026-12-01 · Narrativa IA`. Además, el flujo visual del narrador desde cero se completó en `QA Narrador desde cero · 2026-12-04`. No incluir UUID ni contenido de crónicas reales en materiales compartidos.

| Área | Comprobación | Resultado |
|---|---|---|
| Contrato/build | API y web construyen; suites completas | API 1175/1175, web 2726/2726 en el estado revisado. |
| Participante de historia | Vinculación de participante existente y actualización de perspectiva | Aplicada y reexportada; se verificaron los campos narrativos de perspectiva. |
| Conflicto de revisión | Se cargó una propuesta obsoleta en el importador | Quedó bloqueada; el importador pidió reexportar. No se aprobó. |
| Tarjeta de conocimiento | Propuesta de creación, persistencia y exportación | Aplicada; aparece en el dossier privado con identificador estable y clasificación. Hubo un primer intento `APPLY_FAILED` y un reintento exitoso; no se atribuye causa sin evidencia. |
| Relación | Crear relación entre entidades existentes | Aplicada y visible en mapa/exportación privados; no aparece en exportación compartida. |
| Movimiento del mundo | Crear y actualizar movimiento | Aplicado; revisiones e historial de transición persistidos. |
| Recursos/PNJ | Crear recursos narrativos y actualizar recurso y capacidades mecánicas de PNJ | Aplicado; se verificó exportación privada. Pruebas de código cubren `updatedAt` y valores de actualización. |
| PNJ solo referenciado | Cobertura de NPC referido por historia, no solo por enlace de recurso | Prueba automatizada incluye a María de los Santos en `narratorNpcs` con `updatedAt`. No se encontró una fila real con ese nombre en la base revisada, así que no se pudo reproducir el registro original. |
| Historia | Crear y actualizar historia | Aplicadas; revisión incrementada y estado/valores persistidos. |
| Sesión/mesa | Crear sesión, actualizarla y crear escena detallada | Aplicado. La escena contiene los nueve campos narrativos/operativos inspeccionados. |
| Recursos de escena | Vincular recurso existente a escena | Aplicado, visible tras reexportar. |
| Privacidad de jugador | Chuela y Flukke: exportación y vista de crónica/sesión | UI no expone exportación privada ni revisión de propuestas; sesión muestra información protegida; exportación compartida no contiene dossiers/notas/contexto privado. |
| Defecto Enemigo | Ficha real de Chuela, Xoán Souto (Brujah) | Confirmado visualmente en “Defectos”: Enemigo, descripción y puntuación 2/5. La carencia reportada era de visibilidad/ubicación, no ausencia del catálogo. |

## Flujo visual del Narrador desde cero

En `QA Narrador desde cero · 2026-12-04` se creó desde la interfaz una crónica sintética con historia principal, premisa, situación, resumen compartido, notas privadas y cinco hitos; se verificó la historia guardada. Se creó `QA PNJ primera crónica · 2026-12-04` y la ficha visual mostró notas privadas y visibilidad `Solo Narrador`. Se preparó una sesión QA con objetivo y resumen privado, se creó la escena `La tienda después del cierre` con sus nueve campos de dirección, se guardó y se verificó su persistencia. El PNJ quedó vinculado al contexto de sesión y a la escena, y apareció en la Mesa de dirección. No se invitaron jugadores ni se completó/cerró la sesión. Los registros QA permanecen en `.84` para revisión del propietario.

## Otras áreas y estado

| Área | Resultado/estado |
|---|---|
| Catálogo de ventajas/defectos | La suite web completa pasa; Enemigo se confirmó en una ficha real. No se realizó una comparación exhaustiva de todas las opciones frente a fuentes canónicas V5. |
| Navegación jugador | Chuela tiene 46 fichas activas y 1 borrador; Flukke, 3 activas. Se abrió una ficha de Chuela; no se recorrieron de punta a punta creación, evolución, tiradas y recuperación. |
| Administración | Se comprobó visualmente la cuenta y paneles de usuarios, estado, almacenamiento y backups; no se ejecutaron operaciones administrativas mutantes ni un recorrido exhaustivo de todos sus flujos. |
| Narrador desde cero | Flujo de preparación superado hasta una sesión con escena y PNJ enlazado; no se invitó a jugadores ni se jugó/cerró la sesión. |
| Revisión responsive/accesibilidad | No se recorrió toda la aplicación en escritorio, tablet y móvil ni teclado/lector de pantalla. Se intentó viewport de 390 px en la ficha; el navegador mantuvo 1041 px y se restauró al tamaño normal, así que no cuenta como prueba móvil visual. |
| Rendimiento | Medición puntual: HTML local del web ~3,96 ms / 1085 bytes; snapshot Docker: web ~115 MiB, API ~495 MiB, PostgreSQL ~186 MiB, worker ~55 MiB. No equivale a benchmark de la aplicación ni a prueba de carga. |
| Backups | Scheduler/worker saludables. Dump del 3 de diciembre validado y restaurado en entorno temporal aislado: 89 tablas, 79 migraciones. |

## Hallazgos

- `BASE-01` — Estado inicial era más cambiante que el recuento comunicado: aumentó de cinco a seis archivos no rastreados durante el trabajo. Se conservaron todos; no se investigó propiedad archivo por archivo para evitar alterar desarrollos concurrentes.
- `IA-01` — La exportación/importación privada cubrió los ciclos E2E indicados arriba. No se implementaron referencias temporales entre entidades creadas dentro de un mismo lote, conforme a la limitación acordada.
- `PRIV-01` — En UI las cuentas de jugador no ven controles privados ni dossier del narrador en los flujos probados. Inspección de código: la auditoría IA consulta crónicas cuyo `narratorId` es el actor; el cuaderno exige narrador o participante activo y filtra notas por visibilidad/audiencia. Sin autenticación, auditoría IA devolvió HTTP 401. Como Chuela, jugador activo en una crónica, el mismo endpoint devolvió `CHRONICLE_NARRATOR_REQUIRED`; `/notebook/context` devolvió JSON visible sin campos de notas del narrador, información oculta, mapa privado ni dossier completo. Es una comprobación focalizada, no una batería exhaustiva de todos los endpoints.
- `PLAYER-02` — En Sala de Investigación, Chuela creó una anotación privada de QA y la archivó desde “Eliminar tarjeta”. La confirmación indicó archivo recuperable; tras confirmar, la vista de tarjetas quedó vacía. No se tocó una tarjeta preexistente.
- `PLAYER-03` — Como jugador se verificaron las superficies compartidas de crónica/historia/sesión. En `QA E2E`, Chuela generó una tirada d10 privada de alcance sesión (resultado 7); no se cambió su ficha ni sus recursos. La crónica nueva del Narrador no apareció en su lista. Flukke vio su personaje vinculado y seis sesiones completadas en `La marea de los nombres`.
- `ADMIN-01` — El usuario `trombosis` es administrador además de narrador/jugador. Paneles de almacenamiento y backup informaron 1.551,8 MB gestionados, 21 copias contabilizadas, última copia correcta e integridad verificada. No se accionó el botón de copia manual ni se modificó configuración.
- `UI-01` — El intento de viewport 390×844 no modificó el ancho de la pestaña (el documento seguía midiendo ~1041 px). Se restableció el tamaño normal; no se afirma validación visual móvil.
- `OPS-02` — Una conexión SSH devolvió inicialmente `Permission denied` al abrir el puerto 22. Se detuvo el intento; tras concederse el permiso de red de esta sesión, la conexión autorizada con la clave indicada volvió a funcionar. No se eludió una advertencia del servidor ni se cambió su configuración.
- `OPS-01` — El backup más reciente observado se restauró con éxito en instancia temporal aislada. Queda como mejora operativa automatizar comprobación periódica de antigüedad/restauración; la prueba puntual no acredita todos los backups históricos.
- `RULES-01` — Enemigo se encuentra y representa correctamente en una ficha; el catálogo V5 completo sigue sin auditoría de exhaustividad.

## Límite del registro

Este archivo acredita únicamente las comprobaciones enumeradas. Las áreas marcadas como incompletas no deben interpretarse como aprobadas. Los datos QA sintéticos permanecen en `.84` para inspección; no se publicó código ni documentación en Git remoto.

## Continuación de auditoría — 2026-12-04

- Prueba con personaje enlazado: Chuela realizó una tirada privada de Fuerza 4 + Pelea 3 (reserva 7, un dado de Hambre), con 6 éxitos. El historial la identificó como privada y de alcance de sesión. Xoán Souto permaneció con Hambre 1/5, Salud 6/6 y Voluntad 5/5; la tirada no alteró su ficha.
- Verificación visual adicional tras el despliegue: al seleccionar la crónica existente `La marea de los nombres`, el resumen de Chuela mostró Mara Souto con Salud 7/7 y Voluntad 6/6. Esto confirma que los máximos varían por personaje y no quedaron fijados a 5 ni codificados para Xoán.
- Defecto visual reproducido en Inicio: el resumen de Xoán mostraba `Salud 6 de 5`. La ficha persistida confirma Salud máxima 6 (Resistencia 3 + 3) y Voluntad máxima 5 (Resolución 3 + Compostura 2). El componente compartía un máximo fijo de 5 para ambas pistas, mientras la API ya enviaba máximos calculados.
- Corrección local y acotada: Inicio lee el máximo de cada pista desde la respuesta del personaje y conserva 5 como fallback para respuestas antiguas. Se añadió una prueba de contrato. Build y suite web después del cambio: 2727/2727; log `/tmp/bk-dashboard-maxima-web-20261204.log`.
- Tras pasar las pruebas, se reconstruyó y desplegó la web de `.84`; `v5r-web` quedó saludable y HTTP local respondió correctamente. En navegador, la sesión de Chuela mostró Salud 6/6 y Voluntad 5/5. La API no se reinició. No se hizo commit ni push.
- Esta comprobación confirma solo el defecto observado de Salud/Voluntad; no supone que se haya completado la revisión visual o mecánica de todas las secciones.
- Catálogo compartido en la rama `feature/character-advantages-catalog-84`: manifiesto `2026.08.03-t`, 163 definiciones activas catalogadas por tipo (11 trasfondos, 71 méritos, 81 defectos). `Enemigo` está marcado activo, admite varias instancias, ratings 1–5, exige detalles narrativos y permite enlazarse opcionalmente a Aliados; la UI contiene su formulario de detalles y reglas de relación. La suite enfocada (build y pruebas de catálogo, padres, ratings, fichas, depredador y Ventajas) pasó 108/108. Esto verifica consistencia interna, no exhaustividad canónica.
- La inspección del creador con Chuela se hizo con un borrador temporal sin guardar y se abandonó antes de Ventajas; por tanto, no cuenta como verificación visual de que el elemento Enemigo aparezca en ese paso. No se creó ni persistió un personaje de prueba.
- Después del despliegue, la ficha real de Xoán Souto muestra `Enemigo` bajo Defectos, con el texto de Damián Seoane, rating 2/5 y referencia «Libro Básico · p. 179». La pista de Salud muestra 6 casillas disponibles dentro de una escala visual de 10; el rótulo «Máximo 10» refiere a esa escala común, mientras las casillas restantes aparecen como no disponibles. No se modificó la ficha.
- Suites completas sobre el árbol actual: API 1175/1175 y web 2727/2727. Se reconstruyeron y actualizaron los dos contenedores de `.84`; ambos quedaron saludables y la web respondió HTTP 200. No se hizo commit ni push.

## Continuación de auditoría — 2026-12-04 (revisión actual)

### Estado técnico y dependencias

- Rama y base conservadas: `feature/character-advantages-catalog-84`, HEAD `1997094`. El árbol sigue teniendo modificaciones locales previas; no se descartaron, prepararon ni publicaron cambios. No se trabajó en `.123`.
- Para corregir avisos de dependencias se actualizaron únicamente `apps/api/package-lock.json` y `apps/web/package-lock.json`, con actualizaciones compatibles y sin cambiar `package.json` ni subir Nest a una versión mayor. API de producción: 0 vulnerabilidades; auditoría completa de web: 0. En API quedan 3 avisos moderados de herramientas de desarrollo bajo `@nestjs/cli` (`glob`/`minimatch`); el arreglo disponible exige Nest CLI 12, por lo que se dejó sin aplicar.
- Build y suites completas con esos lockfiles: API 1175/1175 (`/tmp/bk-audit-api-after-lockfix-20261204.log`), web 2727/2727 (`/tmp/bk-audit-web-after-lockfix-20261204.log`). `git diff --check` limpio.
- Se reconstruyeron y recrearon solo API y web en `.84`; ambos quedaron saludables y el endpoint web devolvió HTTP 200. Health de API y base de datos: `ok`. `prisma migrate status`: 79 migraciones, esquema actualizado; no se aplicó ninguna migración.
- En esta continuación no se modificaron fuentes de producción ni datos persistidos; las operaciones de navegador fueron de consulta y se cerró la sesión de Flukke. Los datos QA creados en pruebas anteriores permanecen en la crónica QA, para que el propietario pueda revisarlos.

### Revisión visual y permisos con cuentas reales

- Como Narrador, la exportación privada de `QA E2E · 2026-12-01 · Narrativa IA` ofreció el conjunto completo de 5/5 historias y 3/3 sesiones, fichas de recursos y capacidades mecánicas de PNJ. El selector de capacidades mecánicas de PJ estaba desactivado. La vista JSON incluía IDs/revisiones y `updatedAt`, la lista `narratorNpcs`, participantes con perspectiva y la tarjeta QA de conocimiento. La interfaz avisa explícitamente que el archivo contiene secretos, no se envía a una IA y no debe compartirse con jugadores.
- Como jugador Flukke, la crónica QA mostró 0 historias compartidas y no presentó ni exportación privada ni revisión de propuestas. En la crónica activa, el archivo mostró 38 fichas consultables (16 anotaciones, 11 personas, 5 lugares, 2 organizaciones, 2 artefactos y 2 documentos); al abrir Damián Seoane se mostró la ficha visible, sin el dossier privado del Narrador. Historia global mostró 16 entradas compartidas.
- En Relaciones de Flukke, el mapa privado apareció seleccionado por defecto. El selector de mapas compartidos solo ofreció mapas compartidos para la coterie y se restauró la vista privada antes de terminar. No se editaron tarjetas ni relaciones.
- En Administración, `trombosis` aparece con roles de administrador, narrador y jugador; Chuela y Flukke aparecen como jugadores. La vista mostraba 24 cuentas (23 activas y 1 desactivada), 1 narrador y 1 administrador. No se cambiaron roles ni cuentas.
- Captura visual de Historia a 1024 px: las categorías pasaron a dos filas sin desbordamiento horizontal evidente. No sustituye una matriz de móvil/tablet, ni una revisión de teclado o lector de pantalla.

### Registro de importaciones IA y limitaciones

- El historial privado confirma operaciones aplicadas para recursos y capacidades de PNJ, movimientos del mundo, historias, participantes/perspectivas, relaciones, tarjetas de conocimiento, sesiones, escenas y vínculos de recursos a escenas. El JSON `bk-audit-ai-knowledge-card-create-84.json` tuvo un intento fallido (`APPLY_FAILED`, 2026-12-03 23:18:34 UTC) y otro posterior aplicado con el mismo `clientId` (23:30 UTC). La exportación privada actual contiene la tarjeta esperada. El registro no ofrece detalle suficiente para atribuir la causa del primer fallo y no se repitió la importación durante esta revisión.
- La matriz exhaustiva de autorización de todos los endpoints, una partida completa con tiradas y consecuencias/evolución, la comparación canónica de todo el catálogo V5, revisión completa responsive/accesible y benchmark de rendimiento siguen pendientes. La prueba de backup disponible es puntual, no una verificación de toda la retención histórica.

Esta actualización no convierte la auditoría general en aprobada: los límites pendientes siguen siendo explícitos. No hubo commit, push ni merge.

### Evidencia posterior — 2026-12-04

- Tras reconstruir imágenes, se confirmó inicialmente que los contenedores seguían usando imágenes anteriores; se recrearon exclusivamente API y web. Luego los IDs de imagen en ejecución coincidieron con los recién construidos. API/web quedaron saludables, API reportó DB `ok` y la web respondió HTTP 200.
- Prueba autenticada con centinelas sintéticos: Narrador ve los datos privados de sesión y contexto de escena; Chuela y Flukke reciben los campos de sesión como `null`, no reciben `narrativeContext` ni preparación y ven únicamente la escena pública actual. El detalle de la historia privada devolvió 403 a ambos. No se imprimieron ni guardaron los valores centinela.
- Matriz posterior al despliegue: Admin obtiene 200 en rutas privadas y de administración; los jugadores obtienen 403 en detalle privado, auditoría IA y administración, y 200 solo en la sesión/workspace con proyección pública.
- La propuesta local `bk-audit-ai-knowledge-card-create-84.json` pasó `parseProposalDocument`; la auditoría preexistente indica `APPLIED`. La tarjeta coincide con los campos y recurso de la propuesta, permanece oculta y la revisión de historia avanzó de 2 a 3. No se repitió la importación. El historial vigente suma 28 ítems: 27 aplicados, uno `APPLY_FAILED`, ninguno pendiente; el fallo conserva solo un código genérico.
- Se restauró un dump nuevo de 202 MB en PostgreSQL 17 con red deshabilitada; `pg_restore --exit-on-error` terminó bien y coincidieron seis recuentos (24 usuarios, 11 crónicas, 84 personajes, 44 sesiones, 19 lotes y 27 ítems IA). El entorno temporal y el dump fueron limpiados; la base activa quedó intacta.
- Medición caliente interna (3 llamadas secuenciales por endpoint): medianas health 16.7 ms, recursos 19.1 ms, historias 24.5 ms, sesiones 13.9 ms, mapa 13.0 ms y auditoría IA 12.1 ms. Es una señal puntual, no benchmark.
- Catálogo: 163 definiciones; `enemy`/Enemigo está activo en el catálogo canónico de la aplicación y la nueva prueba confirma su selección independiente y los vínculos opcionales compatibles. No equivale a contrastar todo el catálogo con el libro fuente.
- Suites completas con el árbol auditado: API 1175/1175, web 2727/2727. Prisma seguía en 79 migraciones aplicadas y no hubo migración. No se realizaron commits, push, merge ni cambios de rama.
- No se completó el recorrido visual autenticado durante esta continuación: el navegador estaba en la pantalla de acceso y no se automatizó el formulario. La auditoría total continúa parcial; quedan los pendientes enumerados en la cola.
- En el endpoint de recursos, los 8 PNJ vinculados a la crónica QA contienen `updatedAt`; 6 incluyen campos mecánicos en `metadata.npcDossier` (solo se registró presencia y estructura, no sus valores). El exportador privado incorpora esos recursos en `narratorNpcs`. Se ejecutó una prueba API de `update_npc` en un PNJ QA privado con un único vínculo: parser 1.0 aceptó la propuesta; el PATCH compare-and-set con `expectedUpdatedAt` quedó `APPLIED` con `resultUpdatedAt`; el resumen se restauró y verificó contra el valor esperado original. Esta prueba API no sustituye la importación visual desde el navegador.
- Una escritura de recurso con `expectedUpdatedAt` anterior devolvió 409 y, tras releer, el resumen y `updatedAt` coincidían con los valores previos; no hubo cambio de datos.
- La inspección autenticada del historial de propuestas confirmó 28 ítems (27 aplicados, uno fallido). Dos escenas creadas incluyen las nueve claves narrativas admitidas y el endpoint de recursos de escena confirma un vínculo a PNJ. Una tarjeta fue creada con éxito; el segundo intento sigue registrado como `APPLY_FAILED` sin causa disponible. No se repitió ni se duplicó contenido.

## Cierre del encargo de integración IA — 2026-12-04

- La exportación privada enumera los recursos del Narrador aunque no estén vinculados a la crónica (`resourceCatalog`, esquema 1.4.0). La vista revisada mostró 112 recursos (104 activos y 8 archivados); el catálogo incluye identificadores y datos de inventario, pero excluye `metadata`, dossiers, notas privadas, visibilidad e imágenes.
- Las propuestas `update_resource` solo pueden apuntar a recursos activos editables de la crónica actual. Los elementos no vinculados del catálogo se ofrecen para conocimiento del agente, pero requieren edición manual en la biblioteca. Pruebas de parser/UI cubren este límite y la conservación de expectativas de revisión.
- Como Narrador se creó y reabrió en una sesión QA una escena con título, propósito, fase, intensidad y los nueve campos de dirección opcionales. Se verificó que los nueve valores quedaran guardados. No se completó ni cerró la sesión, ni se cambió una sesión real.
- Evidencia más reciente de compilación y suites completas del árbol local: API 1177/1177 (`/tmp/bk-full-api-current.log`), web 2728/2728 (`/tmp/bk-full-web-current.log`); `git diff --check` limpio. No se hizo commit, push, merge, migración ni despliegue durante esta verificación.
- No se ha confirmado una carencia adicional de implementación en el alcance IA. La auditoría global sigue parcial según la cola de trabajo; el caso real de María de los Santos no se encontró y el intento histórico `APPLY_FAILED` sigue sin causa registrada.

## Comprobación visual de jugador — 2026-12-04

- Flukke abrió en la crónica QA la sesión sintética `QA · partida auditada 2026-12-04` después de que el Narrador guardase su escena con los nueve campos de dirección. La vista del jugador mostró solamente el resumen compartido vacío y la indicación de que la preparación y las notas privadas están reservadas al Narrador; no mostró la escena ni sus detalles. Esta observación es una comprobación visual concreta, no una prueba exhaustiva de todas las vías de acceso.
- Flukke realizó una tirada sintética en la crónica QA con Fuerza 3 + Pelea 3: reserva 6, cinco dados normales y uno de Hambre, cuatro éxitos. Tras recargar, la tirada seguía visible en el historial con sus seis resultados individuales; las pistas visibles de Hambre, Salud y Voluntad no cambiaron. Es una tirada compartida de prueba, no una partida completa.
- El propietario aclaró que María de los Santos pertenece a otro servidor y partida; se descarta como pendiente o incidencia de `.84`. El acceso SSH fue denegado por el entorno en la continuación, por lo que este apunte permanece en la copia local del informe hasta poder sincronizarlo de forma segura.
- Flukke abrió su ficha sintética, donde constan Enemigo 2 y los trasfondos creados. La previsualización de evolución de Fuerza 3 a 4 calculó 20 XP, mostró 0 XP disponibles y dejó deshabilitada la confirmación por experiencia insuficiente. No se efectuó compra; sigue pendiente una evolución válida y el ciclo completo de partida.
- En la misma ficha se cambió una casilla de salud a daño superficial; persistió al recargar. Se cambió a agravado y luego se restauró a sin daño. Hambre pasó de 1 a 2 y volvió a 1. Cada cambio cerró el modo de edición, lo que supone posible fricción si se quiere editar varios campos; no se ha determinado aún la causa ni aplicado corrección. La ficha sintética quedó con 0 daños y Hambre 1.
- Flukke creó en la crónica QA una anotación privada sintética, abrió su ficha y usó `Eliminar tarjeta`. Tras confirmar el aviso de archivado, la pizarra volvió de 1 a 0 tarjetas y permaneció vacía al recargar. No se modificaron las anotaciones de otras crónicas. Esta comprobación de UI no demuestra por sí sola los permisos de otros usuarios.
- Prueba cruzada de visibilidad: Flukke creó `QA privacidad Flukke · privada` (solo autor) y `QA privacidad Flukke · compartida` (toda la crónica). Como Chuela, la pizarra mostró únicamente la compartida; pudo abrir y leer su contenido, sin controles de editar ni eliminar la anotación ajena. La privada no apareció. Ambas anotaciones sintéticas permanecen en la crónica QA para revisión. Se trata de evidencia de UI; no se ha repetido una llamada directa al backend para estas dos filas.
- Con viewport de 390 × 844, Chuela enfocó la tarjeta compartida, abrió la previsualización y el detalle y volvió a la pizarra. Los textos y botones observados eran utilizables en ese recorrido; la barra de acciones enfocadas siguió visible en la parte inferior incluso con el detalle abierto, sin tapar la acción principal en este caso. Se restauró el tamaño normal. No equivale a validar todos los tamaños o navegación por teclado.
- En el editor de anotaciones, intentar guardar sin título activó la validación del navegador y dirigió el foco al campo obligatorio. No se creó una nota vacía. Una pulsación de Escape mientras aparecía la validación no cerró el editor; se cerró usando el botón. No se considera una prueba completa de accesibilidad ni se ha determinado si Escape debe cerrar ese diálogo.
- Flukke realizó en la sesión QA una tirada sintética con visibilidad `Solo tú y el Narrador`; su historial la mostró como privada. Chuela abrió la misma sesión: no vio esa tirada, sí su propia tirada privada y dos tiradas compartidas de Flukke, y pudo abrir el detalle de una de ellas. Esto acredita la presentación observada, no todas las rutas directas del backend.
- Prueba visual de audiencia seleccionada: un PNJ sintético de la crónica QA, inicialmente `Solo Narrador`, se configuró temporalmente solo para Flukke. Flukke lo encontró y abrió en su archivo; Chuela, en el mismo archivo, solo vio la anotación compartida y no el PNJ. El Narrador restauró y verificó `Solo Narrador` al terminar. No se comprobó acceso directo por identificador ni se modificó el contenido del recurso.

### FICHA-BORRADOR-01 — Pérdida de texto no guardado al cambiar Hambre

- **Gravedad:** alta por pérdida de trabajo no guardado. **Rol:** Flukke, ficha sintética de QA. **Estado:** reproducido; pendiente de corregir y verificar.
- **Reproducción:** abrir `Modificar ficha`, escribir una Ambición sin pulsar `Guardar cambios`, pulsar `Hambre +`. La interfaz cierra el modo de modificación, guarda el cambio de Hambre y muestra la Ambición anterior; al volver a editar, el texto escrito ya no está. No apareció aviso de pérdida de borrador.
- **Impacto:** un jugador que edita texto y después ajusta el estado puede perder lo escrito. No se ha inspeccionado la causa en el código ni verificado si afecta también a Deseo u otros controles. Restaurado Hambre 1 en la ficha sintética; el texto de prueba se descartó.
- **Acción pendiente:** corregir en el repositorio de `.84` preservando el borrador o advirtiendo antes de descartarlo; añadir prueba de regresión, compilar y verificar en navegador. SSH está denegado desde este entorno, de modo que no se ha aplicado ni probado ninguna corrección.
- **Ampliación reproducida:** también se pierde un borrador de Deseo al marcar daño superficial de Salud: el control guarda el daño, sale de edición y el Deseo vuelve vacío al reabrir. Se recorrió el ciclo de la casilla hasta volver a 0 daños en la ficha sintética. El problema no se limita al ajuste de Hambre ni al campo Ambición.
- **Hipótesis, no verificada en servidor:** una copia local de trabajo anterior en `deliverables/bloodkeeper-ai-contract-closeout-84-v1/verify-work` cierra `stateEditing` tras `persistState` y `CharacterIdentity` reinicializa Ambición/Deseo desde la identidad persistida al entrar de nuevo en edición. Es compatible con lo observado, pero no se ha comparado esa copia con la versión vigente de `.84`; no debe tratarse como diagnóstico confirmado ni aplicarse un parche basado solo en ella.
- **Precaución técnica adicional:** en esa misma copia `PersistedCharacterSheet` usa una clave React compuesta por identificador y revisión, y `onStateSaved` actualiza el modelo. Si el servidor conserva esa arquitectura, un cambio de revisión puede remontar la ficha y destruir estados locales; por tanto, quitar únicamente el cierre de edición podría no preservar el borrador. La corrección debe verificarse contra los archivos reales e incluir guardado correcto con la revisión nueva y manejo de conflictos, además de éxito y fallo de operaciones de estado.
- **Control positivo:** en la misma ficha QA se guardaron explícitamente Ambición y Deseo sintéticos antes de cambiar Hambre; ambos valores ya guardados se conservaron. Se restauró Hambre 1 y se guardaron los dos campos vacíos, su estado inicial. La pérdida observada afecta al borrador no guardado, no a estos valores una vez guardados.

### JUGAR-HUMANO-01 — La mesa presenta Hambre a un humano

- **Gravedad:** media, inconsistencia de reglas/visualización. **Rol:** Chuela. **Estado:** reproducido en UI; pendiente de inspección y corrección.
- **Evidencia:** la ficha del personaje sintético `Prueba humano nombre móvil` indica expresamente que es humano y no tiene Hambre ni Potencia de Sangre. En la mesa de la crónica QA ese mismo personaje muestra `HAMBRE 0/5` y ofrece un panel `ESTADO VAMPÍRICO · Recursos de Sangre`; al desplegarlo, alimentación figura deshabilitada por Hambre 0. No se intentó efectuar acciones de sangre ni modificar el personaje.
- **Acción pendiente:** verificar condición de perfil en la versión real y ocultar o presentar como no aplicables los recursos vampíricos para humanos, preservando el funcionamiento de vampiros y fases de transición; cubrir mediante regresión y prueba visual. SSH denegado impide inspección y corrección en el repositorio autorizado.
- **Hipótesis basada en copia previa, pendiente de verificar en `.84`:** `ChroniclePlayWorkspace.tsx` obtiene Hambre con `numberValue`, que usa 0 como alternativa cuando no hay un valor numérico; esa copia muestra la pista y el bloque de sangre sin condicionar explícitamente por perfil. La prueba correctiva debe diferenciar humano, vampiro, transición y carga ausente para no convertir una ausencia de datos en Hambre 0 ni ocultar recursos válidos.
- **Extensión en el lanzador:** con el mismo humano seleccionado, el lanzador ofrece `Control de enardecimiento` y muestra habilitado `Realizar Control`. No se pulsó ese botón; se desconoce si el backend rechaza o acepta la operación. La revisión debe incluir también la elegibilidad de las acciones, sin afirmar un fallo de servidor hasta comprobarlo.
- **Comprobación posterior del control:** se pulsó `Realizar Control` con el humano sintético; la aplicación respondió `El Control no está disponible para el estado actual del personaje`. Al volver a la ficha seguía figurando como humano, sin Hambre, con Salud y Voluntad sin daño. Se comprobó el rechazo desde UI, no una comparación exhaustiva de todas las columnas o el código HTTP. El problema observado permanece en presentar la acción como disponible.

### A11Y-INVESTIGACION-01 — El foco queda detrás de la previsualización

- **Gravedad:** media, accesibilidad por teclado. **Rol:** Chuela, anotación compartida QA. **Estado:** reproducido; pendiente de corregir.
- **Reproducción:** en la pizarra, activar la anotación con Enter y activar `Abrir tarjeta` con Enter. Se muestra la previsualización, pero el foco sigue en `Abrir tarjeta` del fondo. Al pulsar Tab el foco pasa a `Quitar foco`, también detrás de la ventana. Escape no cerró la previsualización en ese estado; se cerró con el botón visible.
- **Acción pendiente:** llevar el foco al diálogo, asegurar una navegación de teclado coherente y restaurar el foco al cerrarlo, con cobertura de regresión; contrastar comportamiento en móvil y escritorio. No se ha inspeccionado ni modificado el código vigente por falta de acceso SSH.
- **Extensión al editor de notas:** al activar `+ Nueva nota` mediante Enter, el foco quedó en ese botón de fondo y el siguiente Tab pasó al selector de crónica, también detrás del editor abierto. No se escribió ni guardó ninguna nota. La corrección debe abarcar también este diálogo y no solo la previsualización.
- **Contraste con lanzador de dados:** al abrirlo con Enter en la mesa QA, el foco permaneció en `Abrir lanzador` detrás de la ventana y Tab pasó a `Buscar tiradas`, también en el fondo. A diferencia de la previsualización, Escape sí cerró el lanzador en esta prueba. No se lanzó ninguna tirada. Registrar el lanzador como otro diálogo que requiere gestión de foco; no inferir que todos los diálogos de la aplicación estén afectados.

### Verificación final — visibilidad de tirada privada para Narrador

- En la crónica QA, con la cuenta Narrador `trombosis`, se abrió la sesión `QA E2E · La luz bajo el faro` y su historial de tiradas. La tirada sintética `QA tirada privada Flukke` apareció con la etiqueta `Privada` y su resultado (`Reserva 3 · 1 éxito`). Esto confirma que el Narrador puede ver la tirada privada del jugador en el historial de sesión.
- Junto con la observación previa de que Chuela no vio esa tirada, la comprobación visual cubre propietario, Narrador y otro jugador para este caso QA concreto. No equivale a una auditoría de autorización de endpoints ni demuestra otros ámbitos de privacidad.
- La verificación fue de solo lectura y no cambió datos.
