# Informe final — fichas de PNJ, integración IA y dados

Fecha: 12-12-2026. Entorno exclusivo: servidor de pruebas .84.
Rama: feature/temporary-resources. HEAD: 4ed8c16.

## Resumen

Se completó la revisión de las fichas mecánicas de PNJ y su integración con propuestas IA y el sistema de dados existente. La corrección visual final prioriza identidad y mecánicas en la consulta rápida; la narrativa y las notas privadas siguen disponibles en Interpretación.

## Hallazgos y correcciones

- El importador comparaba algunas precondiciones JSON compuestas por identidad. Objetos equivalentes parseados podían rechazarse por tener referencias JavaScript diferentes. Ahora se comparan estructuralmente y se conserva la revisión exacta antes de escribir.
- En la consulta de PNJ desde Mesa de Dirección, descripción y notas privadas desplazaban las estadísticas. Ver ficha presenta identidad, mecánicas, atributos, habilidades y tirada rápida antes de la narrativa. Interpretación conserva descripción, notas privadas y todos los campos narrativos.
- update_npc no modifica la visibilidad del recurso; sigue siendo una operación manual independiente.
- Pulido del editor: al añadir una disciplina vacía, el lector canónico descartaba el borrador antes de que pudiera nombrarse. La edición ahora conserva temporalmente esa fila vacía; la lectura canónica y la persistencia siguen omitiendo entradas sin nombre. Prueba de regresión añadida.

## Validación real en .84

En el navegador, como Narrador y con la crónica sintética QA — Integración IA y Mesa de Dirección, se abrió El despertar y el dossier de Damián Montenegro. Ver ficha mostró identidad, cargo, estado V5, prohibición, restricciones, compulsiones, especialidades, ventajas, disciplinas y atributos. La tirada rápida presentó nueve atributos, 27 habilidades, Hambre, modificador, dificultad y visibilidad. Interpretación mostró descripción, notas solo Narrador, personalidad, información conocida/desconocida, ambición e intereses ocultos.

La imagen activa de web coincide con la recién construida; el contenedor quedó saludable y la página HTTP respondió.
La API también fue recreada explícitamente: la imagen del contenedor coincide con la imagen recién construida y ambos servicios quedaron saludables.

## Pruebas

- API: build y suite completas, 1203 aprobadas, 0 fallos; se añadió cobertura contractual para las cinco naturalezas de PNJ.
- Web: TypeScript/Vite y suite completas, 2815 aprobadas, 0 fallos.
- Playwright E2E: lectura en mesa, guiones/conexiones, recursos temporales con update_npc, tiradas reales de PNJ y privacidad/dados 3D del jugador; todos aprobados en la repetición final.
- Se verificaron actualización conjunta de identidad y mecánicas, conflicto obsoleto sin escritura parcial, restauración reexportable y preservación de visibilidad.
- Dados: backend e interfaz 3D existentes, reserva, Hambre, privacidad y persistencia en historial; sin motor paralelo.
- Prisma: 83 migraciones aplicadas y esquema actualizado. Esta ronda no añadió migraciones.
- git diff --check limpio.
- E2E final contra los servicios actualizados: cinco recorridos completos aprobados; además, el recorrido de mecánicas extendido aprobó amalgamas, ceremonia de Olvido y fórmula de Sangre Débil desde UI, persistencia y exportación privada.
- La propuesta conjunta update_npc incluye precondiciones, mecánicas y restauración/reexportación; se comprobó también amalgama y los tres tipos de ritual/capacidad estructurada.

Los JSON de resultados indican passed. Se retiraron/deshabilitaron cuentas y recursos temporales de las ejecuciones cuando correspondía. Se conservan la crónica QA, el PNJ sintético y la auditoría inmutable de dados para inspección manual. No son datos de producción.

## Contratos, rama y límites

Se incluyen las versiones de rama de BLOODKEEPER_AI_SCHEMA.md, SPEC-076_AI_PROPOSALS_IMPORT_FORMAT_v1.0.md y los archivos de integración para agentes.
Se entrega además la matriz de capacidades con evidencias por capa y las limitaciones sin cobertura E2E específica.

La versión activa de .84 es la candidata construida desde los cambios locales de feature/temporary-resources. HEAD permanece en 4ed8c16; los cambios siguen sin commit. No hubo push, fusión con main ni acceso a producción. Los campos no definidos siguen vacíos; no se importa playerVisible dentro de update_npc.

## Evidencias

El paquete descargable incluye contratos, informes, matriz, JSON sintéticos de exportación/propuesta/conflicto/restauración, resultados E2E y capturas. E2E final: /tmp/bk-goal-final-e2e-after-api-20261212; mecánicas extendidas: /tmp/bk-goal-e2e-mechanics-matrix-v4-20261212. No incluye credenciales.
