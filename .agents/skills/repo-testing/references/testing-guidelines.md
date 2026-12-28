# Pautas Operativas de Testing (`testing-guidelines.md`)

Esta guía concentra las pautas detalladas de ubicación de tests, contratos sobre archivos del repositorio y gobernanza de *Test Surface Inventory* para la skill [`repo-testing`](../SKILL.md).

---

## 1. Pauta de Ubicación de los Tests

- **Regla:** todo test vive dentro de un subdirectorio de `tests/` asociado al área que verifica. La raíz de `tests/` no contiene archivos de test; solo directorios. `tests/contracts/governance/tests_layout.test.ts` lo hace cumplir y es donde se registra, con su justificación, cualquier excepción.
- **Elegir el subdirectorio por lo que se verifica, no por cómo se ejecuta:**
  - `unit/`, `integration/`, `frontend/`, `e2e/`, `fuzz/`, `performance/`: comportamiento de la aplicación, por nivel de la pirámide.
  - `security/`: postura de seguridad del código y de la infraestructura.
  - `gitops/`, `ci/`: paridad GitOps y topología de CI.
  - `contracts/<área>/`: contratos del repositorio (no del comportamiento de la aplicación). Áreas existentes: `adr/`, `app/` (tipos compartidos entre backend y frontend), `delivery/` (entrega, imágenes, versiones), `governance/` (documentación, CI, skills, catálogo de pruebas) y `observability/`.
- **Si ninguna área existente encaja, se crea un subdirectorio nuevo con nombre del área** y se actualizan en el mismo cambio la regla de `.github/ci-impact.yaml`, el comando de ejecución y el catálogo (`npm run test:surface:update`). No se deja el archivo en la raíz por comodidad.
- **Excepción:** solo se admite un test en la raíz si no pertenece a ninguna área y crear un subdirectorio para un único archivo no aporta información. La excepción se justifica por escrito en el PR y en la descripción del archivo dentro de `scripts/test-surface/metadata*.ts`. Sin esa justificación, el archivo se mueve.
- **Un archivo, un tema.** Si un archivo cubre áreas distintas (el caso de `repo_contracts.test.ts`, que mezclaba tipos, catálogo de pruebas y commits), se parte por tema en lugar de elegir una carpeta aproximada.
- **Los helpers y fixtures** viven en `tests/helpers/` (o junto al área que los usa), nunca como archivos sueltos en la raíz.

---

## 2. Pauta de Contratos sobre Archivos del Repositorio

- **Configuración y manifiestos: se parsean, no se leen como texto.** Se usan los helpers de `tests/helpers/`:
  - `readYaml` / `readYamlDocs` para YAML y manifiestos multidocumento; `workflowJobs` / `workflowScripts` para workflows (los `run:` llegan sin las líneas de shell comentadas).
  - `renderChart` / `PROFILES` para el chart de Helm: las Sync Waves, anotaciones y sondas se leen del recurso renderizado, no de la plantilla Go.
  - `readHcl` / `blocksOf` para OpenTofu; `readTaskfiles` / `taskCommands` para Task; `playbookTasks` / `taskNamed` / `moduleArgs` para Ansible.
- **Se ata cada aserción a su campo.** Un umbral se comprueba contra la métrica que lo contiene, un permiso contra el job que lo usa, una condición contra el `if` del paso que protege. Si el campo se repite con el mismo valor en otro sitio (`custom_error_rate` y `http_req_failed`), la aserción debe distinguir ambos. Un localizador de pasos o tareas falla si encuentra cero o varios (`taskNamed`, `stepNamed`).
- **Scripts y lenguajes sin parser (Bash, k6, River):** se comprueban como texto, pero sin sus líneas de comentario y con expresiones ancladas (`/p\(95\)<200'/`, no `/p\(95\)<200/`, que acepta `p(95)<2000`). Un comando multilínea se une antes de buscar dentro de él.
- **Documentos Markdown (`AUD-TST-DOC-001`): se comprueban identificadores, no frases.** Un párrafo reescrito sin cambiar ninguna garantía no debe romper un test. Se exige:
  - que el archivo exista y que sus enlaces relativos resuelvan;
  - los encabezados esperados (`## Decisión`, una sección numerada) y los identificadores que lo conectan al resto del repositorio (ID de ADR, nombre de tarea, ruta de archivo, nombre de variable o de flag);
  - los valores de una tabla leída por columnas cuando el documento es la fuente de una cifra (SLA, RPO, RTO).
  No se exigen frases completas ni adjetivos. Si una cifra se comprueba con regex (`/99\.5%\s*mensual/`), debe poder cambiar de redacción sin cambiar de valor. Los gates documentales (`validate-docs-governance`, `lint:docs:refs`, `docs_portal_integrity`) ya cubren enlaces rotos e índices: no se repiten en cada contrato.
- **Qué se queda como texto aunque sea YAML:** los comentarios que son la garantía (por ejemplo, la mención de `kindnet` en `kind-cluster.yaml` o el tag legible junto al SHA en `.pre-commit-config.yaml`) y los escalares de bloque que embeben otro formato. Un `#` dentro de un escalar de bloque es texto, no comentario: el contenido embebido se parsea con su propio parser.
- **Prueba de la prueba.** Al crear o reescribir un contrato se aplica cada defecto al artefacto real, se comprueba que el test nuevo falla y se compara con el test anterior (`git show origin/main:<archivo>`). Se incluyen siempre dos tipos de defecto: el valor cambiado con el original conservado en un comentario, y el comando o la opción desactivados con su texto aún presente en otra parte. Un mutante que sobrevive indica una aserción demasiado laxa o una mutación equivalente (se documenta cuál).

---

## 3. Gobernanza de Superficie de Testing (Test Surface Inventory)

- **Arquitectura Derivada y Reconciliable:** El código en `tests/` y `package.json` es la Fuente Única de Verdad (SSOT). La superficie se documenta y audita mediante dos artefactos gobernados:
  - `docs/testing/test-surface.json`: SSOT machine-readable con tipo, dominio, descripción, artefactos bajo prueba, comandos y trazabilidad CI. Solo datos estables: sin hashes, líneas ni conteos, de modo que editar un test existente no lo modifica (`AUD-TST-SRF-001`).
  - `docs/testing/test-surface.md`: Catálogo legible para humanos con tablas agrupadas por suite y dominio.
- **Granularidad Dual (Suites y Casos Internos):** `npm run test:surface` calcula en cada ejecución, sin versionarlos, los casos (`test('...')` / `it('...')`), líneas y tamaño por archivo para diagnosticar God Test Files monolíticos (ej. `iac_baseline_security.test.ts`), suites infladas o pruebas sin aserciones.
- **Ciclo de Reconciliación Automatizado:**
  `DISCOVER` (escaneo de `tests/`) → `NORMALIZE` (clasificación y extracción) → `COMPARE` (cálculo de drift contra `test-surface.json`) → `RECONCILE` (detección de altas/bajas/cambios) → `DOCUMENT` (actualización de catálogos) → `VALIDATE` (paridad estricta y Markdown Quality Gate).
- **Taxonomía de Estados de Reconciliación:**
  - *Detectados por `npm run test:surface:check` y documentados en `docs/testing/test-surface.md`:* `NEW_TEST_FILE` (archivo de test no registrado), `REMOVED_TEST_FILE` (archivo eliminado que aún figura en el catálogo), `CHANGED` (metadatos publicados distintos de los del catálogo), `STALE_DOCUMENT` (los documentos no coinciden con lo que se generaría hoy), `BROKEN_TARGET` (artefacto bajo prueba inexistente) y `ORPHAN` (test en disco no cubierto por ningún script ni workflow).
  - *Clasificaciones manuales del agente (no las emite el script):* `RENAMED` (archivo reubicado entre suites), `DESCRIPTION_DRIFT` (desalineación entre el propósito documentado y las aserciones reales), `UNEXECUTED` (test presente en scripts npm pero no integrado en ningún workflow) y `STALE_REFERENCE` (referencia en documentación a un archivo o caso inexistente).
- **Prevención de Drift en CI:** Ejecución obligatoria de `npm run test:surface:check` como Policy-as-Test contractual en `tests/contracts/governance/test_surface_contract.test.ts` y script `validate`.
