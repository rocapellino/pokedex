# Referencia Oficial del CLI Canónico con Taskfile (`Taskfile.yaml`)

## 1. Principio Rector: `task --list` como Interfaz Oficialmente Soportada

Conforme a la decisión arquitectónica [ADR-020](../decisions/ADR-020-unified-deployment-governance-and-script-retirement.md) (que consolida el ciclo de vida de aliases de ADR-026), el proyecto consolida **`Taskfile.yaml`** y los módulos de `taskfiles/*.yaml` como el único orquestador canónico de operaciones, compilación, pruebas, infraestructura y entrega continua.

La interfaz oficialmente soportada para el descubrimiento dinámico, documentación contextual e inspección de tareas disponibles es:

```bash
task --list
# o simplemente:
task
```

Al invocar `task` sin argumentos, se ejecuta de forma predeterminada `task --list`, presentando el catálogo estandarizado con la descripción funcional de cada comando disponible.

---

## 2. Catálogo de Comandos Canónicos Oficialmente Soportados

El catálogo refleja las **144 tareas canónicas** declaradas en [`Taskfile.yaml`](../../Taskfile.yaml) y [`taskfiles/`](../../taskfiles/).

| Dominio | Tarea Canónica | Propósito / Acción |
| :--- | :--- | :--- |
| **Descubrimiento** | `task` (`default`) / `task --list` | Muestra el catálogo de tareas disponibles (`task --list`). |
| **Gestión Monorepo** | `task install` | Instala dependencias del monorepo de forma limpia y reproducible con `npm ci`. |
| **Desarrollo** | `task dev` | Inicia el servidor Pokédex Full-Stack en modo desarrollo con recarga automática. |
| **Compilación** | `task build` | Compila y empaqueta el servidor TypeScript con esbuild y el frontend con Vite. |
| | `task build:backend` | Compila y empaqueta el servidor TypeScript con esbuild. |
| | `task build:frontend` | Compila y empaqueta el frontend con Vite. |
| **Producción** | `task start` | Ejecuta el bundle de producción compilado (`npm start`). |
| **Validación y QA** | `task validate` | Ejecuta todas las validaciones obligatorias del proyecto (`lint`, `typecheck`, `build`, `test`, `fuzzing`). |
| | `task typecheck` | Ejecuta únicamente la verificación estricta de tipos de TypeScript (`tsc --noEmit`). |
| | `task lint` | Ejecuta linting y validación de tipos en backend, frontend y raíz. |
| | `task lint:changed` | Ejecuta linting rápido con Biome únicamente sobre los archivos modificados respecto a `main`. |
| | `task lint:config` | Ejecuta Actionlint (con ShellCheck embebido) sobre los workflows mediante Docker. |
| | `task lint:md` | Valida la calidad y consistencia de la documentación Markdown con markdownlint (0 errores `MDxxx`). |
| | `task lint:md:fix` | Aplica autocorrección de formato a la documentación Markdown con markdownlint. |
| | `task lint:kube` | Valida la conformidad y buenas prácticas de seguridad en manifiestos y Charts de Helm con Kube-Linter. |
| | `task lint:checkov` | Auditoría estática de seguridad en Infraestructura como Código (IaC) con Checkov. |
| | `task lint:ignore` | Audita higiene y seguridad de archivos `.*ignore`. |
| | `task lint:ignore:strict` | Audita higiene y seguridad de archivos `.*ignore` en modo estricto. |
| | `task lint:yaml` | Valida convención de extensión `.yaml` en el monorepo. |
| | `task lint:yaml:strict` | Valida convención de extensión `.yaml` en modo estricto. |
| | `task lint:ruleset` | Valida paridad del ruleset declarativo con GitHub live. |
| | `task docs:validate` | Valida enlaces relativos, presupuestos y gobernanza documental. |
| | `task pre-commit` | Ejecuta los hooks de pre-commit localmente o en contenedor efímero reproducible. |
| | `task sonar` | Ejecuta SonarScanner localmente mediante contenedor Docker. |
| | `task audit` | Auditoría de calidad, duplicación de código y deuda técnica con SonarQube. |
| | `task tool:exec` | Ejecuta una herramienta del catálogo declarativo (local o contenedor efímero). |
| | `task evals` | Ejecuta la suite de evaluaciones conductuales para agentes de IA (`.agents/evals/`). |
| **Testing y Rendimiento** | `task test` | Ejecuta las pruebas unitarias y validaciones de tipos. |
| | `task test:unit` | Ejecuta las pruebas unitarias aisladas de aplicación. |
| | `task test:integration` | Ejecuta las pruebas de integración de API, base de datos y servicios. |
| | `task test:fuzz` | Ejecuta la suite dinámica de API Fuzzing y resiliencia DAST. |
| | `task test:security` | Ejecuta las pruebas de políticas de seguridad, pentest y contratos de hardening. |
| | `task test:contracts` | Ejecuta los contratos de repositorio: ADR, gobernanza documental, entrega y observabilidad. |
| | `task test:gitops` | Ejecuta las pruebas de contratos de GitOps y despliegue. |
| | `task test:surface` | Valida la consistencia e inventario de la superficie de pruebas (`test-surface`). |
| | `task test:e2e` | Ejecuta las pruebas E2E multi-dispositivo con Playwright. |
| | `task test:a11y` | Ejecuta la auditoría automatizada de accesibilidad WCAG con Axe-core. |
| | `task test:coverage` | Ejecuta la suite de pruebas unitarias y genera reporte de cobertura LCOV. |
| | `task perf` | Ejecuta pruebas de rendimiento y estrés con k6. |
| | `task perf:lighthouse` | Ejecuta la auditoría de rendimiento y Web Vitals con Lighthouse CI. |
| **Entorno Local** | `task network` | Asegura la existencia de la red compartida `monitoring-net`. |
| | `task dev:compose` | Perfil Rápido: Levanta stack de desarrollo interactivo con Docker Compose. |
| | `task dev:compose:down` | Perfil Rápido: Detiene stack interactivo de Docker Compose. |
| | `task dev:catalog:generate` | Regenera el catálogo nacional completo de Pokémon desde PokeAPI (`pokemon-catalog.full.json`). |
| | `task dev:verify` | Valida la disponibilidad de los servicios locales (`healthz`, `readyz` y frontend Web). |
| | `task dev:k8s:up` | Perfil Kubernetes: Crea clúster Kind local y despliega Helm chart idéntico a producción. |
| | `task dev:k8s:down` | Perfil Kubernetes: Destruye el clúster Kind local. |
| | `task dev:k8s:status` | Perfil Kubernetes: Consulta estado de pods, servicios e ingress en `pokemon-app`. |
| | `task dev:k8s:calico` | Perfil Kubernetes: Instala Calico CNI en Kind para validación local de plano de datos de NetworkPolicies. |
| **Worktrees (Gobernanza Git)** | `task worktree:create` | Crea un Git worktree canónico bajo `../.worktrees/<repo-slug>/`. |
| | `task worktree:cleanup` | Retira de forma segura un worktree gobernado o no canónico. |
| | `task worktree:list` | Lista los Git worktrees registrados y su estado de cumplimiento. |
| | `task worktree:doctor` | Diagnostica worktrees fuera de política y referencias huérfanas. |
| | `task worktree:prune` | Limpia referencias huérfanas de worktrees eliminados en Git. |
| **Base de Datos (Drizzle ORM)** | `task db:generate` | Genera una nueva migración DDL declarativa con Drizzle Kit. |
| | `task db:migrate` | Aplica migraciones Drizzle contra `DIRECT_DATABASE_URL` (PostgreSQL 5432). |
| | `task db:studio` | Abre Drizzle Studio para inspección visual del esquema local. |
| | `task db:lint-migrations` | Valida higiene de migraciones SQL y protocolo Expand-Contract (índices concurrentes sin bloqueo). |
| **Cliente Móvil (Flutter)** | `task mobile:doctor` | Ejecuta `flutter doctor` y verifica disponibilidad de Flutter y Dart para `apps/mobile`. |
| | `task mobile:pub-get` | Instala dependencias Dart/Flutter de `apps/mobile` (`flutter pub get`). |
| | `task mobile:analyze` | Ejecuta análisis estático de Dart/Flutter en `apps/mobile` (`flutter analyze`). |
| | `task mobile:format-check` | Verifica formato estándar de Dart en `apps/mobile` (`dart format`). |
| | `task mobile:test` | Ejecuta pruebas unitarias y de widgets de `apps/mobile` (`flutter test`). |
| | `task mobile:build:android` | Compila el APK de depuración de `apps/mobile` para Android (`flutter build apk --debug`). |
| | `task mobile:clean` | Limpia artefactos de compilación Flutter en `apps/mobile`. |
| **Infraestructura (OpenTofu)** | `task infra:fmt` | Verifica el formato canónico en todos los entornos y módulos de OpenTofu. |
| | `task infra:validate` | Valida la sintaxis de todos los entornos de OpenTofu (Proxmox + Cloud Template + Lab). |
| | `task infra:plan:proxmox` | Ejecuta `tofu plan` para el entorno on-premise Proxmox VE. |
| | `task infra:apply:proxmox` | Aplica la infraestructura en Proxmox VE con OpenTofu. |
| | `task infra:plan:lab` | Ejecuta `tofu plan` para el entorno de pruebas y laboratorio (Lab). |
| | `task infra:apply:lab` | Aplica la infraestructura en el entorno de laboratorio (Lab). |
| **Automatización (Ansible)** | `task ansible:syntax` | Valida la sintaxis de todos los playbooks y roles de Ansible. |
| | `task ansible:prepare` | Aprovisiona la configuración base, runtime de contenedores y tuning en hosts. |
| | `task ansible:harden` | Aplica el hardening de seguridad y reglas de firewall UFW en hosts. |
| | `task ansible:validate` | Ejecuta comprobaciones de auditoría y compliance de hosts sin alterar estado. |
| | `task k3s:setup:proxmox` | Ejecuta el playbook de Ansible para aprovisionar K3s y Cilium CNI opcional en Proxmox VE (`setup_k3s.yaml`). |
| | `task vault:setup:proxmox` | Ejecuta el playbook de Ansible para provisionar e inicializar Vault CE en Proxmox (`setup_vault.yaml`). |
| **Empaquetado (Helm)** | `task helm:lint` | Valida la sintaxis y buenas prácticas del Chart de Helm con linter. |
| | `task helm:template` | Renderiza los manifiestos de Kubernetes generados por el Chart de Helm. |
| | `task helm:template:prod` | Renderiza los manifiestos de Kubernetes con el perfil de producción (`values.prod.yaml`). |
| | `task helm:template:dev` | Renderiza los manifiestos de Kubernetes con el perfil de desarrollo local (`values.dev.yaml`). |
| | `task helm:template:proxmox` | Renderiza los manifiestos de Kubernetes de pre-prod en Proxmox (ADR-030). |
| | `task helm:template:cloud` | Renderiza el blueprint prod cloud (`values.yaml` + `values.prod.yaml` + `gitops/environments/cloud`, ADR-030). |
| | `task helm:package` | Empaqueta el Chart de Helm en un archivo `.tgz` listo para distribución. |
| **Kubernetes Runtime** | `task k8s:up` | Despliega o actualiza la plataforma en Kubernetes mediante Helm 4 (bootstrap/emergencia, bypass de GitOps). |
| | `task k8s:down` | Desinstala el release de Helm `pokedex` del namespace `pokemon-app` (bootstrap/emergencia). |
| | `task k8s:status` | Muestra el estado de Pods, Servicios, HPA e Ingress en Kubernetes. |
| | `task k8s:seed` | Ejecuta el Job idempotente de siembra masiva de Pokémon en Kubernetes (dev/bootstrap). |
| | `task k8s:test` | Ejecuta pruebas de salud e integración sobre los pods y servicios de Kubernetes. |
| | `task k8s:port-forward:web` | Inicia port-forwarding local hacia el frontend Web (`http://localhost:8080`). |
| | `task k8s:port-forward:api` | Inicia port-forwarding local hacia la API backend (`http://localhost:3000`). |
| | `task k8s:logs:api` | Muestra y sigue los logs en tiempo real del pod backend API. |
| | `task k8s:logs:web` | Muestra y sigue los logs en tiempo real del pod frontend Web (Nginx). |
| | `task k8s:logs:db` | Muestra y sigue los logs en tiempo real del pod PostgreSQL. |
| | `task k8s:rollout-restart` | Aplica un reinicio progresivo (`rollout restart`) a los pods de la app para cargar secretos de Vault. |
| | `task k8s:verify-vault` | Valida la arquitectura de Vault CE y la sincronización con External Secrets Operator (ESO). |
| **Bootstrap de Plataforma** | `task platform:eso:install` | Instala External Secrets Operator (chart fijado) con la ServiceAccount que espera el `ClusterSecretStore`. |
| | `task platform:eso:vault-store` | Publica la CA de Vault y aplica el `ClusterSecretStore` de pre-prod (`VAULT_CA=/ruta/vault-ca.crt`). |
| | `task platform:argocd:install` | Instala ArgoCD (manifiesto oficial con validación criptográfica SHA256) en el namespace `argocd`. |
| | `task platform:bootstrap:preprod` | Bootstrap completo de GitOps en pre-prod: ESO + `ClusterSecretStore` + ArgoCD + health checks + App-of-Apps. |
| **GitOps (ArgoCD)** | `task gitops:apps:root` | Aplica la aplicación raíz de ArgoCD según el patrón canónico App-of-Apps (ADR-003). |
| | `task gitops:health-checks` | Aplica los Custom Health Checks de ArgoCD para evaluación de CRDs (ADR-003). |
| | `task gitops:pin` | Actualiza el `targetRevision` en manifiestos de ArgoCD (`TAG=vX.Y.Z`). |
| | `task gitops:pin:check` | Audita la paridad y validez del `targetRevision` entre las aplicaciones de ArgoCD. |
| | `task gitops:sync:preprod` | Sincroniza la aplicación ArgoCD de pre-prod en Proxmox VE (ADR-030). |
| | `task gitops:bootstrap:proxmox` | Aplica directamente la Application de pre-prod en Proxmox (bootstrap/emergencia, ADR-030). |
| | `task gitops:sync:cloud` | Sincroniza la aplicación ArgoCD de prod cloud (blueprint inactivo, requiere clúster activado, ADR-030). |
| | `task gitops:bootstrap:cloud` | Aplica `app-cloud.yaml` para activar deliberadamente el blueprint prod cloud (GITOPS-001, ADR-030). |
| | `task gitops:status` | Consulta el estado de sincronización y salud de las aplicaciones ArgoCD. |
| | `task gitops:verify-parity` | Valida la paridad de digest criptográfico entre entornos GitOps (Pre-prod Proxmox, Cloud Blueprint y Helm Prod). |
| | `task gitops:verify-parity:strict` | Valida la paridad mediante renderizado obligatorio con `helm template` (modo estricto sin fallback para CI). |
| **Observabilidad y Monitoreo** | `task monitoring:grafana-cloud:install` | Despliega el stack de telemetría de Grafana Cloud (Grafana Alloy unificado) en Kubernetes. |
| | `task monitoring:grafana-cloud:status` | Muestra el estado de los pods y DaemonSets de Grafana Cloud en el namespace `monitoring`. |
| | `task monitoring:grafana-cloud:uninstall` | Desinstala el release de Grafana Cloud `k8s-monitoring`. |
| | `task monitoring:dev:status` | Muestra el estado de salud de los recolectores locales de observabilidad (Alloy, cAdvisor). |
| | `task monitoring:dev:logs` | Muestra los registros en tiempo real del agente Grafana Alloy. |
| **Disaster Recovery (DR)** | `task dr:drill` | Ejecuta un simulacro automatizado de Disaster Recovery y restauración en seco (Dry-Run). |
| | `task dr:verify` | Verifica criptográficamente el último backup real (`.sql.gz.enc`) y su restauración. |
| | `task dr:drill:e2e` | Ejecuta el simulacro de Disaster Recovery end-to-end midiendo las 11 métricas contractuales. |
| | `task dr:gdrive:backup:dev` | Ejecuta el volcado local de PostgreSQL y lo sincroniza a Google Drive con Docker Compose (Alternativa A). |
| | `task dr:gdrive:sync:dev` | Sincroniza el directorio local `./backups` hacia Google Drive con Rclone en Docker Compose. |
| | `task dr:gdrive:setup:proxmox` | Aprovisiona el cliente Rclone y el temporizador Systemd en el host Proxmox VE (Alternativa B). |
| **Seguridad y Egress L7** | `task security` | Ejecuta análisis de vulnerabilidades en dependencias (`npm audit`). |
| | `task secrets:scan` | Escanea el repositorio en busca de secretos expuestos con Gitleaks. |
| | `task secrets:audit-rotation` | Audita la configuración de rotación de credenciales, `refreshInterval` y Stakater Reloader (ADR-005). |
| | `task security:egress` | Ejecuta las pruebas automatizadas de política de egress L7 Anti-SSRF (`CiliumNetworkPolicy`). |
| | `task security:egress:probe` | Ejecuta la sonda activa de seguridad y filtrado de egress L7. |
| **Retención (GHCR y Tags)** | `task ghcr:retention` | Aplica la política de retención en GHCR conservando estrictamente las últimas 3 versiones. |
| | `task ghcr:retention:dry-run` | Inspecciona las versiones en GHCR y simula la purga sin mutaciones (Dry-Run). |
| | `task tags:retention` | Aplica la política de retención jerárquica de tags en GitHub (Opción B: SemVer Major/Minor/Patch). |
| | `task tags:retention:dry-run` | Inspecciona los tags remotos en GitHub y simula la purga sin mutaciones (Dry-Run). |
| **CI, PR y Gobernanza** | `task ci:impact` | Calcula el grafo de impacto de cambios y el DAG dinámico de validaciones de CI. |
| | `task pr:prepare` | Genera automáticamente el borrador de PR Body en `tmp/pr-body.md` en UTF-8 con la tabla de impacto resuelta. |
| | `task pr:validate` | Valida contractualmente un cuerpo de PR local (`--body`) o remoto (`--remote`) contra `.github/pull_request_template.md`. |
| | `task governance:audit-scripts` | Audita la gobernanza de scripts de despliegue y valida la lista blanca de scripts autorizados (ADR-020). |
| **Sincronización Linear** | `task linear:sonar-sync` | Sincroniza el estado de SonarCloud y genera tickets en Linear ante Quality Gate fallido o vulnerabilidades. |
| | `task linear:security-sync` | Sincroniza alertas de seguridad de GitHub (Dependabot, CodeQL, Secret Scanning) hacia Linear. |
| **Gobernanza MCP** | `task mcp:validate` | Valida la integridad del catálogo, esquema y políticas de seguridad MCP. |
| | `task mcp:scan` | Escanea el catálogo `.mcp/` bajo políticas Zero-Trust, prevención de Tool Poisoning y RCE. |
| | `task mcp:generate` | Genera configuraciones reproducibles e idempotentes para todos los clientes MCP. |
| | `task mcp:generate:check` | Verifica que las configuraciones de los clientes estén sincronizadas con el registro. |
| | `task mcp:setup` | Prepara el entorno local de MCP y audita variables requeridas sin exponer secretos. |
| | `task mcp:doctor` | Diagnostica de forma segura el estado de conectividad, clientes y herramientas MCP. |
| | `task mcp:test` | Ejecuta la suite integral de pruebas unitarias, de contratos y seguridad MCP. |

---

## 3. Aliases Retirados

Los aliases legados de compatibilidad (`ts:*`, `tofu:*`, `docker:*`, `deploy:proxmox` y `gitops:sync:proxmox`)
se retiraron de forma definitiva de `Taskfile.yaml` en `v1.76.0` y `v1.94.1`. El ciclo de retiro en cuatro fases
está registrado en [ADR-020](../decisions/ADR-020-unified-deployment-governance-and-script-retirement.md) y
[`tests/security/iac_baseline_security.test.ts`](../../tests/security/iac_baseline_security.test.ts) impide que
vuelvan a declararse. La tabla de equivalencias de la migración se conserva en el historial de Git de este
documento; la interfaz soportada es exclusivamente el catálogo de la sección 2.
