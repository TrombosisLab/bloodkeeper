# Mejoras propuestas para BloodKeeper

Propuestas derivadas de la auditoría de `.84` (2026-12-04). No son cambios aprobados ni implementados. Se limitan a necesidades observadas; no se propone rediseñar la aplicación.

## MP-01 — Validación periódica de copias de seguridad

- **Módulo:** Operaciones y recuperación. **Prioridad:** P2.
- **Evidencia:** scheduler y worker saludables; el dump más reciente (03-12-2026, 193 MB) se restauró con éxito en contenedor temporal aislado y produjo 89 tablas/79 migraciones.
- **Necesidad/mejora:** automatizar la comprobación de antigüedad y una restauración periódica en una base aislada, porque una sola verificación correcta no acredita todo backup futuro.
- **Beneficio:** narrador/jugadores, menor riesgo de perder crónicas; administración, evidencia de recuperación real.
- **Complejidad:** media. **Riesgos:** consumo de disco/CPU y exposición de datos si se usa una instancia no aislada.
- **Dependencias/cambios técnicos:** política de retención, ubicación protegida y entorno temporal aislado; monitor/alerta de backup.
- **Aceptación:** alerta por copia vencida; restore automático de muestra sin tocar la base activa; resultado/duración y recuentos registrados; limpieza del entorno temporal; fallo notificable.

## MP-02 — Prueba automatizada de autorización privada en API

- **Módulo:** Privacidad y endpoints de exportación/importación. **Prioridad:** P1.
- **Evidencia:** Chuela y Flukke no vieron controles privados en los recorridos UI; no se realizó una matriz directa completa de endpoints autenticados con rol jugador.
- **Necesidad/mejora:** añadir pruebas HTTP/API que acrediten que roles jugador no pueden recuperar exportaciones privadas, dossiers ni auditorías, aunque invoquen endpoints directamente.
- **Beneficio:** narrador, protección de secretos; jugadores, límites claros; administración, pruebas reproducibles.
- **Complejidad:** baja-media. **Riesgos:** pruebas frágiles si dependen de datos compartidos.
- **Dependencias/cambios técnicos:** fixtures de permisos por rol y datos ficticios.
- **Aceptación:** jugador autorizado a su crónica solo recibe los campos compartidos; jugador ajeno y usuario no autorizado reciben denegación; narrador mantiene acceso; cobertura de exportación, auditoría y propuestas.

## MP-03 — Inventario de datos de PNJ referenciados

- **Módulo:** Exportación narrativa privada. **Prioridad:** P2.
- **Evidencia:** no se encontró en la base de `.84` el registro original de María de los Santos; existe prueba automatizada de PNJ referenciado por historia que debe aparecer en `narratorNpcs`.
- **Necesidad/mejora:** ofrecer una comprobación/diagnóstico de exportación que enumere por origen los PNJ incluidos y referenciados, sin divulgarla a jugadores.
- **Beneficio:** narrador/agente, IDs completos y menos propuestas incompletas; administración, soporte de incidencias.
- **Complejidad:** baja. **Riesgos:** añadir diagnósticos con datos privados a logs compartidos.
- **Dependencias/cambios técnicos:** mantener el allowlist de exportación y evitar persistir contenido sensible en logs.
- **Aceptación:** prueba de PNJ por enlace directo y por historia/sesión/escena; el informe identifica la ruta de inclusión; ningún jugador puede acceder al diagnóstico privado.

## MP-04 — Modo guiado de primera crónica

- **Módulo:** Onboarding de narrador. **Prioridad:** P2.
- **Evidencia:** no se completó el recorrido completo desde cero en esta auditoría; no hay evidencia suficiente para afirmar que exista un fallo concreto.
- **Necesidad/mejora:** después de una prueba dedicada, decidir si un checklist no intrusivo puede orientar desde crear crónica hasta añadir primer recurso, historia y sesión.
- **Beneficio:** narrador nuevo, menor carga de aprendizaje; jugadores, preparación inicial más clara.
- **Complejidad:** media. **Riesgos:** duplicar tutoriales o molestar a usuarios expertos.
- **Dependencias/cambios técnicos:** prueba de usabilidad con narrador nuevo y documentación vigente.
- **Aceptación:** validar primero necesidad con al menos un recorrido; checklist descartable, accesible y sin crear datos automáticamente; no duplica manual ni bloquea navegación.

## MP-05 — Revisión integral responsive y accesible

- **Módulo:** UI general. **Prioridad:** P2.
- **Evidencia:** se verificaron pantallas concretas en navegador y las suites pasan, pero no se completó recorrido total de escritorio/tablet/móvil ni teclado/lector de pantalla.
- **Necesidad/mejora:** ejecutar matriz de pantallas y flujos prioritarios; corregir solo problemas reproducibles con cambios locales.
- **Beneficio:** narradores y jugadores en dispositivos diversos; administración, menos errores de operación.
- **Complejidad:** media. **Riesgos:** cambios CSS globales que afecten interfaces no relacionadas.
- **Dependencias/cambios técnicos:** tamaños de viewport acordados y lista de flujos; tests de contrato visual donde sea útil.
- **Aceptación:** registro por ruta/viewport; sin desbordamientos ni controles inalcanzables; foco visible y teclado funcional; correcciones con pruebas de regresión.

## MP-06 — Auditoría de exhaustividad del catálogo V5

- **Módulo:** Creación/evolución de personaje y reglas. **Prioridad:** P2.
- **Evidencia:** Enemigo sí aparece en defectos de una ficha real con detalle y valor 2/5; no se comparó el catálogo completo contra referencias/reglas aprobadas.
- **Necesidad/mejora:** inventariar ventajas y defectos por tipo, prerrequisitos, rangos y costes contra las fuentes de reglas aceptadas por el propietario; resolver discrepancias una por una.
- **Beneficio:** jugadores, opciones correctas; narrador, fichas interpretables; mantenimiento, catálogo con trazabilidad.
- **Complejidad:** alta. **Riesgos:** decisiones sobre reglas/licencias sin fuente autorizada.
- **Dependencias/cambios técnicos:** fuentes de reglas concretas y criterios de canon acordados.
- **Aceptación:** catálogo de diferencias con citas internas permitidas; cada entrada con prueba de valor/rango/prerrequisito; cambios solo tras confirmar discrepancias reales.

## Priorización sugerida

1. MP-01 y MP-02: recuperabilidad y garantía de privacidad.
2. MP-03: diagnósticos de exportación, si vuelve a aparecer un caso real de PNJ omitido.
3. MP-05 y MP-06: revisión amplia antes de cambios de experiencia/reglas.
4. MP-04 solo tras validar la necesidad con un narrador nuevo.

No iniciar estas propuestas dentro de la tarea de cierre actual; requieren planificación o validación adicional.

### Nota de dependencias — 2026-12-04

La revisión de dependencias corrigió los avisos resolubles sin cambios mayores: auditoría de producción API y auditoría completa de web, 0 vulnerabilidades. Persisten 3 moderadas de desarrollo en la rama de `@nestjs/cli` (`glob`/`minimatch`); el arreglo disponible exige Nest CLI 12. No se forzó esa actualización ni se añade una propuesta de desarrollo fuera del alcance actual; cualquier cambio mayor requiere una tarea separada de compatibilidad.

### Estado del cierre de integración IA — 2026-12-04

La ampliación solicitada para exportación/importación IA quedó cubierta en el árbol revisado y no produjo una nueva mejora confirmada: el agente recibe el índice privado de todos los recursos del Narrador, pero solo puede proponer actualizaciones de recursos vinculados y editables en la crónica actual. Los no vinculados requieren edición manual. Las pruebas completas actuales pasan (API 1177/1177, web 2728/2728). Las mejoras MP-01 a MP-06 de esta lista pertenecen a la auditoría general y no son requisitos pendientes del cierre IA; no se amplió el alcance con ellas.
