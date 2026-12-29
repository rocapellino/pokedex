# ![Pokéball](apps/frontend/public/favicon.svg) Pokémon DevOps Platform

Plataforma full-stack y referencia de arquitectura Cloud-Native que implementa una Pokédex reactiva para la consulta y gestión del catálogo oficial de Pokémon. Diseñada bajo principios de separación de responsabilidades, seguridad por defecto (*fail-closed*) y entrega continua mediante GitOps sobre Kubernetes portable.

[![CI/CD Pipeline](https://github.com/rocapellino/pokedex/actions/workflows/change-impact.yaml/badge.svg?branch=main)](https://github.com/rocapellino/pokedex/actions/workflows/change-impact.yaml)
[![Quality gate status](https://sonarcloud.io/api/project_badges/measure?project=rocapellino_pokedex&metric=alert_status)](https://sonarcloud.io/summary/new_code?id=rocapellino_pokedex)
[![Node.js](https://img.shields.io/badge/Node.js-24_LTS-339933?style=flat&logo=node.js&logoColor=white)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-7.x-3178C6?style=flat&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Docker](https://img.shields.io/badge/Docker-24+-2496ED?style=flat&logo=docker&logoColor=white)](https://www.docker.com/)
[![Kubernetes](https://img.shields.io/badge/Kubernetes-1.30+-326CE5?style=flat&logo=kubernetes&logoColor=white)](https://kubernetes.io/)
[![Helm](https://img.shields.io/badge/Helm-4.x-0F1689?style=flat&logo=helm&logoColor=white)](https://helm.sh/)
[![Security: Gitleaks](https://img.shields.io/badge/Security-Gitleaks_Protected-green?style=flat&logo=shield)](https://github.com/gitleaks/gitleaks)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

---

## 📑 Tabla de Contenidos

- [1. Propósito y Visión General](#1-propósito-y-visión-general)
- [2. Características Principales](#2-características-principales)
- [3. Arquitectura del Sistema](#3-arquitectura-del-sistema)
- [4. Stack Tecnológico](#4-stack-tecnológico)
- [5. Requisitos Previos](#5-requisitos-previos)
- [6. Puesta en Marcha Local](#6-puesta-en-marcha-local)
  - [1. Clonar el repositorio y configurar entorno](#1-clonar-el-repositorio-y-configurar-entorno)
  - [2. Instalar dependencias](#2-instalar-dependencias)
  - [3. Iniciar servicios con Docker Compose](#3-iniciar-servicios-con-docker-compose)
- [7. Ejecución de Pruebas y Calidad](#7-ejecución-de-pruebas-y-calidad)
- [8. Despliegue y Orquestación](#8-despliegue-y-orquestación)
  - [Matriz de Estado y Nivel de Soporte de Componentes](#matriz-de-estado-y-nivel-de-soporte-de-componentes)
- [9. Seguridad y DevSecOps](#9-seguridad-y-devsecops)
- [10. Observabilidad y SRE](#10-observabilidad-y-sre)
- [11. Índice de Documentación](#11-índice-de-documentación)
  - [Decisiones de Arquitectura Relevantes (ADR) y CLI](#decisiones-de-arquitectura-relevantes-adr-y-cli)
- [12. Licencia y Contribución](#12-licencia-y-contribución)

---

## 1. Propósito y Visión General

**Pokédex** es un proyecto de ingeniería de software y operaciones que demuestra la implementación de un sistema moderno, escalable y observable. Proporciona una interfaz web interactiva y una API REST robusta para explorar los 1.025 especímenes oficiales de Pokémon, integrando capacidades de inteligencia artificial generativa y un pipeline de entrega continua declarativo.

---

## 2. Características Principales

- **Catálogo Completo y Reactivo:** Exploración, filtrado multigeneracional (Gen I a IX) y búsqueda en tiempo real de los 1.025 Pokémon oficiales.
- **Backend Unificado y Tipado:** Servidor en Node.js 24 LTS y Express 5 con validación de esquemas mediante Zod y contratos compartidos en `@pokedex/contracts` en TypeScript.
- **Persistencia Híbrida y Caché:** Almacenamiento relacional duradero en PostgreSQL 17 con Drizzle ORM (modelo relacional + `JSONB` indexado con GIN), pooling nativo con `pg.Pool` (con soporte opcional de PgBouncer) y aceleración en memoria con Valkey 8 / Redis RESP.
- **Inteligencia Artificial Contextual:** Integración con Google Gemini 2.5 Flash (`@google/genai`) para la generación de diagramas, mockups e imágenes con validación de contratos, circuit breaker y fallback local.
- **Backoffice Administrativo:** Consola web para la gestión de especímenes, monitoreo de métricas en vivo y operaciones seguras.

---

## 3. Arquitectura del Sistema

La solución implementa una arquitectura desacoplada y orientada a contenedores sobre Kubernetes portable:

```mermaid
flowchart TD
    Client(["👤 Usuario / Cliente"]) -->|HTTP 8080| Web["🌐 Frontend MPA (Vite + Nginx)"]
    Web -->|API Proxy /api & /pokemons| API["⚙️ API REST (Node.js 24 + Express)"]
    API -->|SQL :5432 / PgBouncer :6432| DB[("🗄️ PostgreSQL 17\npokedex_entries")]
    API -->|RESP :6379| Cache[("⚡ Valkey 8 / Redis\nCaché & Rate Limit")]
    API -->|HTTPS| AI["🤖 Google Gemini 2.5 Flash\nServicios Generativos"]

    subgraph GitOps_Flow ["☸️ Entrega Continua GitOps"]
        GHA["🐙 GitHub Actions"] -->|Build, Sign & OCI| GHCR["📦 GHCR Registry"]
        Argo["🚀 ArgoCD"] -->|Reconciliación Declarativa| K8s["☸️ Clúster Kubernetes"]
        GHCR -.->|Digest Inmutable| K8s
    end
```

Para una especificación exhaustiva de diseño y flujos de datos, consulta [docs/architecture/ANALISIS_LENGUAJES_Y_MEJORES_PRACTICAS.md](docs/architecture/ANALISIS_LENGUAJES_Y_MEJORES_PRACTICAS.md).

---

## 4. Stack Tecnológico

| Capa | Tecnología | Rol Técnico |
| :--- | :--- | :--- |
| **Runtime & Lenguaje** | Node.js 24 LTS / TypeScript 7.x / Express 5 | Servidor de API, validación con Zod y contratos `@pokedex/contracts` |
| **Frontend** | HTML5, CSS Moderno, TypeScript, Vite | Interfaz reactiva, Bento Grid y Backoffice administrativo |
| **Cliente Móvil** | Flutter / Dart (`apps/mobile`) | App multiplataforma Android/iOS de solo lectura (OpenAPI 3.1, ADR-032) |
| **Base de Datos** | PostgreSQL 17 (Drizzle ORM) + Valkey 8 | Persistencia ACID relacional + JSONB, pooling y caché distribuida |
| **Tooling & Build** | esbuild, Biome, Taskfile, npm workspaces | Compilación rápida, linting unificado y orquestación de tareas |
| **Orquestación & CI/CD** | Kubernetes, Helm 4, ArgoCD, GitHub Actions | Empaquetado declarativo y sincronización GitOps |

---

## 5. Requisitos Previos

- [Node.js](https://nodejs.org/) 24 LTS y npm 12+ (versiones exactas en [`.tool-versions`](.tool-versions) y [`package.json`](package.json))
- [Docker](https://www.docker.com/) 24+ y Docker Compose v2
- [Task](https://taskfile.dev/) (opcional, para ejecución simplificada de comandos)

---

## 6. Puesta en Marcha Local

### 1. Clonar el repositorio y configurar entorno

```bash
git clone https://github.com/rocapellino/pokedex.git
cd pokedex
cp .env.example .env
```

Antes de levantar Compose, completa en `.env` las variables obligatorias requeridas por [`docker-compose.yaml`](docker-compose.yaml): `POSTGRES_PASSWORD`, `REDIS_PASSWORD`, `ADMIN_API_KEY`, `ADMIN_SESSION_SECRET` y `METRICS_BEARER_TOKEN` (`GEMINI_API_KEY` es opcional gracias al modo fallback local).

### 2. Instalar dependencias

```bash
npm install
```

### 3. Iniciar servicios con Docker Compose

```bash
docker compose up -d
```

El servicio `migrate` ejecuta automáticamente las migraciones Drizzle antes de iniciar la API. Para desarrollo interactivo con puertos de depuración y recarga, usa `docker compose -f docker-compose.yaml -f docker-compose.dev.yaml up -d`, `npm run dev` o consulta `task --list`.

Una vez iniciados los servicios, accede a:

- **Catálogo Web:** `http://localhost:8080`
- **Backoffice Administrativo:** `http://localhost:8080/backoffice.html` (restringido por allowlist de IP en Nginx; habilitado para la red local de Compose)
- **Healthcheck Web / Readiness API:** `http://localhost:8080/healthz` (y `/readyz` en `:3001` con `docker-compose.dev.yaml`)
- **Métricas Prometheus:** `http://localhost:8080/metrics` (protegido por allowlist CIDR y `Authorization: Bearer <METRICS_BEARER_TOKEN>`)

---

## 7. Ejecución de Pruebas y Calidad

El proyecto aplica una suite multi-nivel de pruebas automatizadas:

```bash
# Ejecutar todas las pruebas unitarias y de integración
npm test

# Ejecutar linters y comprobación de tipos
npm run lint
npm run typecheck

# Validar Markdown y gobernanza documental
npm run lint:md
npm run docs:validate

# Batería completa previa a PR (lint, tipos, evals, build, tests y fuzzing)
npm run validate
```

---

## 8. Despliegue y Orquestación

La infraestructura está modelada de forma declarativa e interoperable:

- **Desarrollo y Pruebas:** Localmente con Docker Compose o en clústeres efímeros con Kind ([infra/k8s/kind-cluster.yaml](infra/k8s/kind-cluster.yaml)).
- **Preproducción On-Premise:** Despliegue mediante Helm Chart oficial ([infra/helm/pokedex/](infra/helm/pokedex/)) y sincronización GitOps gestionada por ArgoCD in-cluster ([gitops/apps/app-proxmox-preprod.yaml](gitops/apps/app-proxmox-preprod.yaml)), operando sobre K3s en Proxmox VE.
- **Blueprint Prod Cloud:** Producción en la nube sin proveedor fijado ([gitops/apps/app-cloud.yaml](gitops/apps/app-cloud.yaml)), declarada e inactiva ([ADR-030](docs/decisions/ADR-030-environment-model-local-dev-proxmox-preprod-cloud-prod.md)).

### Matriz de Estado y Nivel de Soporte de Componentes

| Componente | Nivel de Soporte |
| :--- | :--- |
| Kubernetes (K3s on-premise / cloud gestionado) | Activo |
| Helm 4 (OCI Artifacts) | Activo |
| ArgoCD (GitOps) | Activo |
| OpenTofu 1.13+ (Proxmox VE & Cloud Template) | Activo |

---

## 9. Seguridad y DevSecOps

La seguridad se aplica por diseño en todo el ciclo de vida:

- **Análisis de Vulnerabilidades y Secretos:** Escaneos con Semgrep, njsscan, Hadolint, Dependency Review, Trivy y Gitleaks en CI.
- **Supply Chain Security:** Firma criptográfica de imágenes con Cosign, atestación de SBOM CycloneDX y validación con Kyverno.
- **Aislamiento y Secretos:** Microsegmentación Zero-Trust con Cilium L7 y gestión desacoplada mediante External Secrets Operator (ESO) con HashiCorp Vault CE.

Para reportar vulnerabilidades de forma responsable, consulta [SECURITY.md](SECURITY.md) y la documentación técnica en [docs/security/](docs/security/).

---

## 10. Observabilidad y SRE

- **Métricas Prometheus:** Expuestas en `/metrics` con contadores de peticiones HTTP, histogramas de latencia y saturación (protegidas con token Bearer vía `METRICS_BEARER_TOKEN` en producción).
- **Healthchecks Estandarizados:** Sondas `/healthz` y `/readyz` para Kubernetes.
- **Trazabilidad Distribuida:** Encabezados W3C Trace Context, propagación de `X-Request-Id` y telemetría con OpenTelemetry / Grafana Alloy.
- **Alertas y Decisiones:** Consulta [docs/operations/observability-alerts.md](docs/operations/observability-alerts.md) y [docs/decisions/ADR-007-observability-and-metrics.md](docs/decisions/ADR-007-observability-and-metrics.md).

---

## 11. Índice de Documentación

Explora el portal central en [docs/README.md](docs/README.md). La documentación técnica detallada se organiza en:

- [docs/api/API_SPECIFICATION.md](docs/api/API_SPECIFICATION.md): Contratos de API REST, autenticación y rate limiting.
- [docs/architecture/](docs/architecture/): Análisis de base de datos, escalabilidad, decisiones y aislamiento de red.
- [docs/devops/](docs/devops/): Pipeline de CI/CD, supply chain security y automatización.
- [docs/operations/](docs/operations/): Guías de aprovisionamiento, despliegue en Proxmox y respaldos off-site.
- [docs/runbooks/](docs/runbooks/): Procedimientos de contingencia y [Plan de Recuperación ante Desastres](docs/runbooks/DISASTER_RECOVERY_PLAN.md).
- [docs/security/](docs/security/): Políticas de hardening, runbook de incidentes y registro DevSecOps.
- [docs/testing/test-surface.md](docs/testing/test-surface.md): Superficie de pruebas, pirámide y comandos de ejecución.
- [docs/decisions/](docs/decisions/): Registro inmutable de Architectural Decision Records (ADR).
- [docs/audits/](docs/audits/): Política de retención y baselines consolidados de auditoría.

### Decisiones de Arquitectura Relevantes (ADR) y CLI

- [ADR-007: Observabilidad y Métricas Prometheus](docs/decisions/ADR-007-observability-and-metrics.md)
- [ADR-008: Seguridad de Cadena de Suministro](docs/decisions/ADR-008-supply-chain-security.md)
- [ADR-009: Resiliencia de IA y Contratos](docs/decisions/ADR-009-ai-resilience-and-contracts.md)
- [ADR-010: Autenticación y Manejo de Sesiones](docs/decisions/ADR-010-authentication-and-session-management.md)
- [ADR-011: Persistencia con Drizzle ORM y PgBouncer](docs/decisions/ADR-011-persistence-drizzle-orm-and-pgbouncer.md)
- [ADR-012: Gestión de Estado y Cifrado en IaC](docs/decisions/ADR-012-iac-state-management-and-encryption.md)
- [ADR-013: Arquitectura de Red Zero Trust](docs/decisions/ADR-013-zero-trust-network-architecture.md)
- [ADR-014: Autoescalado Elástico con HPA y PDB](docs/decisions/ADR-014-elastic-autoscaling-hpa-and-pod-disruption-budget.md)
- [ADR-015: Terminación Grácil y Ciclo de Vida](docs/decisions/ADR-015-pod-lifecycle-graceful-shutdown-and-probes.md)
- [ADR-016: Ingress TLS y Hardening HTTP L7](docs/decisions/ADR-016-ingress-tls-and-http-hardening.md)
- [ADR-017: Admisión Kyverno y Pod Security](docs/decisions/ADR-017-kyverno-admission-control-and-pod-security.md)
- [ADR-018: OpenTelemetry y W3C Trace Context](docs/decisions/ADR-018-opentelemetry-distributed-tracing-and-w3c.md)
- [ADR-020: Gobernanza de Despliegue y Scripts](docs/decisions/ADR-020-unified-deployment-governance-and-script-retirement.md)
- [ADR-023: Adopción del Compilador Nativo TypeScript](docs/decisions/ADR-023-typescript-native-compiler-adoption.md)
- [ADR-025: Separación de Planos de Gestión, Runtime y Preparación Cloud](docs/decisions/ADR-025-management-plane-runtime-plane-and-cloud-ready-separation.md)
- [ADR-027: Resiliencia Fail-Open vs Fail-Closed](docs/decisions/ADR-027-resilience-fail-open-vs-fail-closed-contracts.md)
- [ADR-030: Modelo de Entornos (Dev Local, Pre-Prod Proxmox y Prod Cloud)](docs/decisions/ADR-030-environment-model-local-dev-proxmox-preprod-cloud-prod.md)
- [ADR-031: Adopción de Valkey 8 y Actualización a PostgreSQL 17](docs/decisions/ADR-031-adopcion-valkey-y-actualizacion-postgresql-17.md)
- [ADR-032: Cliente Móvil Unificado con Flutter y Contrato OpenAPI](docs/decisions/ADR-032-flutter-mobile-strategy-and-openapi-contract.md)
- [Índice Canónico y Registro Histórico de ADRs](docs/decisions/README.md)
- [TASKFILE_CLI_REFERENCE.md](docs/operations/TASKFILE_CLI_REFERENCE.md)

---

## 12. Licencia y Contribución

Este proyecto se distribuye bajo la licencia **MIT**. Consulta el archivo [LICENSE](LICENSE) para más detalles. Para directrices sobre contribuciones y estilo operativo, consulta [AGENTS.md](AGENTS.md).
