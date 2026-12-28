# Plantilla de Pull Request

## 📌 Issues Vinculados

- **Linear:** <!-- Ej: PEX-12 -->
- **GitHub (opcional):** Closes #<!-- 123 -->

---

## 🏷️ Tipo de Cambio

- [ ] `feat`: Nueva funcionalidad (genera release minor)
- [ ] `fix`: Corrección de bug (genera release patch)
- [ ] `refactor`: Refactorización o mejora de código sin alterar comportamiento
- [ ] `perf`: Mejora de rendimiento sin cambiar el comportamiento funcional
- [ ] `ci`: Modificaciones en GitHub Actions, Config Linters, SonarCloud o Workflows
- [ ] `test`: Adición o actualización de pruebas unitarias, E2E o de integración
- [ ] `chore`: Tareas de mantenimiento, dependencias o configuración
- [ ] `docs`: Documentación técnica
- [ ] `revert`: Reversión de un cambio previo

> Los tipos son los que acepta `commitlint` (`commitlint.config.js`). Los cambios de infraestructura
> (Helm, OpenTofu, Kubernetes, Proxmox) usan `feat`, `fix` o `chore` y se declaran en **Componentes Afectados**.

---

## 📝 Resumen de Cambios

<!-- Breve descripción del contexto, la solución técnica implementada y el impacto -->

---

## 📦 Componentes Afectados

- [ ] `apps/backend` (API Express 5 & Node.js 24 LTS / Drizzle ORM / PostgreSQL 17 / Valkey 8 / Gemini AI SDK)
- [ ] `apps/frontend` (MPA TypeScript + Vite 8: catálogo público y consola backoffice / Nginx Alpine)
- [ ] `apps/mobile` (Cliente móvil multiplataforma Flutter/Dart para Android e iOS sobre contrato OpenAPI 3.1)
- [ ] `packages/contracts` (Tipos y contratos compartidos `@pokedex/contracts`, TypeScript puro)
- [ ] `infra` / `gitops` (Helm 4 / OpenTofu Proxmox Pre-prod LXC 800 / Cloud Blueprint Inactivo / K3s, Gateway API, Cilium L7, Kyverno / Vault CE & ESO / ArgoCD)
- [ ] `scripts` (Automatización TypeScript: worktrees, CI impact, gobernanza PR/MCP, linters, retención, sync Linear/Sonar y DR)
- [ ] `tests` (Suites unitarias, integración, contratos, seguridad, GitOps, E2E/a11y y rendimiento k6)
- [ ] `.agents` (Skills, reglas transversales, hooks, evals y catálogo AAS)
- [ ] `.mcp` (Arquitectura, catálogo canónico, políticas y adaptadores MCP)
- [ ] `docs` / `.github` / `Taskfile` (Documentación técnica, ADRs, Workflows CI/CD, Templates y orquestación `Taskfile.yaml`)

---

## 🎯 CI Impact Analysis

<!-- Generar borrador completo (UTF-8 sin BOM) con: npm run pr:prepare (task pr:prepare)
     o regenerar solo la tabla con el comando siguiente. No editar a mano. -->

```bash
npm run ci:detect-impact -- --base origin/main --format markdown
```

<!-- INICIO TABLA GENERADA: sustituir el bloque de abajo por la tabla que emite el comando. -->

| Dominio / Calidad | Impacto | Pipeline / Quality Gate |
| :--- | :---: | :--- |
| **Documentation** | — | `ci.yaml (docs-gate)` |
| **Backend Core** | — | `ci.yaml (code-quality)` |
| **Frontend MPA** | — | `ci.yaml & web.yaml` |
| **Mobile Flutter** | — | `task mobile:analyze & mobile:test` |
| **Unit & Integration Tests** | — | `ci.yaml (sonarcloud) & fuzzing` |
| **Docker Images** | — | `build-docker & Cosign` |
| **Kubernetes & GitOps** | — | `infra.yaml & Kind` |
| **Helm Packaging** | — | `helm lint & parity` |
| **OpenTofu IaC** | — | `infra.yaml (Tofu)` |
| **Ansible Baseline** | — | `infra.yaml (Ansible)` |
| **Linting & Configuration Hygiene** | — | `Config Linters & npm run lint:ignore` |
| **PR Governance (always)** | — | `change-impact.yaml (pr-governance)` |
| **Security: Secrets Scan (always)** | — | `Gitleaks Detector` |
| **Security: SAST Code** | — | `Semgrep & njsscan` |
| **Security: Dependencies SCA** | — | `Dependency Review` |
| **Security: Container Scan** | — | `Trivy Image Scan` |
| **Security: IaC & K8s Scan** | — | `Checkov & Trivy IaC` |
| **Security: Supply Chain / SBOM** | — | `Cosign, SBOM & Digest` |

<!-- FIN TABLA GENERADA. -->

> Cada estado debe ser `✅ Afectado` u `⏭️ Omitido`. No dejar celdas con `—` ni casillas
> sin marcar: el nivel **Always** está activo en **todos** los Pull Requests, incluidos los
> documentales, por lo que siempre debe reportarse como `✅ Afectado`.

---

## 🧪 Pruebas y Verificaciones Realizadas

> Marcar con `[x]` únicamente las verificaciones ejecutadas con evidencia fáctica. Para las no aplicables o delegadas a CI, dejar `[ ]` e indicar `N/A: <motivo>` o `CI_REQUIRED` según la Change Impact Matrix.

- [ ] **Verificación de Tipos, Linting y Pre-commit:** `npm run lint` (Biome + `tsc`, `task lint` / `task lint:changed`) y `npm run pre-commit` (`task pre-commit`)
- [ ] **Tests Unitarios, Cobertura y Fuzzing:** `npm test` / `npm run test:coverage` (`task test`); fuzzing con `npm run test:fuzz`
- [ ] **Batería Integral de Validación:** `npm run validate` (`task validate` — incluye `lint:ignore`, `lint:yaml`, `test:surface:check`, `evals`, `build`, `test` y `test:fuzz`)
- [ ] **Documentación y Markdown Quality Gate:** `npm run lint:md` (0 errores `MDxxx`) y `npm run docs:validate`
- [ ] **Gobernanza de Agentes, Evals y MCP:** `npm run evals`, `npm run aas:verify` y `npm run mcp:validate` / `npm run mcp:test`
- [ ] **Migraciones de Base de Datos (Drizzle):** `npm run db:lint-migrations` (`task db:lint-migrations`, Expand-Contract / `CONCURRENTLY`)
- [ ] **Pruebas E2E y Accesibilidad WCAG 2.1 (Playwright + Axe-core):** `npm run test:e2e` / `npm run test:a11y` (`task test:e2e` / `task test:a11y`)
- [ ] **Auditoría Core Web Vitals (Lighthouse):** `npm run perf:lighthouse` (`task perf:lighthouse`)
- [ ] **Config Linters Local / CI:** Actionlint, Zizmor, Renovate config validator y ShellCheck (`task lint:config` o en CI)
- [ ] **SonarQube Cloud Quality Gate:** Cobertura (`npm run coverage:gate`) y estándar A en CI
- [ ] **Seguridad, SAST y Supply Chain:** Gitleaks, Semgrep, njsscan, Hadolint, Dependency Review, Trivy y Checkov (en CI)
- [ ] **Paridad GitOps / Digest Pinning y PR Gate:** `npm run gitops:verify-parity:strict` y `npm run pr:validate -- --body tmp/pr-body.md`

---

## ⚠️ Variables de Entorno & Breaking Changes

- [ ] ¿Requiere nuevas variables en `.env`? *(Actualizar `.env.example` y secretos en Vault/ESO si aplica)*
- [ ] ¿Introduce algún cambio incompatible (Breaking Change) o migración DDL destructiva?

---

> *Tip:* Crea ramas y worktrees aislados con `npm run worktree:create -- --type <tipo> --ticket PEX-X --slug <descripcion-corta>` (formato canónico `<tipo>/pex-x-<slug>`) para cumplir la gobernanza de worktrees y vincular el PR a Linear. Genera y valida el cuerpo en UTF-8 con `npm run pr:prepare` y `npm run pr:validate -- --body tmp/pr-body.md`.
