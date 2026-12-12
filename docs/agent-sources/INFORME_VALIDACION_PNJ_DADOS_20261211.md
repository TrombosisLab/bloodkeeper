# Informe complementario — PNJ, propuestas IA y dados

Fecha: 11-12-2026. Entorno: servidor de pruebas .84. Rama `feature/temporary-resources`, HEAD `4ed8c16`.

## Hallazgo y corrección

`update_npc` comparaba valores esperados compuestos con igualdad de referencia JavaScript. Al leer un JSON, objetos/listas equivalentes tienen referencias nuevas; la interfaz podía quedarse en validación y no ofrecer aprobación. La revisión previa y la revalidación inmediatamente antes de escribir usan ahora comparación estructural JSON (claves de objeto sin orden), manteniendo `updatedAt` como control exacto. No se puede modificar `playerVisible`.

## Verificación

- E2E real de navegador, importador y API: propuesta única aprobada que actualiza identidad y dossier mecánico; comprobados naturaleza, atributos, habilidades, estado V5, especialidades, ventajas, disciplinas/poderes y rituales.
- E2E negativo: `updatedAt` obsoleto queda bloqueado, no crea escritura parcial; luego una segunda propuesta restaura los valores originales. La visibilidad se conserva.
- El rol jugador recibe 403 al consultar el panel privado de recursos temporales. Las filas sintéticas del E2E se limpian al finalizar.
- Suite API: 1202/1202. Suite Web: 2809/2809. E2E Playwright: 4/4 (Lectura en mesa, guiones/conexiones, recursos temporales+update_npc, privacidad y dados 3D de jugador).
- E2E conserva capturas, JSON de propuesta conjunta, conflicto, restauración y reportes en `evidence/` del paquete.

## Matriz de capacidades PNJ

`Sí` está respaldado por pruebas de contrato/UI y por la propuesta compuesta real; en la fila de actualización conjunta, el E2E también descarga y compara la exportación privada posterior.

| Capacidad | Edición | Persistencia | Dossier/mesa | Exportación | Importación | Reexportación |
|---|---|---|---|---|---|---|
| Naturaleza y fichas parciales | Sí | Sí | Sí | Sí | Sí | Sí |
| Nueve atributos | Sí | Sí | Sí | Sí | Sí | Sí |
| 27 habilidades | Sí | Sí | Sí | Sí | Sí | Sí |
| Especialidades | Sí | Sí | Sí | Sí | Sí | Sí |
| Disciplinas y niveles | Sí | Sí | Sí | Sí | Sí | Sí |
| Poderes y amalgamas | Sí | Sí | Sí | Sí | Sí | Sí |
| Rituales, ceremonias y fórmulas Sangre Débil | Sí | Sí | Sí | Sí | Sí | Sí |
| Trasfondos | Sí | Sí | Sí | Sí | Sí | Sí |
| Méritos | Sí | Sí | Sí | Sí | Sí | Sí |
| Defectos | Sí | Sí | Sí | Sí | Sí | Sí |
| Varias instancias de ventajas | Sí | Sí | Sí | Sí | Sí | Sí |
| Potencia de Sangre, Hambre y Humanidad | Sí | Sí | Sí | Sí | Sí | Sí |
| Salud, máximos y daños | Sí | Sí | Sí | Sí | Sí | Sí |
| Fuerza de Voluntad, máximo y daños | Sí | Sí | Sí | Sí | Sí | Sí |
| Prohibición/severidad de clan | Sí | Sí | Sí | Sí | Sí | Sí |
| Restricciones de alimentación y compulsiones | Sí | Sí | Sí | Sí | Sí | Sí |
| Recursos temporales de PNJ | Sí | Sí | Sí | Sí | Sí | Sí |
| Identidad + mecánicas en un `update_npc` | Sí | Sí | Sí | Sí | Sí | Sí |

La visibilidad `playerVisible` se conserva y no forma parte de `update_npc`; su cambio sigue siendo manual. Las tiradas usan el lanzador V5 y dados 3D existentes, no una importación mecánica paralela.


## Espacio en .84

Antes de limpiar: 1.5 GiB disponibles (96%). Se eliminaron solo la caché de compilación recuperable (881.4 MB reportados) y la imagen sin contenedores `mcr.microsoft.com/playwright:v1.56.1-noble`, obsoleta frente a la v1.65.2 usada por el runner. Después: 5.7 GiB disponibles (82%). No se borraron volúmenes, bases de datos, crónicas, copias de seguridad ni contenedores activos.

## Estado

API y Web saludables; no se modificó `main`, no hubo commit, push ni fusión, y no se accedió a producción. La rama sigue teniendo los cambios locales no publicados del GOAL. Los JSON y datos son sintéticos.
