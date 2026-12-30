# 🛠️ Catálogo de Herramientas y Stack Tecnológico DevSecOps

Este documento describe formalmente todas las tecnologías, frameworks, utilidades y servicios integrados en el ciclo de vida del proyecto **Pokédex** (Desarrollo, CI/CD, Seguridad de la Cadena de Suministro, Infraestructura y Observabilidad).

---

## 📑 Índice

1. [Diagrama de Flujo del Ecosistema de Herramientas](#1-diagrama-de-flujo-del-ecosistema-de-herramientas)
2. [Matriz Exhaustiva de Herramientas del Proyecto](#2-matriz-exhaustiva-de-herramientas-del-proyecto)
   - [2.1. Core, Backend & Runtime](#21-core-backend--runtime)
   - [2.2. Frontend Web & Cliente Móvil](#22-frontend-web--cliente-móvil)
   - [2.3. Persistencia, Caché & Connection Pooling](#23-persistencia-caché--connection-pooling)
   - [2.4. Inteligencia Artificial Generativa](#24-inteligencia-artificial-generativa)
   - [2.5. Calidad de Código, Testing & Fuzzing](#25-calidad-de-código-testing--fuzzing)
   - [2.6. Seguridad & Supply Chain](#26-seguridad--supply-chain)
   - [2.7. Contenedores, Orquestación & GitOps](#27-contenedores-orquestación--gitops)
   - [2.8. Infraestructura como Código (IaC) & Virtualización](#28-infraestructura-como-código-iac--virtualización)
   - [2.9. Observabilidad & Monitoreo](#29-observabilidad--monitoreo)
   - [2.10. Automatización & Experiencia de Desarrollo (DX)](#210-automatización--experiencia-de-desarrollo-dx)
3. [Hoja de Ruta Tecnológica y Evoluciones Recomendadas](#3-hoja-de-ruta-tecnológica-y-evoluciones-recomendadas)
   - [3.1. Nuevas Herramientas y Librerías](#31-nuevas-herramientas-y-librerías)
   - [3.2. Mejoras en el Lenguaje y Tipado (TypeScript & JavaScript)](#32-mejoras-en-el-lenguaje-y-tipado-typescript--javascript)
   - [3.3. Evoluciones en la Arquitectura del Sistema](#33-evoluciones-en-la-arquitectura-del-sistema)

---

## 1. Diagrama de Flujo del Ecosistema de Herramientas

```mermaid
flowchart LR
    subgraph PLAN["1. Plan & Track"]
        LINEAR["📋 Linear\n(Tickets PEX-X)"]
        SLACK["💬 Slack\n(ChatOps & Alertas)"]
        LINEAR -. "Alertas automáticas" .-> SLACK
    end

    subgraph CODE["2. Code & Test"]
        TS["🟦 TypeScript 7.x\nNode.js 24 LTS"]
        ESBUILD["⚡ esbuild"]
        TASK["⚙️ Taskfile\n(go-task)"]
        TESTS["🧪 Node Test Runner\n(Suite Multi-nivel + Fuzzing)"]
    end

    subgraph SECURE_BUILD["3. Build & Supply Chain"]
        DOCKER["🐳 Docker 27+"]
        GITLEAKS["🔐 Gitleaks"]
        SEMGREP["🔍 Semgrep SAST"]
        DEP_REV["📦 Dependency Review"]
        TRIVY["🛡️ Trivy (SCA & SBOM)"]
        COSIGN["✍️ Cosign Keyless\n(Sigstore OIDC)"]
    end

    subgraph DEPLOY["4. GitOps & Admission"]
        GHCR["📦 GitHub Packages\n(ghcr.io)"]
        ARGO["☸️ ArgoCD"]
        HELM["⎈ Helm 4.3"]
        KYVERNO["🛡️ Kyverno 1.20+ Enforcer"]
        ESO["🔐 External Secrets Operator\n& HashiCorp Vault CE"]
    end

    subgraph RUNTIME["5. Runtime & Observe"]
        K8S["☸️ K8s 1.36+ / K3s"]
        PGB["🛡️ PgBouncer 1.25.2"]
        PG["🗄️ PostgreSQL 17"]
        REDIS["⚡ Valkey 8"]
        PROM["📊 Prometheus"]
        GRAFANA["📉 Grafana"]
        LOKI["📋 Grafana Loki"]
    end

    PLAN --> CODE --> SECURE_BUILD --> DEPLOY --> RUNTIME

    classDef plan fill:#3b82f6,stroke:#1d4ed8,color:#fff;
    classDef code fill:#6366f1,stroke:#4338ca,color:#fff;
    classDef sec fill:#ea580c,stroke:#c2410c,color:#fff;
    classDef dep fill:#10b981,stroke:#047857,color:#fff;
    classDef run fill:#0891b2,stroke:#0e7490,color:#fff;

    class PLAN plan;
    class CODE code;
    class SECURE_BUILD sec;
    class DEPLOY dep;
    class RUNTIME run;
```

---

## 2. Matriz Exhaustiva de Herramientas del Proyecto

### 2.1. Core, Backend & Runtime

| Herramienta | Versión | Rol Arquitectónico | Archivo / Configuración |
| :--- | :--- | :--- | :--- |
| **Node.js** | `24 LTS` | Runtime del servidor de aplicaciones backend | [`apps/backend/Dockerfile`](../../apps/backend/Dockerfile), [`package.json`](../../package.json) |
| **Express** | `5.x` | Framework HTTP para rutas REST, middlewares y validaciones | [`apps/backend/server.ts`](../../apps/backend/server.ts) |
| **TypeScript** | `7.x` | Lenguaje de tipado estático estricto y modelos de dominio | [`tsconfig.json`](../../tsconfig.json), [`apps/backend/src/types.ts`](../../apps/backend/src/types.ts) |
| **esbuild** | `0.28+` | Empaquetador ultrarrápido a formato ESM (`--format=esm`) para producción | [`apps/backend/package.json`](../../apps/backend/package.json) |

### 2.2. Frontend Web & Cliente Móvil

| Herramienta | Versión | Rol Arquitectónico | Archivo / Configuración |
| :--- | :--- | :--- | :--- |
| **TypeScript + Vite / HTML5 / CSS3** | `Vite 8 / TS 7` | Interfaz web MPA con TypeScript, sanitización DOMPurify y filtros | [`apps/frontend/`](../../apps/frontend) |
| **Nginx** | `1.31 Alpine` | Servidor web proxy inverso con gzip, cabeceras CSP y digest pinned | [`apps/frontend/nginx.conf`](../../apps/frontend/nginx.conf), [`apps/frontend/Dockerfile`](../../apps/frontend/Dockerfile) |
| **Flutter / Dart** | `Flutter 3.47.x / Dart 3.13+` | Cliente móvil multiplataforma Android e iOS sobre OpenAPI 3.1 (ADR-032) | [`apps/mobile/pubspec.yaml`](../../apps/mobile/pubspec.yaml) |

### 2.3. Persistencia, Caché & Connection Pooling

| Herramienta | Versión | Rol Arquitectónico | Archivo / Configuración |
| :--- | :--- | :--- | :--- |
| **PostgreSQL** | `17` | Base de datos ACID relacional con almacenamiento JSONB y Drizzle ORM (ADR-031) | [`apps/backend/src/services/db.ts`](../../apps/backend/src/services/db.ts), [`docker-compose.yaml`](../../docker-compose.yaml) |
| **PgBouncer** | `1.25.2` | Connection pooler transaccional en blueprint prod cloud (digest pinned) | [`infra/helm/pokedex/templates/pgbouncer-deployment.yaml`](../../infra/helm/pokedex/templates/pgbouncer-deployment.yaml) |
| **Valkey / Redis** | `Valkey 8` | Caché en memoria sub-3ms, revocación de sesiones y rate limit Lua (ADR-031) | [`apps/backend/src/services/db.ts`](../../apps/backend/src/services/db.ts), [`apps/backend/src/services/auth.ts`](../../apps/backend/src/services/auth.ts) |

### 2.4. Inteligencia Artificial Generativa

| Herramienta | Versión | Rol Arquitectónico | Archivo / Configuración |
| :--- | :--- | :--- | :--- |
| **Google AI Studio (`@google/genai`)** | SDK oficial | Integración nativa con **Gemini 2.5 Flash** para diagramas y mockups | [`apps/backend/src/services/ai.ts`](../../apps/backend/src/services/ai.ts) |

### 2.5. Calidad de Código, Testing & Fuzzing

| Herramienta | Versión | Rol Arquitectónico | Archivo / Configuración |
| :--- | :--- | :--- | :--- |
| **Node Test Runner (`node:test`)** | Nativo Node 24 | Suite de pruebas unitarias, de integración, seguridad y pentesting | [`tests/`](../../tests) |
| **Fuzz Testing Suite** | Script custom | 7 pruebas dinámicas de resistencia con payloads malformados (`test:fuzz`) | [`tests/fuzz/fuzzing.test.ts`](../../tests/fuzz/fuzzing.test.ts) |
| **Playwright & Axe-core** | `1.64+` | Pruebas E2E multi-navegador y auditoría automatizada de accesibilidad WCAG | [`playwright.config.ts`](../../apps/frontend/playwright.config.ts), [`tests/e2e/`](../../tests/e2e) |
| **k6 (Grafana k6)** | Latest | Pruebas de estrés y benchmarking declarativo de endpoints | [`tests/performance/k6_stress_test.js`](../../tests/performance/k6_stress_test.js) |
| **Biome (`@biomejs/biome`) & `tsc`** | `2.6.x / TS 7.x` | Linter estático, formateador y verificación estricta de tipos (`npm run lint`) | [`biome.json`](../../biome.json), [`package.json`](../../package.json) |

### 2.6. Seguridad & Supply Chain

| Herramienta | Versión | Rol Arquitectónico | Archivo / Configuración |
| :--- | :--- | :--- | :--- |
| **Cosign (Sigstore)** | `2.x+` | Firmado criptográfico Keyless de imágenes OCI mediante OIDC de GitHub Actions | [`.github/workflows/ci.yaml`](../../.github/workflows/ci.yaml) |
| **Kyverno** | `1.20+` | Control de admisión en Kubernetes para exigir imágenes firmadas válidas | [`infra/k8s/kyverno-cosign-policy.yaml`](../../infra/k8s/kyverno-cosign-policy.yaml) |
| **Trivy SBOM (Aqua Security)** | Latest | Generación automatizada de SBOM en estándar CycloneDX y atestación OCI | [`.github/workflows/ci.yaml`](../../.github/workflows/ci.yaml) |
| **Gitleaks** | `8.x` | Detección preventiva de credenciales y tokens en commits y PRs | [`.gitleaks.toml`](../../.gitleaks.toml), [`.github/workflows/security-gitleaks.yaml`](../../.github/workflows/security-gitleaks.yaml) |
| **Semgrep / njsscan / Hadolint** | Varios | Análisis estático SAST de código, Node.js y Dockerfiles (SARIF) | [`.github/workflows/ci.yaml`](../../.github/workflows/ci.yaml), [`.github/workflows/security-code-scanning.yaml`](../../.github/workflows/security-code-scanning.yaml) |
| **Actionlint / Zizmor** | Fijados por digest | Validación sintáctica y de seguridad de workflows GitHub Actions | [`.github/workflows/config-linters.yaml`](../../.github/workflows/config-linters.yaml) |
| **Dependency Review** | GitHub Action | Gate bloqueante en PRs para vulnerabilidades de dependencias (HIGH+) | [`.github/workflows/ci.yaml`](../../.github/workflows/ci.yaml) |
| **Trivy (Aqua Security)** | Latest | Escáner de vulnerabilidades (CVEs) en filesystem y capas de contenedores | [`.github/workflows/security-trivy.yaml`](../../.github/workflows/security-trivy.yaml) |
| **External Secrets Operator** | `v1` | Sincronización automática de secretos desde Vault CE y SecretStore cloud | [`infra/helm/pokedex/templates/externalsecret.yaml`](../../infra/helm/pokedex/templates/externalsecret.yaml) |
| **HashiCorp Vault CE** | `1.18+` | Almacén centralizado de secretos transaccional (Raft, TLS 1.2+, Shamir 5/3) | [`infra/ansible/playbooks/setup_vault.yaml`](../../infra/ansible/playbooks/setup_vault.yaml) |

### 2.7. Contenedores, Orquestación & GitOps

| Herramienta | Versión | Rol Arquitectónico | Archivo / Configuración |
| :--- | :--- | :--- | :--- |
| **Docker & Buildx** | `27+` | Compilación multi-stage en Alpine con usuarios no-root (`10001:10001` API / `101:101` Web) | [`apps/backend/Dockerfile`](../../apps/backend/Dockerfile), [`apps/frontend/Dockerfile`](../../apps/frontend/Dockerfile) |
| **Docker Compose** | `v2` | Orquestación local multicontenedor (Web, API, Postgres, Valkey) | [`docker-compose.yaml`](../../docker-compose.yaml) |
| **Helm** | `4.3.3` | Empaquetado y parametrización de despliegue en Kubernetes (`.tool-versions`) | [`infra/helm/pokedex/`](../../infra/helm/pokedex) |
| **Argo CD** | `v3.5.3` | Motor GitOps para sincronización declarativa continua en clúster | [`gitops/apps/`](../../gitops/apps) |

### 2.8. Infraestructura como Código (IaC) & Virtualización

| Herramienta | Versión | Rol Arquitectónico | Archivo / Configuración |
| :--- | :--- | :--- | :--- |
| **OpenTofu** | `1.13+` | Aprovisionamiento declarativo de infraestructura híbrida (Proxmox VE & Cloud Template) | [`infra/opentofu/`](../../infra/opentofu) |
| **Checkov** | Latest | Análisis estático de seguridad para IaC, Helm y OpenTofu | [`.github/workflows/infra.yaml`](../../.github/workflows/infra.yaml) |
| **Proxmox VE** | `8.x` | Virtualización on-premise de pre-prod en LXC (ADR-030) gestionada por OpenTofu | [`infra/opentofu/environments/proxmox/`](../../infra/opentofu/environments/proxmox) |
| **Ansible** | `2.21+` | Automatización de configuración de OS/nodos, dependencias de runtime y hardening de firewall UFW | [`infra/ansible/`](../../infra/ansible) |

### 2.9. Observabilidad & Monitoreo

| Herramienta | Versión | Rol Arquitectónico | Archivo / Configuración |
| :--- | :--- | :--- | :--- |
| **Grafana Cloud** | SaaS | Plataforma central de observabilidad SaaS (Métricas Prometheus y Logs Loki) | [`infra/monitoring/grafana-cloud-values.yaml`](../../infra/monitoring/grafana-cloud-values.yaml) |
| **Grafana Alloy** | `v1.x` | Agente unificado para recolección de métricas y logs | [`scripts/deploy-grafana-cloud.mjs`](../../scripts/deploy-grafana-cloud.mjs) (despliegue multiplataforma) |
| **Grafana Beyla** | Deshabilitado | `beyla.deploy: false` en `grafana-cloud-values.yaml` (sin destino Tempo; ADR-018) | [`infra/monitoring/grafana-cloud-values.yaml`](../../infra/monitoring/grafana-cloud-values.yaml) |
| **Tableros Grafana** | `v10/11` | Dashboards canónicos para Pokédex API, salud del clúster y rendimiento k6 por commit | [`infra/monitoring/dashboards/`](../../infra/monitoring/dashboards) |
| **Reglas de Alertas** | `Prometheus/Alloy` | Definición unificada de alertas (infraestructura, base de datos y API) | [`infra/monitoring/alerts.yaml`](../../infra/monitoring/alerts.yaml) |
| **docker_monitoreo** | Local | Stack legado opcional para emulación local con Docker Compose | Repositorio hermano (opcional) |

#### Matriz de Responsabilidad de Señales de Telemetría (Prevención de Solapamiento)

Para evitar duplicidad y clarificar el origen de cada señal hacia Grafana Cloud:

| Señal / Dominio | Componente Emisor | Mecanismo | Destino en Grafana Cloud |
| :--- | :--- | :--- | :--- |
| **Métricas de Aplicación (RED & Negocio)** | `pokemon-api` | Endpoint HTTP `/metrics` (exportador Prometheus TypeScript propio, sin `prom-client`) | Prometheus / Metrics |
| **Métricas de Host & Sistema Operativo** | `node-exporter` | DaemonSet recolector de CPU, RAM, disco y red física | Prometheus / Metrics |
| **Métricas de Contenedores y Pods** | `kube-state-metrics` / cAdvisor | Métricas de estado de objetos K8s y límites de Pods | Prometheus / Metrics |
| **Trazas Distribuidas L7 (eBPF)** | `grafana-beyla` *(inactivo)* | Desactivado (`beyla.deploy: false`, sin destino Tempo; ADR-018) | — |
| **Logs de Aplicación y Contenedores** | `grafana-alloy` (DaemonSet) | Lector directo de logs del sistema de archivos (`/var/log/pods`) | Loki / Logs |
| **Agregación y Forwarding OTLP** | `grafana-alloy` | Receptor OTLP en `:4317` hacia endpoint SaaS | Grafana Cloud Fleet Management |

### 2.10. Automatización & Experiencia de Desarrollo (DX)

| Herramienta | Versión | Rol Arquitectónico | Archivo / Configuración |
| :--- | :--- | :--- | :--- |
| **Taskfile (go-task)** | `3.x` | Automatizador de comandos multiplataforma (`task dev`, `task audit`) | [`Taskfile.yaml`](../../Taskfile.yaml) |
| **Linear** | — | Gestión ágil de proyectos con convención estricta de ramas y linkbacks | [`.github/pull_request_template.md`](../../.github/pull_request_template.md) |
| **Renovate Bot** | Latest | Gestión unificada de dependencias multi-gestor, cooldown de 7 días, ventanas semanales y auto-merge restringido a npm patch | [`renovate.json`](../../renovate.json) |
| **Grafana Cloud** | SaaS | Telemetría Kubernetes cloud-native vía Grafana Alloy, Node Exporter y Kube-State-Metrics (Beyla deshabilitado, ADR-018) | [`infra/monitoring/grafana-cloud-values.yaml`](../../infra/monitoring/grafana-cloud-values.yaml) |

---

## 3. Hoja de Ruta Tecnológica y Evoluciones Recomendadas

Tomando como base las características identificadas en el repositorio, se detallan tanto las evoluciones ya consolidadas como las mejoras adicionales recomendadas para elevar la madurez operacional de la plataforma Pokédex:

### 3.1. Nuevas Herramientas y Librerías

#### Gestión de Base de Datos y Ciclo de Vida del Esquema

- **Drizzle ORM (Adoptado)**: Adoptado como estándar y única fuente de verdad (SSOT) para la base de datos (ADR-011). Provee tipado estricto extremo a extremo (`type-safe SQL`), parametrización garantizada contra SQLi y migraciones declarativas versionadas en `apps/backend/src/db/migrations/`, habiéndose retirado los scripts estáticos `init.sql`.
- **Atlas / Flyway**: Herramientas complementarias para verificación avanzada de migraciones en CI/CD si se requiere inspección de linter DDL antes del despliegue productivo.

#### Resiliencia y Manejo de Integraciones Externas

- **Cockatiel / Opossum**: Librerías especializadas para la gestión avanzada de políticas de reintento con backoff exponencial, fallbacks y Circuit Breaker en [`services/ai.ts`](../../apps/backend/src/services/ai.ts), previniendo el agotamiento de sockets de Node.js ante degradaciones de red del proveedor de IA.
- **BullMQ**: Desacoplamiento de tareas asíncronas pesadas (inferencia multimodal, generación de mockups y reportes masivos) mediante colas de trabajo respaldadas por la instancia existente de Redis (`redis-deployment.yaml`).

#### Observabilidad y Telemetría

- **OpenTelemetry SDK para Node.js**: Complementa los scrapers de Prometheus (`infra/monitoring/alerts.yaml`) inyectando instrumentación distribuida de traces con propagación de `traceId` desde el Ingress de Nginx hasta las consultas de PostgreSQL y Redis.
- **Pino (Adoptado)**: Implementado en [`apps/backend/src/utils/logger.ts`](../../apps/backend/src/utils/logger.ts) para emitir registros JSON estructurados con niveles jerárquicos y correlación de contexto por petición HTTP.

#### Herramientas de Monorepo y Build

- **npm workspaces (Adoptado)**: Orquestación activa de los espacios de trabajo `apps/backend` y `apps/frontend` mediante los scripts raíz de `package.json`.
- **Vite (Adoptado)**: Empaquetador ultrarrápido activo en `apps/frontend/` (Vite 8), habilitando minificación, módulos ES nativos y tree-shaking para las vistas MPA (`index.html` y `backoffice.html`).

---

### 3.2. Mejoras en el Lenguaje y Tipado (TypeScript & JavaScript)

#### Frontend Type-Safe y Contratos Compartidos

- **Migración a TypeScript Estricto en Frontend (Adoptado)**: Conversión completada a TypeScript (`apps/frontend/src/pokedex.ts`, `backoffice.ts` y `theme.ts`) bajo `"strict": true`, eliminando errores de acceso a propiedades no definidas (`undefined` / `null`) en tiempo de ejecución.
- **Paquete Compartido de Contratos (`@pokedex/contracts`, Adoptado)**: Interfaces y tipos de dominio en TypeScript puro compartidos entre frontend y backend (sin Zod; `AUD-DEP-ZOD-001`).

#### Validación Universal de Esquemas en Runtime

- **Zod (Adoptado)**: Implementado en [`apps/backend/src/validation/pokemon.ts`](../../apps/backend/src/validation/pokemon.ts) (`zod ^4.x`) para validación declarativa con filtrado estricto de campos y garantías de esquema en runtime.

#### Manejo de Errores con Tipos Algebraicos

- **`neverthrow` (Patrón Result / Either)**: Sustitución de `try/catch` no estructurados en [`services/db.ts`](../../apps/backend/src/services/db.ts) y [`services/auth.ts`](../../apps/backend/src/services/auth.ts) por tipos `Result<T, AppError>`, forzando en tiempo de compilación el manejo exhaustivo de fallos (entidad no encontrada, credencial inválida, timeout).

---

### 3.3. Evoluciones en la Arquitectura del Sistema

#### Arquitectura Hexagonal / Clean Architecture en Backend

- **Desacoplamiento Estricto en Capas**:
  - **Capa de Infraestructura**: Adaptadores para PostgreSQL, Redis, HTTP Express y cliente Gemini AI.
  - **Capa de Dominio**: Entidades puras de negocio y reglas de validación de Pokémon, independientes de librerías externas.
  - **Capa de Aplicación / Casos de Uso**: Casos de uso atómicos (registro de criaturas, autenticación, cálculo de estadísticas y generación de arte).
- **Beneficio**: Testabilidad unitaria completa mediante mocks en memoria sin dependencia forzada de bases de datos en tests locales.

#### Modernización de la Capa Frontend (UI Reactiva y Componentizada)

- **Adopción de Componentes Reactivos (Lit / Preact / React)**: Sustitución de mutaciones imperativas del DOM (`innerHTML`) por un árbol declarativo de componentes. Erradica estructuralmente el riesgo de inyección XSS al delegar la sanitización y escape en el motor de renderizado.

#### Seguridad y Caché Semántica en la Capa de IA

- **Guardrails y Delimitación Estricta**: Aislamiento total del contexto del sistema frente a datos ingresados por usuarios en [`services/ai.ts`](../../apps/backend/src/services/ai.ts) mediante delimitadores XML (`<user_prompt>`) y filtrado semántico previo.
- **Caché Semántica con Redis**: Almacenamiento con TTL de respuestas generativas recurrentes para reducir latencia a menos de 5 ms y abatir costos operativos de API.

#### Endurecimiento de la Gestión de Estado de Infraestructura (IaC)

- **Backend Remoto Cifrado para OpenTofu (Adoptado)**: Configurado mediante backend S3 cifrado con `use_lockfile = true` en `infra/opentofu/environments/*/backend.tf` (ADR-012), evitando la retención de secretos de infraestructura en archivos `.tfstate` locales.
- **Inyección Efímera de Secretos (Adoptado)**: Retiro de scripts Bash imperativos en favor de Ansible con [`infra/ansible/deploy_excludes.txt`](../../infra/ansible/deploy_excludes.txt) y External Secrets Operator (ESO) con HashiCorp Vault CE en Kubernetes para consumir credenciales únicamente vía variables de entorno efímeras y vaults centralizados.
