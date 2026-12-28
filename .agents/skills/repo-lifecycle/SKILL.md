---
name: repo-lifecycle
description: Orquestador del ciclo de vida en 6 fases (auditar, matriz, ejecutar, actualizar, documentar, depurar), full-audit y configuration-hygiene. Usar para trabajo que abarca varias fases o para la fase Actualizar (/repo-lifecycle update).
---

# repo-lifecycle

## Objetivo

Orquestar de extremo a extremo el ciclo de vida de desarrollo, análisis, refactorización, calidad, pruebas, documentación, higiene de configuración (`configuration-hygiene`), preparación de Pull Requests y publicación de releases en `rocapellino/pokedex`. Esta skill coordina la invocación condicional de las skills especializadas, evitando redundancias y garantizando cambios verificables y gobernados.

---

## Ciclo de Vida en 6 Fases

El ciclo de vida del repositorio es un bucle de seis fases. Cada fase tiene **una** skill responsable, un artefacto de salida y un criterio de salida verificable. `repo-context` se ejecuta antes de la fase 1 si el contexto no está disponible en la sesión.

```text
1 AUDITAR     repo-audit [quick|full|delta]       → hallazgos AUD-* + snapshot inmutable
     │
2 MATRIZ      repo-impact                         → change-plan con gates derivados de la matriz
     │
3 EJECUTAR    repo-fix | repo-refactor            → test que falla primero, commit por hallazgo
     │
4 ACTUALIZAR  repo-lifecycle update               → artefactos derivados + estado del hallazgo
     │
5 DOCUMENTAR  repo-docs                           → drift, ADRs, lint:md, docs:validate
     │
6 DEPURAR     repo-maintenance cleanup            → protocolo único de limpieza, git status limpio
     │
     └──► repo-pr  →  repo-release (si amerita tag)  →  vuelve a 1 (delta)
```

| Fase | Entrada | Criterio de salida |
| :--- | :--- | :--- |
| 1. Auditar | Pedido del usuario o calendario de `repo-maintenance` | Cada P0/P1 tiene evidencia `ruta:línea` y, si afecta despliegue, verificación de configuración efectiva por entorno ([methodology.md](../_shared/methodology.md) §1) |
| 2. Matriz | Hallazgo o requerimiento | Plan con archivos afectados, referencias inversas resueltas y gates del dominio ([change-impact-matrix.md](../_shared/change-impact-matrix.md)) |
| 3. Ejecutar | Plan aprobado | Test nuevo en verde, regresión confirmada (falla sin el fix) y gates del plan con estado real |
| 4. Actualizar | Commits de la fase 3 | Artefactos derivados sincronizados y estado del hallazgo registrado (ver abajo) |
| 5. Documentar | Diff completo | 0 errores `MDxxx`, `docs:validate` en verde y ADR enmendado si hubo `ADR Drift` |
| 6. Depurar | Rama lista | Sin código, scripts ni referencias huérfanas introducidas; `git status --short` sin sorpresas fuera de `tmp/`; worktrees de la tarea gestionados conforme a [worktree-governance.md](../../rules/worktree-governance.md) |

Las fases son secuenciales dentro de un cambio, pero no todas aplican siempre: el *Fast Track* documental salta la fase 3, y un cambio sin hallazgo previo entra por la fase 2.

### Fase 4: Actualizar

Después de ejecutar, `repo-lifecycle update` sincroniza lo que el cambio dejó desactualizado. Recorrer la lista y marcar cada ítem como `UPDATED` o `NOT_APPLICABLE`:

| Artefacto derivado | Disparador | Comando o acción |
| :--- | :--- | :--- |
| Inventario de tests | Se agregó, movió o eliminó un test | `npm run test:surface:update` |
| `apps/frontend/nginx.conf` | Cambió `nginx.conf.template` | `npm run nginx:conf` |
| Pines de digest en GitOps | Se publicó una imagen que debe promoverse | `npm run gitops:pin` (solo en flujo de release) |
| Hechos del stack en skills | Cambió algo descrito en [methodology.md](../_shared/methodology.md) §2 o en un `SKILL.md` | Editar la skill o reemplazar el dato por un enlace ([skill-contract.md](../_shared/skill-contract.md)) |
| Estado del hallazgo | Toda remediación de un `AUD-*` | Actualizar el tracker (ver ciclo de estados) |

**Ciclo de estados de un hallazgo.** Los snapshots en `docs/audits/<fecha>/` son inmutables, así que el estado vigente de cada hallazgo vive fuera de ellos: en un issue (GitHub o Linear) cuyo título comienza con el ID `AUD-*`.

```text
OPEN ──► PLANNED ──► IN_PROGRESS ──► VERIFIED ──► CLOSED
  │                       │              │
  └──► ACCEPTED_RISK      └──────────────┴──► REOPENED ──► IN_PROGRESS
```

| Estado | Significado | Evidencia mínima |
| :--- | :--- | :--- |
| `OPEN` | Emitido por una auditoría | Snapshot fechado con el hallazgo |
| `PLANNED` | Tiene plan de cambio aprobado | `change-plan` enlazado |
| `IN_PROGRESS` | Rama o PR abierto | Rama o PR enlazado |
| `VERIFIED` | Fix integrado con test de regresión | Commit en `main` + test que falla sin el fix |
| `CLOSED` | Verificado en el entorno afectado | Release promovido o evidencia de runtime; si no hay acceso, permanece `VERIFIED` |
| `REOPENED` | El test de regresión falló o el defecto reapareció | Run de CI o auditoría delta |
| `ACCEPTED_RISK` | Se decide no remediar | Justificación y responsable en el issue |

`repo-maintenance delta` compara la auditoría nueva contra los hallazgos en estado distinto de `CLOSED` y `ACCEPTED_RISK`.

---

## Flujo Canónico de `full-audit` en `/repo-lifecycle`

Cuando se invoca una auditoría integral completa (`full-audit`), `repo-lifecycle` ejecuta de forma secuencial y estructurada el flujo canónico de 16 etapas sin duplicar análisis especializados:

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

> [!NOTE]
> **Higiene de Archivos Temporales (Etapa 14 y Cierre):**
> La gestión de artefactos temporales y working tree limpio se rige por la regla transversal [repository-hygiene.md](../../rules/repository-hygiene.md):
> `Operación ➔ Artefactos efímeros en tmp/ ➔ Limpieza oportuna ➔ git status --short sin sorpresas fuera de tmp/`.

---

## Dominio: Higiene de Configuración y Archivos de Exclusión (`configuration-hygiene`)

La gobernanza de archivos de exclusión y configuración (`*.ignore`) está **centralizada
en `repo-lifecycle`**. No existe una skill separada `repo-ignore`; `repo-lifecycle`
orquesta este análisis y convoca a las skills especializadas (`repo-quality`,
`repo-security`, `repo-docs`) según el aspecto evaluado.

**La normativa completa del dominio reside en
[`references/configuration-hygiene.md`](references/configuration-hygiene.md)** y comprende:

1. Detección dinámica de archivos de exclusión, sin lista fija hardcodeada.
2. Las diez dimensiones de análisis requeridas por archivo detectado.
3. Protocolo de seguridad para `.gitignore` y `.gitleaksignore`.
4. Protocolo de `.dockerignore` y protección contractual del build.
5. Taxonomía de 5 estados de clasificación y modelo de evidencia estructurada.
6. Guardarraíles obligatorios: ninguna eliminación automática durante `full-audit`.

`repo-lifecycle` conserva la **orquestación** de este dominio: incluirlo como etapa 11 del
`full-audit`, consolidar sus hallazgos en el reporte final y respetar la prevalencia de
`REVIEW` ante impacto incierto. El detalle operativo reside en el reference citado.

---

## Demarcación Estricta de Responsabilidades entre Skills

La frontera detallada de cada una de las 10 áreas/skills coordinadas por `repo-lifecycle` (`repo-lifecycle`, `repo-quality`, `repo-security`, `repo-testing`, `repo-docs`, `repo-pr`, `repo-release`, `repo-maintenance`, auditoría interna del catálogo de skills y `repo-tool-exec`) reside en [`references/skills-demarcation.md`](references/skills-demarcation.md).

Resumen de contratos clave:

- `repo-lifecycle` es el único orquestador y centraliza `configuration-hygiene` (etapa 11).
- `repo-pr` consume el template real y ejecuta `npm run pr:validate` pre y post publicación.
- `project-skill-audit` (AAS) se admite únicamente como `APPROVED_REFERENCE` vía `scripts/aas-governance.ts`.
- Ninguna skill de análisis modifica archivos sin orden explícita ni duplica responsabilidades de otra skill.

---

## Estructura del Reporte Consolidado (`## Configuration Hygiene`)

Todo reporte de `full-audit` incluye obligatoriamente la sección `## Configuration Hygiene`
con las siete subsecciones definidas en [report-template.md](../_shared/report-template.md) §5.
La normativa de cada subsección reside en
[`references/configuration-hygiene.md`](references/configuration-hygiene.md).

---

## Despacho Condicional por Tipología de Cambio

No todas las skills son obligatorias para todos los cambios. Las skills y gates a ejecutar
por dominio residen **exclusivamente** en la tabla §4 de
[change-impact-matrix.md](../_shared/change-impact-matrix.md), única fuente de verdad del
despacho. Esta skill no mantiene una copia para evitar que ambas diverjan.

El cambio puramente documental conserva su *Fast Track*: `impact → docs → lint:md → pr`,
exento de builds, tests de aplicación y contenedores.

---

## Motor de Change Impact Analysis y DAG Dinámico de CI

`repo-lifecycle` gobierna el contrato declarativo [`.github/ci-impact.yaml`](../../../.github/ci-impact.yaml) y ejecuta el motor determinista [`scripts/detect-change-impact.ts`](../../../scripts/detect-change-impact.ts):

1. **Nivel Always:** Controles no negociables (escaneo de secretos y gobernanza de PR) que corren en todo Pull Request, incluidos los puramente documentales. Se implementan en `applyAlwaysTriggers()` y se aplican en los cuatro caminos de retorno del motor.
2. **Nivel Global:** Alteraciones en archivos transversales activan validación integral de todos los dominios. El conjunto canónico de rutas globales es el bloque `global.paths` de [`.github/ci-impact.yaml`](../../../.github/ci-impact.yaml). La lista se consulta en ese archivo; no se replica aquí para que no diverja.
   > [!IMPORTANT]
   > `scripts/**` **no** es global en bloque: los scripts se clasifican de forma **individual** por dominio. La entrada de los `*.ignore` como "Nivel Global" en [change-impact-matrix.md](../_shared/change-impact-matrix.md) describe los *gates y skills a ejecutar*, no el disparador del motor. Esta clasificación granular es deliberada y más eficiente; ante un script no clasificado aplica la política fail-closed.
3. **Nivel Condicional:** Modificaciones acotadas disparan únicamente los Quality Gates y pipelines afectados (Fast Track documental, suites de backend, empaquetado Helm, etc.).
4. **Política Fail-Closed (Unknown):** Si el análisis no puede determinar con certeza el impacto de una ruta, se inhibe la optimización y se despacha Full CI.

---

## Modos de Operación

- **Full-Audit:** Ciclo completo de 16 etapas desde inventario inicial hasta reporte consolidado, incluyendo `configuration-hygiene`.
- **Full:** Ciclo completo desde contexto y auditoría integral hasta release y mantenimiento.
- **Fast:** Validación rápida de cambios acotados (`repo-context` + `repo-impact` + gates de dominio).
- **Change:** Modo estándar para desarrollo de features o correcciones de bugs (fases 2 a 6: `repo-impact` → `repo-fix`/`repo-refactor` → actualizar → `repo-docs` → depurar → `repo-pr`).
- **Update:** Fase 4 aislada: recorre la tabla de artefactos derivados y actualiza el estado de los hallazgos remediados.
- **Release:** Preparación formal de corte de versión y actualización GitOps (`repo-release`).
- **Maintenance:** Evaluación periódica de salud, higiene y backlog (`repo-maintenance`).

## Evaluación de Frescura de Auditorías

Al procesar el baseline fechado más reciente, `repo-lifecycle` debe ejecutar
[`scripts/audit-freshness.ts`](scripts/audit-freshness.ts) y comparar sus metadatos con
el `HEAD`, `package.json`, `infra/helm/pokedex/Chart.yaml` y las revisiones GitOps vigentes:

```bash
npx tsx .agents/skills/repo-lifecycle/scripts/audit-freshness.ts [docs/audits/<fecha>/baseline.md]
```

Sin argumento evalúa el baseline más reciente. Para que el parser lo lea, el baseline debe
declarar los metadatos de la sección *Identificación* de
[report-template.md](../_shared/report-template.md).

- **`CURRENT`**: todos los valores coinciden exactamente.
- **`AUDIT_STALE`**: el commit diverge, falta metadata o difiere una versión declarada.
- Las diferencias de aplicación, Chart y GitOps se reportan como evidencia adicional.
- `AUDIT_STALE` es informativo y **no bloqueante**: un snapshot fechado nunca se
  reescribe para aparentar vigencia ni se utiliza como SSOT del repositorio.

---

## Referencias Compartidas

- **Contrato de Impacto CI:** [ci-impact.yaml](../../../.github/ci-impact.yaml)
- **Metodología Base:** [methodology.md](../_shared/methodology.md)
- **Política de Idioma:** [language-policy.md](../_shared/language-policy.md)
- **Modelo de Estados:** [state-model.md](../_shared/state-model.md)
- **Matriz de Impacto:** [change-impact-matrix.md](../_shared/change-impact-matrix.md)
- **Planes de Cambio:** [change-plan.md](../_shared/change-plan.md)
- **Quality Gate de Markdown:** [markdown-quality.md](../_shared/markdown-quality.md)
- **Plantilla de Reporte:** [report-template.md](../_shared/report-template.md)
- **Referencias Externas Aprobadas (AAS):** para auditoría del catálogo de habilidades y prevención de sobre-gobernanza, consultar `project-skill-audit` en [aas-references.md](../_shared/aas-references.md).
