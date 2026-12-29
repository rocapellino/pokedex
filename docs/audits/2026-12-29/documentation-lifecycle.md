# Reporte de Ciclo de Vida Documental (Documentation Lifecycle Audit)

> **Estado:** Histórico
>
> **Fecha:** 2026-12-29
> **Estado Evaluado:** HEAD de `main` (Commit `c84fb214`, release `v1.123.2`)
> **Rama de Remediación:** `docs/audit-repository-docs`
> **Entregable:** `docs/audits/2026-12-29/documentation-lifecycle.md`
> **Baseline Vigente:** [`docs/audits/2026-12-15/baseline.md`](../2026-12-15/baseline.md) (`AUDIT_STALE` informativo; este documento es un informe auxiliar posterior al baseline según `auxiliary_reports: until-next-baseline`)

---

## 1. Resumen Cuantitativo del Inventario

Se inventariaron los **164 archivos Markdown versionados** (`163` activos + `1` baseline histórico) y se contrastaron sus afirmaciones contra `apps/`, `packages/`, `infra/`, `gitops/`, `.github/`, `Taskfile.yaml`, `taskfiles/`, `scripts/`, `.env.example`, `.tool-versions` y `package.json`.

| Estado Documental | Cantidad de Documentos | Porcentaje | Acción Asociada |
| :--- | :---: | :---: | :--- |
| **`CURRENT`** | 157 | 95.7% | `KEEP` |
| **`OUTDATED`** | 5 | 3.0% | `UPDATE` (remediado en rama) |
| **`ORPHANED`** | 1 | 0.6% | `CLEANUP` (remediado en rama) |
| **`HISTORICAL`** | 1 | 0.6% | `KEEP` (`baseline.md`, marcado `Estado: Histórico`) |
| **`DUPLICATE`** | 0 | 0.0% | — |
| **`INVALID`** | 0 | 0.0% | — |
| **`NEEDS_REVIEW`** | 0 | 0.0% | — |
| **TOTAL ANALIZADOS** | **164** | **100%** | — |

Adicionalmente se corrigió deriva documental en [`.env.example`](../../../.env.example), incluido en la matriz siguiente por cruce directo contra `apps/backend/src/`.

---

## 2. Matriz de Hallazgos y Backlog de Acciones

| ID | Archivo Impactado | Estado Inicial | Prioridad | Descripción del Hallazgo | Acción | Estado Final en Rama |
| :--- | :--- | :--- | :---: | :--- | :--- | :---: |
| `AUD-DOC-API-001` | [`docs/api/API_SPECIFICATION.md`](../../api/API_SPECIFICATION.md) | `OUTDATED` | P1 | Endpoint inexistente (`/download*`), contrato obsoleto de login/logout y payloads de IA, omisión de `GET /api/v1/auth/session` y `/version`, postura *fail-closed* desactualizada en `/metrics` y rate limiters | `UPDATE` | `RESOLVED` |
| `AUD-DOC-WF-001` | [`docs/devops/GITHUB_WORKFLOWS_GUIDE.md`](../../devops/GITHUB_WORKFLOWS_GUIDE.md) | `OUTDATED` | P1 | Catálogo de workflows incompleto (omitía 5 workflows activos y subsecciones de `mobile.yaml` y `governance-ruleset-parity.yaml`), conteo "18 workflows" (son 19), `WF_MOB` desconectado de `Quality Gate` y literal `rclone 1.75.2` | `UPDATE` | `RESOLVED` |
| `AUD-DOC-CLI-001` | [`docs/operations/TASKFILE_CLI_REFERENCE.md`](../../operations/TASKFILE_CLI_REFERENCE.md) | `OUTDATED` | P2 | Omitía más de 70 de las 144 tareas reales declaradas en `Taskfile.yaml` y `taskfiles/*.yaml` | `UPDATE` | `RESOLVED` |
| `AUD-DOC-PR-001` | [`.github/pull_request_template.md`](../../../.github/pull_request_template.md) | `ORPHANED` | P2 | Referencia huérfana a `catálogo AAS` (retirado previamente en el commit `cbbf9bb8`) | `CLEANUP` | `RESOLVED` |
| `AUD-DOC-STACK-001` | [`docs/devops/TOOLS_AND_TECH_STACK.md`](../../devops/TOOLS_AND_TECH_STACK.md) | `OUTDATED` | P2 | Conteo estático `300 Tests`, contradicción interna sobre Grafana Beyla (§2.9 vs §2.10), `Flutter / Dart` mal categorizado en §2.5 y versiones desfasadas de Biome y Ansible | `UPDATE` | `RESOLVED` |
| `AUD-DOC-MONO-001` | [`docs/architecture/MONOREPO_STRUCTURE.md`](../../architecture/MONOREPO_STRUCTURE.md) | `OUTDATED` | P2 | Árbol de directorios incompleto (omitía `.agents/`, `.mcp/`, `apps/backend/src/{config,db}/`, subdirectorios de `docs/` y `tests/`) y nota ambigua en Wave 3 | `UPDATE` | `RESOLVED` |
| `AUD-DOC-ENV-001` | [`.env.example`](../../../.env.example) | `OUTDATED` | P2 | TTL de sesión documentado como `8h` frente a `4h` reales (`14400` s) y 3 variables opcionales omitidas (`LOG_LEVEL`, `SECURE_COOKIES`, `AUTO_SEED`) | `UPDATE` | `RESOLVED` |
| `AUD-DOC-AUDIT-001` | [`docs/audits/2026-12-15/baseline.md`](../2026-12-15/baseline.md) | `HISTORICAL` | P3 | Baseline en estado informativo `AUDIT_STALE` (`v1.120.6` / `625e00a0` vs `v1.123.2` / `c84fb214`) | `KEEP` | `OPEN` (informativo) |

---

## 3. Detalle de Ejecución por Categoría de Acción

### 3.1. Acciones `UPDATE`

- **`AUD-DOC-API-001` (`docs/api/API_SPECIFICATION.md`):** Se sincronizaron §4 (`POST /api/v1/auth/session` con `apiKey` en body y cookie `HttpOnly`, nuevo `GET /api/v1/auth/session` y `POST /api/v1/auth/logout` con CSRF), §6 (`verifyAIKey` y esquemas Zod reales), §7 (`/readyz`, nuevo `/version` / `/api/v1/version` y `/metrics` *fail-closed* en producción), §8 (retiro de `/download*` y *fail-closed* en `adminIpRestricted`) y §11 (`globalRateLimiter`, `sessionReadRateLimiter`, capa `*Standard` y `failClosedOnRedisOutage: true` en `authRateLimiter` y `mutationRateLimiter`).
- **`AUD-DOC-WF-001` (`docs/devops/GITHUB_WORKFLOWS_GUIDE.md`):** Se conectó `WF_MOB` al `Quality Gate` en Mermaid, se amplió §3 con subsecciones 3.11–3.18 cubriendo los 19 workflows activos, se actualizó el conteo en §4.4 de 18 a 19, se parametrizó el ejemplo `rclone/rclone:<tag>@sha256:…` y se añadió `github-security-linear-sync.yaml` en §5.
- **`AUD-DOC-CLI-001` (`docs/operations/TASKFILE_CLI_REFERENCE.md`):** Se completó el catálogo de §2 con las 144 tareas canónicas reales de `Taskfile.yaml` y `taskfiles/*.yaml`, preservando `task --list`, el enlace a ADR-020, `task k3s:setup:proxmox` y §3 (`Aliases Retirados`).
- **`AUD-DOC-STACK-001` (`docs/devops/TOOLS_AND_TECH_STACK.md`):** Se sustituyó el conteo estático en el diagrama Mermaid, se movió `Flutter / Dart` a §2.2 (`Frontend Web & Cliente Móvil`), se actualizaron Biome (`2.6.x`) y Ansible (`2.21+`) y se eliminó `Beyla eBPF` de la descripción activa de Grafana Cloud en §2.10.
- **`AUD-DOC-MONO-001` (`docs/architecture/MONOREPO_STRUCTURE.md`):** Se añadieron `packages/contracts/`, `.agents/` y `.mcp/` en §1 y el árbol de §2 junto a `apps/backend/src/{config,db}/` y los subdirectorios vigentes de `docs/` y `tests/`; se aclaró la fila Wave 3 como contexto histórico de la migración YAML.
- **`AUD-DOC-ENV-001` (`.env.example`):** Se corrigió la duración de sesión a `4h` y se documentaron `LOG_LEVEL`, `SECURE_COOKIES` y `AUTO_SEED`.

### 3.2. Acciones `CLEANUP`

- **`AUD-DOC-PR-001` (`.github/pull_request_template.md`):** Se eliminó la referencia huérfana a `catálogo AAS` en la lista de componentes afectados.

### 3.3. Acciones `KEEP`

- **`AUD-DOC-AUDIT-001` (`docs/audits/2026-12-15/baseline.md`):** Se preserva intacto como evidencia histórica inmutable conforme a la política de retención (`max_active_snapshots: 1`). Se renovará en el próximo ciclo integral `/repo-lifecycle`.

---

## 4. Verificación de Referencias Cruzadas e Integridad

- [x] `npm run docs:validate` ejecutado sin enlaces rotos, esquemas `file://` ni deriva del portal `docs/README.md`.
- [x] `npm run lint:md` ejecutado con `0` errores `MDxxx` sobre todos los archivos modificados y este reporte.
- [x] `npm run lint:docs:refs` y `npm run lint:yaml:strict` en verde (`0` referencias `.yml` obsoletas, `0` archivos `.yml`).
- [x] `npm run test:contracts` y suites de seguridad relacionadas (`iac_baseline_security.test.ts`, `ansible_baseline_security.test.ts`, `pentest.test.ts`) en verde.
- [x] Presupuesto de `README.md` (`238/260` líneas, `12/12` secciones) y `SECURITY.md` (`134/180` líneas, `6/8` secciones) en cumplimiento.
- [x] Paridad `1.123.2` verificada en `package.json`, `package-lock.json`, `infra/helm/pokedex/Chart.yaml` y `gitops/apps/*.yaml`.
- [x] Paridad `24/24` de alertas Prometheus (`infra/monitoring/alerts.yaml` ↔ `docs/operations/observability-alerts.md`) y `24/24` de skills (`.agents/skills/` ↔ `AGENTS.md` ↔ `.agents/README.md`).
