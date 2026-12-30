/**
 * Metadata del catálogo de superficie de testing: CI, GitOps, contratos de plataforma, e2e y helpers.
 */

import type { FileMetadata } from './metadata.js';

export const PLATFORM_FILE_METADATA: Record<string, FileMetadata> = {
  'tests/contracts/governance/ci_workflow_governance.test.ts': {
    type: 'Contract / CI',
    targetDomain: 'Gobernanza de Workflows / Permisos y Secretos',
    targetArtifacts: ['.github/workflows/ci.yaml', '.github/workflows/change-impact.yaml', '.github/ci-impact.yaml'],
    description:
      'Verifica sobre los workflows parseados permisos mínimos explícitos (sin write-all), secretos permitidos, reusables sin pull_request, controles always, SHA pineados, Zizmor, pull_request_target y CI-003..CI-008 (incluido docs-gate).',
  },
  'tests/contracts/governance/ci_topology_governance.test.ts': {
    type: 'Contract / CI',
    targetDomain: 'Topología de CI / Orquestación y Quality Gate',
    targetArtifacts: [
      '.github/workflows/change-impact.yaml',
      '.github/workflows/ci.yaml',
      '.github/rulesets/main-protection.json',
    ],
    description:
      'Verifica delegación a change-impact.yaml, reusables sin concurrency, serialización por PR, evals, Config Linters (CI-002), ruleset required checks, Quality Gate fail-closed y propiedad única de Trivy, SonarQube y Gitleaks.',
  },
  'tests/contracts/governance/ci_pipeline_integrity.test.ts': {
    type: 'Contract / CI',
    targetDomain: 'Integridad de Pipelines / Publicación y Supply Chain',
    targetArtifacts: [
      '.github/workflows/ci.yaml',
      '.github/workflows/infra.yaml',
      '.github/workflows/release-tag.yaml',
    ],
    description:
      'Verifica SARIF de Checkov, ausencia de tuberías cerradas con grep -q (AUD-CI-PIPE-001/002), dependencias de publish y publish-gate (PUBDAG/PUBGATE), identidad OIDC de Cosign, retention-days en upload-artifact y consistencia de ghcr-retention.',
  },
  'tests/contracts/governance/eso_feature_parity.test.ts': {
    type: 'Contract / GitOps',
    targetDomain: 'GitOps / Paridad ExternalSecrets y Capacidades',
    targetArtifacts: [
      'infra/helm/pokedex/values.yaml',
      'infra/helm/pokedex/values.prod.yaml',
      'gitops/environments/cloud/values.yaml',
      'gitops/environments/proxmox-preprod/values.yaml',
    ],
    description:
      'Verifica que todo entorno con ExternalSecrets habilitado sincronice gdriveToken y metricsToken cuando backup.gdrive o ServiceMonitor están activos.',
  },
  'tests/contracts/governance/pdb_selector_contract.test.ts': {
    type: 'Contract / Helm',
    targetDomain: 'Helm / PodDisruptionBudget y Etiquetas',
    targetArtifacts: [
      'infra/helm/pokedex/templates/pdb.yaml',
      'infra/helm/pokedex/templates/api-deployment.yaml',
      'infra/helm/pokedex/templates/web-deployment.yaml',
      'gitops/environments/proxmox-preprod/values.yaml',
    ],
    description:
      'Verifica que los pods de api y web emitan pokedex.selectorLabels para coincidir con pdb.yaml y que proxmox-preprod desactive PDB con 1 réplica.',
  },
  'tests/security/cilium_dns_namespace_contract.test.ts': {
    type: 'Security / Network',
    targetDomain: 'Cilium L7 / Namespace DNS en kube-system',
    targetArtifacts: [
      'infra/helm/pokedex/templates/cilium-network-policies.yaml',
      'infra/helm/pokedex/templates/backup-gdrive-cronjob.yaml',
    ],
    description:
      'Verifica que toda regla DNS con k8s-app: kube-dns en CiliumNetworkPolicy fije k8s:io.kubernetes.pod.namespace=kube-system.',
  },
  'tests/contracts/governance/node_strip_types_entrypoints.test.ts': {
    type: 'Contract / CI',
    targetDomain: 'Scripts ejecutados con node nativo (strip-types)',
    targetArtifacts: [
      'package.json',
      '.github/workflows/ci.yaml',
      'scripts/verify-image-digest-parity.ts',
      'scripts/lib/helm.ts',
    ],
    description:
      'Verifica que los scripts que CI y package.json ejecutan directamente con node (strip-types nativo) importen sus dependencias con extensión .ts, sin el flag obsoleto --experimental-strip-types, y que los módulos compartidos se carguen con Node sin tsx.',
  },
  'tests/ci/lighthouse.test.ts': {
    type: 'Contract / CI',
    targetDomain: 'Lighthouse / Pila de Medición',
    targetArtifacts: [
      'scripts/lighthouse-stack.ts',
      'scripts/lighthouse-summary.ts',
      'apps/frontend/lighthouserc.json',
    ],
    description:
      'Verifica la API simulada de Lighthouse (paginación como el backend, X-Total-Count, imágenes locales) y la carga de extremo a extremo del catálogo.',
  },
  'tests/e2e/fixtures.ts': {
    type: 'Helper',
    targetDomain: 'Playwright / IP por Proyecto',
    targetArtifacts: ['apps/backend/src/middleware/rate-limiter.ts'],
    description:
      'Fixture de Playwright que identifica a cada proyecto con una IP de documentación distinta (X-Forwarded-For) para no agotar el límite de 300 peticiones por minuto del backend.',
  },
  'tests/gitops/cronjob_security_contract.test.ts': {
    type: 'Contract / GitOps',
    targetDomain: 'GitOps / Hardening de CronJobs (AUD-INF-CRONSEC-001)',
    targetArtifacts: [
      'infra/helm/pokedex/templates/backup-cronjob.yaml',
      'infra/helm/pokedex/templates/backup-gdrive-cronjob.yaml',
      'infra/helm/pokedex/templates/backup-restore-verify-cronjob.yaml',
    ],
    description:
      'Comprueba que los CronJobs configuren seccompProfile RuntimeDefault tanto en pod como en contenedor y utilicen el helper canónico pokedex.secretName (AUD-INF-CRONSEC-001).',
  },
  'tests/gitops/environment_http_contract.test.ts': {
    type: 'Contract / GitOps',
    targetDomain: 'GitOps / Contrato HTTP por Entorno',
    targetArtifacts: ['gitops/apps/', 'gitops/environments/', 'infra/helm/pokedex/templates/ingress.yaml'],
    description:
      'Comprueba por entorno activo que los orígenes CORS no sean de ejemplo y coincidan con el ingress, que se sirva por TLS con cookie Secure y que el certificado tenga fuente declarada.',
  },
  'tests/gitops/gitops_adr_contracts.test.ts': {
    type: 'Contract / Architecture',
    targetDomain: 'GitOps / ADR-003 y ADR-005',
    targetArtifacts: ['docs/decisions/', 'infra/helm/pokedex/values.yaml'],
    description:
      'Comprueba ADR-003 (Sync Waves, hook de siembra y startupProbe sobre el chart renderizado; health checks y App-of-Apps sobre los manifiestos parseados) y ADR-005 (Reloader y refreshInterval en los values parseados, tareas de Task); los ADR y runbooks se verifican como texto.',
  },
  'tests/gitops/gitops_architecture.test.ts': {
    type: 'Contract / GitOps',
    targetDomain: 'GitOps / Árbol y Entornos',
    targetArtifacts: ['gitops/', 'docs/architecture/'],
    description:
      'Comprueba sobre los manifiestos de ArgoCD, los values y los comandos del workflow parseados que cada entorno activo se renderice y valide en CI, que la referencia cloud inactiva quede fuera del App-of-Apps y el blueprint prod (ADR-030); el README se verifica como texto.',
  },
  'tests/gitops/image_digest_promotion.test.ts': {
    type: 'Contract / GitOps',
    targetDomain: 'GitOps / Promoción de Digests',
    targetArtifacts: ['scripts/update-image-digests.ts', '.github/workflows/release-tag.yaml'],
    description:
      'Verifica la promoción de digests: reemplaza solo el del componente, conserva CRLF, rechaza digests mutables y fija los verificados con Cosign en el PR de promoción.',
  },
  'tests/gitops/metrics_token_contract.test.ts': {
    type: 'Contract / GitOps',
    targetDomain: 'Pre-prod / Token de /metrics',
    targetArtifacts: ['gitops/environments/proxmox-preprod/values.yaml', 'infra/helm/pokedex/'],
    description:
      'Comprueba que pre-prod sincronice METRICS_BEARER_TOKEN desde Vault al Secret de la API (AUD-SEC-OBS-001).',
  },
  'tests/gitops/platform_bootstrap_contract.test.ts': {
    type: 'Contract / GitOps',
    targetDomain: 'Pre-prod / Bootstrap de Plataforma',
    targetArtifacts: [
      'gitops/apps/',
      'infra/ansible/playbooks/setup_k3s.yaml',
      'infra/ansible/playbooks/setup_vault.yaml',
    ],
    description:
      'Comprueba el bootstrap de pre-prod (ADR-030): ESO y ArgoCD con versiones fijadas, ClusterSecretStore, auth de Vault, health checks y pasaje de CronJobs de backup.',
  },
  'tests/gitops/secret_key_refs_contract.test.ts': {
    type: 'Contract / GitOps',
    targetDomain: 'GitOps / Claves de Secret Sincronizadas',
    targetArtifacts: ['infra/helm/pokedex/templates/', 'gitops/environments/'],
    description:
      'Comprueba que cada clave de Secret exigida por un workload esté sincronizada por el ExternalSecret en proxmox-preprod.',
  },
  'tests/gitops/seed_job_contract.test.ts': {
    type: 'Contract / GitOps',
    targetDomain: 'Pre-prod / Seed Job del Catálogo',
    targetArtifacts: ['infra/helm/pokedex/templates/seed-job.yaml', 'gitops/environments/proxmox-preprod/values.yaml'],
    description:
      'Comprueba que pre-prod siembre el catálogo completo con la imagen de la API, después de la sincronización, y que los demás entornos no siembren por defecto.',
  },
  'tests/gitops/migrate_job_contract.test.ts': {
    type: 'Contract / GitOps',
    targetDomain: 'Persistencia / Job de Migración de Esquema',
    targetArtifacts: [
      'infra/helm/pokedex/templates/migrate-job.yaml',
      'infra/helm/pokedex/templates/network-policies.yaml',
    ],
    description:
      'Exige en todo perfil desplegable el Job de migración como hook Sync entre PostgreSQL y la API, con la imagen de la API, conexión directa y salida restringida a DNS y PostgreSQL (ADR-011).',
  },
  'tests/helpers/argocd.ts': {
    type: 'Helper',
    targetDomain: 'ArgoCD / Exclusiones de Directorio',
    targetArtifacts: ['gitops/apps/'],
    description:
      'Helper parseDirectoryExclude: lee del YAML parseado la exclusión de directorio de una Application de ArgoCD y devuelve vacío si no es un glob de una línea.',
  },
  'tests/helpers/docs-portal.ts': {
    type: 'Helper',
    targetDomain: 'Portal de Documentación / Índice de ADRs',
    targetArtifacts: ['docs/README.md'],
    description:
      'Helper assertDocsPortalLinksAdrIndex: exige que el portal enlace el índice docs/decisions/README.md en lugar de citar rangos numéricos de ADRs.',
  },
  'tests/helpers/frontend-css.ts': {
    type: 'Helper',
    targetDomain: 'Estilos Fuente Frontend',
    targetArtifacts: ['apps/frontend/src/styles/'],
    description:
      'Helper readFrontendStyles y styleModuleFiles: lee y ordena los módulos fuente NN-*.css en apps/frontend/src/styles/ para validaciones estáticas de contrato y accesibilidad.',
  },
  'tests/helpers/http-app.ts': {
    type: 'Helper',
    targetDomain: 'Pruebas de Integración HTTP',
    targetArtifacts: ['apps/backend/server.ts'],
    description:
      'Levanta la app Express en un puerto efímero y ofrece api() con IP de cliente simulada para que cada test tenga su propio cupo en los limitadores de tasa.',
  },
  'tests/helpers/helm-render.ts': {
    type: 'Helper',
    targetDomain: 'Render del Chart de Helm',
    targetArtifacts: ['infra/helm/pokedex/'],
    description:
      'Renderiza el chart con helm template (local o en contenedor) para los perfiles default, prod y pre-prod, con caché, y expone los documentos y los workloads con su especificación de pod.',
  },
  'tests/helpers/services.ts': {
    type: 'Helper',
    targetDomain: 'Servicios Reales para Pruebas de Integración',
    targetArtifacts: ['docker-compose.yaml', '.github/workflows/ci.yaml'],
    description:
      'Activa las suites de base de datos solo si existen POKEDEX_TEST_DATABASE_URL y POKEDEX_TEST_REDIS_URL, crea y elimina una base PostgreSQL aleatoria por suite y reserva una base lógica de Redis por suite.',
  },
  'tests/helpers/ansible.ts': {
    type: 'Helper',
    targetDomain: 'Lectura de Playbooks y Roles de Ansible',
    targetArtifacts: ['infra/ansible/'],
    description:
      'Aplana las tareas de playbooks y roles (incluidos block, rescue y always), localiza una tarea por nombre y expone los argumentos de su módulo, para comprobar la configuración que Ansible ejecuta y no el texto del archivo.',
  },
  'tests/helpers/hcl.ts': {
    type: 'Helper',
    targetDomain: 'Lectura de HCL de OpenTofu',
    targetArtifacts: ['infra/opentofu/'],
    description:
      'Lee archivos .tf y .tfvars como bloques y atributos, sin comentarios y respetando llaves anidadas e interpolaciones, para comprobar la IaC sobre su estructura y no sobre el texto.',
  },
  'tests/helpers/yaml.ts': {
    type: 'Helper',
    targetDomain: 'Lectura de YAML del Repositorio',
    targetArtifacts: ['.github/workflows/'],
    description:
      'Lee y parsea YAML del repo; expone los jobs y pasos de un workflow con los scripts run: sin las líneas de shell comentadas, para comprobar estructura y no texto.',
  },
  'tests/helpers/repo.ts': {
    type: 'Helper',
    targetDomain: 'Raíz del Repositorio',
    targetArtifacts: [],
    description:
      'Exporta ROOT_DIR resuelto desde la ubicación del helper, para que las suites no dependan del directorio de trabajo.',
  },
  'tests/helpers/taskfile.ts': {
    type: 'Helper',
    targetDomain: 'Taskfile / Contenido Efectivo',
    targetArtifacts: ['Taskfile.yaml', 'taskfiles/'],
    description:
      'Helpers del Taskfile efectivo: getCompleteTaskfileContent concatena la raíz y los submódulos de taskfiles/; readTaskfiles y taskCommands devuelven las tareas parseadas y sus comandos, sin comentarios.',
  },
  'tests/helpers/ci-workflows.ts': {
    type: 'Helper',
    targetDomain: 'Lectura de Workflows y Composite Actions',
    targetArtifacts: ['.github/workflows/', '.github/actions/'],
    description:
      'Helpers compartidos para leer y recorrer workflows de GitHub Actions y composite actions parseados (triggers, jobs, pasos, scripts sin comentarios y acciones).',
  },
  'tests/helpers/tag-retention-fixtures.ts': {
    type: 'Helper',
    targetDomain: 'Fixtures SHA de Retención de Tags',
    targetArtifacts: ['scripts/tag-retention.ts'],
    description:
      'Constantes SHA-1 de 40 caracteres hexadecimales compartidas por las suites contractuales de la API remota de retención de tags.',
  },
  'tests/contracts/governance/docs_governance_gate.test.ts': {
    type: 'Contract / Governance',
    targetDomain: 'Gobernanza Documental / Gate de Enlaces',
    targetArtifacts: ['scripts/validate-docs-governance.ts', 'docs/'],
    description:
      'Comprueba que el gate de gobernanza documental detecte enlaces rotos en .agents/ y AGENTS.md y que la documentación vigente no tenga enlaces rotos ni drift.',
  },
  'tests/contracts/delivery/image_publication_contract.test.ts': {
    type: 'Contract / Supply Chain',
    targetDomain: 'Publicación de Imágenes',
    targetArtifacts: [
      '.github/workflows/ci.yaml',
      'gitops/environments/proxmox-preprod/values.yaml',
      'infra/helm/pokedex/values.prod.yaml',
    ],
    description:
      'Comprueba que CI publique todas las imágenes que GitOps despliega (api y web), con el SHA completo del commit, y el Chart una sola vez.',
  },
  'tests/contracts/delivery/renovate_config_contract.test.ts': {
    type: 'Contract / Dependencies',
    targetDomain: 'Renovate / Configuración',
    targetArtifacts: ['renovate.json', '.github/workflows/config-linters.yaml', 'infra/helm/pokedex/values.yaml'],
    description:
      'Comprueba renovate.json: major de postgres y redis bloqueados, sin claves de comentario inválidas, validado por digest en modo strict y exclusiones de imágenes del chart.',
  },
  'tests/security/vault_operator_policy.test.ts': {
    type: 'Security / Secrets',
    targetDomain: 'Vault / Política de Operador',
    targetArtifacts: ['infra/vault/policies/pokedex-preprod-operator.hcl', 'docs/runbooks/VAULT_OPERATOR_ACCESS.md'],
    description:
      'Comprueba el mínimo privilegio del operador de Vault: solo rutas de pre-prod, sin sudo ni borrado, metadatos de solo lectura y política de ESO distinta.',
  },
  'tests/contracts/governance/skills_frontmatter.test.ts': {
    type: 'Contract / Governance',
    targetDomain: 'Skills / Frontmatter',
    targetArtifacts: ['.agents/skills/'],
    description: 'Comprueba que cada SKILL.md de .agents/skills/ tenga frontmatter YAML válido con name y description.',
  },
  'tests/security/audit_infra_contracts.test.ts': {
    type: 'Security / Infrastructure',
    targetDomain: 'Kubernetes / PgBouncer, LimitRange y NetworkPolicies',
    targetArtifacts: [
      'infra/helm/pokedex/templates/pgbouncer-deployment.yaml',
      'infra/helm/pokedex/templates/pdb.yaml',
      'infra/helm/pokedex/templates/network-policies.yaml',
      'infra/k8s/jobs/egress-anti-ssrf-probe-job.yaml',
    ],
    description:
      'Valida cumplimiento de LimitRange, sync-wave, Reloader y PDB en PgBouncer, acceso de db-seeder a Redis, restricción from en allow-web-ingress y ausencia de NetworkPolicy permisiva en la sonda anti-SSRF.',
  },
};
