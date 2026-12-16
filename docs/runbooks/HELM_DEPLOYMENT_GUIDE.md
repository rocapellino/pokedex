# ⎈ Guía de Despliegue y Operación con Helm (Pokédex Platform)

> [!NOTE]
> **Frontera de Uso:** Este runbook documenta la parametrización de Helm para **desarrollo local, renderizado de plantillas y pruebas manuales** (`helm template`, `helm upgrade --dry-run`). En entornos de pre-producción y producción, el despliegue es 100% automatizado y gestionado mediante GitOps con ArgoCD conforme al procedimiento estándar en [docs/operations/deployment.md](../operations/deployment.md) y [ADR-003](../decisions/ADR-003-gitops-with-argocd.md).

Esta guía documenta la arquitectura, parametrización, instalación y ciclo de vida de la plataforma **Pokédex** mediante su Chart oficial de **Helm 4** (`infra/helm/pokedex`).

---

## 1. Visión General del Chart

El Chart empaqueta de forma modular y estandarizada todos los componentes cloud-native de la solución:

| Componente | Tipo de Recurso | Puerto(s) | Descripción |
| :--- | :--- | :--- | :--- |
| **API Backend** | `Deployment`, `Service`, `HPA` | `3000` | Node.js 24 LTS / Express 5.x, TypeScript, Prometheus metrics y probes `/healthz`, `/readyz`. |
| **Frontend Web** | `Deployment`, `Service` | `8080` | Nginx MPA con reverse proxy hardening, compresión gzip y probes de salud. |
| **PostgreSQL** | `StatefulSet`, `Service` Headless | `5432` | Base de datos relacional con migraciones Drizzle ORM versionadas y persistencia PVC. |
| **PgBouncer** | `Deployment`, `Service` | `6432` | Connection pooler transaccional obligatorio en producción para mitigar saturación de sockets de base de datos. |
| **Redis** | `Deployment`, `Service` | `6379` | Caché de alta velocidad para endpoints, revocación distribuida de sesiones y rate limiting en Lua. |
| **Ingress** | `Ingress` | `80`, `443` | Enrutamiento perimetral L7 (`/` -> web, `/api` -> api) con terminación TLS. |
| **Seguridad de Red** | `NetworkPolicy`, `PDB` | — | Zero-Trust NetworkPolicies (anti-SSRF, PgBouncer enforced isolation, CoreDNS restriction) y PodDisruptionBudgets. |
| **Gestión de Secretos** | `Secret`, `ExternalSecret`, `SecretStore` | — | Desacoplamiento canónico mediante External Secrets Operator (ESO) conectado a HashiCorp Vault CE o al backend de secretos del proveedor cloud, y modo local desacoplado (`existingSecret`). |
| **Seed Job** | `Job` (Helm Hook) | — | Carga inicial opcional de 1.025 Pokémon (`src/seed.ts` compilado). |

---

## 2. Estructura de Archivos

```text
infra/helm/
└── pokedex/
    ├── Chart.yaml                       # Metadatos del Chart (versión semántica y appVersion)
    ├── .helmignore                      # Patrones de exclusión de empaquetado
    ├── values.yaml                      # Configuración base segura (Secure by Default / Safe defaults)
    ├── values.dev.yaml                  # Overrides para desarrollo local / Kind / Minikube (HTTP permisivo)
    ├── values.prod.yaml                 # Overrides para producción (HA, TLS, Zero-Trust, PgBouncer, ESO)
    └── templates/
        ├── _helpers.tpl                 # Macros de nombres, etiquetas y helper pokedex.secretName
        ├── configmap.yaml               # Variables de entorno y host dinámico (PostgreSQL vs PgBouncer)
        ├── secret.yaml                  # Secret condicional (solo activo si no hay existingSecret ni ESO)
        ├── externalsecret.yaml          # Sincronización automática con Vault o el backend del proveedor
        ├── secretstore.yaml             # SecretStore del CSI Driver para integración con Vault
        ├── postgres-service.yaml        # Servicio Headless para StatefulSet
        ├── postgres-statefulset.yaml    # StatefulSet con PVC y probes
        ├── pgbouncer-deployment.yaml    # Deployment y Servicio de PgBouncer (digest pinned)
        ├── redis-deployment.yaml        # Deployment y Servicios de Redis
        ├── api-deployment.yaml          # Deployment API con PSS Restricted y soporte para digest
        ├── api-hpa.yaml                 # Autoscaling horizontal basado en CPU y Memoria
        ├── web-deployment.yaml          # Deployment Nginx frontend con soporte para digest
        ├── web-service.yaml             # Servicios para frontend web (ClusterIP/LoadBalancer)
        ├── web-hpa.yaml                 # Autoscaling horizontal del frontend
        ├── gateway.yaml                 # Kubernetes Gateway API (Gateway TLS Terminate)
        ├── httproute.yaml               # Kubernetes Gateway API (HTTPRoute, RequestRedirect y headers)
        ├── ingress.yaml                 # Ingress Controller rules y TLS (transición Traefik / Kind)
        ├── network-policies.yaml        # Reglas Zero-Trust ingress/egress con Anti-SSRF
        ├── cilium-network-policies.yaml # Reglas L7 de Cilium (CiliumNetworkPolicy)
        ├── pdb.yaml                     # PodDisruptionBudgets para API y Web
        ├── limitrange.yaml              # Límites de recursos por namespace
        ├── resourcequota.yaml           # Cuotas de recursos del clúster
        ├── servicemonitor.yaml          # ServiceMonitor de Prometheus para métricas
        ├── backup-cronjob.yaml          # CronJob de backup local cifrado (AES-256) + verificación de restore
        ├── backup-restore-verify-cronjob.yaml # Verificación periódica de restauración
        ├── backup-gdrive-cronjob.yaml   # CronJob de réplica off-site a Google Drive
        ├── seed-job.yaml                # Job PostSync de siembra del catálogo (SEED_DATASET)
        └── NOTES.txt                    # Guía post-instalación mostrada en terminal
```

> [!NOTE]
> **El esquema de base de datos NO se despliega como ConfigMap.** Conforme a
> [ADR-011](../decisions/ADR-011-persistence-drizzle-orm-and-pgbouncer.md)
> existían `postgres-init-configmap.yaml` (en Helm) e `infra/docker/postgres/init.sql`
> (en Docker Compose), ambos retirados. El esquema canónico lo aplican las
> migraciones versionadas de Drizzle (`apps/backend/src/db/migrations/`) al
> arrancar el backend, y el `seed-job.yaml` ejecuta la siembra idempotente de
> 1.025 Pokémon. No reintroducir un ConfigMap de DDL: contradiría el SSOT.

---

## 3. Requisitos Previos

- **Kubernetes Cluster**: Versión `1.28+` (Kind, Minikube, K3s, AKS, EKS, GKE o Proxmox).
- **Helm CLI**: Instalado en host (según [`.tool-versions`](../../.tool-versions)) o ejecución mediante contenedor inmutable `alpine/helm:4.3.3@sha256:7a67b35df96f2ebc295072d4748a82853224c8ea70eed5aaddc107482d0589ba`.
- **Gateway API / Ingress Controller** (Opcional, recomendado): Controlador conformante con **Kubernetes Gateway API** (`gateway.networking.k8s.io/v1`, ej. Cilium o Traefik; `kubernetes/ingress-nginx` retirado por EOL).
- **cert-manager** (Opcional para TLS automático en producción).

---

## 4. Comandos con Taskfile (Recomendado)

El proyecto incluye tareas automatizadas en `Taskfile.yaml` que encapsulan la ejecución de Helm a través de contenedores Docker aislados:

```bash
# Validar sintaxis y reglas del Chart
task helm:lint

# Renderizar los manifiestos base seguros (Secure by Default)
task helm:template

# Renderizar con overrides para desarrollo local (Kind/Minikube)
task helm:template:dev

# Renderizar con el perfil de producción y reglas Zero-Trust
task helm:template:prod

# Empaquetar el chart en formato .tgz para distribución
task helm:package
```

---

## 5. Instalación y Despliegue

### 5.1 Despliegue en Desarrollo / Local (Overrides Explícitos)

El Chart implementa el principio de **Secure by Default**: la base `values.yaml` fuerza HTTPS, TLS, modo de ejecución `production`, Zero-Trust con Cilium L7 y desactivación de Reloader no controlado.

Para entornos locales de desarrollo (Kind, Minikube o Docker Desktop sin Ingress TLS ni Cilium), se deben utilizar los overrides explícitos de `values.dev.yaml`:

```bash
# Crear namespace
kubectl create namespace pokemon-app

# Instalar el release pokedex con overrides de desarrollo
helm install pokedex ./infra/helm/pokedex \
  --namespace pokemon-app \
  --create-namespace \
  -f ./infra/helm/pokedex/values.dev.yaml
```

Si por accidente un operador ejecuta `helm install ...` sin especificar valores adicionales, obtendrá un despliegue seguro con restricciones de producción en lugar de una superficie expuesta y permisiva.

### 5.2 Despliegue en Producción (Zero-Trust & Secretos Desacoplados)

En producción, **nunca se pasan contraseñas por línea de comandos mediante `--set`**. El perfil `values.prod.yaml` implementa:

1. `secrets.existingSecret: "pokedex-prod-secrets"` (o `externalSecrets.enabled: true`).
2. `pgbouncer.enabled: true` (mediador obligatorio; bloquea tráfico directo API -> PostgreSQL).
3. `networkPolicies.egress.antiSsrf.enabled: true` (bloquea IMDS `169.254.169.254/32`, RFC1918 y loopback).
4. Inmutabilidad de imágenes con tags semánticos fijos (`1.114.0`) y digests criptográficos.

```bash
# 1. Crear previamente el secreto en el clúster (o dejar que External Secrets Operator lo cree):
kubectl create secret generic pokedex-prod-secrets \
  --namespace pokemon-app \
  --from-literal=ADMIN_API_KEY="<CLAVE_ADMIN_PROD>" \
  --from-literal=ADMIN_SESSION_SECRET="<HMAC_SECRET_PROD>" \
  --from-literal=AI_API_KEY="<GEMINI_KEY_PROD>" \
  --from-literal=POSTGRES_PASSWORD="<PG_PASS_PROD>" \
  --from-literal=REDIS_PASSWORD="<REDIS_PASS_PROD>"

# 2. Desplegar con values.prod.yaml:
helm install pokedex ./infra/helm/pokedex \
  --namespace pokemon-app \
  --values ./infra/helm/pokedex/values.prod.yaml
```

### 5.3 Actualizaciones y Rollbacks

```bash
# Aplicar cambios / upgrades
helm upgrade pokedex ./infra/helm/pokedex \
  --namespace pokemon-app \
  --values ./infra/helm/pokedex/values.prod.yaml

# Ver historial de revisiones
helm history pokedex -n pokemon-app

# Revertir a una revisión anterior (ej: revisión 1)
helm rollback pokedex 1 -n pokemon-app
```

---

## 6. Integración GitOps con ArgoCD

Para sincronización continua y despliegue declarativo en la arquitectura multi-backend:

```bash
# Pre-prod on-premises (Proxmox VE, LXC 800):
kubectl apply -f gitops/apps/app-proxmox-preprod.yaml

# Blueprint prod cloud (inactivo, ADR-030): solo tras completar su activación
kubectl apply -f gitops/apps/app-cloud.yaml
```

ArgoCD sincroniza automáticamente el Chart ubicado en `infra/helm/pokedex` aplicando los valores base de `values.yaml` combinados con la sobrescritura del entorno ([`gitops/environments/proxmox-preprod/values.yaml`](../../gitops/environments/proxmox-preprod/values.yaml)). El blueprint prod cloud agrega `values.prod.yaml` y [`gitops/environments/cloud/values.yaml`](../../gitops/environments/cloud/values.yaml).

---

## 7. Entorno de Desarrollo Local con Paridad Kubernetes (Kind)

Para validar cambios en el Chart de Helm localmente antes de abrirlos a GitOps o subirlos a producción:

```bash
# Levantar clúster Kind local y desplegar Helm chart con imágenes locales:
task dev:k8s:up

# Comprobar estado de los recursos en el namespace pokemon-app:
task dev:k8s:status

# Destruir clúster local al finalizar:
task dev:k8s:down
```

---

## 8. Verificación del Despliegue

```bash
# Verificar estado de todos los recursos del release
kubectl get pods,svc,hpa,ingress,pdb,networkpolicy -n pokemon-app

# Acceso local vía Port-Forwarding (si Ingress no está configurado):
# Frontend Web (Nginx):
kubectl port-forward svc/pokemon-web-svc 8080:8080 -n pokemon-app

# API Backend (Node.js):
kubectl port-forward svc/pokemon-api-svc 3000:3000 -n pokemon-app
```
