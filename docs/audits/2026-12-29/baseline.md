# Baseline Integral del Repositorio — 2026-12-29

> **Estado:** Histórico
>
> **Nota de ciclo de vida:** Snapshot de referencia de auditoría integral (`full-audit`, 16 etapas, incluyendo `configuration-hygiene`) y remediación del ciclo `/repo-lifecycle`. Sustituye al baseline anterior (`2026-12-15`) y absorbe `docs/audits/2026-12-29/documentation-lifecycle.md` tras la poda documental conforme a la política de retención (`max_active_snapshots: 1`). El estado operativo vigente se obtiene siempre desde el último commit de `main` y los gates ejecutados sobre ese árbol.

## 1. Identificación y Paridad de Versión

- **Fecha de captura:** `2026-12-29`
- **Rama base auditada:** `main` (remediación ejecutada en rama `fix/lifecycle-audit-2026-12-29`)
- **Commit:** `9bf1a3ca32cc7e3f9f6e3367cc0cc3d1964752a2`
- **Release GitHub más reciente:** `v1.125.1`
- **Workspace de remediación:** `C:\Users\Rodrigo\Documents\Git\.worktrees\pokedex\fix--lifecycle-audit-2026-12-29`
- **Modo de ejecución:** `full-audit` (16 etapas, incluyendo `configuration-hygiene`) + ciclo completo de remediación (Fases 0 a 6)

| Componente | Valor auditado | Fuente |
| :--- | :--- | :--- |
| `package.json` | `1.125.1` | Versión de aplicación y monorepo |
| `infra/helm/pokedex/Chart.yaml` (`version` / `appVersion`) | `1.125.1` | Empaquetado Helm |
| GitOps `targetRevision` (manifiestos de `gitops/apps/`) | `v1.125.1` | Promoción ArgoCD (`app-cloud.yaml`, `app-proxmox-preprod.yaml`; `root-application.yaml` en `main`) |

## 2. Resumen Ejecutivo y Cobertura Matemática

Auditoría exhaustiva con cobertura matemática **100% (`861 / 861` archivos versionados)** sobre `main` (`671e36b6` / `v1.125.0`, delta actualizado a `9bf1a3ca` / `v1.125.1`), seguida de remediación priorizada en 6 lotes atómicos en la rama `fix/lifecycle-audit-2026-12-29`.

- **Cobertura exacta de archivos:** `861 / 861` (`834` texto/código inspeccionados + `27` binarios verificados con magic bytes; `0` archivos omitidos).
- **Delta entre inicio (`671e36b6`) y cierre (`9bf1a3ca`):** PRs de Renovate `#1188`–`#1191` y promote atómico `#1192` (`10` archivos, `+18/-18`).
- **Hallazgos `P0`:** `0` detectados.
- **Hallazgos `P1`:** `26` detectados y remediados en esta rama (`IN_PROGRESS`, pendiente de integración en `main`) con tests de regresión y commits atómicos.
- **Hallazgos `P2`:** `29` registrados (principales remediados en Lotes 1–6; remanentes documentados como `OPEN` para planificación incremental).
- **Hallazgos `P3`:** `9` registrados (higiene menor remediada donde aplicó; remanentes `OPEN`).
- **Postura de seguridad base verificada:** `0` vulnerabilidades en `npm audit --audit-level=low`, `0` alertas abiertas en GitHub (Dependabot, CodeQL y Secret Scanning), `0` fugas en `1181` commits escaneados por Gitleaks, `100%` de acciones externas pinneadas por SHA-40, `0` archivos `.yml` heredados.

### Nota de Absorción Documental

Este baseline consolida y absorbe el reporte auxiliar `docs/audits/2026-12-29/documentation-lifecycle.md` (podado junto con el snapshot obsoleto `docs/audits/2026-12-15/`), garantizando la política de retención activa `max_active_snapshots: 1` y `auxiliary_reports: until-next-baseline`.

## 3. Remediación Aplicada por Lote (Rama `fix/lifecycle-audit-2026-12-29`)

| Lote | Commit | Hallazgos cubiertos | Resumen | Estado |
| :--- | :--- | :--- | :--- | :--- |
| **Lote 1** | `418f604b` | `AUD-APP-VAL-001`, `AUD-APP-DEAD-001`, `AUD-APP-AI-001`, `AUD-APP-SCHEMA-001`, `AUD-QUAL-SONAR-001`, `AUD-MOB-BUG-001` | Validación `PUT` no-objeto (`422` para `[]`, `400 INVALID_JSON` para sintaxis inválida en `server.ts`), eliminación de re-exports muertos, fail-closed Zod en diagramas IA y backtick en `pseudoProtoPattern`, `DatabaseUnavailableError` (503), rechazo de no-string en `caracteristicas`, whitelist cerrada en evoluciones, `packages/contracts/src` en Sonar, ciclo evolutivo y decodificación UTF-8 de errores en mobile | `IN_PROGRESS` |
| **Lote 2** | `20c073b9` | `AUD-FE-CSS-001`, `AUD-FE-A11Y-001`, `AUD-FE-A11Y-002`, `AUD-FE-BUG-001`, `AUD-FE-CMT-001` | Alineación de selectores CSS de backoffice con `backoffice.html`, contraste WCAG AA en modo claro (`.btn-sync`/`.btn-edit`/`.btn-delete`) y oscuro (`.pokedex-blue-card`), `var(--border-glass)`, `type="button"`/`aria-label`, `??` en `modal-crud.ts`, lookup normalizado de tipos, guard `matchMedia`, toggle nativo popover, comentario CSP en Nginx y nuevo test `tests/frontend/backoffice_css.test.ts` | `IN_PROGRESS` |
| **Lote 3** | `e4f84392` | `AUD-SEC-KYV-001`, `AUD-INF-DR-001`, `AUD-INF-CIL-004`, `AUD-INF-DEV-001`, `AUD-INF-ESO-002`, `AUD-INF-PROBE-001`, `AUD-INF-TOFU-001`, `AUD-INF-ANS-001`, `AUD-INF-ANS-002`, `AUD-GITOPS-CMT-001` | Kyverno CEL endurecido contra imágenes sin tag/digest (11/11 tests), DR verify fail-closed + `/backups` `readOnly`, `CiliumNetworkPolicy` para `web`, `values.dev.yaml` PDB/CORS, plantilla ESO pre-prod, sonda anti-SSRF sin `-k`/`-f`, strip CIDR en outputs Proxmox, `cloud_image_file_id` y usuario no-root en OpenTofu lab, Ansible Vault (`uri` JSON unseal + handler + idempotencia), rclone fail-closed + `--config`, firewall Pod/Service/VXLAN y scoping de roles en `prepare_hosts.yaml` | `IN_PROGRESS` |
| **Lote 4** | `78b9d856` | `AUD-OPS-ROLLOUT-001`, `AUD-CI-LINEAR-001`, `AUD-CI-PROMOTE-001`, `AUD-OPS-TASK-001`, `AUD-OPS-TASK-002`, `AUD-SCR-FAILC-001`, `AUD-SCR-MCP-001`, `AUD-SCR-PARITY-001`, `AUD-SCR-HOOK-001`, `AUD-CI-RENOVATE-001`, `AUD-SCR-CMT-001` | Nombres reales en `k8s-rollout-restart.ts`, retiro de limpieza automática de tickets en `sonar-linear-sync.yaml`, exclusión `release/promote-*` en `pr-governance`, `addLabels` en `renovate.json`, `rclone/rclone` en `security-trivy.yaml`, fixes de `taskfiles/{dev,k8s}.yaml`, `tag-retention` fail-closed sin token en modo destructivo, `.gitignore` anclado en `mcp/{scan,validate}.ts`, `web-deployment.yaml` y `--published-web-digest` en paridad, strip de code fences en `validate-docs-governance.ts` y regex ampliada en `agy-hook.mjs` | `IN_PROGRESS` |
| **Lote 5** | `e19946a7` | `AUD-SKL-CONS-001`, `AUD-SKL-TOOL-001`, `AUD-SKL-FRESH-001`, `AUD-TST-FALSEGREEN-001`, `AUD-TST-ISOL-001` | Timeout `15000ms` en `repo-tool-exec/container.ts`, exclusión de `root-application.yaml` en `audit-freshness.ts`, plantilla `documentation-validation-policy.md` y alcance de paridad en `release-consistency.md`, whitelist raíz cerrada `ALLOWED_POKEMON_ROOT_KEYS` en `schemas.ts`, helper `sendError` manteniendo `server.ts` bajo 350 LOC, y corrección de 13+ suites (falsos verdes `__proto__`, `process.env` restore, `zod_resolution`, `INFRA-005` desanidado, fixtures reales MCP, `pr_template_governance`, `yaml_extension_governance` aislado en `os.tmpdir()`, regex `ci_workflow_governance`, `cronjob_security_contract` fail-closed en CI, `http_middleware`/`version_endpoint` con `startApp()`, `supply_chain_trivy_scan` con 5 imágenes) | `IN_PROGRESS` |
| **Lote 6** | Este commit | `AUD-DOC-INFRA-001`, `AUD-DOC-RUNBOOK-001`, `AUD-DOC-ARCH-001`, `AUD-DOC-OPENAPI-001` | OpenAPI `1.125.1` + nota de sondas internas, corrección factual de `infra/README.md`, runbooks operativos (`PROXMOX_DEPLOYMENT_GUIDE`, `GDRIVE_BACKUP_GUIDE`, `SECURITY_RUNBOOK`, `rollback`, `deployment`, `capacity-and-quotas`, `secret-rotation`, `OFFSITE_BACKUP_BLUEPRINTS`), matrices de arquitectura, `TOOLS_AND_TECH_STACK`, poda de `2026-12-15` y `documentation-lifecycle.md`, e índice `docs/README.md` | `IN_PROGRESS` |

### Hallazgos Remanentes (`OPEN`)

Los hallazgos menores `P2`/`P3` fuera del alcance de esta remediación (p. ej. refactorizaciones opcionales de estilos/nomenclatura, mejoras futuras de cobertura y tareas operativas `CI_REQUIRED` como `ansible-playbook` en Linux o `ios-build` en macOS) permanecen registrados como `OPEN` para planificación incremental en PRs focalizados.

## 4. Configuration Hygiene

Auditoría integral de los `7` archivos de exclusión y configuración de escáneres del repositorio (`lint:ignore:strict` = `PASS`):

### 4.1. `.gitignore`

- **Estado:** `KEEP` (sin hallazgos críticos).
- **Verificación:** Cubre `.env*`, `node_modules/`, `dist/`, `coverage/`, `tmp/`, salidas de Playwright/Lighthouse y rutas locales de clientes MCP; coincidencia exacta por línea ahora exigida por `scripts/mcp/scan.ts`, `scripts/mcp/validate.ts` y `tests/contracts/mcp/mcp_clients_contract.test.ts` (`AUD-SCR-MCP-001`).

### 4.2. `.dockerignore`

- **Estado:** `KEEP` (sin cambios requeridos).
- **Verificación:** Excluye `.git`, `node_modules`, `**/*.md`, `tests/`, dotfiles y `**/playwright.config.ts`/`**/lighthouserc.json` sin filtrar secretos ni documentación al contexto de build.

### 4.3. `.gitleaks.toml`

- **Estado:** `KEEP` (sin cambios requeridos).
- **Verificación:** Escaneo completo de historial (`1181` commits) ejecutado con `0` fugas detectadas; sin exclusiones amplias heredadas.

### 4.4. `.github/zizmor.yaml`

- **Estado:** `KEEP` (sin cambios requeridos).
- **Verificación:** `zizmor --min-severity=medium .github/workflows` ejecutado en contenedor (`v1.32.0`) con `0` hallazgos.

### 4.5. `.markdownlintignore`

- **Estado:** `KEEP` (sin cambios requeridos).
- **Verificación:** `npm run lint:md` cubre los documentos activos del repositorio (`0` errores `MDxxx`).

### 4.6. `.semgrepignore`

- **Estado:** `KEEP` (sin cambios requeridos).
- **Verificación:** Centraliza exclusiones de Semgrep sin flags `--exclude` duplicados en `ci.yaml`.

### 4.7. `infra/helm/pokedex/.helmignore`

- **Estado:** `KEEP` (sin cambios requeridos).
- **Verificación:** Impide empaquetar archivos de prueba, dotfiles y documentación en el artefacto OCI de Helm (`helm lint` = `PASS`).
