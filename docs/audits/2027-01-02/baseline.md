# Baseline Integral del Repositorio — 2027-01-02

> **Estado:** Histórico
>
> **Nota de ciclo de vida:** Snapshot de referencia de auditoría integral (`full-audit`, 16 etapas, incluyendo `configuration-hygiene`) y remediación del ciclo `/repo-lifecycle`. Sustituye al baseline anterior (`2026-12-29`) conforme a la política de retención (`max_active_snapshots: 1`). El estado operativo vigente se obtiene siempre desde el último commit de `main` y los gates ejecutados sobre ese árbol.

## 1. Identificación y Paridad de Versión

- **Fecha de captura:** `2027-01-02`
- **Rama base auditada:** `main` (remediación ejecutada en rama `fix/lifecycle-audit-2027-01-02`)
- **Commit:** `f227ac29bee71c20030fbe1e6e4fce9c2258df6b`
- **Release GitHub más reciente:** `v1.127.1`
- **Workspace de remediación:** `../.worktrees/pokedex/fix--lifecycle-audit-2027-01-02`
- **Modo de ejecución:** `full-audit` (16 etapas, incluyendo `configuration-hygiene`) + ciclo completo de remediación (Fases 0 a 6)

| Componente | Valor auditado | Fuente |
| :--- | :--- | :--- |
| `package.json` | `1.127.1` | Versión de aplicación y monorepo |
| `infra/helm/pokedex/Chart.yaml` (`version` / `appVersion`) | `1.127.1` | Empaquetado Helm |
| GitOps `targetRevision` (manifiestos de `gitops/apps/`) | `v1.127.1` | Promoción ArgoCD (`app-cloud.yaml`, `app-proxmox-preprod.yaml`; `root-application.yaml` en `main`) |

## 2. Resumen Ejecutivo y Cobertura Matemática

Auditoría exhaustiva sobre `main` (`f227ac29` / `v1.127.1`) con cobertura matemática **100% (`891 / 891` archivos versionados)**, seguida de remediación priorizada en 4 lotes atómicos en la rama `fix/lifecycle-audit-2027-01-02`.

- **Cobertura exacta de archivos:** `891 / 891` (`858` archivos de texto con 100% LF, 0 vacíos y 0 ilegibles + `33` binarios verificados; `0` archivos omitidos).
- **Clasificación `.github/ci-impact.yaml`:** `891 / 891` rutas clasificadas (`0` rutas `unknown`).
- **Delta desde el baseline `2026-12-29` (`9bf1a3ca` / `v1.125.1`):** `24` commits integrados (`229` archivos modificados), incluyendo SSOT de design tokens, paridad visual/filtros en cliente móvil Flutter y actualizaciones de Renovate.
- **Hallazgos `P0`:** `0` detectados.
- **Hallazgos `P1`:** `2` detectados y remediados en esta rama (`AUD-OPS-CHECKOV-001`, `AUD-MOB-BUG-003`).
- **Hallazgos `P2`:** `10` detectados y remediados en esta rama (`AUD-DOC-OPENAPI-002`, `AUD-SCR-HOOK-002`, `AUD-MOB-BUG-002`, `AUD-MOB-BUG-004`, `AUD-MOB-BUG-005`, `AUD-MOB-BUG-006`, `AUD-MOB-QUAL-001`, `AUD-SKL-CONS-002`, `AUD-DOC-DESIGN-001`, `AUD-DOC-ADR032-001`).
- **Hallazgos `P3`:** `1` remediado (`AUD-CI-MOB-001`) + `1` informativo abierto (`AUD-REL-DRAFT-001`: Draft release `v1.125.2` pendiente de revisión manual).
- **Postura de seguridad base verificada en `main`:** `0` vulnerabilidades en `npm audit`, `0` alertas abiertas en GitHub (Dependabot, CodeQL y Secret Scanning), `0` fugas en `1214` commits escaneados por Gitleaks, `100%` de acciones externas pinneadas por SHA-40, `0` archivos `.yml` heredados.

## 3. Trazado de Rutas por Entorno (`route-trace`)

| Ruta cliente | Compose (`nginx.conf.template`) | `proxmox-preprod` (Traefik Ingress) | `cloud` (Gateway API Cilium, blueprint) | Handler backend | Estado |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /pokemons`, `GET /pokemons/:id` | Proxy `/pokemons` → `api:3000/pokemons` | `Ingress` `/pokemons` → `pokemon-api-svc:3000` | `HTTPRoute` `/pokemons` → `pokemon-api-svc:3000` | `apps/backend/src/routes/pokemons.ts` | Efectiva |
| `POST/PUT/DELETE /pokemons` | Proxy `/pokemons` → `api:3000/pokemons` | `Ingress` `/pokemons` → `pokemon-api-svc:3000` | `HTTPRoute` `/pokemons` → `pokemon-api-svc:3000` | `apps/backend/src/routes/pokemons.ts` | Efectiva |
| `GET/POST /api/v1/auth/session` | Proxy `/api/` → `api:3000` (`gzip off`) | `Ingress` `/api/` → `pokemon-api-svc:3000` | `HTTPRoute` `/api/` → `pokemon-api-svc:3000` | `apps/backend/src/routes/auth.ts` | Efectiva |
| `POST /api/v1/auth/logout` | Proxy `/api/` → `api:3000` (`gzip off`) | `Ingress` `/api/` → `pokemon-api-svc:3000` | `HTTPRoute` `/api/` → `pokemon-api-svc:3000` | `apps/backend/src/routes/auth.ts` | Efectiva |
| `GET /api/v1/version` | Proxy `/api/` → `api:3000` | `Ingress` `/api/` → `pokemon-api-svc:3000` | `HTTPRoute` `/api/` → `pokemon-api-svc:3000` | `apps/backend/src/routes/health.ts` | Efectiva |
| `POST /api/v1/ai/*` | Proxy `/api/` → `api:3000` | `Ingress` `/api/` → `pokemon-api-svc:3000` | `HTTPRoute` `/api/` → `pokemon-api-svc:3000` | `apps/backend/src/routes/ai.ts` | Efectiva |
| `GET /admin`, `/backoffice`, `/backoffice.html` | Nginx allowlist IP → `/backoffice.html` | `Ingress` `/` → `pokemon-web-svc:8080` (allowlist Bastion/LAN) | `HTTPRoute` `/` → `pokemon-web-svc:8080` (allowlist CIDRs) | Nginx estático | Efectiva |
| `GET /healthz` | Nginx respuesta `200 healthy` | Interno (`kubelet` / `pod`) | Interno (`kubelet` / `pod`) | `health.ts` / Nginx | Efectiva |
| `GET /metrics` | Allowlist `monitoring-net` → `api:3000/metrics` | Interno + `Bearer` token | Interno + `ServiceMonitor` (`Bearer` token) | `apps/backend/src/routes/health.ts` | Efectiva |

## 4. Remediación Aplicada por Lote (Rama `fix/lifecycle-audit-2027-01-02`)

| Lote | Commit | Hallazgos cubiertos | Resumen | Estado |
| :--- | :--- | :--- | :--- | :--- |
| **Lote 1** | `3ca75e48` | `AUD-OPS-CHECKOV-001`, `AUD-DOC-OPENAPI-002`, `AUD-SCR-HOOK-002`, `AUD-CI-MOB-001` | Restricción `framework: [terraform, kubernetes, helm]` en `.checkov.yaml` con test de paridad contra `infra.yaml`; bump de `docs/api/openapi.yaml` a `1.127.1` y sincronización automática en `release-tag.yaml` + `VER-001` + `openapi_contract.test.ts`; lookbehind `(?<!-)` en `MUTATING_GIT_CMD_REGEX` de `agy-hook.mjs` para no bloquear `--branch`; numeración secuencial de pasos en `mobile.yaml` | `IN_PROGRESS` |
| **Lote 2** | `d95bd421` | `AUD-MOB-BUG-002`, `AUD-MOB-BUG-003`, `AUD-MOB-BUG-004`, `AUD-MOB-BUG-005`, `AUD-MOB-BUG-006` | Normalización de diacríticos/mayúsculas en `pokedex_theme.dart` y `PokemonClassification.fromApiValue`; contador de cabecera preciso (`$visibleCount de $loadedCount cargados`) cuando hay filtros locales; cancelación de `_debounceTimer` al recargar con `reset: true` y guarda `_disposed` en `CatalogViewModel`; `utf8.decode(..., allowMalformed: true)` en respuestas de error HTTP de `PokedexApiClient`; 6 tests de regresión Flutter | `IN_PROGRESS` |
| **Lote 3** | `677e4479` | `AUD-MOB-QUAL-001` | Modularización de `pokemon_detail_screen.dart` (864 → ~210 líneas) en 6 widgets bajo `views/widgets/`; parámetro `enableHero` para evitar colisiones de `Hero` en navegación evolutiva encadenada; `clamp(0.0, double.infinity)` en `tileWidth` de tarjeta azul; test de navegación evolutiva encadenada | `IN_PROGRESS` |
| **Lote 4** | Este commit | `AUD-SKL-CONS-002`, `AUD-DOC-DESIGN-001`, `AUD-DOC-ADR032-001` | Corrección de `tests/integration/version_endpoint.test.ts` en `documentation-consistency-policy.md`; entrada `design:tokens:generate` en Fase 4 (`lifecycle-phases-and-freshness.md`); alineación de `MOCKUPS_Y_DISENO_UI.md` con `docs/design/tokens.json` y `apps/frontend/src/styles/`; actualización de `MONOREPO_STRUCTURE.md` (sin `infra/proxmox/`, con `docs/design/` y `src/styles/`); enmienda `2027-01-02` en `ADR-032`; actualización de `test-surface`; poda de `2026-12-29` e índice `docs/README.md` | `IN_PROGRESS` |

### Hallazgos Remanentes (`OPEN`)

- **`AUD-REL-DRAFT-001` (P3, `OPEN`):** Existe un Draft release `v1.125.2` en GitHub; requiere confirmación manual del mantenedor para su eliminación o publicación.
- **Worktrees no canónicos del host IDE (`WT-NON-CANONICAL-LOCATION`):** Gestionados en Fase 6; si el host mantiene un bloqueo sobre la sesión actual, permanece documentado sin `rm -rf`.
- **Controles externos / remotos:** Pruebas de integración reales contra PostgreSQL/Redis (`3` suites skipped en local), `ansible-playbook` (colecciones verificadas SHA-256 en Linux) e `ios-build` (macOS/Xcode) se certifican en GitHub Actions (`CI_REQUIRED`).

## 5. Configuration Hygiene

Auditoría integral de los `8` archivos `.*ignore` validados por `lint:ignore:strict` más los `3` archivos de exclusión/escaneo complementarios (`.git-blame-ignore-revs`, `.gitleaks.toml`, `.github/zizmor.yaml`). Taxonomía aplicada: 5 estados de `configuration-hygiene` (`KEEP`, `KEEP_IMPROVE`, `REMOVE`, `REVIEW`, `SECURITY_REVIEW`).

### 1. `.ignore inventory`

1. `.gitignore` (`75` reglas activas, `133` líneas)
2. `.dockerignore` (`88` reglas activas, `133` líneas)
3. `.markdownlintignore` (`12` reglas activas, `13` líneas)
4. `.semgrepignore` (`12` reglas activas, `39` líneas)
5. `apps/mobile/.gitignore` (`30` reglas activas, `49` líneas)
6. `apps/mobile/android/.gitignore` (`11` reglas activas, `15` líneas)
7. `apps/mobile/ios/.gitignore` (`32` reglas activas, `35` líneas)
8. `infra/helm/pokedex/.helmignore` (`24` reglas activas, `41` líneas)
9. `.git-blame-ignore-revs` (configuración auxiliar de `git blame`)
10. `.gitleaks.toml` (allowlist declarativa de Gitleaks; sin `.gitleaksignore` separado)
11. `.github/zizmor.yaml` (exclusiones auditadas de Zizmor)

### 2. Obsolete rules

No se detectaron reglas obsoletas que apunten a directorios o herramientas retiradas fuera de las convenciones multiplataforma de Flutter (`apps/mobile/**/.gitignore`). `lint:ignore:strict` finalizó con `0` infracciones.

### 3. Missing rules

No se detectaron omisiones críticas para el control de versiones, build context Docker, empaquetado Helm ni linters de seguridad.

### 4. Overbroad rules

No se identificaron patrones genéricos peligrosos (`*`, `temp*`, `test*`) que oculten código productivo o archivos de seguridad.

### 5. Security-sensitive exclusions

- `.gitignore` y `.dockerignore` excluyen `.env`, `.env.*` (salvo `.env.example`), `*.pem`, `*.key`, `node_modules/`, `.git/` y `/tmp/`.
- `.gitleaks.toml`: escaneo completo sobre `1214` commits (`~16.45 MB`) en contenedor con `0` fugas.
- `.github/zizmor.yaml`: `zizmor --min-severity=medium .github/workflows` (`v1.32.0`) en `main` con `0` hallazgos (`31 ignored`, `60 suppressed`).

### 6. Cross-configuration consistency

- Consistencia verificada contra `package.json`, `apps/backend/Dockerfile`, `apps/frontend/Dockerfile`, `.github/workflows/*.yaml`, `.pre-commit-config.yaml`, `Taskfile.yaml`, `infra/helm/pokedex/`, `scripts/check-ignore-hygiene.ts` y `tests/contracts/governance/ignore_hygiene.test.ts`.
- En `scripts/mcp/{scan,validate}.ts` y `tests/contracts/mcp/mcp_clients_contract.test.ts` se mantienen las comprobaciones ancladas contra `.gitignore`.
- En `.checkov.yaml` se alineó `framework: [terraform, kubernetes, helm]` con `.github/workflows/infra.yaml` (`AUD-OPS-CHECKOV-001`).

### 7. Recommended changes

| Archivo | Regla | Estado | Evidencia | Acción |
| :--- | :--- | :--- | :--- | :--- |
| `.gitignore` | Reglas de secretos, temporales y MCP | `KEEP` | `lint:ignore:strict` = `PASS`; cubre `.env`, `.pem`, `.key`, `tmp/`, clientes MCP | Mantener sin cambios |
| `.dockerignore` | Exclusiones de build context | `KEEP` | Excluye `.git`, `node_modules`, `**/*.md`, `tests/`, dotfiles y secretos | Mantener sin cambios |
| `.markdownlintignore` | Exclusiones de Markdownlint | `KEEP` | `npm run lint:md` = `PASS` (`165` archivos, `0` errores `MDxxx`) | Mantener sin cambios |
| `.semgrepignore` | Exclusiones de Semgrep | `KEEP` | Centraliza exclusiones SAST sin duplicar `--exclude` en `ci.yaml` | Mantener sin cambios |
| `apps/mobile/.gitignore` | Exclusiones estándar Flutter | `KEEP` | `lint:ignore:strict` = `PASS`; alineado con `apps/mobile/` | Mantener sin cambios |
| `apps/mobile/android/.gitignore` | Exclusiones Android Gradle | `KEEP` | `lint:ignore:strict` = `PASS`; wrappers estándar Flutter | Mantener sin cambios |
| `apps/mobile/ios/.gitignore` | Exclusiones iOS Xcode/CocoaPods | `KEEP` | `lint:ignore:strict` = `PASS`; wrappers estándar Flutter | Mantener sin cambios |
| `infra/helm/pokedex/.helmignore` | Exclusiones de empaquetado Helm | `KEEP` | `helm lint` = `PASS`; excluye dotfiles, tests y documentación | Mantener sin cambios |
| `.git-blame-ignore-revs` | Revisiones de formato en `git blame` | `KEEP` | Higiene de historial de commits | Mantener sin cambios |
| `.gitleaks.toml` | Allowlist declarativa de secretos | `KEEP` | `gitleaks` sobre `1214` commits = `0` fugas | Mantener sin cambios |
| `.github/zizmor.yaml` | Excepciones de auditoría de workflows | `KEEP` | `zizmor v1.32.0` en `main` = `0` hallazgos | Mantener sin cambios |

## 6. Estado de Gates Verificados en el Ciclo

| Gate / Control | Estado en `main` (`f227ac29`) | Notas |
| :--- | :--- | :--- |
| `npm run lint` / `typecheck` / `evals` | `PASS` | `379` archivos Biome, `14/14` evals |
| `npm test` / `npm run test:fuzz` | `PASS` | `1416 pass / 3 skipped (DB-Redis) / 0 fail`; `7/7` fuzz |
| `npm audit` / alertas GitHub | `PASS` | `0` vulnerabilidades; Dependabot/CodeQL/Secret Scanning = `0` |
| `lint:md` / `docs:validate` | `PASS` | `165` archivos, `0` errores `MDxxx` |
| `lint:ignore:strict` / `lint:yaml:strict` | `PASS` | `8` archivos `.ignore`, `0` archivos `.yml` |
| `nginx:conf:check` / `design:tokens:check` | `PASS` | Sincronizados 1:1 |
| `gitops:verify-parity:strict` / `gitops:pin:check` | `PASS` | Paridad 1:1 en `v1.127.1` |
| `secrets:audit-rotation` / `db:lint-migrations` | `PASS` | `12/12` controles ADR-005; migraciones conformes |
| `mcp:validate` / `test:surface:check` / `lint:ruleset` | `PASS` | Paridad completa con ruleset live |
| `probe:security:egress` / `k8s:verify-vault-architecture` | `PASS` | Simulación contractual correcta |
| `flutter analyze` / `flutter test` / `dart format` | `PASS` | `35/35` en `main`, ampliado a `44/44` en rama de remediación |
| `actionlint` / `zizmor` / `shellcheck` / `gitleaks` | `PASS` (pre-reinicio en `main`) / `CI_REQUIRED` (sin Docker tras reinicio) | `1214` commits, `0` fugas en Gitleaks |
| `helm lint` / `kube-linter` / `kyverno test` / `renovate-config-validator` / `opentofu fmt` | `PASS` (pre-reinicio en `main`) / `CI_REQUIRED` (sin Docker tras reinicio) | `11/11` tests Kyverno |
| `checkov` (`task lint:checkov`) | `FAIL` en `main` (4 falsos positivos `secrets`) → corregido en Lote 1 (`AUD-OPS-CHECKOV-001`) | Certificación final en `CI_REQUIRED` (`infra.yaml` / `validate-checkov`) hasta contar con Docker o CI |
| Pruebas DB/Redis live, `ansible-playbook`, `ios-build` | `CI_REQUIRED` | Delegados a GitHub Actions |
