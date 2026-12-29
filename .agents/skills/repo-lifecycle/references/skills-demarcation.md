# Demarcación Estricta de Responsabilidades entre Skills

Este documento detalla la frontera operativa de cada skill coordinada por [`repo-lifecycle`](../SKILL.md) para evitar duplicaciones y mantener límites arquitectónicos claros:

1. **`repo-lifecycle` (Orquestación, Full-Audit & Consolidación):**
   - Decide el flujo general, el orden de invocación y coordina el ciclo de vida completo.
   - Centraliza el dominio de **`configuration-hygiene`** integrando la auditoría de todos los archivos `*.ignore`.
   - Consolida los hallazgos de todas las skills en el reporte final.
2. **`repo-quality` (Quality Gates Técnicos y Formato):**
   - Ejecuta y audita linters (`npm run lint`, `typecheck`), formateo y la inspección/ejecución de [`.pre-commit-config.yaml`](../../../../.pre-commit-config.yaml).
   - Valida la sintaxis y formateo de archivos de configuración cuando corresponda.
   - Genera evidencias estructuradas diferenciando `EXECUTED_SUCCESS`, `EXECUTED_FAILED`, `NOT_AVAILABLE_LOCAL`, `NOT_APPLICABLE` o `NOT_EXECUTED`.
3. **`repo-security` (Superficie de Seguridad y DevSecOps):**
   - Analiza implicancias de seguridad de las exclusiones (riesgo de enmascarar secretos o código no auditado).
   - Audita a fondo las excepciones de `.gitleaksignore` y `.trivyignore` bajo principios Zero-Trust.
   - Evalúa secretos, SAST, SBOM, Cosign, SLSA y políticas de clúster Kubernetes.
4. **`repo-testing` (Estrategia y Gobernanza Multidimensional de Pruebas):**
   - Evalúa cobertura, duplicación, valor, velocidad, estabilidad y relación fáctica con el código fuente.
   - Aplica la taxonomía de 12 estados (`KEEP`, `KEEP_IMPROVE`, `DUPLICATE`, `REDUNDANT`, `OBSOLETE`, `BROKEN`, `FLAKY`, `SLOW`, `MOVE`, `MERGE`, `DELETE`, `REVIEW`).
   - Diferencia Application Tests de Policy-as-Test y detecta antipatrones (God Test Files, asertos vacíos, dependencias temporales/externas).
5. **`repo-docs` (Ciclo de Vida, Gobernanza e Integridad Documental):**
   - Responsable de ejecutar el ciclo de vida documental completo conforme a [documentation-governance.md](../../../rules/documentation-governance.md) y su contrato declarativo (`documentation-contract.yaml`): límites (*boundaries*), presupuestos (*budgets*), inventario, clasificación en 7 estados, validación cruzada fáctica contra código/configuración/IaC/GitOps, remediación activa, depuración de referencias huérfanas y Markdown Quality Gate (`npm run lint:md`).
   - Evalúa si cambios en archivos `.ignore` generan drift con la documentación funcional.
   - Delega la autoría especializada en `adr-manager` (ADRs) y `crafting-effective-readmes` (redacción y mejora editorial de READMEs raíz y satélite), ambas subordinadas a `documentation-governance.md`.
6. **`repo-pr` (Preparación y Gate de Pull Request):**
   - Descubre dinámicamente el PR Template real del repositorio ([`.github/pull_request_template.md`](../../../../.github/pull_request_template.md)) como única Fuente de Verdad.
   - Aplica el contrato determinista `scripts/validate-pr-body.ts` (`npm run pr:validate`) con compuertas bloqueantes pre-publicación (`tmp/pr-body.md`) y post-publicación (`--remote`), asegurando que todos los encabezados del template se preserven (`template headings ⊆ PR headings`) sin estructuras sustitutas.
   - Consume las evidencias consolidadas por `repo-lifecycle` y las skills de dominio para el PR Readiness Gate.
   - Redacta el título, descripción y checklists en español ([language-policy.md](../../_shared/language-policy.md)). No realiza auditorías completas redundantes.
7. **`repo-release` (Gobernanza de Release y Promoción):**
   - Gobierna la transición de los cuatro niveles: `MAIN` → `RELEASE` → `GITOPS` → `RUNTIME`.
8. **`repo-maintenance` (Higiene de Tooling, Scripts y Cleanup):**
   - Ejecuta la fase 6 (*Depurar*) aplicando el [protocolo único de depuración](../../_shared/cleanup-protocol.md) a scripts, utilidades y artefactos obsoletos, con la taxonomía de 8 estados.
9. **Auditoría del Catálogo de Skills (capacidad interna de `repo-lifecycle`):**
   - Verifica que las skills reflejen fielmente las capacidades activas del repositorio sin desfases ni solapamiento de atribuciones.
   - Contrasta los nombres de skills contra los directorios reales de `.agents/skills/` y contra los comandos documentados, para detectar referencias huérfanas.
   - Declara el vocabulario de estado empleado según el registro canónico de [`state-model.md`](../../_shared/state-model.md) §3.
10. **`repo-tool-exec` (Resolución y Ejecución Reproducible de Herramientas):**
    - Resuelve y ejecuta de forma reproducible herramientas externas (binario local verificado o contenedor efímero de fallback en docker, podman o nerdctl) conforme a [`tool-catalog.yaml`](../../repo-tool-exec/references/tool-catalog.yaml).
    - No realiza orquestación del ciclo ni impone flujos; opera exclusivamente como resolvedor y ejecutor agnóstico de herramientas bajo demanda.
11. **`db-drizzle-ops` (Persistencia y Migraciones Drizzle ORM):**
    - Gobierna el esquema en `apps/backend/src/db/schema.ts`, la generación y linting de migraciones DDL (`npm run db:lint-migrations`) y la segregación de conexiones `DATABASE_URL` / `DIRECT_DATABASE_URL`.
12. **`k8s-gitops-validator` (Validación Ejecutable de Manifiestos K8s/Helm/Kyverno):**
    - Ejecuta validaciones declarativas con Kubeconform, Kube-Linter, Checkov y Kyverno (`repo-tool-exec` si faltan en local). Se diferencia de `repo-architecture`, que analiza coherencia sistémica, ADR Drift y trazado de rutas (`route-trace`).
13. **`devsecops-preflight` (Batería Pre-PR Multi-Dominio):**
    - Ejecuta la lista de verificación técnica completa antes de abrir un PR con *Full Gate*. Está subordinada a [`change-impact-matrix.md`](../../_shared/change-impact-matrix.md): no sustituye el *Fast Track* documental ni el gate de template de `repo-pr`.
14. **`repo-context` (Contexto Operativo):** Construye y sintetiza el estado técnico verificable desde las SSOT antes de cualquier análisis.
15. **`repo-audit` (Fase 1, Read-Only):** Superficie de invocación de auditoría (`quick`, `full`, `delta`); delega en las skills de dominio y nunca modifica archivos.
16. **`repo-impact` (Fase 2, Matriz de Cambios):** Calcula radio de impacto, referencias inversas y gates requeridos antes de editar.
17. **`repo-fix` vs `repo-refactor` (Fase 3, Ejecución):** `repo-fix` remedia defectos alterando comportamiento observable (test que falla primero y trazabilidad `AUD-*`); `repo-refactor` reorganiza código preservando contratos.
18. **`repo-architecture` (Coherencia Sistémica & `route-trace`):** Evalúa límites del monorepo, `ADR Drift` y trazado de rutas extremo a extremo por entorno.
19. **`repo-ci` (Topología CI/CD):** Audita y optimiza workflows de GitHub Actions, permisos, DAG de `ci-impact` y herramientas invocadas por CI.
20. **`repo-dependencies` (Ciclo de Vida de Dependencias):** Gobierna `package.json`, lockfile, `overrides`, CVEs y dependencias huérfanas.
21. **`repo-metrics` (Telemetría Auxiliar):** Reporta métricas evolutivas (LOC, churn, cobertura, tiempos de CI) sin sustituir gates bloqueantes.
22. **`repo-modernize` (Evaluación de Modernización):** Evalúa migraciones de runtime, frameworks o tooling bajo costo, riesgo y beneficio.
23. **`adr-manager` & `crafting-effective-readmes` (Autoría Especializada):** Subordinadas a `repo-docs` y `documentation-governance.md` para ADRs inmutables y READMEs por audiencia.
