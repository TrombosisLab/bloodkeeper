# Matriz de capacidades — PNJ, IA y dados

Fecha: 12-12-2026. Entorno: solo servidor de pruebas .84.
Rama: feature/temporary-resources. HEAD: 4ed8c16 (cambios locales sin commit).

## Evidencia base

- API: build y suite completas, 1203 aprobadas, 0 fallos; log /tmp/bk-goal-api-regression-final-v2.log. La prueba contractual confirma las cinco naturalezas admitidas.
- Web: TypeScript/Vite y suite completas, 2815 aprobadas, 0 fallos; log /tmp/bk-goal-web-regression-final-v2.log.
- E2E completo: cinco recorridos aprobados contra API/web saludables; /tmp/bk-goal-final-e2e-after-api-20261212/.
- E2E de mecánicas ampliado: 1/1 aprobado; UI de dossier, amalgama catalogada, ceremonia de Olvido, fórmula de Sangre Débil, exportación y update_npc conjunto; /tmp/bk-goal-e2e-mechanics-matrix-v4-20261212/.
- Contratos: exportación privada 1.8.0 y propuestas 1.5.0. Prisma: 83 migraciones encontradas, base al día.
- En las celdas, “E2E” significa flujo real en .84; “suite” indica prueba automatizada de contrato/dominio, no una interacción E2E independiente de ese campo.

| Capacidad | Edición | Persistencia | Visualización | Exportación | Importación | Reexportación |
|---|---|---|---|---|---|---|
| Naturaleza | UI: humana, ghoul, vampiro, sangre débil y otra | API + E2E humano/vampiro | Dossier global y mesa | E2E privado | update_npc conjunto | Confirmada en dossier/export |
| Atributos (9) | UI | API + E2E | Dossier y reserva de dados | E2E privado | update_npc conjunto | E2E tras relectura/restauración |
| Habilidades (27) | UI/catálogo canónico | API: 27 claves, alias y ceros | Dossier y constructor | E2E privado | update_npc conjunto | E2E |
| Especialidades | UI, varias por habilidad | API y E2E | Dossier | E2E privado | update_npc conjunto | E2E |
| Disciplinas | Catálogo o personalizada | API y E2E | Dossier global y mesa | E2E privado | update_npc conjunto | E2E |
| Niveles | Valor flexible de PNJ, incluso superior al límite de PJ | API y E2E | Dossier | E2E privado | update_npc conjunto | E2E |
| Poderes | Catálogo o propios | API y E2E | Dossier y consulta rápida | E2E privado | update_npc conjunto | E2E |
| Amalgamas | Selector de poder de catálogo deriva el requisito | E2E: Puntería Certera, Auspex 2 | Requisito mostrado en editor | E2E privado | update_npc conserva clave/requisito | E2E |
| Rituales de Hechicería de Sangre | Catálogo/editor | API + E2E conjunto | Dossier | E2E privado | update_npc | E2E |
| Ceremonias de Olvido | Catálogo/editor | E2E de edición/recarga | Dossier | E2E privado | update_npc | E2E |
| Fórmulas de Sangre Débil | Catálogo/editor | E2E de edición/recarga | Dossier | E2E privado | update_npc | E2E |
| Trasfondos | Catálogo y personalizado | API + E2E | Dossier | E2E privado | update_npc | E2E |
| Méritos | Catálogo y personalizado | API + E2E | Dossier | E2E privado | update_npc | E2E |
| Defectos | Catálogo y personalizado | API + E2E | Dossier | E2E privado | update_npc | E2E |
| Ventajas múltiples | Repeticiones y especializaciones propias | API + E2E: dos Contactos | Dossier | E2E privado | update_npc | E2E |
| Influencia y Recursos | Campos heredados y fuente estructurada sincronizados | Suite de compatibilidad | Dossier | Proyección privada | Escritura antigua compatible; edición estructurada | Suite/relectura |
| Potencia de Sangre | UI según naturaleza | API + E2E vampiro | Dossier y tirada | E2E privado | update_npc | E2E |
| Hambre | UI vampiro/sangre débil; no forzada a humano | API + E2E | Constructor V5 y dados 3D | E2E privado | update_npc; humano sin hambre | E2E |
| Humanidad | UI según naturaleza | API + E2E | Dossier | E2E privado | update_npc | E2E |
| Salud y daños | Máximo derivado o ajuste expreso; superficial/agravado | API + E2E | Dossier y tirada | E2E privado | update_npc | E2E |
| Fuerza de Voluntad y daños | Máximo derivado o ajuste expreso; superficial/agravado | API + E2E | Dossier y tirada | E2E privado | update_npc | E2E |
| Prohibición de clan/severidad | UI vampírica | API + E2E | Dossier | E2E privado | update_npc | E2E |
| Restricciones de alimentación | UI estructurada | API + E2E | Dossier privado | E2E privado | update_npc | E2E |
| Compulsiones | UI estructurada | API + E2E | Dossier privado | E2E privado | update_npc | E2E |
| PNJ temporales | Crear, reutilizar, promover y liberar | E2E con PostgreSQL y sesiones | UI de temporales, biblioteca y mesa | E2E privado | Propuestas de ciclo de vida | E2E y UUID histórico |

## Notas y límites

- Un borrador de disciplina sin nombre permanece visible en el editor, pero no se serializa ni persiste hasta que se nombre. Esto evita que desaparezca el renglón recién añadido sin crear registros vacíos.
- update_npc requiere updatedAt y valores anteriores; aplica identidad y dossier en la misma propuesta, conserva playerVisible y bloquea una revisión obsoleta. La prueba E2E verifica aplicación conjunta, conflicto, restauración y exportación posterior.
- Los jugadores no reciben el dossier privado, notas privadas del Narrador ni resultados privados de dados. Se verificó aislamiento desde cuenta jugadora.
- La UI muestra campos ausentes como no definidos y las fichas parciales no reciben Hambre/Potencia de Sangre automáticamente. El backend prueba Humano; la E2E real cubre PNJ humano y vampiro. No se ejecutó una permutación E2E completa para cada naturaleza ni cada opción de catálogo.
- Los dados usan la reserva del dossier vigente y el motor 3D existente. Se hicieron tiradas reales privada/compartida del Narrador y tiradas 3D del jugador; no se creó motor paralelo.
- No se identifican defectos funcionales pendientes en el alcance revisado. La única limitación es que no se automatizó exhaustivamente toda combinación de catálogos y naturalezas; quedan cubiertas por el editor, la validación del contrato y las pruebas señaladas.

## Estado de entrega

Servicios API y web de .84 saludables; la imagen de API se comprobó idéntica a la recién construida y la raíz web respondió HTTP 200. No se accedió a producción, no se tocó main y no se hizo commit ni push. La crónica, el PNJ sintético y el historial de dados de QA se conservan para inspección manual.
