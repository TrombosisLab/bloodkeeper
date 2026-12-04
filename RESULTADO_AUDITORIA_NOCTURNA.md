# Resultado de auditoría de BloodKeeper en `.84`

**Fecha:** 2026-12-04
**Servidor:** `192.168.1.84` (pruebas)
**Repositorio:** `/home/trombosis/vampiro-v5-revolution`
**Rama/HEAD al inicio:** `feature/character-advantages-catalog-84` / `1997094`
**Resultado general:** cierre funcional de los flujos IA ejercitados y flujo de preparación del narrador desde cero; auditoría integral todavía parcial.

## Resumen ejecutivo

La conexión con `.84`, el estado saludable de API/web/PostgreSQL y las suites de inicio se verificaron. Los ciclos de importación IA principales (recursos, PNJ, historia, participante, relación, tarjeta, movimiento del mundo, sesión, escena y recurso vinculado) se ejercitaron con datos sintéticos y aprobación manual. El importador bloqueó una propuesta obsoleta. En UI de jugador, Chuela y Flukke no recibieron las herramientas privadas del narrador en los flujos probados. En la ficha real de Chuela, el defecto Enemigo sí está disponible y se representa con descripción y valor.

Como continuación, el JSON privado ahora incorpora `resourceCatalog[]` (esquema 1.4.0): inventario paginado de recursos activos y archivados propiedad del Narrador, vinculados o no a la crónica actual. El catálogo no contiene dossiers, notas del Narrador, visibilidad ni imágenes; los recursos no vinculados no pueden modificarse mediante propuestas y requieren edición manual en la biblioteca. Suites completas del árbol local tras este cambio: API 1177/1177 y web 2728/2728. No se desplegó ni publicó. La vista del exportador se verificó como Narrador; el detalle y la rectificación del apunte anterior constan en la actualización final de este documento.

Esto **no** significa que todas las áreas del proyecto hayan pasado una auditoría integral. Se completó la preparación de una crónica y primera sesión QA con escena y recurso vinculado, pero no se invitó a jugadores ni se jugó/cerró. Siguen incompletas la matriz API de privacidad, la comprobación completa de reglas V5, las pruebas responsive/accesibilidad de toda la aplicación y la revisión administrativa. No se hizo commit, push ni fusión.

## Qué debería revisar el propietario primero

1. Ver en `.84` la crónica de QA y los datos sintéticos creados por la integración IA; decidir si conservarlos o limpiarlos manualmente tras revisarlos.
2. Revisar los cambios locales preexistentes en la rama antes de decidir publicación; esta auditoría no los modificó ni separó por commit.
3. Confirmar la política de retención. El dump más reciente (3 de diciembre, 193 MB) pasó restauración aislada; automatizar esta validación periódica sería conveniente.
4. Si la incidencia de María de los Santos persiste, localizar el registro original: no estaba presente en la base consultada. El código tiene prueba para la ruta de PNJ referenciado por historia.
5. Priorizar una prueba directa de endpoints de datos privados con credenciales de jugador antes de considerar completa la revisión de seguridad.

## Entorno y cambios

- SSH autorizado a `.84` funcionó; URL usada: `http://192.168.1.84:5173`.
- Rama observada `feature/character-advantages-catalog-84`, HEAD `1997094`, igual a origen al comienzo.
- Se preservó el árbol con 21 archivos modificados y 10 nuevos sin seguimiento al último inventario. No se limpió ni restauró ningún archivo. Los cuatro informes de auditoría se sincronizaron al root del repositorio para revisión; siguen sin seguimiento.
- No se creó ni cambió rama; no hubo pull, commit, push, merge, migración ni reinicio en esta continuación.
- La continuación del catálogo modificó únicamente las fuentes/pruebas necesarias para el inventario privado y las dos fixtures de regresión; el resto de los cambios preexistentes se preservó. Se actualizaron estos informes. `git diff --check` está limpio. No se hizo commit, push, migración ni despliegue.
- Se crearon datos ficticios de QA en `.84` mediante propuestas aprobadas; no se tocaron datos de producción ni el servidor `.123`.

## Módulos y resultados

| Área | Estado | Evidencia / limitación |
|---|---|---|
| Build y pruebas iniciales | Superado | API 1175/1175; web 2726/2726 en el baseline registrado. |
| Integración IA | Superado en los ciclos enumerados | Reexportación y persistencia verificadas; ver `CIERRE_INTEGRACION_IA.md`. |
| Conflicto de revisión | Superado | Propuesta obsoleta bloqueada por UI; no se aprobó. |
| Privacidad de jugador | Parcial, evidencia reforzada | UI/exportación compartida probadas con Chuela y Flukke. Como Chuela en una crónica donde es jugador, la ruta de auditoría IA devolvió `CHRONICLE_NARRATOR_REQUIRED`; sin autenticación respondió 401. El contexto del cuaderno no incluyó notas del narrador, información oculta, mapa privado ni dossier completo. La crónica QA creada solo por el Narrador no apareció en la lista de Chuela. Falta matriz de los demás endpoints. |
| Catálogo de ventajas/defectos | Parcial | Enemigo confirmado en ficha real, 2/5; no hubo comparación exhaustiva de catálogo/reglas. |
| Narrador desde cero | Superado parcialmente | Crónica, historia, recurso privado, sesión QA, escena detallada y PNJ vinculado verificados desde UI. No incluye invitados ni partida/cierre. |
| Simulación de partida | Parcial | Chuela hizo una tirada d10 privada en `QA E2E`, sin alterar ficha/Hambre. Flukke revisó una historia compartida y seis sesiones finalizadas con su personaje enlazado. No se completó ciclo de tirada de personaje/consecuencia/evolución/cierre con ambos jugadores. |
| UI/responsive/accesibilidad | Parcial | Pruebas automatizadas pasan; no hubo matriz visual total ni lector de pantalla. El intento de viewport móvil mantuvo 1041 px, por lo que no se cuenta como validación móvil. |
| Administración | Parcial | `trombosis` tiene roles admin+narrador+jugador; se revisaron sin cambios los paneles de usuarios, sistema, almacenamiento y backups. |
| Rendimiento | Medición puntual | HTML ~3,96 ms / 1085 bytes en localhost; memoria de contenedores: web 115 MiB, API 495 MiB, PostgreSQL 186 MiB, worker 55 MiB. No es benchmark de experiencia completa. |
| Backups | Verificación puntual superada | Worker y scheduler saludables. Dump 2026-12-03, 193 MB: restauración aislada completa; 89 tablas y 79 migraciones. No se afectó la base activa. |

## Pruebas y estado del servidor

- API: compilación/build y suite completa; 1175/1175 en `/tmp/bk-audit-api-current-20261204.log`.
- Web: compilación/build y suite completa; 2726/2726 en `/tmp/bk-audit-web-current-20261204.log`.
- Health API: `status=ok`, base de datos `ok`; servicios Docker saludables.
- GET web y API: HTTP 200.
- Suites del árbol incluyen cobertura nueva de propuestas IA; no se vuelven a atribuir aquí recuentos posteriores no cotejados con sus logs exactos.
- No se encontraron errores críticos de arranque en las inspecciones registradas.
- La última versión ya desplegada en `.84` antes de esta continuación permaneció sin cambios. No se reconstruyó ni reinició.
- Restore de verificación realizado en contenedor PostgreSQL temporal sin red, detenido al finalizar; base activa intacta.

## Hallazgos principales

- **Enemigo:** no falta del personaje mostrado; está bajo “Defectos”, con nombre, descripción y rango. Cualquier problema parece ser de localización/descubrimiento o de otra pantalla, no de ausencia en esta ficha.
- **María de los Santos:** no se halló el dato real en la base revisada. Hay prueba de exportación para el caso de PNJ referenciado por historia; no se afirma que el registro real se haya reparado.
- **Backup:** la copia más reciente disponible se restauró correctamente en entorno aislado; queda recomendar validaciones periódicas automatizadas.
- **Privacidad:** inspección visual positiva, pero no sustituye pruebas directas de autorización en API.

## Crónicas y datos de QA

Se utilizó una crónica sintética identificable por prefijo `QA E2E` para probar las propuestas. Se crearon o actualizaron historia, sesión, escena, participante, recursos/PNJ, relación, movimiento y tarjeta de conocimiento. En la base de `.84` esos datos quedaron disponibles para que el propietario los revise; no se eliminan automáticamente. También se creó mediante la UI `QA Narrador desde cero · 2026-12-04`, con historia, PNJ privado, primera sesión y escena de nueve campos de dirección enlazada al PNJ. No se invitó a participantes ni se cerró la sesión. No se incluyen aquí UUID ni secretos narrativos.

Como Chuela se añadió a `QA E2E` una tirada manual d10 marcada privada; resultado de prueba 7, sin cambios a la ficha. No se modificaron los personajes de Flukke ni sus crónicas existentes.

Como Chuela se creó y archivó una anotación privada sintética para comprobar la acción de eliminar tarjeta; la pizarra quedó vacía. Ningún contenido preexistente fue archivado por esta prueba.

## Commits, archivos y publicación

- Commits locales realizados por esta auditoría: ninguno.
- Push/merge: ninguno.
- Cambios acotados de código realizados durante la auditoría: el resumen del Dashboard ahora usa los máximos de Salud y Voluntad enviados por API; se añadió una prueba de regresión. Las demás modificaciones preexistentes en el árbol siguen sin commit y no se consideran validadas en conjunto.
- Los cambios preexistentes siguen en el árbol y no se consideran validados en conjunto por este informe.
- Entregables de esta revisión: `AUDITORIA_BLOODKEEPER.md`, `CIERRE_INTEGRACION_IA.md`, `MEJORAS_PROPUESTAS_BLOODKEEPER.md` y este documento.

## Pendientes y recomendación

No fusionar ni promover los cambios solo por el resultado de esta auditoría. Primero revisar los cambios preexistentes y los cuatro informes sin seguimiento; probar endpoints privados adicionales como jugador; completar una partida con personajes enlazados y ambos jugadores; auditar el catálogo V5 exhaustivamente; y completar la matriz visual/responsive/accesibilidad. La aplicación en `.84` respondió y los servicios estaban sanos, pero la auditoría general queda parcialmente completada.

## Evidencia añadida — 2026-12-04

- Se completó una tirada de personaje con Chuela/Xoán Souto en una crónica QA: Fuerza 4 + Pelea 3, reserva 7 y un dado de Hambre; resultado 6 éxitos, guardado como privado de sesión. Hambre/Salud/Voluntad no cambiaron.
- Tras desplegar, se verificó un segundo personaje en la interfaz: Mara Souto muestra Salud 7/7 y Voluntad 6/6; Xoán muestra Salud 6/6 y Voluntad 5/5.
- Se reprodujo otro defecto de Inicio: Salud mostraba `6 de 5` aunque la ficha y los atributos dan un máximo de Salud 6; el máximo de Voluntad era 5. La API ya enviaba ambos máximos, pero el resumen web fijaba ambas pistas a 5.
- Corrección local en el panel para usar los máximos recibidos, con fallback histórico 5, y regresión automatizada. Build web y suite completa: 2727/2727; registro `/tmp/bk-dashboard-maxima-web-20261204.log`.
- La web corregida se reconstruyó y desplegó en `.84`; el contenedor quedó saludable y la comprobación visual con Chuela mostró Salud 6/6 y Voluntad 5/5. La API no se reinició. No hubo commit ni push. La auditoría completa continúa parcial: faltan matriz integral de partida/evolución, catálogo V5, revisión visual responsive/accesibilidad y cobertura exhaustiva de permisos.
- El catálogo compartido de Ventajas contiene 163 definiciones (11 trasfondos, 71 méritos y 81 defectos); Enemigo está activo, permite ratings 1–5, múltiples instancias, detalles propios y vínculo opcional a Aliados. Build y pruebas enfocadas del catálogo: 108/108. El recorrido visual del creador no alcanzó la fase Ventajas; la comparación con fuentes canónicas y el comportamiento visual de esa fase siguen pendientes.
- Comprobación visual posterior en la ficha real de Xoán Souto: el defecto `Enemigo` aparece con descripción, rating 2/5 y fuente (Libro Básico, p. 179). La ficha no se editó. La pantalla de creación todavía no se inspeccionó en su fase Ventajas.
- Validación final del árbol actual: API 1175/1175 y web 2727/2727. Tras las pruebas se reconstruyeron y actualizaron API y web en `.84`; ambos contenedores quedaron saludables y la web devolvió HTTP 200. No hubo migración, commit ni push.

## Verificación posterior — 2026-12-04

- Después de corregir dependencias con actualizaciones compatibles de lockfile, las suites completas pasaron: API 1175/1175 y web 2727/2727. `npm audit` dejó 0 vulnerabilidades en producción API y 0 en web; siguen 3 avisos moderados en dependencias de desarrollo del CLI Nest. No se aplicó una actualización mayor.
- Se reconstruyeron/recrearon solo API y web en `.84`, ambos saludables. Health API/DB `ok`; Prisma reportó 79 migraciones y esquema actualizado. Sin migraciones, commit, push ni merge.
- La sesión visual como Narrador confirmó exportación privada 5/5 historias, 3/3 sesiones y capacidades PNJ; la cuenta admin se verificó en lectura. Como Flukke, la crónica QA no mostró historias compartidas ni funciones privadas de IA; el archivo consultable mostró fichas compartidas sin dossier privado y el mapa privado se restauró al final.
- El import de la tarjeta de conocimiento registró un fallo inicial y un reintento aplicado; la tarjeta está en la exportación privada actual. No se atribuye causa al fallo inicial.
- La auditoría global sigue parcial: no se completó el catálogo V5 canónico, la matriz de autorización de todos los endpoints, recorrido completo de partida/evolución, responsive/accesibilidad integral ni benchmark de rendimiento. Tampoco se localizó el registro original de María de los Santos. Ver el registro detallado en `AUDITORIA_BLOODKEEPER.md`.

## Actualización de verificación — 2026-12-04

- API/web se recrearon desde las imágenes recién construidas y quedaron saludables; se verificó coincidencia de IDs de imagen, DB `ok` y web HTTP 200.
- Se probó la privacidad de la sesión con centinelas y el acceso a la historia privada: Narrador ve el contenido privado; Chuela y Flukke no reciben los campos internos y obtienen 403 al abrir la historia. `/users` y auditoría IA también devuelven 403 a jugadores.
- La restauración aislada de un dump de 202 MB terminó correctamente y coincidieron los recuentos de seis tablas; el contenedor y la copia temporal fueron limpiados.
- La propuesta `bk-audit-ai-knowledge-card-create-84.json` ya constaba aplicada: un resultado, tarjeta coincidente, enlace de recurso correcto y revisión 2→3. No se creó duplicado.
- Se midieron tres solicitudes internas por endpoint, con medianas entre 12 y 25 ms. No es un benchmark. Suites API 1175/1175 y web 2727/2727.
- La auditoría sigue parcial: faltan una partida completa y evolución, contraste íntegro del catálogo V5, matriz exhaustiva de permisos, revisión visual responsive/accesible autenticada y el registro real de María de los Santos, que no se encontró.
- Prueba adicional `update_npc`: parser 1.0 y API autenticada completaron la actualización con `expectedUpdatedAt`; el libro registró `APPLIED` y `resultUpdatedAt`. El resumen original quedó restaurado. Se usó un PNJ privado de QA con un solo vínculo; no fue una importación visual.
- Matriz API adicional: jugadores recibieron 403 al consultar auditoría IA, dossiers, biblioteca vinculada y notas privadas, y al intentar dos escrituras; las escrituras y notas quedaron invariantes. En contexto de cuaderno recibieron cero recursos `narrator_only`; tres rutas privadas en una crónica ajena también devolvieron 403. Detalle en `MATRIZ_PRIVACIDAD_API_20261204.md`; cobertura todavía parcial.

## Actualización final del cierre IA — 2026-12-04

- Corrección de estado: la vista privada del exportador sí se inspeccionó como Narrador. El esquema 1.4.0 mostró el catálogo global del propietario de 112 recursos (104 activos, 8 archivados), incluidos los no vinculados a la crónica. El catálogo no incluye metadatos/dossiers, notas del Narrador, visibilidad ni imágenes.
- Las propuestas pueden consultar ese índice, pero el importador bloquea `update_resource` cuando el recurso no está enlazado y editable en la crónica actual. Para modificarlo se debe usar manualmente la biblioteca. No se permite que el agente cambie recursos ajenos a la crónica.
- En UI de Narrador se guardó y reabrió una escena QA con los campos operativos y narrativos existentes: título, propósito, fase, intensidad y nueve campos opcionales de dirección. Los valores persistieron; la sesión quedó abierta y no completada.
- La validación completa más reciente del árbol local es API 1177/1177 y web 2728/2728 (logs `/tmp/bk-full-api-current.log`, `/tmp/bk-full-web-current.log`); `git diff --check` no detectó errores. No se hizo commit, push, merge, migración ni despliegue durante esta comprobación.
- Con la evidencia disponible no queda otra carencia de código confirmada dentro del encargo IA. La auditoría general sigue parcial. El registro real de María de los Santos no aparece en la base revisada; el fallo histórico genérico de una tarjeta no tiene causa disponible; las referencias temporales entre propuestas nuevas de un mismo lote continúan fuera del alcance.
