# Cambios del proyecto

## 2026-12-09 — Recursos temporales reutilizables (prueba en `.84`)

- Se añade un slot narrativo reutilizable para PNJ, localizaciones, organizaciones, artefactos y documentos, con una identidad canónica independiente por aparición.
- Se preservan notas, dossiers/mecánicas, imágenes, visibilidad, audiencia, vínculos y registros de sesiones/escenas anteriores.
- Se protegen las apariciones liberadas contra actualizaciones y borrados desde API y base de datos; liberar con una sesión abierta no está permitido.
- La exportación privada 1.7.0 incluye slots e historial de apariciones; el ciclo de vida sigue siendo manual y la exportación no incluye bytes de imagen.
- Se corrige el panel temporal para que ocupe el ancho del espacio de recursos y se apile en móvil.
- Se agregan pruebas de API, contrato de interfaz y E2E Playwright con cuentas y datos sintéticos autolimpiables.
- Migraciones aditivas nuevas: `20261209110000_add_temporary_resource_slots`, `20261209120000_freeze_released_temporary_resources` y `20261209130000_preserve_released_temporary_links`.
- Se impide promover apariciones liberadas; la promoción solo se admite mientras la identidad está en uso.
- Una tercera migración protege en base de datos audiencias y asociaciones históricas de apariciones liberadas.
- Se añaden regresiones para la inmutabilidad de asociaciones históricas.

La rama de pruebas es `feature/temporary-resources`; no se modifica ni se fusiona `main` como parte de esta validación.
