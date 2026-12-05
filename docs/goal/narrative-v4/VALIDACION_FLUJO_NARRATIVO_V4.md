# Validación — GOAL Flujo Narrativo V4

Servidor de pruebas: `.84` (`192.168.1.84`). Crónica sintética: `QA E2E · 2026-12-01 · Narrativa IA`. No se usaron datos de campaña real para modificar estado.

## Builds y pruebas automatizadas

| Componente | Resultado | Evidencia |
|---|---:|---|
| API — build + suite completa | 1177/1177, 0 fallos | `/tmp/bk-v4-api-final-current.log` |
| Web — build + suite completa | 2735/2735, 0 fallos | `/tmp/bk-v4-web-final-current.log` |
| Prisma | 79 migraciones, esquema al día | `npx prisma migrate status` |
| Formato de cambios | limpio | `git diff --check` |

Los builds incluyen typecheck; Vite puede mostrar su advertencia existente de chunk grande. No se modificaron pruebas para ocultar fallos.

## Validación de aceptación

| Área | Método y evidencia | Resultado |
|---|---|---|
| DIR-01 estado y contador | UI Narrador: 1/4; escena sintética marcada y estado confirmado tras recarga. Pruebas de revisión/conflicto. | VERIFICADO |
| DIR-02 ficha narrativa | UI Narrador: ficha de PNJ QA alterna entre ficha e interpretación; 19 datos narrativos, etiquetas en español, sin mecánicas mezcladas. Pruebas automatizadas de allowlist/tipos. | VERIFICADO |
| DIR-02 móvil | Viewport CSS 390×844; `director-reading-sheet` 351 px, document width 375/viewport 390 (sin desbordamiento horizontal). | VERIFICADO |
| IA-01 vínculo | JSON propuesto e importado manualmente; sesión QA aparece vinculada a historia tras reexportar. | VERIFICADO |
| IA-02 progreso | JSON actualizado con valor anterior `null`; export posterior muestra nota sintética y revisión nueva. | VERIFICADO |
| IA-03 estado | JSON `planned`→`active`; export posterior confirma `active`, revisión 8. | VERIFICADO |
| Conflicto | Propuesta con revisión obsoleta bloqueada en previsualización, 0 operaciones aplicables; no se repitió la escritura. | VERIFICADO |
| Privacidad Chuela | Inicio real como cuenta jugadora QA; sesiones indican que preparación/notas/asistencia están protegidas. Inspección de DOM: sin marcador privado, ficha de interpretación, exportación privada o importador. | VERIFICADO |
| Privacidad Flukke | Misma comprobación en sesión independiente y crónica QA. | VERIFICADO |
| Cinco hitos y contexto | Historia QA muestra los cinco hitos, estado y trasfondo; exportación/esquema preservan revisión y claves. No se marcaron hitos como hechos. | VERIFICADO |
| Escenas/recursos | Mesa QA muestra 4 escenas, recursos de localización y PNJ enlazados, selección y control de estado. | VERIFICADO |
| Operaciones existentes restantes | Incluidas en suites completas de parser/API/web; no se hicieron 31 importaciones manuales independientes por UI. | COBERTURA AUTOMATIZADA; MANUAL PARCIAL |
| Agente externo | Se verificaron los archivos fuente y el protocolo mediante ejemplos/estados reales; no se afirma ejecución dentro de otra conversación/agente. | SIMULADO, NO EJECUCIÓN EXTERNA |

## Despliegue

La web fue reconstruida y recreada después de los cambios finales; contenedor saludable, HTTP 200. API y PostgreSQL saludables; API HTTP 200. API activa: `sha256:98f35fbb99c208c2655285cf6e837c3814e8f07c2c04812602f7200655507be4`. Web activa: `sha256:d09dc826d255fa59cc4d54410e4b3cff33e1611b37ced9018ebf023cbd88f946`. No se aplicaron migraciones nuevas.

## Limitaciones

- La ejecución del agente conversacional de terceros se simuló; no había una sesión externa de agente disponible para ejecutar todo el protocolo de fases A/B.
- La importación real en navegador cubrió las tres operaciones nuevas y un conflicto obsoleto. Las operaciones anteriores tienen cobertura automatizada, pero no se ensayó cada operación una por una en el navegador.
- No se realizó una nueva simulación de tiradas o experiencia; no era necesaria para los cambios de dirección/importación de este GOAL.
