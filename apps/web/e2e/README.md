Attempting to perform the InitializeDefaultDrives operation on the 'FileSystem' provider failed.
# Evidencias sintéticas — Lectura en mesa en `.84`

- `proposals-update-13-scenes.json`: propuestas ficticias para actualizar las 13 escenas existentes.
- `export-after-13-scenes-synthetic.json`: proyección filtrada de la exportación privada, limitada a la crónica y sesión QA; omite el catálogo privado ajeno a la prueba.
- `results-2026-12-06.json`: resultados y límites de la validación.
- `scene-read-aloud-import-to-director.e2e.mjs`: automatización Playwright para repetir el flujo. Requiere `playwright`, Chromium y las variables `BK_E2E_APP_URL`, `BK_E2E_NARRATOR_USERNAME` y `BK_E2E_NARRATOR_PASSWORD`. Ejecutar desde un entorno QA aislado con `node --test scene-read-aloud-import-to-director.e2e.mjs`. No usar credenciales reales ni contra producción.

La prueba manual en navegador sí se ejecutó de extremo a extremo en `.84`; el script automatizado se añadió a la rama, pero no se ejecutó porque el runner de esta sesión no tenía Playwright ni credenciales QA para el runner.

