# `.agents` — Catálogo de Skills y Flujos de Orquestación

Este directorio contiene las **skills** del agente Antigravity para el repositorio
`rocapellino/pokedex`. Cada skill es una unidad autónoma de instrucciones que cubre
un dominio específico del ciclo de vida del repositorio.

> [!NOTE]
> El idioma operativo de toda comunicación humana es el **español**.
> Los identificadores técnicos, comandos y nombres de archivos permanecen en inglés.
> Referencia: [`_shared/language-policy.md`](skills/_shared/language-policy.md)

## Uso desde Claude Code

Claude Code descubre skills en `.claude/skills/<nombre>/SKILL.md`. Para no duplicar el
catálogo, `.claude/skills` es un enlace local hacia `.agents/skills`, ignorado por Git
(`.gitignore`). Las skills se editan y versionan **solo** en `.agents/skills/`.

Crear el enlace una vez por clon, desde la raíz del repositorio:

```powershell
# Windows: junction, no requiere administrador ni Modo de desarrollador
New-Item -ItemType Directory -Force .claude | Out-Null
New-Item -ItemType Junction -Path .claude\skills -Target (Resolve-Path .agents\skills)
```

```bash
# Linux / macOS
mkdir -p .claude && ln -s ../.agents/skills .claude/skills
```

`_shared/` no contiene `SKILL.md`, por lo que Claude Code no lo expone como skill; los
enlaces relativos de cada skill hacia `../_shared/` se resuelven igual a través del enlace.

## Reglas Transversales de Gobernanza (`.agents/rules/`)

El repositorio establece políticas normativas obligatorias para todos los agentes y flujos en `.agents/rules/`:

- **[`ssot-governance.md`](rules/ssot-governance.md):** Demarcación estricta entre SSOT Actual (`gitops/`, `infra/`, `docs/architecture/`, código) y Evidencia Histórica (`docs/audits/`).
- **[`documentation-governance.md`](rules/documentation-governance.md):** Presupuestos, límites de líneas y contratos declarativos (`README.md` <= 260, `SECURITY.md` <= 180, Markdown Quality Gate).
- **[`repository-hygiene.md`](rules/repository-hygiene.md):** Gobernanza de archivos temporales e higiene del working tree: todos los artefactos efímeros deben residir bajo `<repository-root>/tmp/`, ignorados por Git y sin versionar `.gitkeep`.
- **[`mcp-governance.md`](rules/mcp-governance.md):** Gobernanza de Model Context Protocol: catálogo canónico en `.mcp/registry.yaml`, respuestas como datos no confiables y prohibición de bypass de GitOps.
- **[`worktree-governance.md`](rules/worktree-governance.md):** Gobernanza centralizada de Git Worktrees: ubicación única (`../.worktrees/<slug>/`), nomenclatura normalizada, CLI unificado y limpieza segura.

---

## Mapa de Skills

| Categoría | Skill | Responsabilidad Principal |
| :--- | :--- | :--- |
| **Core & Lifecycle** | [`repo-context`](skills/repo-context/SKILL.md) | Construir el contexto técnico y operativo antes de cualquier análisis |
| | [`repo-lifecycle`](skills/repo-lifecycle/SKILL.md) | Orquestador maestro del ciclo de vida completo |
| | [`repo-impact`](skills/repo-impact/SKILL.md) | Analizar radio de cambio y dependencias cruzadas |
| | [`repo-audit`](skills/repo-audit/SKILL.md) | Coordinador de auditorías integrales (read-only) |
| **Engineering** | [`repo-quality`](skills/repo-quality/SKILL.md) | Calidad estática, linters y prevención de God Files |
| | [`repo-architecture`](skills/repo-architecture/SKILL.md) | Coherencia de sistema, plataforma y GitOps |
| | [`repo-testing`](skills/repo-testing/SKILL.md) | Pirámide de pruebas, cobertura y valor |
| | [`repo-dependencies`](skills/repo-dependencies/SKILL.md) | Árbol npm, lockfile, CVEs y librerías huérfanas |
| | [`repo-tool-exec`](skills/repo-tool-exec/SKILL.md) | Resolución y ejecución reproducible de herramientas externas (local o contenedor efímero) |
| | [`db-drizzle-ops`](skills/db-drizzle-ops/SKILL.md) | Migraciones deterministas con Drizzle ORM, índices concurrentes y conexión PgBouncer |
| **Delivery & Security** | [`repo-security`](skills/repo-security/SKILL.md) | DevSecOps, secretos, Cilium L7 y supply chain |
| | [`repo-ci`](skills/repo-ci/SKILL.md) | Topología integral de CI/CD (PR ➔ Job ➔ Tool) |
| | [`repo-pr`](skills/repo-pr/SKILL.md) | Preparación, validación y revisión de Pull Requests |
| | [`repo-release`](skills/repo-release/SKILL.md) | Corte de versión y readiness de release |
| | [`k8s-gitops-validator`](skills/k8s-gitops-validator/SKILL.md) | Validación y hardening de manifiestos K8s, Helm y ArgoCD |
| | [`devsecops-preflight`](skills/devsecops-preflight/SKILL.md) | Batería de comprobación obligatoria previa a Pull Requests |
| **Governance & Maintenance** | [`repo-docs`](skills/repo-docs/SKILL.md) | Integridad documental, contratos y claims verification |
| | [`adr-manager`](skills/adr-manager/SKILL.md) | Gobernanza inmutable, redacción y sincronización canónica de ADRs |
| | [`crafting-effective-readmes`](skills/crafting-effective-readmes/SKILL.md) | Redacción, estructuración por audiencia y mejora editorial de READMEs raíz y satélite |
| | [`repo-maintenance`](skills/repo-maintenance/SKILL.md) | Salud periódica, higiene y limpieza segura |
| | [`repo-fix`](skills/repo-fix/SKILL.md) | Ejecución de correcciones con test de regresión previo |
| | [`repo-refactor`](skills/repo-refactor/SKILL.md) | Diseño de cambios incrementales |
| | [`repo-modernize`](skills/repo-modernize/SKILL.md) | Evaluación de modernización tecnológica |
| | [`repo-metrics`](skills/repo-metrics/SKILL.md) | Telemetría auxiliar de evolución técnica |

---

## Flujo 1 — Orquestación Principal (`repo-lifecycle`)

`repo-lifecycle` es el **único orquestador** del ciclo de vida, organizado en seis fases
con una skill responsable por fase. El detalle de criterios de salida, la fase
*Actualizar* y el ciclo de estados de hallazgo residen en
[`repo-lifecycle`](skills/repo-lifecycle/SKILL.md).

> [!IMPORTANT]
> **Frontera de invocación con `repo-audit`.** `repo-audit` es la superficie de la fase 1
> (Auditar), no un segundo orquestador: `/repo-audit` (sin modo) ejecuta el `full-audit` de
> `repo-lifecycle`, y `/repo-audit quick` ejecuta un diagnóstico acotado. Las 16 etapas del
> `full-audit` no reentran en `repo-audit`, por lo que no hay recursión.

```mermaid
flowchart TD
    START([Solicitud del usuario o calendario]) --> CTX
    CTX["repo-context
Contexto técnico (si falta en la sesión)"] --> AUDIT

    AUDIT["1 · Auditar
repo-audit quick | full | delta"] --> IMPACT
    IMPACT["2 · Matriz de cambios
repo-impact + change-impact-matrix"] --> EXEC
    EXEC{{"3 · Ejecutar"}}
    EXEC -->|"Altera comportamiento"| FIX["repo-fix
Test que falla primero"]
    EXEC -->|"Preserva comportamiento"| REFACTOR["repo-refactor
Micro-pasos compilables"]
    FIX & REFACTOR --> UPDATE
    UPDATE["4 · Actualizar
repo-lifecycle update
Artefactos derivados + estado AUD-*"] --> DOCS
    DOCS["5 · Documentar
repo-docs · lint:md · docs:validate"] --> CLEAN
    CLEAN["6 · Depurar
repo-maintenance cleanup"] --> PR
    PR["repo-pr
Gate de Pull Request"] --> RELEASE
    RELEASE["repo-release
(si amerita tag)"] --> AUDIT

    EXEC -.->|"Gates del dominio"| DOMAIN["repo-quality · repo-testing · repo-security
repo-architecture · repo-ci · repo-dependencies"]
```

---

## Flujo 2 — Full-Audit (16 etapas secuenciales)

Cuando se invoca una auditoría integral, `repo-lifecycle` ejecuta de forma
secuencial las 16 etapas canónicas:

```text
PR/repository
 └── 1. inventory (Catálogo de archivos, módulos y artefactos)
      └── 2. code (Calidad estática, modularidad y antipatrones -> repo-quality)
           └── 3. dependencies (Árbol npm, lockfile y licencias -> repo-dependencies)
                └── 4. testing (Pirámide de pruebas, cobertura y valor -> repo-testing)
                     └── 5. security (SAST, secretos, supply chain y K8s -> repo-security)
                          └── 6. infrastructure (Helm, GitOps, Tofu y Ansible -> repo-architecture)
                               └── 7. CI/CD (Workflows, permisos y optimización -> repo-ci)
                                    └── 8. change impact (Matriz de impacto y propagación -> repo-impact)
                                         └── 9. documentation (Integridad, drift y Markdown Gate -> repo-docs)
                                              └── 10. scripts (Utilidades, consumidores y ADR-020 -> repo-maintenance)
                                                   └── 11. configuration hygiene (Auditoría integral de archivos *.ignore)
                                                        └── 12. issues/debt (Deuda técnica consolidada y backlog)
                                                             └── 13. skills (Auditoría de consistencia de skills del agente)
                                                                  └── 14. cleanup (Higiene de artefactos huérfanos o temporales)
                                                                       └── 15. architecture/simplification (Coherencia sistémica)
                                                                            └── 16. consolidated report (Reporte consolidado)
```

---

## Modos de Operación

| Modo | Comando / Contexto | Cuándo Usarlo |
| :--- | :--- | :--- |
| **`full-audit`** | `/repo-lifecycle` o `/repo-audit` | Diagnóstico integral de las 16 etapas. Solo lectura. |
| **`full`** | `/repo-lifecycle full` | Ciclo completo: auditoría ➔ propuesta ➔ implementación ➔ gates ➔ PR. |
| **`fast`** | `/repo-lifecycle fast` | Validación rápida para cambios de bajo impacto (Fast Track). |
| **`change`** | `/repo-lifecycle change` | Modo estándar: análisis de impacto ➔ implementación guiada. |
| **`release`** | `/repo-release` | Corte de versión, validación de paridad de imagen y GitOps. |
| **`maintenance`** | `/repo-maintenance` | Health check periódico, backlog y gobernanza de scripts. |

---

## Matriz de Invocación Rápida

| Si el cambio toca... | Skills principales a invocar |
| :--- | :--- |
| **Backend** (`apps/backend/`) | `repo-context` ➔ `repo-impact` ➔ `repo-quality` ➔ `repo-testing` ➔ `repo-security` |
| **Frontend** (`apps/frontend/`) | `repo-context` ➔ `repo-impact` ➔ `repo-quality` ➔ `repo-testing` |
| **Mobile Flutter** (`apps/mobile/`, `docs/api/openapi.yaml`) | `repo-context` ➔ `repo-impact` ➔ `repo-quality` ➔ `repo-testing` ➔ `repo-security` |
| **Helm / K8s** (`infra/helm/`, `gitops/`) | `repo-context` ➔ `repo-impact` ➔ `repo-architecture` ➔ `repo-security` |
| **OpenTofu / Ansible** (`infra/`) | `repo-context` ➔ `repo-impact` ➔ `repo-architecture` |
| **CI/CD** (`.github/workflows/`) | `repo-context` ➔ `repo-impact` ➔ `repo-ci` ➔ `repo-security` |
| **Documentación pura** (`docs/`, `*.md`) | `repo-docs` *(y `crafting-effective-readmes` al crear o mejorar `README.md`; Fast Track — no requiere suites técnicas)* |
| **Archivos .ignore** (`.*ignore`) | `repo-lifecycle` *(configuration-hygiene)* ➔ `repo-quality` ➔ `repo-security` |
| **Dependencias** (`package.json`) | `repo-context` ➔ `repo-impact` ➔ `repo-dependencies` ➔ `repo-security` |
| **Nuevo Release** | `repo-release` ➔ `repo-ci` |

---

## Recursos Compartidos (`_shared/`)

Todos los skills consumen los contratos definidos en `_shared/`:

| Archivo | Propósito |
| :--- | :--- |
| [`skill-contract.md`](skills/_shared/skill-contract.md) | Contrato común de salida, hechos volátiles, `repo-tool-exec` y worktrees |
| [`cleanup-protocol.md`](skills/_shared/cleanup-protocol.md) | Protocolo único de depuración en 7 fases y matriz de consumidores |
| [`methodology.md`](skills/_shared/methodology.md) | Ciclo de 8 pasos, Evidence-first, clasificación P0-P3 |
| [`change-impact-matrix.md`](skills/_shared/change-impact-matrix.md) | Cascada de dependencias por tipo de componente |
| [`documentation-impact-matrix.md`](skills/_shared/documentation-impact-matrix.md) | Evaluación de drift entre código y documentación |
| [`state-model.md`](skills/_shared/state-model.md) | Taxonomías de estados por dominio (KEEP, REMOVE, REVIEW…) |
| [`language-policy.md`](skills/_shared/language-policy.md) | Política de idioma: español operativo, inglés técnico |
| [`change-plan.md`](skills/_shared/change-plan.md) | Plantilla de planes de cambio con rollback explícito |
| [`finding.md`](skills/_shared/finding.md) | Formato atómico de hallazgo (P0-P3, evidencia, acción) |
| [`report-template.md`](skills/_shared/report-template.md) | Estructura del reporte consolidado de auditoría |
| [`markdown-quality.md`](skills/_shared/markdown-quality.md) | Markdown Quality Gate — 0 errores `MDxxx` obligatorio |
| [`source-of-truth.md`](skills/_shared/source-of-truth.md) | Jerarquía de fuentes de verdad (SSOT vs. evidencia histórica) |

---

## Componentes de Soporte en `.agents/`

| Ruta | Propósito |
| :--- | :--- |
| [`hooks.json`](hooks.json) | Guardias de ciclo de vida de Antigravity (`PreToolUse`, `SessionStart`) respaldados por `scripts/worktree/agy-hook.mjs` |
| `evals/` | Evaluaciones conductuales y estructurales ejecutadas con `npm run evals` |
| [`references/_sections.md`](references/_sections.md) | Guías técnicas contrastivas de 4 bloques ancladas a ADRs |

---

## Guardarraíles Generales

> [!IMPORTANT]
> **Antes de ejecutar cualquier análisis o cambio**, consultar la
> [Change Impact Matrix](skills/_shared/change-impact-matrix.md) para determinar
> qué skills son necesarias. Los cambios puramente documentales aplican
> **Fast Track** (`repo-docs` + `npm run lint:md`).

Las auditorías históricas en `docs/audits/` **nunca** son evidencia del
estado actual. Las SSOT vigentes son `gitops/`, `infra/`, `docs/architecture/`,
`apps/`, `scripts/` y `tests/`. El **Markdown Quality Gate** (`npm run lint:md`)
es obligatorio tras crear o modificar cualquier `.md`; ninguna tarea se considera
terminada con errores `MDxxx` pendientes.
