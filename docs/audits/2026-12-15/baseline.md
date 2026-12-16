# Baseline Integral del Repositorio — 2026-12-15

> **Estado:** Histórico
>
> **Nota de ciclo de vida:** Snapshot de referencia de auditoría integral (`full-audit`, 16 etapas, incluyendo `configuration-hygiene`) y cierre documental del ciclo `/repo-lifecycle`. Sustituye al baseline anterior (`2026-11-24`) tras su poda documental conforme a la política de retención (`max_active_snapshots: 1`). El estado operativo vigente se obtiene siempre desde el último commit de `main` y los gates ejecutados sobre ese árbol.

## 1. Identificación y Paridad de Versión

- **Fecha de captura:** `2026-12-15`
- **Rama base auditada:** `main` (remediación ejecutada en rama `fix/lifecycle-audit-2026-12-15`)
- **Commit:** `625e00a0baee84ea8a78019436476063888f0d75`
- **Release GitHub más reciente:** `v1.120.6` (`2026-12-15T18:15:31Z`)
- **Workspace de auditoría y remediación:** `C:\Users\Rodrigo\Documents\Git\.worktrees\pokedex\fix--lifecycle-audit-2026-12-15`
- **Modo de ejecución:** `full-audit` (16 etapas, incluyendo `configuration-hygiene`) + ciclo completo de remediación (Fases 0 a 6)

| Componente | Valor auditado | Fuente |
| :--- | :--- | :--- |
| `package.json` | `1.120.6` | Versión de aplicación y monorepo |
| `infra/helm/pokedex/Chart.yaml` (`version` / `appVersion`) | `1.120.6` | Empaquetado Helm |
| GitOps `targetRevision` (manifiestos de `gitops/apps/`) | `v1.120.6` | Promoción ArgoCD (`app-cloud.yaml`, `app-proxmox-preprod.yaml`; `root-application.yaml` en `main`) |

## 2. Resumen Ejecutivo y Capacidades Verificadas

Auditoría integral de 16 etapas ejecutada sobre `main` (`625e00a0baee84ea8a78019436476063888f0d75`, tag `v1.120.6`) seguida de remediación priorizada en la rama `fix/lifecycle-audit-2026-12-15`.

- **Hallazgos `P0`:** `0` detectados.
- **Hallazgos `P1`:** `7` detectados y **7/7 remediados en la rama** (`IN_PROGRESS` pendiente de integración en `main`) con tests previos de regresión y commits atómicos: `AUD-INF-COMPOSE-001`, `AUD-ARCH-ROUTE-002`, `AUD-INF-PDB-001`, `AUD-INF-CILIUM-003`, `AUD-INF-ESO-001`, `AUD-ARCH-DB-002` y `AUD-CI-COSIGN-001`.
- **Hallazgos `P2`:** `16` registrados (`7` remediados en esta rama: `AUD-INF-METRICS-002`, `AUD-INF-NETPOL-001`, `AUD-INF-VALUES-002`, `AUD-CI-IMPACT-003`, `AUD-CI-PIPE-002`, `AUD-CFG-DOCKERIGN-003`, `AUD-DOC-SKL-001`; `9` en estado `OPEN` para planificación posterior).
- **Hallazgos `P3`:** `11` registrados en estado `OPEN` (endurecimiento progresivo e higiene menor).
- **Postura base verificada:** `0` vulnerabilidades en `npm audit --json`, `0` alertas abiertas en GitHub (Dependabot, Code Scanning y Secret Scanning), `100%` de GitHub Actions externas pinneadas por SHA de 40 caracteres, `0` archivos `.yml` heredados y CI remoto en `625e00a0` completado en `success` (run `49612608235`).

### Inventario del Repositorio (al corte de remediación)

- **Archivos versionados (`git ls-files`):** `754` (`749` en `main` `625e00a0` + `5` nuevos tests de contrato/unidad en la rama)
- **Superficie de pruebas (`test:surface:check`):** `204` archivos totales en `tests/` (`183` suites activas, `1` script k6, `20` fixtures/entorno, `1336` casos, `36.979` líneas, `1539.3 KB`)
- **Scripts operativos (`scripts/`):** `77` archivos
- **Workflows CI/CD (`.github/workflows/`):** `19` archivos
- **Skills registrados (`.agents/skills/`):** `23` directorios (`23/23` sincronizados en `AGENTS.md` y `.agents/README.md`)
- **Marcadores `TODO` / `FIXME` / `HACK` / `XXX` en `apps/`, `packages/`, `scripts/`:** `0`
- **Estado GitHub activo al corte:** único issue abierto `#586` (Renovate Dependency Dashboard); `0` PRs abiertos.

### Estado de Puertas y Suites (en el corte base `625e00a0`)

| Puerta / Suite | Resultado | Detalle observado |
| :--- | :---: | :--- |
| `npm.cmd run lint` | `PASS` | `biome check .` (`358` archivos), `tsc --noEmit` en root, `@pokedex/backend` y `@pokedex/frontend` |
| `npm.cmd run lint:ignore:strict` | `PASS` | `5` archivos `.ignore` evaluados en modo estricto |
| `npm.cmd run lint:yaml:strict` | `PASS` | `0` extensiones `.yml` detectadas |
| `npm.cmd run lint:docs:refs` | `PASS` | `0` referencias `.yml` obsoletas (`7` excepciones declaradas tras enlazar SSOT en `.agents/skills/repo-maintenance/SKILL.md`) |
| `npm.cmd run docs:validate` | `PASS` | Contratos e inventario documental consistentes |
| `npm.cmd run lint:md` | `PASS` | `155` archivos validados (`0` errores `MDxxx`) |
| `npm.cmd run test:surface:check` | `PASS` | `204` archivos / `183` suites activas / `1336` casos registrados |
| `npm.cmd run nginx:conf:check` | `PASS` | `apps/frontend/nginx.conf` sincronizado con `nginx.conf.template` |
| `npm.cmd run build:css:check` | `PASS` | CSS compilado sincronizado |
| `npm.cmd run db:lint-migrations` | `PASS` | `1` migración verificada |
| `npm.cmd run aas:governance` | `PASS` | AAS Core `18.6.0`, `8` referencias sin materialización |
| `npm.cmd run mcp:validate` / `mcp:scan` / `mcp:generate:check` | `PASS` | `9` servidores (`8` habilitados), `8` perfiles, `5` clientes sincronizados, `0` hallazgos |
| `npm.cmd run secrets:audit-rotation` | `PASS` | `12/12` controles de rotación dual en cumplimiento estricto |
| `npm.cmd run gitops:verify-parity:strict` / `gitops:pin:check` | `PASS` | Paridad 1:1 en `v1.120.6` y digests SHA-256 con renderizado Helm real (`alpine/helm:3.22.2` vía Docker) |
| `npm.cmd run lint:ruleset` | `PASS` | Paridad total con ruleset live `main-protection.json` |
| `npm.cmd run worktree:doctor` | `PASS` | `370` archivos inspeccionados, `0` worktrees fuera de regla tras migración a base canónica |
| `npm.cmd audit --json` | `PASS` | `0` vulnerabilidades (`info=0`, `low=0`, `moderate=0`, `high=0`, `critical=0`) |
| `npm.cmd run test:unit` / `test:frontend` / `mcp:test` / `test:fuzz` / `evals` | `PASS` | `test:unit` (`272/272`), `test:frontend` (`380/380`), `mcp:test` (`48/48`), `test:fuzz` (`7/7`), `evals` (`10/10`) |
| `npm.cmd run validate` (suite completa) | `PASS` | `lint`, `lint:ignore`, `lint:yaml`, `build:css:check`, `test:surface:check`, `build`, `npm test` (`1365 pass`, `0 fail`, `2 skipped`) y `test:fuzz` (`7/7`); CI remoto `49612608235` en `625e00a0` |

## 3. Catálogo Consolidado de Hallazgos

Vocabulario aplicado por dominio según `_shared/state-model.md` §3: **Estado de hallazgo** (`OPEN`, `IN_PROGRESS`) junto con prioridad (`P1`–`P3`), confianza y esfuerzo. Los hallazgos exclusivos de archivos de exclusión declaran además su estado de **Higiene de archivos ignorados**.

### 3.1 Hallazgos Remediados en PR `#1119` (`RESOLVED`)

| ID | Prio | Ámbito | Ubicación verificada | Resumen y Verificación | Estado |
| :--- | :---: | :--- | :--- | :--- | :--- |
| `AUD-INF-COMPOSE-001` | `P1` | Infra / Compose | `docker-compose.yaml:82-86` | `services.migrate` omitía `DB_SSL: "${DB_SSL:-false}"` forzando TLS contra PostgreSQL local y bloqueando el arranque; verificado con `tests/unit/compose_postgres_tls.test.ts` | `RESOLVED (#1119)` |
| `AUD-ARCH-ROUTE-002` | `P1` | Infra / Nginx | `docker-compose.yaml:13-17` | `services.web` heredaba `BACKOFFICE_ALLOWED_IP_1` del `Dockerfile` devolviendo `403` desde `frontend-net`; autorizado `172.28.0.0/16` y cubierto en `tests/unit/compose_backoffice_allowlist.test.ts` | `RESOLVED (#1119)` |
| `AUD-INF-PDB-001` | `P1` | Infra / Helm | `infra/helm/pokedex/templates/api-deployment.yaml:55-60`, `gitops/environments/proxmox-preprod/values.yaml:158-160` | `api-deployment.yaml` omitía `pokedex.selectorLabels` en `spec.template.metadata.labels` (PDB seleccionaba `0` pods) y `proxmox-preprod` mantenía PDB activo con `replicaCount: 1`; cubierto en `tests/contracts/governance/pdb_selector_contract.test.ts` | `RESOLVED (#1119)` |
| `AUD-INF-CILIUM-003` | `P1` | Seguridad / Cilium | `infra/helm/pokedex/templates/cilium-network-policies.yaml:47-50`, `backup-gdrive-cronjob.yaml:140-143` | Reglas DNS `k8s-app: kube-dns` en `CiliumNetworkPolicy` omitían `"k8s:io.kubernetes.pod.namespace": "kube-system"`, rompiendo resolución `toFQDNs`; cubierto en `tests/security/cilium_dns_namespace_contract.test.ts` | `RESOLVED (#1119)` |
| `AUD-INF-ESO-001` | `P1` | GitOps / ESO | `gitops/environments/cloud/values.yaml:125-130` | Blueprint `cloud` activaba `backup.gdrive` y `serviceMonitor` sin habilitar `externalSecrets.gdriveToken` ni `metricsToken`; cubierto en `tests/contracts/governance/eso_feature_parity.test.ts` | `RESOLVED (#1119)` |
| `AUD-ARCH-DB-002` | `P1` | Backend / DB | `apps/backend/src/services/postgres.ts:21-23`, `infra/helm/pokedex/templates/network-policies.yaml:178-184` | `getDirectDatabaseUrl()` priorizaba `DATABASE_URL` (PgBouncer) sobre `POSTGRES_*` directos afectando a `seed-job`; alineado con `resolveMigrationDatabaseUrl()` y cubierto en `tests/unit/postgres_direct_url.test.ts` | `RESOLVED (#1119)` |
| `AUD-CI-COSIGN-001` | `P1` | CI / Supply Chain | `.github/workflows/ci.yaml:734,738,748` | `cosign verify` / `verify-attestation` usaban `--certificate-identity-regexp` sin anclaje; fijado `--certificate-identity` exacto a `ci.yaml@refs/heads/main` y cubierto en `tests/contracts/governance/ci_workflow_governance.test.ts` | `RESOLVED (#1119)` |
| `AUD-INF-METRICS-002` | `P2` | Infra / Observabilidad | `infra/helm/pokedex/templates/api-deployment.yaml:3-9`, `servicemonitor.yaml:13-17` | `ServiceMonitor` seleccionaba ambos Services (`pokemon-api-svc` y `api`); añadida etiqueta discriminante `monitoring.pokedex.io/scrape: "true"` y cubierto en `tests/contracts/adr/adr_observability_contracts.test.ts` | `RESOLVED (#1119)` |
| `AUD-INF-NETPOL-001` | `P2` | Infra / NetworkPolicies | `infra/helm/pokedex/templates/network-policies.yaml`, `cilium-network-policies.yaml` | Retiradas las políticas huérfanas con selector inexistente `backup-gdrive` (duplicado de `backup-offsite` en `backup-gdrive-cronjob.yaml`); cubierto en `adr_observability_contracts.test.ts` | `RESOLVED (#1119)` |
| `AUD-INF-VALUES-002` | `P2` | Infra / Redis & Dev | `infra/helm/pokedex/templates/redis-deployment.yaml:24-27`, `docker-compose.dev.yaml:53` | Añadida estrategia `Recreate` en `redis` (PVC RWO) y corregido usuario por defecto `${POSTGRES_USER:-pokedex_app}` en `alloy`; cubierto en `adr_observability_contracts.test.ts` | `RESOLVED (#1119)` |
| `AUD-CI-IMPACT-003` | `P2` | CI / Impacto | `.github/ci-impact.yaml` | Desagregados `taskfiles/*.yaml` por dominio real evitando disparar Kind/Helm/Tofu/Ansible ante cambios de dev/tests, retirados `4` patrones obsoletos (`Dockerfile` raíz, `infra/docker/**`, `dr_verify_restore.sh` raíz) y añadido `linting: true` en `unknown.triggers` | `RESOLVED (#1119)` |
| `AUD-CI-PIPE-002` | `P2` | CI / Workflows | `.github/workflows/ci.yaml:629-647`, `governance-ruleset-parity.yaml:29-34`, `release-tag.yaml:430`, `change-impact.yaml:267-270` | Restringidos pasos Node/Helm de `publish` a `matrix.component == 'api'`, fijado `actions/setup-node` en `governance-ruleset-parity.yaml`, añadido `--ignore-scripts` a `npm version` y retirado `GH_TOKEN` sin uso en `quality-gate` | `RESOLVED (#1119)` |
| `AUD-CFG-DOCKERIGN-003` | `P2` | Config / Higiene | `.dockerignore`, `.markdownlintignore` | Corregidos `**/playwright.config.ts`, `**/lighthouserc.json` y `**/*.md`, retirado `.pytest_cache/`, excluidos dotfiles/configs de tooling no consumidos por Dockerfiles y añadido `**/.tofu/**` en `.markdownlintignore` (`KEEP_IMPROVE` / `REMOVE`) | `RESOLVED (#1119)` |
| `AUD-DOC-SKL-001` | `P2` | Gobernanza / Skills | `.agents/skills/repo-lifecycle/references/configuration-hygiene.md`, `repo-maintenance/SKILL.md:35`, `_shared/methodology.md:74` | Reparado callout partido hacia `_shared/state-model.md`, enlazado SSOT (`release-tag.yaml` / `supply_chain_tooling_pinning.test.ts`) sin literal `.yml` y actualizado stack a `Valkey 8 / Redis distribuido` | `RESOLVED (#1119)` |

### 3.2 Seguimiento Posterior (`RESOLVED` en `#1121`/`#1122`/`#1124` y cierre `AUD-CI-ANSIBLE-001`)

| ID | Prio | Ámbito | Ubicación verificada | Resumen | Estado |
| :--- | :---: | :--- | :--- | :--- | :--- |
| `AUD-SEC-OBS-002` | `P2` | Seguridad / Backend | `apps/backend/src/middleware/metrics-auth.ts:21-30`, `startup-env-check.ts:58-61`, `docker-compose.yaml:51` | `/metrics` responde fail-closed (`503`) sin `METRICS_BEARER_TOKEN` y el arranque lo exige en `NODE_ENV=production` | `RESOLVED (#1121)` |
| `AUD-SEC-REDIS-001` | `P2` | Seguridad / Backend | `apps/backend/src/config/startup-env-check.ts:52-56` | `REDIS_URL` (o `REDIS_HOST`) marcada `requiredInProduction: true`; cubierto en `startup_env_check.test.ts` | `RESOLVED (#1121)` |
| `AUD-SEC-AI-002` | `P2` | Seguridad / Backend | `apps/backend/src/middleware/auth.ts:253`, `routes/ai.ts`, `tests/integration/routes_ai.test.ts` | Eliminado fallback a `GEMINI_API_KEY` en `verifyAIKey` y añadida validación Zod (incluyendo `aspect_ratio`) | `RESOLVED (#1121)` |
| `AUD-SEC-IP-001` | `P2` | Seguridad / Backend | `apps/backend/src/middleware/auth.ts:338-351`, `tests/unit/admin_ip_allowlist.test.ts` | `adminIpRestricted` aplica fail-closed en `NODE_ENV=production` sin `ADMIN_ALLOWED_IPS` | `RESOLVED (#1121)` |
| `AUD-CI-PUBGATE-001` | `P2` | CI / Supply Chain | `.github/workflows/ci.yaml:503-556`, `tests/contracts/governance/ci_workflow_governance.test.ts` | `publish-gate` exige `Config Linters` y `Security Code Scanning` antes de publicar artefactos | `RESOLVED (#1121)` |
| `AUD-CI-ANSIBLE-001` | `P2` | CI / Supply Chain | `.github/workflows/infra.yaml:212-226`, `infra/ansible/requirements-ci.txt`, `collections.sha256` | `validate-ansible` exige `pip install --require-hashes -r infra/ansible/requirements-ci.txt` y verifica SHA-256 (`collections.sha256`) antes de instalar colecciones `--offline --no-deps`; cubierto en `ansible_baseline_security.test.ts` e `iac_baseline_security.test.ts` | `IN_PROGRESS` |
| `AUD-CI-GHCR-001` | `P2` | CI / Retención | `.github/workflows/ghcr-retention.yaml:92-99`, `ci_workflow_governance.test.ts` | Alineado comentario de retención `untagged` con `scripts/ghcr-retention.ts` y contrato CI | `RESOLVED (#1121)` |
| `AUD-INF-ANSIBLE-001` | `P2` | Infra / Ansible | `infra/ansible/playbooks/setup_k3s.yaml:19-22`, `.tool-versions:6` | Alineado `k3s_version: "v1.36.4+k3s1"` con LXC 800, `kubectl 1.36.4` y retirado `--disable local-storage` | `RESOLVED (#1122)` |
| `AUD-INF-BACKUP-001` | `P2` | Infra / DR | `infra/helm/pokedex/templates/backup-cronjob.yaml:229-244`, `dr_backup_security.test.ts` | Egreso `backup.offsite` restringido con `ipBlock` anti-SSRF (`169.254.169.254/32`, RFC 1918, loopback) y sin puerto `80` | `RESOLVED (#1122)` |
| `AUD-INF-RELOADER-001` | `P2` | Infra / Helm | `infra/helm/pokedex/values.dev.yaml`, `api-deployment.yaml`, `web-deployment.yaml` | Anotación `reloader.stakater.com/*` condicionada a `reloader.enabled` y retirada clave muerta `hpa.enabled` | `RESOLVED (#1122)` |
| `AUD-ARCH-ADR-002` | `P2` | Arquitectura / ADRs | `docs/decisions/ADR-003-gitops-with-argocd.md`, `ADR-016`, `api-hpa.yaml`, `web-hpa.yaml`, `values.yaml` | Enmendado ADR-016 a `SAMEORIGIN`, añadido `behavior` en HPAs (ADR-014) y actualizadas *Sync Waves* en ADR-003 | `RESOLVED (#1122)` |
| `AUD-ARCH-ROUTE-003` | `P2` | Arquitectura / Cloud | `gitops/environments/cloud/values.yaml`, `nginx.conf.template`, `values.yaml`, `configmap.yaml` | Parametrizado `NGINX_REAL_IP_TRUSTED_CIDR` para `set_real_ip_from` y documentado `web.env` en blueprint `cloud` | `RESOLVED (#1122)` |
| `AUD-CFG-GITLEAKS-002` | `P2` | Config / Secret Scanning | `.gitleaks.toml:15-52`, `tests/security/supply_chain_tooling_pinning.test.ts` | Retirada exclusión global de `infra/opentofu/.*/(variables\|outputs)\.tf` y `9` regexes obsoletos tras verificar `0` fugas en `1130` commits | `RESOLVED (#1124)` |
| `AUD-SEC-APP-06..10` | `P3` | Seguridad / Backend & Docker | `apps/backend/src/routes/auth.ts`, `middleware/auth.ts`, `ai-security.ts`, `schemas.ts`, `apps/frontend/Dockerfile` | Añadido `sessionReadRateLimiter`, esquema `https:` obligatorio en CSRF `isSameHost` prod, bloqueo `<style>` en `sanitizeAIHtml`, rechazo de claves extra en `evoluciones` y `chmod a+rX,go-w` en HTML Nginx | `RESOLVED (#1124)` |
| `AUD-CI-ZIZMOR-001` | `P3` | CI / Config | `.github/workflows/ci.yaml:272` | Retirados flags `--exclude` duplicados en `semgrep scan` delegando en `.semgrepignore` | `RESOLVED (#1124)` |
| `AUD-HYG-RESIDUAL-001` | `P3` | Config / Higiene | `.gitignore`, `.semgrepignore`, `infra/helm/pokedex/.helmignore` | Poda de patrones redundantes (`yarn-*`, `pnpm-*`, `lerna-*`, `.coverage*`, `dist-ssr/`, `postgres_data/`/`redis_data/`/`minio_data/`, `dist/`, `/tmp/`, `.project`) | `RESOLVED (#1124)` |
| `AUD-INF-RESIDUAL-001` | `P3` | Infra / Limpieza | `infra/helm/pokedex/values.yaml:17,76`, `infra/k8s/eso/external-secret-pokedex.yaml` | Delegado `image.tag: ""` a `.Chart.AppVersion` y alineado `external-secret-pokedex.yaml` a `vault-backend-preprod` / `pokedex/preprod` | `RESOLVED (#1124)` |

## 4. Trazabilidad End-to-End de Rutas y Entornos (`route-trace`)

Se trazó el flujo HTTP completo (`Cliente` → `Ingress` → `Nginx` → `Backend` → `PostgreSQL` / `Valkey` / `Egreso`) en los 3 entornos declarados:

| Entorno | Fuente de configuración | Trazabilidad efectiva | Estado |
| :--- | :--- | :--- | :--- |
| Desarrollo local (`docker-compose.yaml` + `docker-compose.dev.yaml`) | `apps/frontend/nginx.conf.template`, `apps/backend/server.ts`, `docker-compose.yaml` | `/`, `/pokemons`, `/api/v1/*` y `/metrics` resuelven correctamente; `migrate` (`DB_SSL=false`) y `/backoffice` (`172.28.0.0/16`) corregidos en esta rama (`AUD-INF-COMPOSE-001`, `AUD-ARCH-ROUTE-002`) | Corregido en rama |
| Proxmox Pre-prod (`proxmox-preprod/values.yaml`) | Traefik (`websecure` + TLS ESO), `pokemon-web-svc`, `pokemon-api-svc`, Flannel L4 anti-SSRF | `/`, `/backoffice` (allowlist `10.10.13.120/32`, `10.10.13.0/24`), `/pokemons`, `/api/v1/*` y `/metrics` (`METRICS_BEARER_TOKEN`) en conformidad; `PDB` ajustado en rama (`AUD-INF-PDB-001`); `server-snippet` de `/healthz` no aplica bajo Traefik | Verificado (`RUNTIME` = `UNKNOWN`) |
| Blueprint Prod Cloud (`values.prod.yaml` + `cloud/values.yaml`) | `ingress-nginx` + `cert-manager`, Cilium L7 FQDN, PgBouncer, ESO | Inactivo (`app-cloud.yaml` excluido del App-of-Apps, ADR-030). Corregidos en rama DNS `kube-system` en Cilium (`AUD-INF-CILIUM-003`), `gdriveToken`/`metricsToken` en ESO (`AUD-INF-ESO-001`), `getDirectDatabaseUrl()` (`AUD-ARCH-DB-002`), `ServiceMonitor` único (`AUD-INF-METRICS-002`) y `Recreate` en Redis; pendientes placeholders de backoffice y `set_real_ip_from` (`AUD-ARCH-ROUTE-003`) | Blueprint corregido parcialmente (`RUNTIME` = `NOT_APPLICABLE`) |

## 5. Configuration Hygiene

Auditoría integral de exclusiones, políticas estáticas y contextos de compilación conforme a `.agents/skills/repo-lifecycle/references/configuration-hygiene.md` usando la taxonomía oficial de 5 estados (`KEEP`, `KEEP_IMPROVE`, `REMOVE`, `REVIEW`, `SECURITY_REVIEW`).

### 1. `.ignore inventory`

Se descubrieron dinámicamente **10 archivos** de exclusión y políticas estáticas (no existen `.gitleaksignore`, `.trivyignore`, `.prettierignore`, `.npmignore` ni `apps/*/.dockerignore`):

- `.gitignore` (`93` reglas activas, `154` líneas) — Git y Biome
- `.dockerignore` (`87` reglas activas tras remediación, `132` líneas) — Docker BuildKit (`apps/backend/Dockerfile`, `apps/frontend/Dockerfile`)
- `.markdownlintignore` (`13` reglas activas tras remediación, `13` líneas) — `markdownlint-cli`
- `.semgrepignore` (`12` reglas activas, `38` líneas) — Semgrep SAST (`ci.yaml`)
- `infra/helm/pokedex/.helmignore` (`25` reglas activas, `42` líneas) — `helm package`
- `.gitleaks.toml` (`9` paths, `2` commits, `12` regexes) — Gitleaks (`security-gitleaks.yaml`, `.pre-commit-config.yaml`)
- `.github/zizmor.yaml` (`2` reglas, `7` archivos) — Zizmor (`config-linters.yaml`)
- `.pre-commit-config.yaml` (`11` hooks pinneados por SHA / locales) — `pre-commit`
- `.checkov.yaml` (`2` `skip-path`) — Checkov (`infra.yaml`)
- `.git-blame-ignore-revs` (`1` SHA) — Git blame

### 2. Obsolete rules

- `.dockerignore`: `playwright.config.ts`, `lighthouserc.json` (rutas en raíz inexistentes; reales en `apps/frontend/`) y `.pytest_cache/` (sin Python en el repo) — **remediados en rama (`AUD-CFG-DOCKERIGN-003`)**.
- `.gitignore`: reglas residuales `yarn-*`, `pnpm-*`, `lerna-*`, `dist-ssr/`, `.coverage`, `.coverage.*` y duplicadas absorbidas (`postgres_data/`, `redis_data/`, `minio_data/`, `infra/helm/pokedex/*.tgz`).
- `infra/helm/pokedex/.helmignore:18`: regla `.project` (Eclipse IDE) sin uso.

### 3. Missing rules

- `.dockerignore`: faltaban exclusiones de dotfiles de gobernanza/tooling en raíz, `apps/backend/drizzle.config.ts`, `apps/frontend/nginx.conf` y `**/*.md` — **añadidos en rama (`AUD-CFG-DOCKERIGN-003`)**.
- `.markdownlintignore`: faltaba `**/.tofu/**` para entornos locales tras `tofu init` — **añadido en rama (`AUD-CFG-DOCKERIGN-003`)**, y se recomienda evaluar `.agents/aas/cache/` y `.agents/aas/runtime/` en `REVIEW`.

### 4. Overbroad rules

- `.gitleaks.toml`: la exclusión global de `infra/opentofu/.*/(variables|outputs)\.tf` sobre `14` archivos IaC fue **retirada en `AUD-CFG-GITLEAKS-002`** tras comprobar empíricamente `0` detecciones sobre `1130` commits (`zricethezav/gitleaks:v8.30.1`), manteniendo únicamente `.tfvars.example`.

### 5. Security-sensitive exclusions

- `.gitleaks.toml`: tras validar empíricamente con `gitleaks detect` sobre los `1130` commits del historial Git (`0` fugas encontradas), se retiraron `9` regexes redundantes y se conservaron los `3` placeholders vigentes/históricos necesarios (`pokedex-super-admin-entropy-key-change-me`, `pokedex-internal-hmac-session-secret-entropy` y `minioadmin_secure_password`, `CLEAN-001` / `AUD-CFG-GITLEAKS-002`).
- `.github/zizmor.yaml`: `dangerous-triggers` justificados en `promote-auto-approve.yaml`, `renovate-linear-sync.yaml` y `workflow_run` de retención/sync; `artipacked` en `release-tag.yaml` se conserva documentado para el job de release.
- `.semgrepignore:36` (`infra/`): justificada (`SEC-002`, `0` archivos de código de aplicación en `infra/`).

### 6. Cross-configuration consistency

- **Dockerfiles:** `!apps/backend/src/db/migrations/*.sql` preservada en `.dockerignore` (`apps/backend/package.json` copia `src/db/migrations` a `dist/migrations`); ninguno de los patrones añadidos colisiona con instrucciones `COPY` de `apps/backend/Dockerfile` ni `apps/frontend/Dockerfile`.
- **Pre-commit y CI:** `conventional-pre-commit` alineado con `commitlint.config.js`; `biome-check` alineado con `biome.json`; todos los hooks externos fijados por SHA-1 de 40 caracteres.
- **Gate automático (`scripts/check-ignore-hygiene.ts`):** evalúa `5` archivos `.ignore` en modo estricto (`PASS`), aunque no inspecciona rutas inexistentes ni `.gitleaks.toml` / `.github/zizmor.yaml` (`AUD-HYG-RESIDUAL-001`).

### 7. Recommended changes

| Archivo / Regla | Estado | Evidencia | Acción |
| :--- | :---: | :--- | :--- |
| `.dockerignore` (`**/playwright.config.ts`, `**/lighthouserc.json`, dotfiles, `**/*.md`, sin `.pytest_cache/`) | `KEEP_IMPROVE` | `AUD-CFG-DOCKERIGN-003` — `apps/frontend/Dockerfile:13,49` y `apps/backend/Dockerfile` verificados | **Aplicado en rama** (preservando `!apps/backend/src/db/migrations/*.sql`) |
| `.markdownlintignore` (`**/.tofu/**`, deduplicación `.terraform/`) | `KEEP_IMPROVE` | `AUD-CFG-DOCKERIGN-003` — alineación con `.gitignore:52` | **Aplicado en rama** |
| `.gitleaks.toml` (`variables\|outputs.tf` y `9` regexes obsoletos) | `KEEP_IMPROVE` | `AUD-CFG-GITLEAKS-002` — verificado `0` fugas en `1130` commits (`gitleaks:v8.30.1`) | **Acotado en rama** (conservando `.tfvars.example` y `CLEAN-001`) |
| `.github/zizmor.yaml` (`artipacked` en `release-tag.yaml`) | `KEEP` | `.github/zizmor.yaml:23` | Mantener excepción documentada para `release-tag.yaml` (`CI-004`) |
| `.gitignore` (`yarn-*`, `pnpm-*`, `lerna-*`, `.coverage*`, `postgres_data/`, `redis_data/`, `minio_data/`, `dist-ssr/`), `.helmignore` (`.project`), `.semgrepignore` (`dist/`, `/tmp/`) | `REMOVE` | `AUD-HYG-RESIDUAL-001` — stack 100% Node/npm, sin consumidor | **Retirado en rama** (`lint:ignore:strict` PASS) |
| `.markdownlintignore` (`.semgrepignore`, `LICENSE`, `.agents/aas/cache/`) | `REVIEW` | `AUD-HYG-RESIDUAL-001` | Validar si algún invocador pasa archivos no-`.md` a `markdownlint` |
| `.checkov.yaml`, `.pre-commit-config.yaml`, `.git-blame-ignore-revs`, `.semgrepignore` | `KEEP` | `SEC-001`, `SEC-002`, `infra.yaml:249` | Mantener sin cambios (actualizar solo cifra del comentario en `.semgrepignore:21` cuando toque) |

## 6. Checklist de Verificación y Criterios de Aceptación

- [x] `max_active_snapshots: 1` cumplido tras poda de `docs/audits/2026-11-24/baseline.md`
- [x] Paridad `1.120.6` verificada en `package.json`, `Chart.yaml` y manifiestos `gitops/apps/`
- [x] Enlace en `docs/README.md` actualizado a `./audits/2026-12-15/baseline.md`
- [x] `7/7` hallazgos `P1` y `7` hallazgos `P2` remediados con tests previos de regresión en `fix/lifecycle-audit-2026-12-15`
- [x] Reporte con taxonomías declaradas (`_shared/state-model.md` §3), trazabilidad de entornos y `Configuration Hygiene` completa (7 subsecciones)
- [x] `npm.cmd run validate` (`1365/1367`, `0 fail`, `2 skipped`) y `gitops:verify-parity:strict` ejecutados con render Helm vía Docker (`alpine/helm:3.22.2`); gates exclusivos de CI (`test:e2e`, `perf:lighthouse`, SAST/SCA/IaC/Config Linters) declarados `CI_REQUIRED` (verificados en CI run `49612608235` sobre `625e00a0`)
- [x] Contrato `audit-freshness.ts`, `lint:md`, `docs:validate`, `lint:docs:refs` y `test:surface:check` validados sobre la versión final
