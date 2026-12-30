/**
 * Catálogo canónico de descripciones, dominios semánticos y suites (datos).
 */

import { BACKEND_FILE_METADATA } from './metadata-backend.js';
import { FRONTEND_FILE_METADATA } from './metadata-frontend.js';
import { PLATFORM_FILE_METADATA } from './metadata-platform.js';

export interface FileMetadata {
  type: string;
  targetDomain: string;
  targetArtifacts: string[];
  description: string;
}

// Catálogo canónico de descripciones y dominios semánticos
export const FILE_METADATA_CATALOG: Record<string, FileMetadata> = {
  ...FRONTEND_FILE_METADATA,
  ...BACKEND_FILE_METADATA,
  ...PLATFORM_FILE_METADATA,
  'tests/unit/pagination_limits.test.ts': {
    type: 'Unit',
    targetDomain: 'Límites de Paginación de la API',
    targetArtifacts: ['apps/backend/src/utils/pagination.ts'],
    description:
      'Verifica que parsePaginationLimit, parsePaginationOffset y parsePagination acotan limit a 100 y offset a 10000.',
  },
  'tests/unit/linear_client.test.ts': {
    type: 'Unit',
    targetDomain: 'Cliente GraphQL de Linear / Automatización',
    targetArtifacts: ['scripts/lib/linear.ts'],
    description:
      'Verifica la autenticación, manejo de errores HTTP y errores GraphQL en el cliente compartido de la API de Linear.',
  },
  'tests/contracts/governance/audit_freshness.test.ts': {
    type: 'Contract / Governance',
    targetDomain: 'Gobernanza Documental / Auditorías Históricas',
    targetArtifacts: ['docs/audits/'],
    description:
      'Comprueba la política de demarcación de auditorías históricas en docs/audits/ y asegura que no sean interpretadas como SSOT vigente.',
  },
  'tests/contracts/governance/ci_impact_contract.test.ts': {
    type: 'Contract / CI Matrix',
    targetDomain: 'Pipeline CI / Contrato de Impacto',
    targetArtifacts: ['scripts/detect-change-impact.ts', '.github/ci-impact.yaml'],
    description:
      'Valida el contrato declarativo ci-impact.yaml, la nomenclatura .yaml, la salida Markdown y la ausencia de referencias a scripts podados.',
  },
  'tests/contracts/governance/ci_impact_domains.test.ts': {
    type: 'Contract / CI Matrix',
    targetDomain: 'Pipeline CI / Dominios de Impacto',
    targetArtifacts: [
      'scripts/detect-change-impact.ts',
      '.github/ci-impact.yaml',
      '.agents/skills/_shared/change-impact-matrix.md',
    ],
    description:
      'Verifica que cada tipo de archivo (docs, agentes, backend, GitOps, Helm, IaC, scripts, config global) active sus dominios en CI.',
  },
  'tests/contracts/governance/ci_impact_test_paths.test.ts': {
    type: 'Contract / CI Matrix',
    targetDomain: 'Pipeline CI / Impacto en tests y fail-closed',
    targetArtifacts: ['scripts/detect-change-impact.ts', '.github/ci-impact.yaml'],
    description: 'Verifica el impacto de cambios bajo tests/ y la política fail-closed ante archivos desconocidos.',
  },
  'tests/contracts/governance/ci_impact_always_matrix.test.ts': {
    type: 'Contract / CI Matrix',
    targetDomain: 'Pipeline CI / Controles Always y Matriz',
    targetArtifacts: ['scripts/detect-change-impact.ts', '.github/ci-impact.yaml'],
    description:
      'Valida los controles Always en todos los caminos de retorno y la combinación acumulativa de dominios en cambios multi-dominio.',
  },
  'tests/integration/concurrency.test.ts': {
    type: 'Integration',
    targetDomain: 'Concurrencia y Consistencia de Almacenamiento',
    targetArtifacts: ['apps/backend/src/services/db.ts'],
    description:
      'Evalúa mutaciones concurrentes, aislamiento transaccional y prevención de race conditions en actualizaciones del catálogo Pokémon.',
  },
  'tests/contracts/app/api_types_compat.test.ts': {
    type: 'Contract / Types',
    targetDomain: 'Interoperabilidad Backend-Frontend',
    targetArtifacts: ['apps/backend/src/types.ts', 'apps/frontend/src/types.ts'],
    description: 'Valida compatibilidad estructural estricta entre las interfaces de tipos de backend y frontend.',
  },
  'tests/contracts/app/openapi_contract.test.ts': {
    type: 'Contract / API',
    targetDomain: 'Contrato OpenAPI 3.1 para Clientes Móviles',
    targetArtifacts: ['docs/api/openapi.yaml', 'packages/contracts/src/pokemon.ts'],
    description:
      'Verifica la coherencia estructural entre el contrato público OpenAPI 3.1 y los tipos de @pokedex/contracts consumidos por apps/mobile (ADR-032).',
  },
  'tests/contracts/app/design_tokens_contract.test.ts': {
    type: 'Contract / Design Tokens',
    targetDomain: 'Paridad Visual Web y Móvil (Design Tokens SSOT)',
    targetArtifacts: [
      'docs/design/tokens.json',
      'scripts/sync-design-tokens.ts',
      'apps/frontend/src/styles/02-tokens.css',
      'apps/frontend/src/styles/12-types.css',
      'apps/frontend/src/shared/base-stats.ts',
      'apps/mobile/lib/ui/core/theme/pokedex_tokens.g.dart',
    ],
    description:
      'Valida la paridad 1:1 y contraste WCAG AA entre la SSOT docs/design/tokens.json, los estilos web y los tokens generados para Flutter.',
  },
  'tests/contracts/governance/test_surface_contract.test.ts': {
    type: 'Contract / Governance',
    targetDomain: 'Superficie de Pruebas (test-surface)',
    targetArtifacts: ['docs/testing/test-surface.json', 'docs/testing/test-surface.md', 'scripts/test-surface/'],
    description:
      'Verifica que el catálogo test-surface no tenga drift, no versione datos volátiles y que cada archivo de tests/ tenga una descripción propia.',
  },
  'tests/contracts/delivery/commit_types_parity.test.ts': {
    type: 'Contract / Delivery',
    targetDomain: 'Convención de Commits',
    targetArtifacts: ['commitlint.config.js', '.pre-commit-config.yaml'],
    description: 'Exige que commitlint y conventional-pre-commit permitan exactamente los mismos tipos de commit.',
  },
  'tests/contracts/governance/doc_governance.test.ts': {
    type: 'Contract / Governance',
    targetDomain: 'Gobernanza Documental / ADRs',
    targetArtifacts: ['docs/decisions/', 'docs/audits/', '.agents/rules/documentation-governance.md'],
    description:
      'Asegura la convención de IDs de hallazgo, el contrato documental de repo-docs y la retención de docs/audits (un baseline, informes auxiliares solo posteriores a él y todos con Estado: Histórico).',
  },
  'tests/fuzz/fuzzing.test.ts': {
    type: 'Fuzz',
    targetDomain: 'Fuzz Testing / Seguridad de Payloads',
    targetArtifacts: ['apps/backend/src/routes/pokemons.ts', 'apps/backend/src/validation/schemas.ts'],
    description:
      'Ejecuta fuzzing adversarial con mutaciones caóticas de JSON, delimitadores y límites de buffer en endpoints REST.',
  },
  'tests/contracts/governance/markdown_gate.test.ts': {
    type: 'Contract / Governance',
    targetDomain: 'Markdown Quality Gate',
    targetArtifacts: ['scripts/lint-markdown.ts', '.markdownlint.json'],
    description:
      'Verifica el comportamiento del motor de linting de Markdown, reporte de errores MDxxx y mecanismos de auto-fix.',
  },
  'tests/security/app/pentest.test.ts': {
    type: 'Security / Pentest',
    targetDomain: 'Pruebas de Penetración de API',
    targetArtifacts: ['apps/backend/server.ts', 'apps/backend/src/services/auth.ts', 'apps/backend/src/routes/'],
    description:
      'Reproduce escenarios de ataque: falsificación y replay de sesiones, fail-closed ante caída de Redis, rate limiting, prototype pollution, mass assignment, XSS, SSRF y DoS por entrada.',
  },
  'tests/contracts/governance/pr_template_governance.test.ts': {
    type: 'Contract / Governance',
    targetDomain: 'Gobernanza de Pull Request Template',
    targetArtifacts: ['.github/pull_request_template.md', 'scripts/validate-pr-body.ts'],
    description:
      'Valida conformidad estricta del cuerpo de PR contra el template físico oficial, impidiendo estructuras arbitrarias o mojibake.',
  },
  'tests/contracts/governance/ruleset_contract.test.ts': {
    type: 'Contract / Governance',
    targetDomain: 'Gobernanza de GitHub Rulesets',
    targetArtifacts: ['.github/rulesets/main-protection.json'],
    description:
      'Valida la estructura declarativa y restricciones de protección de rama del ruleset main-protection.json contra el esquema de GitHub.',
  },
  'tests/contracts/governance/ruleset_parity.test.ts': {
    type: 'Contract / Governance',
    targetDomain: 'Paridad Declarativa de Rulesets',
    targetArtifacts: ['.github/rulesets/main-protection.json', 'scripts/check-ruleset-parity.ts'],
    description:
      'Verifica la paridad e identifica drift entre el ruleset declarativo local y las reglas activas en la API remota de GitHub.',
  },
  'tests/security/app/security.test.ts': {
    type: 'Security / Application',
    targetDomain: 'Validación de Entrada de la API',
    targetArtifacts: ['apps/backend/src/validation/pokemon.ts'],
    description:
      'Verifica que validatePokemonPayload y validateImageUrl rechacen XSS, pseudo-protocolos, IPs privadas (anti-SSRF), campos desconocidos y valores fuera de rango.',
  },
  'tests/integration/routes_pokemons.test.ts': {
    type: 'Integration',
    targetDomain: 'API / CRUD de Pokémon',
    targetArtifacts: ['apps/backend/src/routes/pokemons.ts', 'apps/backend/src/middleware/auth.ts'],
    description:
      'Valida sobre la app Express real la lectura paginada con filtros y ETag, la autenticación de las mutaciones (clave y sesión con CSRF) y el alta, edición y baja de Pokémon.',
  },
  'tests/integration/db/postgres_migrations.test.ts': {
    type: 'Integration',
    targetDomain: 'Persistencia / Migraciones Drizzle',
    targetArtifacts: ['apps/backend/src/db/migrate.ts', 'apps/backend/src/db/migrations/'],
    description:
      'Aplica las migraciones sobre un PostgreSQL real: base vacía, idempotencia, esquema heredado sin journal registrado como línea base, rechazo del esquema incompleto y verificación con getSchemaStatus.',
  },
  'tests/integration/db/pokemon_repository_postgres.test.ts': {
    type: 'Integration',
    targetDomain: 'Persistencia / Repositorio de Pokémon',
    targetArtifacts: ['apps/backend/src/services/pokemon.repository.ts', 'apps/backend/src/services/postgres.ts'],
    description:
      'Ejecuta contra un PostgreSQL real la siembra, el listado paginado con filtros, el upsert, el borrado, la secuencia de IDs, jsonb_set de megaevoluciones y clasificación, y el fail-closed sin conexión.',
  },
  'tests/integration/db/redis_cache.test.ts': {
    type: 'Integration',
    targetDomain: 'Caché / Coordinación con Redis',
    targetArtifacts: ['apps/backend/src/services/cache.ts'],
    description:
      'Ejecuta contra un Redis real la revocación de jti con TTL, el limitador distribuido atómico, la invalidación de caché por versión y la degradación sin conexión.',
  },
  'tests/integration/db/repository_cache.test.ts': {
    type: 'Integration',
    targetDomain: 'Persistencia / Caché de Lectura',
    targetArtifacts: ['apps/backend/src/services/pokemon.repository.ts', 'apps/backend/src/services/cache.ts'],
    description:
      'Comprueba con PostgreSQL y Redis reales que listados e ítems se sirven de la caché, que guardar o borrar la invalida y que, sin Redis, el repositorio sigue leyendo de PostgreSQL.',
  },
  'tests/integration/routes_auth.test.ts': {
    type: 'Integration',
    targetDomain: 'API / Sesión de Administración',
    targetArtifacts: ['apps/backend/src/routes/auth.ts', 'apps/backend/src/services/auth.ts'],
    description:
      'Valida la emisión de la cookie de sesión HttpOnly, su lectura por cookie, Bearer y cabecera, el logout con revocación del token y el límite de intentos por IP.',
  },
  'tests/integration/routes_ai.test.ts': {
    type: 'Integration',
    targetDomain: 'API / Endpoints de IA',
    targetArtifacts: ['apps/backend/src/routes/ai.ts', 'apps/backend/src/services/ai.ts'],
    description:
      'Valida la autenticación por clave, la validación del prompt, las respuestas de fallback de diagrama, maqueta e imagen, el escape del prompt en la plantilla local de maqueta (AUD-SEC-AI-001) y el límite de 10 peticiones por minuto.',
  },
  'tests/integration/routes_health.test.ts': {
    type: 'Integration',
    targetDomain: 'API / Sondas de Salud',
    targetArtifacts: ['apps/backend/src/routes/health.ts', 'apps/backend/src/utils/lifecycle.ts'],
    description: 'Valida /healthz, /readyz sin PostgreSQL conectado y /readyz durante el apagado grácil.',
  },
  'tests/integration/storage.test.ts': {
    type: 'Integration',
    targetDomain: 'Capa de Persistencia',
    targetArtifacts: ['apps/backend/src/services/db.ts'],
    description:
      'Valida salud del almacenamiento, paginación, lectura, escritura y generación de IDs continuos de Pokémon.',
  },
  'tests/unit/drizzle_contract.test.ts': {
    type: 'Contract / Persistence',
    targetDomain: 'Contrato Estático de Drizzle',
    targetArtifacts: ['apps/backend/src/db/', 'apps/backend/drizzle.config.ts'],
    description: 'Comprueba el esquema, las migraciones en disco y la política fail-closed de drizzle.config.ts.',
  },
  'tests/contracts/governance/version_consistency.test.ts': {
    type: 'Contract / Release',
    targetDomain: 'Consistencia de Versiones SemVer',
    targetArtifacts: [
      'package.json',
      'apps/backend/package.json',
      'apps/frontend/package.json',
      'infra/helm/pokedex/Chart.yaml',
    ],
    description:
      'Asegura paridad estricta de versiones SemVer en todo el monorepo (root, workspaces de apps y chart Helm).',
  },
  'tests/integration/version_endpoint.test.ts': {
    type: 'Integration',
    targetDomain: 'Endpoint /version',
    targetArtifacts: ['apps/backend/server.ts'],
    description:
      'Valida que /version exponga metadata segura, la versión semántica de la SSOT y degrade a unknown sin versión ficticia.',
  },
  'tests/integration/http_middleware.test.ts': {
    type: 'Integration',
    targetDomain: 'Middleware HTTP de Express',
    targetArtifacts: ['apps/backend/server.ts'],
    description:
      'Valida las cabeceras CSP, Permissions-Policy, nosniff y Referrer-Policy y la propagación de X-Request-Id.',
  },
  'tests/unit/worktree_governance.test.ts': {
    type: 'Unit',
    targetDomain: 'Gobernanza de Git Worktrees',
    targetArtifacts: [
      'scripts/worktree/resolver.ts',
      'scripts/worktree/naming.ts',
      'scripts/worktree/manager.ts',
      'scripts/worktree/creator.ts',
      'scripts/worktree/doctor.ts',
      'scripts/worktree/cli.ts',
      '.agents/rules/worktree-governance.md',
    ],
    description:
      'Verifica la resolución canónica de raíz, sanitización y nomenclatura, alineación con conventional-pre-commit, validación de referencias Git, bloqueo de path traversal/symlinks y flujo base de creación y listado de worktrees.',
  },
  'tests/unit/worktree_governance_audit.test.ts': {
    type: 'Unit',
    targetDomain: 'Auditoría de Superficie de Git Worktrees',
    targetArtifacts: [
      'scripts/worktree/doctor.ts',
      'scripts/worktree/resolver.ts',
      'scripts/worktree/agy-hook.mjs',
      '.agents/rules/worktree-governance.md',
    ],
    description:
      'Verifica el escaneo de llamadas no gobernadas (checkUngovernedWorktreeCalls), verificación post-creación (TOCTOU/symlink), cobertura y symlinks externos en auditAutomationSurface y reglas de agy-hook.mjs.',
  },
  'tests/unit/worktree_governance_rollback.test.ts': {
    type: 'Unit',
    targetDomain: 'Rollback y Limpieza de Git Worktrees',
    targetArtifacts: ['scripts/worktree/creator.ts', 'scripts/worktree/manager.ts'],
    description:
      'Verifica safeRollbackWorktree (symlinks, fallos de git worktree remove, lstat y carreras TOCTOU), enlazado de node_modules en Windows y cleanupNonCanonicalWorktrees.',
  },
  'tests/unit/hcl_parser.test.ts': {
    type: 'Unit',
    targetDomain: 'Lector de HCL para Pruebas de IaC',
    targetArtifacts: ['tests/helpers/hcl.ts'],
    description:
      'Verifica que el lector de HCL ignora comentarios sin tocar las cadenas, conserva atributos tras bloques anidados y respeta interpolaciones, listas multilínea y etiquetas.',
  },
  'tests/unit/startup_env_check.test.ts': {
    type: 'Unit',
    targetDomain: 'Verificación de Entorno al Arrancar',
    targetArtifacts: ['apps/backend/src/config/startup-env-check.ts'],
    description:
      'Verifica variables requeridas en producción, la alternativa POSTGRES_* y que SKIP_ENV_CHECK solo omite fuera de producción.',
  },
  'tests/unit/startup_fail_closed_contract.test.ts': {
    type: 'Contract / Persistence',
    targetDomain: 'Arranque Fail-Closed',
    targetArtifacts: ['apps/backend/server.ts'],
    description:
      'Comprueba el cableado del arranque: server.ts encadena un catch sobre initStorage() que termina el proceso con process.exit(1) (APPS-002).',
  },
  'tests/ci/db_integration_services.test.ts': {
    type: 'Contract / CI',
    targetDomain: 'Servicios de las Pruebas de Base de Datos en CI',
    targetArtifacts: ['.github/workflows/ci.yaml', 'docker-compose.yaml'],
    description:
      'Verifica que los jobs que ejecutan la suite definan POKEDEX_TEST_*, levanten PostgreSQL y Redis con healthcheck y usen las imágenes por digest del compose, para que las suites de base de datos no se omitan en silencio.',
  },
  'tests/ci/coverage_gate.test.ts': {
    type: 'Contract / CI',
    targetDomain: 'Gate de Cobertura de Rutas HTTP en CI',
    targetArtifacts: ['.github/workflows/ci.yaml', 'package.json', 'scripts/check-coverage-threshold.ts'],
    description:
      'Verifica que el job sonarcloud ejecute npm run coverage:gate después de generar el LCOV y antes del análisis de Sonar, y que el script npm apunte al verificador.',
  },
  'tests/ci/workflow_run_parity.test.ts': {
    type: 'Contract / CI',
    targetDomain: 'Paridad Estructural de Workflows de CI',
    targetArtifacts: ['.github/workflows/*.yaml'],
    description:
      'Verifica la consistencia estructural de steps, versiones de acciones, timeouts y flags de Node en todos los workflows de CI.',
  },
  'tests/e2e/backoffice.spec.ts': {
    type: 'E2E',
    targetDomain: 'E2E Backoffice Administrativo',
    targetArtifacts: ['apps/frontend/src/backoffice.ts', 'apps/frontend/backoffice.html'],
    description:
      'Flujos completos de administración en navegador: login con token, CRUD de Pokémon, paginación y modal de confirmación.',
  },
  'tests/e2e/pokedex.spec.ts': {
    type: 'E2E / a11y',
    targetDomain: 'E2E Aplicación Pública y Accesibilidad WCAG',
    targetArtifacts: ['apps/frontend/src/pokedex.ts', 'apps/frontend/index.html'],
    description:
      'Flujos de usuario en navegador: carga de catálogo, filtro con debounce, conmutador de tema oscuro y auditoría Axe-core WCAG 2.1 AA.',
  },
  'tests/frontend/backoffice_controller.test.ts': {
    type: 'Component / Unit',
    targetDomain: 'Controlador DOM de Backoffice',
    targetArtifacts: ['apps/frontend/src/backoffice.ts'],
    description:
      'Valida eventos de DOM, renderizado de tablas, modales interactivos y toasts en el backoffice usando entorno JSDOM.',
  },
  'tests/frontend/backoffice_env.ts': {
    type: 'Helper / Environment',
    targetDomain: 'Entorno de Pruebas Frontend JSDOM',
    targetArtifacts: ['apps/frontend/src/backoffice.ts'],
    description:
      'Módulo de arranque de navegador simulado con JSDOM para ejecución determinista y cobertura estática V8 en pruebas frontend.',
  },
  'tests/frontend/modal_components.test.ts': {
    type: 'Component / Unit',
    targetDomain: 'Componentes Modales y Accesibilidad',
    targetArtifacts: ['apps/frontend/src/components/modal-detail.ts', 'apps/frontend/src/components/modal-crud.ts'],
    description:
      'Valida el ciclo de vida de modales accesibles, trampa de foco para teclado (Tab/Shift+Tab), tecla Escape y cierre por backdrop.',
  },
  'tests/gitops/argocd_pinning.test.ts': {
    type: 'Contract / GitOps',
    targetDomain: 'GitOps / Inmutabilidad de Despliegues',
    targetArtifacts: ['scripts/update-gitops-pin.ts', '.github/workflows/release-tag.yaml', 'gitops/apps/'],
    description:
      'Valida el pin de targetRevision de ArgoCD a un tag SemVer y el pipeline de promoción sobre release-tag.yaml parseado: fases promote y tag, PR atómico desde rama bot, tag anclado al commit de promoción, concurrencia y tareas de Taskfile.',
  },
  'tests/performance/k6_stress_test.js': {
    type: 'Load / Stress',
    targetDomain: 'Rendimiento y Capacidad bajo Carga',
    targetArtifacts: ['apps/backend/server.ts', 'apps/backend/src/middleware/rate-limiter.ts'],
    description:
      'Prueba de carga k6 que valida umbrales p95/p99 de latencia, tasa de error y respeto de rate limits sin generar 429 espurios.',
  },
  'tests/contracts/adr/adr_ci_tooling_contracts.test.ts': {
    type: 'Contract / Architecture',
    targetDomain: 'Conformidad ADR / CI y Tooling',
    targetArtifacts: ['.github/workflows/', 'apps/frontend/lighthouserc.json'],
    description:
      'Comprueba SAST, retiro de seal-secret, presupuestos Lighthouse y paridad de versión de Helm entre workflows.',
  },
  'tests/contracts/adr/adr_registry_contract.test.ts': {
    type: 'Contract / Architecture',
    targetDomain: 'Conformidad ADR / Registro',
    targetArtifacts: ['docs/decisions/'],
    description:
      'Comprueba una única vez que existen los ADRs activos 001-020 (salvo los retirados), que cada ADR declara el estado Aceptado y que está indexado en docs/decisions/README.md.',
  },
  'tests/contracts/adr/adr_observability_contracts.test.ts': {
    type: 'Contract / Architecture',
    targetDomain: 'Conformidad ADR / Observabilidad',
    targetArtifacts: ['infra/monitoring/', 'docs/decisions/'],
    description: 'Comprueba métricas y alertas, ServiceMonitor (ADR-007) y OpenTelemetry (ADR-018).',
  },
  'tests/contracts/adr/adr_application_contracts.test.ts': {
    type: 'Contract / Architecture',
    targetDomain: 'Conformidad ADR / Aplicación',
    targetArtifacts: ['apps/backend/src/', 'docs/decisions/'],
    description: 'Comprueba IA con Gemini (ADR-009), autenticación y sesiones (ADR-010) y persistencia (ADR-011).',
  },
  'tests/contracts/adr/adr_governance_contracts.test.ts': {
    type: 'Contract / Architecture',
    targetDomain: 'Conformidad ADR / Gobernanza',
    targetArtifacts: ['docs/decisions/', 'docs/operations/'],
    description:
      'Comprueba documentación, supply chain (ADR-008), SOPs, monorepo (ADR-019), despliegue (ADR-020) y resiliencia (ADR-027).',
  },
  'tests/contracts/adr/migration_hygiene_contracts.test.ts': {
    type: 'Contract / Architecture',
    targetDomain: 'Higiene de Migraciones y Concurrencia SQL',
    targetArtifacts: ['scripts/check-migration-hygiene.ts', 'apps/backend/src/db/migrations/'],
    description:
      'Valida que el linter de migraciones exija índices concurrentes (CREATE INDEX CONCURRENTLY IF NOT EXISTS, DROP INDEX ... IF EXISTS), prohíba LOCK TABLE e ignore el baseline 0000.',
  },
  'tests/security/ansible_baseline_security.test.ts': {
    type: 'Security / Ansible',
    targetDomain: 'Hardening de Host, Redes y Ansible Baseline',
    targetArtifacts: ['infra/ansible/'],
    description:
      'Verifica sobre YAML parseado el baseline de Ansible: tareas y roles sin ignore_errors, UFW con deny por defecto y orígenes restringidos, red del clúster contenida en la de gestión, política SSH accept-new, ansible_user por host alineado con los LXC, inventario sin hosts fantasma ni IPs repetidas y colecciones fijadas a versión exacta.',
  },
  'tests/contracts/governance/docs_portal_integrity.test.ts': {
    type: 'Contract / Docs',
    targetDomain: 'Integridad del Portal de Documentación',
    targetArtifacts: ['docs/'],
    description: 'Valida vínculos internos, anclas, sintaxis y consistencia de navegación en el portal documental.',
  },
  'tests/security/dr_backup_security.test.ts': {
    type: 'Security / Backup',
    targetDomain: 'Seguridad y Cifrado de Backups',
    targetArtifacts: [
      'infra/helm/pokedex/templates/backup-cronjob.yaml',
      'infra/helm/pokedex/templates/backup-restore-verify-cronjob.yaml',
      'infra/helm/pokedex/templates/backup-gdrive-cronjob.yaml',
      'scripts/dr_verify_restore.sh',
      'scripts/dev-backup-gdrive.ts',
    ],
    description:
      'Verifica sobre el chart renderizado (default, prod y pre-prod) los CronJob de backup, verificación de restauración y sync a Drive: cifrado AES-256-CBC con PBKDF2, clave obligatoria, hardening del pod, PVC real, rclone fijado por digest y red Zero-Trust; y el script de verificación, el runbook DR, las alertas y los blueprints off-site.',
  },
  'tests/security/dr_e2e_drill.test.ts': {
    type: 'Security / DR',
    targetDomain: 'Simulacro de Recuperación ante Desastres (DR)',
    targetArtifacts: ['scripts/dr-drill.ts'],
    description:
      'Evalúa la ejecución completa del simulacro de desastre automatizado, restauración limpia y verificación de RTO/RPO.',
  },
  'tests/security/egress_anti_ssrf.test.ts': {
    type: 'Security / Network',
    targetDomain: 'Control de Egress y Prevención SSRF',
    targetArtifacts: ['infra/helm/pokedex/templates/cilium-network-policies.yaml', 'scripts/probe-egress-security.ts'],
    description:
      'Valida Network Policies Cilium L7 eBPF, bloqueo de rangos privados (RFC 1918, link-local, cloud metadata) y allowlist estricta.',
  },
  'tests/contracts/delivery/ghcr_release_protection.test.ts': {
    type: 'Contract / OCI',
    targetDomain: 'Rollback y Protección de Releases en GHCR',
    targetArtifacts: ['scripts/ghcr-retention.ts', '.github/workflows/ghcr-retention.yaml'],
    description:
      'Verifica que la retención de GHCR proteja las imágenes fijadas por los últimos releases (N, N-1, N-2) leyendo los values de cada tag, y que rechace la purga real si no puede garantizarlo.',
  },
  'tests/contracts/delivery/ghcr_retention.test.ts': {
    type: 'Contract / OCI',
    targetDomain: 'Retención y Ciclo de Vida en GHCR',
    targetArtifacts: ['scripts/ghcr-retention.ts', '.github/workflows/ghcr-retention.yaml'],
    description:
      'Verifica la política de retención de imágenes OCI en GHCR, preservación de releases semver y limpieza de imágenes huérfanas.',
  },
  'tests/contracts/delivery/tag_retention.test.ts': {
    type: 'Contract / Delivery',
    targetDomain: 'Retención y Ciclo de Vida de Tags en GitHub',
    targetArtifacts: ['scripts/tag-retention.ts', '.github/workflows/tag-retention.yaml'],
    description:
      'Verifica la política jerárquica de retención de tags SemVer 2.0 (Opción B: 2 Majors, 3 Minors, 1 Patch), salvaguarda de GitOps/Helm y purga segura.',
  },
  'tests/contracts/delivery/tag_retention_remote.test.ts': {
    type: 'Contract / Delivery',
    targetDomain: 'Operaciones Remotas de Retención de Tags en GitHub',
    targetArtifacts: ['scripts/tag-retention.ts', '.github/workflows/tag-retention.yaml'],
    description:
      'Valida contratos core de fetchRemoteTagRef y deleteRemoteTag: desreferenciación de tags anotados vs ligeros, precondiciones SHA estrictas y rechazo de hashes inválidos.',
  },
  'tests/contracts/delivery/tag_retention_remote_mutations.test.ts': {
    type: 'Contract / Delivery',
    targetDomain: 'Mutaciones Concurrentes y Dry-Run en Retención de Tags',
    targetArtifacts: ['scripts/tag-retention.ts', '.github/workflows/tag-retention.yaml'],
    description:
      'Valida que applyTagRetention en modo dryRun=true nunca ejecute DELETE y que dryRun=false aborte ante ausencias o mutaciones concurrentes de commitSha/refSha.',
  },
  'tests/contracts/delivery/tag_retention_remote_enrich.test.ts': {
    type: 'Contract / Delivery',
    targetDomain: 'Enriquecimiento y Paginación de Referencias Remotas de Tags',
    targetArtifacts: ['scripts/tag-retention.ts', '.github/workflows/tag-retention.yaml'],
    description:
      'Valida enrichTagsWithRemoteRefs: paginación múltiple, modo strict FAIL-CLOSED, inconsistencia bidireccional y rechazo de referencias malformadas.',
  },
  'tests/contracts/delivery/tag_retention_remote_revalidation.test.ts': {
    type: 'Contract / Delivery',
    targetDomain: 'Revalidación Global, HTTP y Validación en Retención de Tags',
    targetArtifacts: ['scripts/tag-retention.ts', '.github/workflows/tag-retention.yaml'],
    description:
      'Valida manejo de errores HTTP (401/403/404/500), límites y fronteras de paginación, revalidateGlobalRemoteInventory y parseStrictPositiveInt.',
  },
  'tests/contracts/delivery/github_security_linear_sync.test.ts': {
    type: 'Contract / SecOps',
    targetDomain: 'Sincronización de Seguridad GitHub-Linear',
    targetArtifacts: ['scripts/github-security-linear-sync.ts', '.github/workflows/github-security-linear-sync.yaml'],
    description:
      'Valida sincronización bidireccional idempotente de vulnerabilidades y alertas de seguridad hacia issues de Linear.',
  },
  'tests/contracts/delivery/gitops_image_parity.test.ts': {
    type: 'Contract / GitOps',
    targetDomain: 'Paridad de Imágenes en GitOps',
    targetArtifacts: ['scripts/verify-image-digest-parity.ts', 'gitops/'],
    description:
      'Comprueba el script de verificación de paridad de imagen asegurando inmutabilidad entre entornos dev, preprod y prod.',
  },
  'tests/contracts/observability/grafana_cloud_collection.test.ts': {
    type: 'Contract / Observability',
    targetDomain: 'Recolección de Métricas del Clúster hacia Grafana Cloud',
    targetArtifacts: ['infra/monitoring/grafana-cloud-values.yaml', 'scripts/deploy-grafana-cloud.mjs'],
    description:
      'Renderiza k8s-monitoring con la versión y flags del script y verifica scrapes de clúster, allowlists de las alertas y el endpoint OTLP de la API; los recursos renderizados (Alloy, ExternalSecret), los values y las reglas de alerta se leen parseados.',
  },
  'tests/contracts/observability/grafana_portability.test.ts': {
    type: 'Contract / Observability',
    targetDomain: 'Portabilidad de Dashboards Grafana',
    targetArtifacts: ['infra/monitoring/dashboards/'],
    description:
      'Valida esquemas JSON declarativos de dashboards Grafana, portabilidad de datasources y ausencia de UIDs fijos.',
  },
  'tests/security/iac_baseline_security.test.ts': {
    type: 'Security / DevDX',
    targetDomain: 'Gobernanza de Scripts, Tooling y Dev DX',
    targetArtifacts: ['Taskfile.yaml', '.tool-versions', 'infra/k8s/kind-cluster.yaml'],
    description:
      'Gobernanza Dev DX: sobre las tareas de Task, Kind y el workflow parseados valida alias retirados, tareas canónicas, versiones fijadas y pip con ansible-core exacto; los documentos de ADR-020 y los README se comprueban como texto.',
  },
  'tests/contracts/governance/tests_layout.test.ts': {
    type: 'Contract / Governance',
    targetDomain: 'Ubicación de los Tests (raíz de tests/)',
    targetArtifacts: ['tests/', '.agents/skills/repo-testing/SKILL.md'],
    description:
      'Exige que la raíz de tests/ no contenga archivos de test sueltos salvo excepciones justificadas por escrito (AUD-TST-DIR-001).',
  },
  'tests/contracts/governance/ignore_hygiene.test.ts': {
    type: 'Contract / Hygiene',
    targetDomain: 'Higiene de Archivos de Exclusión (.gitignore)',
    targetArtifacts: ['scripts/check-ignore-hygiene.ts', '.gitignore', '.dockerignore'],
    description:
      'Valida el linter de higiene de archivos .ignore, previniendo exclusión indebida, duplicados o fuga de secretos.',
  },
  'tests/security/k8s_workload_hardening.test.ts': {
    type: 'Security / Kubernetes',
    targetDomain: 'Hardening de Workloads Kubernetes',
    targetArtifacts: ['infra/k8s/', 'infra/helm/pokedex/', '.github/workflows/infra.yaml'],
    description:
      'Verifica sobre el chart renderizado con Helm y sobre YAML parseado el hardening de los workloads (readOnlyRootFilesystem con emptyDir, token de ServiceAccount, ephemeral-storage, topología, sin :latest), las políticas Kyverno y los gates de CI; y los ADR-014, 015 y 017.',
  },
  'tests/security/pgbouncer_contract.test.ts': {
    type: 'Security / Kubernetes',
    targetDomain: 'Contrato del Despliegue de PgBouncer',
    targetArtifacts: [
      'infra/helm/pokedex/templates/pgbouncer-deployment.yaml',
      'infra/helm/pokedex/templates/network-policies.yaml',
      'infra/helm/pokedex/templates/cilium-network-policies.yaml',
      'infra/helm/pokedex/values.prod.yaml',
    ],
    description:
      'Verifica sobre el perfil prod renderizado que PgBouncer usa solo las variables de la imagen oficial, autentica a los clientes con scram-sha-256 con el userlist en memoria, puede escribir su configuración con el sistema de archivos de solo lectura, lleva la etiqueta de componente y que Service, ConfigMap y políticas de red usan su puerto de escucha.',
  },
  'tests/security/network_policies_security.test.ts': {
    type: 'Security / Network',
    targetDomain: 'Aislamiento de Red Zero-Trust',
    targetArtifacts: [
      'infra/helm/pokedex/templates/network-policies.yaml',
      'infra/helm/pokedex/templates/cilium-network-policies.yaml',
    ],
    description:
      'Verifica sobre el chart renderizado (default, prod y pre-prod) el default-deny, el egress aislado de PostgreSQL y Redis, la allowlist FQDN de Cilium L7 y el egress anti-SSRF; sobre YAML parseado, el aislamiento del blueprint prod y los Ingress sin host; y los contratos ADR-013 y ADR-016.',
  },
  'tests/security/opentofu_baseline_security.test.ts': {
    type: 'Security / OpenTofu',
    targetDomain: 'Hardening de OpenTofu, Cloud Design y Estado IaC',
    targetArtifacts: ['infra/opentofu/'],
    description:
      'Verifica sobre HCL parseado los checksums de las imágenes descargadas, los defaults de las variables, la ausencia de variables muertas o sin declarar en los tres entornos, y los escaneos de IaC; y la estructura multi-cloud y los contratos de ADR-012.',
  },
  'tests/security/operation_dr_benchmarks.test.ts': {
    type: 'Security / DR Benchmarks',
    targetDomain: 'Benchmarks de Recuperación ante Desastres',
    targetArtifacts: [
      'infra/k8s/kind-cluster.yaml',
      '.github/workflows/infra.yaml',
      '.github/workflows/security-dast-zap.yaml',
      '.github/workflows/performance-k6.yaml',
      '.github/workflows/dr-simulation.yaml',
      'scripts/dr_verify_restore.sh',
      'tests/performance/k6_stress_test.js',
    ],
    description:
      'Verifica sobre el clúster Kind y los workflows parseados la integración con Kind, el escaneo ZAP, los umbrales de k6 por métrica y el simulacro semanal de DR; el script de restauración y los documentos de DR se comprueban como texto.',
  },
  'tests/contracts/delivery/promote_auto_approve_contracts.test.ts': {
    type: 'Contract / CI-CD',
    targetDomain: 'Promoción Automatizada Segura',
    targetArtifacts: ['.github/workflows/release-tag.yaml', '.github/workflows/renovate-linear-sync.yaml'],
    description:
      'Verifica la erradicación de pull_request_target (AUD-WF-PRT-001), la auto-aprobación consolidada en release-tag.yaml y la sincronización segura de PRs de dependencias.',
  },
  'tests/security/supply_chain_workflow_hygiene.test.ts': {
    type: 'Security / Supply Chain',
    targetDomain: 'Higiene de Workflows',
    targetArtifacts: ['.github/workflows/', '.gitattributes'],
    description:
      'Comprueba runtimes de Node vigentes, quoting de cabeceras, fin de línea LF y extensión .yaml en workflows.',
  },
  'tests/security/supply_chain_images_signing.test.ts': {
    type: 'Security / Supply Chain',
    targetDomain: 'Imágenes, SBOM y Firma',
    targetArtifacts: ['apps/backend/Dockerfile', '.github/workflows/ci.yaml', 'gitops/'],
    description:
      'Verifica sobre los pasos parseados de ci.yaml y los recursos de Kyverno y values: etiquetas OCI y build-args, SBOM CycloneDX, firma, atestación y verificación de Cosign por digest, SLSA provenance, políticas de firma (Audit y Enforce) y digest pinning con paridad entre entornos.',
  },
  'tests/security/supply_chain_tooling_pinning.test.ts': {
    type: 'Security / Supply Chain',
    targetDomain: 'Fijación de Tooling',
    targetArtifacts: ['.pre-commit-config.yaml', '.github/workflows/'],
    description:
      'Comprueba sobre los pasos parseados de release-tag.yaml que Gitsign se verifica (firma, digests, orden y guardas del modo refresco) antes de instalarse, que los hooks de pre-commit se fijan por SHA y que las exclusiones de Terraform y Semgrep están justificadas.',
  },
  'tests/security/supply_chain_trivy_scan.test.ts': {
    type: 'Security / Supply Chain',
    targetDomain: 'Cobertura del Scan de Trivy',
    targetArtifacts: ['.github/workflows/security-trivy.yaml', 'infra/helm/pokedex/values.yaml'],
    description: 'Comprueba que el scan de Trivy cubre las imágenes del Chart y que están fijadas por digest.',
  },
  'tests/security/vault_redeploy_contract.test.ts': {
    type: 'Security / Secrets',
    targetDomain: 'Gestión y Rotación de Secretos (Vault)',
    targetArtifacts: [
      'scripts/k8s-rollout-restart.ts',
      'infra/k8s/eso/cluster-secret-store.yaml',
      'infra/ansible/playbooks/setup_vault.yaml',
      'infra/ansible/playbooks/setup_bastion.yaml',
    ],
    description:
      'Verifica sobre los YAML y las tareas de Ansible parseados que el store de ESO, los values de pre-prod, la política y el rol de Vault, la custodia de las credenciales de init y la auditoría del Bastion mantienen su contrato, y la documentación de DR y break-glass como texto.',
  },
  'tests/contracts/governance/yaml_extension_governance.test.ts': {
    type: 'Contract / Governance',
    targetDomain: 'Gobernanza de Extensiones YAML',
    targetArtifacts: ['scripts/check-yaml-extension.ts'],
    description:
      'Verifica cumplimiento estricto del uso exclusivo de la extensión .yaml (prohibiendo .yml) en todo el repositorio.',
  },
  'tests/unit/auth_service.test.ts': {
    type: 'Unit',
    targetDomain: 'Servicio de Autenticación y Sesiones',
    targetArtifacts: ['apps/backend/src/services/auth.ts'],
    description:
      'Valida ciclo de vida de tokens HMAC-SHA256, expiración con reloj simulado, verificación de firma y límites del payload, revocación y fail-closed de secretos.',
  },
  'tests/unit/check_coverage_threshold.test.ts': {
    type: 'Unit',
    targetDomain: 'Gate de Cobertura por Directorio',
    targetArtifacts: ['scripts/check-coverage-threshold.ts'],
    description:
      'Verifica el análisis del LCOV (rutas de Windows, LF/LH), la cobertura agregada por prefijo, los umbrales exactos de los gates vigentes (rutas y servicios del backend) y que un prefijo sin archivos falle.',
  },
  'tests/unit/session_cookie.test.ts': {
    type: 'Unit',
    targetDomain: 'Cookie de Sesión de Administración',
    targetArtifacts: ['apps/backend/server.ts', 'apps/backend/src/middleware/auth.ts'],
    description:
      'Verifica la extracción del token desde la cookie y que la cookie emitida lleve HttpOnly, Secure, SameSite y Max-Age.',
  },
  'tests/unit/result.test.ts': {
    type: 'Unit',
    targetDomain: 'Tipo Result Funcional',
    targetArtifacts: ['apps/backend/src/utils/result.ts'],
    description: 'Valida ok, err, tryCatch y fromPromise: desenvoltura, valor por defecto y transformación con map.',
  },
  'tests/unit/ai_cache_key.test.ts': {
    type: 'Unit',
    targetDomain: 'Caché Semántica de IA',
    targetArtifacts: ['apps/backend/src/services/ai.ts'],
    description: 'Comprueba que getSemanticCacheKey normalice espacios y mayúsculas y distinga prompts distintos.',
  },
  'tests/unit/cache_service.test.ts': {
    type: 'Unit',
    targetDomain: 'Servicio de Caché y Fallback',
    targetArtifacts: ['apps/backend/src/services/cache.ts'],
    description:
      'Valida almacenamiento en caché Redis con fallback transparente a memoria local, TTL y resiliencia ante cortes de red.',
  },
  'tests/unit/pokemon_repository.test.ts': {
    type: 'Unit',
    targetDomain: 'Repositorio de Datos Pokémon',
    targetArtifacts: ['apps/backend/src/services/pokemon.repository.ts'],
    description:
      'Valida operaciones de consulta, filtrado por tipo, búsqueda por nombre, paginación y transformaciones de atributos.',
  },
  'tests/unit/postgres_fail_closed.test.ts': {
    type: 'Unit',
    targetDomain: 'Resiliencia de Conexión a Base de Datos',
    targetArtifacts: ['apps/backend/src/services/postgres.ts', 'apps/backend/server.ts'],
    description:
      'Verifica comportamiento fail-closed ante indisponibilidad de PostgreSQL, reintentos con backoff y aislamiento de errores.',
  },
  'tests/unit/mcp/mcp_audit_hitl.test.ts': {
    type: 'Unit',
    targetDomain: 'Gobernanza MCP / Auditoría y HITL',
    targetArtifacts: ['scripts/mcp/audit.ts', 'scripts/mcp/generate.ts'],
    description:
      'Verifica la propagación de traceparent W3C, el registro JSONL de auditoría y el rechazo de directivas de auto-aprobación en configuraciones MCP generadas.',
  },
  'tests/unit/mcp/mcp_schema_validation.test.ts': {
    type: 'Unit',
    targetDomain: 'Gobernanza MCP / Validación de Esquema',
    targetArtifacts: ['.mcp/schema.json', 'scripts/mcp/validate.ts'],
    description:
      'Valida que el catálogo MCP canónico y el esquema JSON rechacen identificadores inválidos, versiones mutables y configuraciones no conformes.',
  },
  'tests/unit/mcp/mcp_doctor.test.ts': {
    type: 'Unit',
    targetDomain: 'Gobernanza MCP / Diagnóstico y Zero-Trust',
    targetArtifacts: ['scripts/mcp/doctor.ts'],
    description:
      'Verifica evaluación segregada de configuración, dependencias locales, plugins de Trivy y preservación estricta de Zero-Trust.',
  },
  'tests/contracts/mcp/mcp_doctor_contract.test.ts': {
    type: 'Contract / Platform',
    targetDomain: 'Gobernanza MCP / Contrato de Diagnóstico',
    targetArtifacts: ['scripts/mcp/doctor.ts'],
    description:
      'Garantiza el esquema estructural del reporte de diagnóstico, determinismo de overallValid y aislamiento de servidores deshabilitados.',
  },
  'tests/contracts/mcp/mcp_registry_contract.test.ts': {
    type: 'Contract / Platform',
    targetDomain: 'Gobernanza MCP / Contratos de Registro y Adaptadores',
    targetArtifacts: [
      '.mcp/registry.yaml',
      '.mcp/policies.yaml',
      'scripts/mcp/generate.ts',
      'scripts/mcp/test-config.ts',
    ],
    description:
      'Comprueba integridad referencial entre servidores y perfiles, unicidad de IDs e idempotencia total en la generación de configuraciones.',
  },
  'tests/contracts/mcp/mcp_clients_contract.test.ts': {
    type: 'Contract / Platform',
    targetDomain: 'Gobernanza MCP / Clientes y Exclusión Git',
    targetArtifacts: ['.mcp/clients.yaml', '.gitignore'],
    description:
      'Verifica que todas las rutas de configuración de clientes soportados estén estrictamente ignoradas por .gitignore y documenten limitaciones.',
  },
  'tests/contracts/mcp/mcp_adapters_contract.test.ts': {
    type: 'Contract / Platform',
    targetDomain: 'Gobernanza MCP / Adaptadores por Cliente',
    targetArtifacts: [
      'scripts/mcp/adapters/antigravity.ts',
      'scripts/mcp/adapters/claude.ts',
      'scripts/mcp/adapters/cursor.ts',
      'scripts/mcp/adapters/vscode.ts',
      'scripts/mcp/adapters/generic.ts',
    ],
    description:
      'Verifica contratos específicos de adaptadores MCP: serverUrl en Antigravity, .mcp.json con type sse en Claude Code y despacho de adaptadores.',
  },
  'tests/security/mcp/mcp_security_governance.test.ts': {
    type: 'Security / Compliance',
    targetDomain: 'Gobernanza MCP / Seguridad y Zero-Trust',
    targetArtifacts: ['.mcp/policies.yaml', '.mcp/registry.yaml', 'scripts/mcp/doctor.ts'],
    description:
      'Verifica que infrastructure-write esté deshabilitado por defecto, ausencia de secretos en disco, uso de digests inmutables y delimitación de filesystem.',
  },
};

// Definición canónica de suites del repositorio
export const SUITES_DEFINITION: Record<
  string,
  {
    name: string;
    path: string;
    runner: string;
    command: string;
    description: string;
  }
> = {
  unit: {
    name: 'Pruebas Unitarias de Aplicación',
    path: 'tests/unit',
    runner: 'node:test (tsx)',
    command: 'npm run test:unit',
    description:
      'Pruebas de alta velocidad y aislamiento sobre servicios de dominio, autenticación, caché y repositorios.',
  },
  integration: {
    name: 'Pruebas de Integración de API y Servicios',
    path: 'tests/integration',
    runner: 'node:test (tsx)',
    command: 'npm run test:integration',
    description:
      'Pruebas de persistencia PostgreSQL/Drizzle, concurrencia transaccional, rate limits y endpoint de versión.',
  },
  security: {
    name: 'Seguridad, Hardening y DevSecOps',
    path: 'tests/security',
    runner: 'node:test (tsx)',
    command: 'npm run test:security',
    description:
      'Evaluación de políticas de admisión, Network Policies Cilium L7, cifrado DR, secretos Vault y contratos IaC.',
  },
  contracts: {
    name: 'Contratos de Repositorio',
    path: 'tests/contracts',
    runner: 'node:test (tsx)',
    command: 'npm run test:contracts',
    description:
      'Contratos sobre ADR, gobernanza documental, entrega de imágenes y dependencias, y observabilidad; verifican archivos del repositorio, no la seguridad de la aplicación.',
  },
  gitops: {
    name: 'Contratos de GitOps y Despliegue',
    path: 'tests/gitops',
    runner: 'node:test (tsx)',
    command: 'npm run test:gitops',
    description:
      'Inmutabilidad de imágenes por digest SHA-256 en ArgoCD y paridad estricta entre entornos dev/preprod/prod.',
  },
  frontend: {
    name: 'Componentes y Controladores Frontend',
    path: 'tests/frontend',
    runner: 'node:test + JSDOM',
    command: 'npm test',
    description: 'Pruebas sobre controladores DOM de backoffice, toasts interactivos y componentes modales accesibles.',
  },
  e2e: {
    name: 'Pruebas End-to-End y Accesibilidad',
    path: 'tests/e2e',
    runner: 'playwright',
    command: 'npm run test:e2e',
    description:
      'Simulación completa de flujos de usuario en Chromium y auditorías de accesibilidad WCAG 2.1 AA con Axe-core.',
  },
  performance: {
    name: 'Rendimiento y Carga (k6)',
    path: 'tests/performance',
    runner: 'k6',
    command: 'k6 run tests/performance/k6_stress_test.js',
    description:
      'Pruebas de estrés y límites de latencia HTTP bajo concurrencia continua respetando presupuestos de rate limit.',
  },
  ci: {
    name: 'Paridad y Gobernanza de CI/CD',
    path: 'tests/ci',
    runner: 'node:test (tsx)',
    command: 'npm test',
    description:
      'Verificación estructural de consistencia, timeouts y parámetros de ejecución en pipelines de GitHub Actions.',
  },
  fuzz: {
    name: 'API Fuzzing y Pruebas Adversariales',
    path: 'tests/fuzz',
    runner: 'node:test (tsx)',
    command: 'npm run test:fuzz',
    description:
      'Generación caótica y mutacional de payloads HTTP, validación de boundaries y resiliencia ante inputs malformados.',
  },
  governance: {
    name: 'Gobernanza y Contratos de Plataforma (Root)',
    path: 'tests/',
    runner: 'node:test (tsx)',
    command: 'npm test',
    description: 'Contratos de tipos, gobernanza documental, reglas de protección de rama, pentesting e impacto de CI.',
  },
};
