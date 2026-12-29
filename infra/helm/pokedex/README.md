# ⎈ Pokédex Helm Chart (`infra/helm/pokedex/`)

Helm 4 Chart canónico y oficial para el empaquetado, templating y orquestación de la plataforma **Pokédex** en Kubernetes.

---

## 🏛️ Taxonomía de Archivos de Configuración (`values`)

| Archivo | Rol y Taxonomía | Propósito y Ámbito |
| :--- | :--- | :--- |
| **`values.yaml`** | 🟢 **ACTIVE** | Base de configuración canónica por defecto (*Secure by Default*). Define recursos mínimos, probes, seguridad estricta y configuraciones compartidas. |
| **`values.dev.yaml`** | 🔵 **SUPPORTED** | Overrides para desarrollo local y clústeres efímeros de prueba (KinD), con persistencia liviana y réplicas reducidas. |
| **`values.prod.yaml`** | 🟡 **REFERENCE** | Base endurecida del blueprint prod cloud inactivo (`app-cloud.yaml`, `INFRA-011`, ADR-030), validada en CI mediante linting sintáctico y auditoría IaC. |

> [!IMPORTANT]
> **SSOT de Runtime Operativo (GitOps):**
> Los valores específicos aplicados por entorno residen en el directorio raíz [`gitops/environments/`](../../../gitops/environments/): el único entorno activo es `gitops/environments/proxmox-preprod/values.yaml`, mientras que `gitops/environments/cloud/values.yaml` (superpuesto sobre `values.prod.yaml`) es un blueprint inactivo ([ADR-030](../../../docs/decisions/ADR-030-environment-model-local-dev-proxmox-preprod-cloud-prod.md)).

---

## 📁 Estructura del Chart

```text
infra/helm/pokedex/
├── Chart.yaml               # Metadatos del chart (versión semántica y dependencias)
├── .helmignore              # Patrones de exclusión para empaquetado y lint
├── README.md                # Esta guía de arquitectura del Chart
├── values.yaml              # [ACTIVE] Configuración base canónica
├── values.dev.yaml          # [SUPPORTED] Overrides para desarrollo local y CI (KinD)
├── values.prod.yaml         # [REFERENCE] Perfil estático de validación endurecido (INFRA-011)
└── templates/               # Manifiestos parametrizados de Kubernetes
    ├── _helpers.tpl         # Helpers canónicos (nomenclatura, etiquetas y resolución de secretos)
    ├── configmap.yaml       # Configuración no sensible (Nginx envsubst y parámetros de runtime)
    ├── secret.yaml          # Secreto nativo fallback cuando ESO está deshabilitado
    ├── secretstore.yaml     # SecretStore local/opcional del chart
    ├── api-deployment.yaml  # Deployment de la API backend (Node.js/Express TypeScript)
    ├── api-hpa.yaml         # HorizontalPodAutoscaler v2 para escalado dinámico de la API
    ├── web-deployment.yaml  # Deployment del frontend web (Nginx)
    ├── web-service.yaml     # Service del frontend web
    ├── web-hpa.yaml         # HorizontalPodAutoscaler v2 para frontend
    ├── postgres-statefulset.yaml # Base de datos PostgreSQL 17 con volumen persistente (PVC)
    ├── postgres-service.yaml # Service de PostgreSQL 17
    ├── redis-deployment.yaml # Capa de caché y rate-limiting en memoria (Valkey 8 / Redis RESP, ADR-031)
    ├── pgbouncer-deployment.yaml # Pooler de conexiones para PostgreSQL
    ├── migrate-job.yaml     # Job de migración de esquema Drizzle previo al arranque de la API
    ├── seed-job.yaml        # Job de siembra inicial/enriquecimiento del catálogo Pokémon
    ├── externalsecret.yaml  # Recurso ExternalSecret para inyección vía ESO
    ├── ingress-tls-externalsecret.yaml # ExternalSecret para certificado TLS de Ingress/Gateway
    ├── network-policies.yaml # Reglas de aislamiento de red Kubernetes Zero-Trust
    ├── cilium-network-policies.yaml # Políticas eBPF L7 de inspección y control de egreso
    ├── backup-cronjob.yaml  # Tareas programadas de respaldo de datos
    ├── backup-gdrive-cronjob.yaml # Sincronización programada off-site a Google Drive
    ├── backup-restore-verify-cronjob.yaml # Prueba automatizada de restauración y paridad
    ├── pdb.yaml             # PodDisruptionBudget para garantizar alta disponibilidad
    ├── resourcequota.yaml   # Cuotas de recursos a nivel de namespace
    ├── limitrange.yaml      # Límites y requests por defecto de contenedores
    ├── servicemonitor.yaml  # ServiceMonitor para scraping de métricas Prometheus
    ├── gateway.yaml         # Gateway API perimetral (ADR-016)
    ├── httproute.yaml       # HTTPRoute para enrutamiento L7 vía Gateway API
    └── ingress.yaml         # Enrutamiento perimetral Ingress HTTP/HTTPS
```

---

## 🔒 Controles de Resiliencia y Seguridad en Plantillas

1. **Seguridad en Contenedores:** Contextos de seguridad estrictos (`readOnlyRootFilesystem`, `runAsNonRoot: true`, `drop: ["ALL"]`, `allowPrivilegeEscalation: false`).
2. **Alta Disponibilidad:** PodDisruptionBudget configurado para evitar indisponibilidad durante drenado o actualización de nodos.
3. **Desacoplamiento de Secretos:** Uso del helper `pokedex.secretName` en `_helpers.tpl` para resolver transparentemente secretos nativos o generados dinámicamente por External Secrets Operator.

---

## 🚀 Comandos Canónicos de Validación (vía Taskfile)

```bash
# Validar sintaxis y buenas prácticas con Helm Lint
task helm:lint

# Renderizar manifiestos base con values.yaml
task helm:template

# Renderizar y validar perfil estático de producción (INFRA-011)
task helm:template:prod

# Renderizar overrides GitOps de pre-prod (Proxmox) y blueprint cloud
task helm:template:proxmox
task helm:template:cloud
```
