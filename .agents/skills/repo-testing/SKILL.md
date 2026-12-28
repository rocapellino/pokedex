---
name: repo-testing
description: "Gobernar la estrategia de pruebas: pirámide, taxonomía de 12 estados, test surface y brechas de cobertura. Usar al agregar, mover o eliminar tests, ante tests lentos o inestables, o para encontrar flujos sin cobertura."
---

# repo-testing

## Objetivo

Gobernar la estrategia integral de pruebas automatizadas en `rocapellino/pokedex`, asegurando determinismo, aislamiento, cobertura de caminos críticos y gates de calidad confiables desde pruebas unitarias locales hasta simulaciones de producción en clústeres reales.

## Alcance y Verificaciones de Dominio

- **Pirámide de Pruebas y Tipologías:**
  - **Unitarias y de Integración:** lógica de negocio, contratos de tipos y endpoints Express (`tests/unit/`, `tests/integration/`).
  - **Integración con PostgreSQL y Valkey reales:** `tests/integration/db/` es opt-in (`POKEDEX_TEST_DATABASE_URL` y `POKEDEX_TEST_REDIS_URL`; ejecutado en el job `sonarcloud` de `ci.yaml` con las imágenes de PostgreSQL y Valkey fijadas por digest en el workflow). Cada suite aísla su DB y slot Redis (`tests/helpers/services.ts`).
  - **Policy-as-Test & Gobernanza:** postura de seguridad (`tests/security/`) y contratos declarativos del repositorio (`tests/contracts/`, `tests/gitops/`, `tests/ci/`).
  - **Fuzz Testing (Smoke Fuzz):** `tests/fuzz/fuzzing.test.ts` (`npm run test:fuzz`).
  - **E2E, Accesibilidad y Rendimiento:** Playwright (`tests/e2e/*.spec.ts`), `@axe-core/playwright`, k6 (`tests/performance/k6_stress_test.js`) y Lighthouse CI (`lhci`).
- **Taxonomía de 12 Estados:**
  `KEEP`, `KEEP_IMPROVE`, `DUPLICATE`, `REDUNDANT`, `OBSOLETE`, `BROKEN`, `FLAKY`, `SLOW`, `MOVE`, `MERGE`, `DELETE`, `REVIEW`.
- **Antipatrones Clave:** *God Test Files*, tests sin asertos reales, dependencia temporal/externa, mocks no herméticos, fixtures huérfanos, *Contrato por Texto* (`AUD-TST-CTR-001`, `AUD-TST-CTR-002`), *Test de Constante Local* y *Test Suelto en la Raíz* (`AUD-TST-DIR-001`).
- **Cobertura por Directorio:** `npm run coverage:gate` (`scripts/check-coverage-threshold.ts`) valida umbrales por prefijo en `COVERAGE_GATES` sobre `coverage/lcov.info`.
- **Protocolo de Depuración:** toda eliminación, fusión o movimiento de tests sigue el [protocolo único de depuración](../_shared/cleanup-protocol.md) con la taxonomía de 12 estados. Ningún test se elimina automáticamente en primera pasada.
- **Validación Canónica en Kind:** `infra.yaml` verifica despliegues reales de Helm antes de promover a GitOps.
- **Pautas Detalladas:** consultar [references/testing-guidelines.md](references/testing-guidelines.md) para ubicación de tests, contratos sobre archivos del repositorio y gobernanza de *Test Surface Inventory*.

## Comandos

- `/repo-testing`: Auditoría integral de la suite, taxonomía de 12 estados y pirámide de pruebas.
- `/repo-testing surface`: Diagnóstico y visualización del inventario de superficie y drift actual.
- `/repo-testing surface check`: Verificación estricta de paridad (`npm run test:surface:check`); falla con exit 1 ante drift.
- `/repo-testing surface update`: Regeneración y reconciliación automática de `test-surface.json` y `test-surface.md`.
- `/repo-testing audit`: Inventario exhaustivo y diagnóstico de duplicación, lentitud y antipatrones.
- `/repo-testing coverage`: Análisis de cobertura de líneas, branches y funciones (`coverage/lcov.info`).
- `/repo-testing gaps`: Detección de brechas de cobertura (`TEST_COVERAGE_GAP`) frente a `apps/backend/src`.
- `/repo-testing api`: Ejecución y diagnóstico de tests de integración de API y contratos.
- `/repo-testing e2e`: Evaluación de flujos de usuario completos y accesibilidad en frontend.
- `/repo-testing security`: Ejecución de tests de contratos de seguridad y políticas.

## Formato de Salida y Gobernanza

Aplica el contrato común de [skill-contract.md](../_shared/skill-contract.md): metodología, formato de hallazgos y reporte, Markdown Quality Gate e idioma.

Reglas propias de esta skill:

- **Planes de Cambio:** Si se requiere reestructurar suites o añadir nuevos frameworks, modelar la propuesta con [change-plan.md](../_shared/change-plan.md).
- **Referencia Detallada:** [references/testing-guidelines.md](references/testing-guidelines.md).
