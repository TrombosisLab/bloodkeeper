# E2E sintético — Lectura en mesa en `.84`

El test `scene-read-aloud-import-to-director.e2e.mjs` reproduce la incidencia desde la interfaz, no mediante creación directa de las lecturas:

1. Registra la cuenta aislada `qa-readaloud-e2e-84` y le asigna rol Narrador solo para esta prueba.
2. Crea una crónica, dos sesiones, 13 escenas pendientes y recursos ficticios.
3. Descarga la exportación privada inicial y comprueba que las 13 escenas aún no tienen `narrativeContext.readAloud`.
4. Carga mediante la UI un JSON con 13 `update_scene`, revisa/aprueba las propuestas y descarga una nueva exportación.
5. Contrasta los 13 textos y revisiones en la exportación privada y en la respuesta HTTP del espacio de sesión.
6. Abre las 13 escenas en «Dirigir escena»; comprueba el texto exacto tras recarga, cambio de sesión y cierre/inicio de sesión. También valida con contenido las ocho pestañas y guarda una captura de cada una.
7. En `finally`, elimina exclusivamente la crónica, cuenta y recursos sintéticos del usuario QA; la ejecución falla si la limpieza no queda verificada.

## Ejecución segura

Ejecutar solo en un entorno de prueba aislado (.84), nunca en producción. Requiere Node.js, Playwright con Chromium, `pg`, `DATABASE_URL` del entorno de pruebas, `BK_E2E_APP_URL` y `BK_E2E_ARTIFACT_DIR`. El runner debe estar conectado a la red privada de Compose y contar con permiso para escribir en la base de pruebas, pues crea y elimina datos sintéticos.

Comando: `node --test apps/web/e2e/scene-read-aloud-import-to-director.e2e.mjs`.

El script no acepta credenciales de una cuenta personal: genera una contraseña aleatoria en memoria, crea la cuenta QA y la borra al terminar. No ejecutar dos instancias a la vez porque la cuenta de QA tiene un nombre fijo. Una interrupción abrupta antes de `finally` puede requerir limpiar manualmente esa cuenta sintética.

## Evidencias de la ejecución final

El paquete de evidencias generado para el 6 de diciembre de 2026 contiene `e2e-results.json`, las exportaciones privadas sintéticas antes/después, `proposals-update-13-scenes.json`, el log TAP y las ocho capturas `tab-*.png`. El resultado final fue 1 test aprobado, 0 fallidos; se verificaron 13 escenas y se confirmó la eliminación de la cuenta y crónica QA.

## Regresion sintetica de cronologia e importacion IA

Lanzador reutilizable:

    scripts/qa/run-chronicle-ai-synthetic.sh

Ejemplo de ejecucion:

    bash scripts/qa/run-chronicle-ai-synthetic.sh IMAGEN_API IMAGEN_WEB IMAGEN_PLAYWRIGHT

Requisitos:

- Docker operativo.
- Imagenes compatibles disponibles localmente.
- Espacio y memoria suficientes.

Protecciones:

- Red Docker interna independiente.
- Sin puertos publicados.
- PostgreSQL sintetico en tmpfs.
- Base bloodkeeper_test y usuario qa_test.
- Credenciales y token aleatorios por ejecucion.
- Verificacion de identidad PostgreSQL.
- Rechazo de tokens incorrectos.
- Repositorio montado en solo lectura.
- Limpieza automatica de infraestructura temporal.

El lanzador ejecuta la integracion HTTP y las pruebas E2E
de cronologia mediante Playwright.

No utiliza los servicios activos ni descarga dependencias.

Indicadores de exito:

- API_INTEGRATION=PASS
- API_INVALID_TOKEN_REJECTED=PASS
- E2E_INVALID_TOKEN_REJECTED=PASS
- BK-QA-07 E2E: PASS
- SYNTHETIC_DATABASE_CLEAN=PASS
- BK-QA-08 VALIDACION=PASS
- TEMP_CLEANUP=PASS
