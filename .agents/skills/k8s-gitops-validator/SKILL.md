---
name: k8s-gitops-validator
description: "Validación y hardening de manifiestos Kubernetes, Helm charts y árboles de ArgoCD. Ejecuta comprobaciones con Kubeconform, Kube-Linter, Checkov IaC, políticas Kyverno y directrices de red Zero-Trust."
---

# k8s-gitops-validator

## Objetivo

Garantizar la seguridad, conformidad de esquemas y postura DevSecOps de todos los artefactos de infraestructura como código (Helm, Kubernetes y GitOps con ArgoCD) antes de su integración a ramas principales.

> [!NOTE]
> **Frontera con `repo-architecture`:** `k8s-gitops-validator` ejecuta la validación técnica de manifiestos, esquemas y políticas; `repo-architecture` analiza coherencia sistémica, ADR Drift y trazado de rutas (`route-trace`).

## Alcance y Reglas de Infraestructura

1. **Jerarquía y Delimitación de Entornos (ADR-030):**
   - **Local Dev:** Docker Compose o Kind (`infra/k8s/kind-cluster.yaml`).
   - **Pre-Prod On-Premise:** Target `ACTIVE` desplegado en Proxmox VE (LXC 800) mediante `infra/helm/pokedex/` y sincronizado por `gitops/apps/app-proxmox-preprod.yaml`.
   - **Prod Cloud Blueprint:** Declarado e inactivo en `gitops/apps/app-cloud.yaml` y `gitops/environments/cloud/`.
2. **Validación de Esquemas OpenAPI (Kubeconform):**
   - Todo manifiesto renderizado debe validar contra la versión de Kubernetes declarada en [`.tool-versions`](../../../.tool-versions) y [`.github/workflows/infra.yaml`](../../../.github/workflows/infra.yaml), sin esquemas omitidos de forma no justificada.
3. **Buenas Prácticas y Políticas de Seguridad (Kube-Linter & Checkov):**
   - Cumplir con la configuración canónica en `.kube-linter.yaml` y `.checkov.yaml`.
   - Pods no privilegiados, `runAsNonRoot: true`, `readOnlyRootFilesystem: true`, límites de recursos (`resources.limits` y `resources.requests`) y prohibición terminante de imágenes `:latest` en producción.
4. **Admisión con Kyverno (ADR-017):**
   - Ejecutar la suite de pruebas de políticas de admisión con `kyverno test infra/k8s/kyverno-test/` (o vía `repo-tool-exec` si no está instalado en local: `npm run tool:exec -- run kyverno test infra/k8s/kyverno-test/`).
5. **Aislamiento de Red Zero-Trust (ADR-013):**
   - Denegación por defecto en ingress/egress mediante `NetworkPolicy` y `CiliumNetworkPolicy`.
   - Bloqueo estricto de Egress hacia Cloud Metadata IMDS (`169.254.169.254/32`) para prevenir ataques SSRF.

## Comandos de Verificación

```bash
# 1. Validar sintaxis y contratos del chart Helm (usa binary local o contenedor fijado por digest)
task helm:lint
# Alternativa directa vía repo-tool-exec:
# npm run tool:exec -- run helm lint infra/helm/pokedex

# 2. Ejecutar validación de manifiestos y buenas prácticas
npm run test:gitops

# 3. Validar contratos de admisión y seguridad K8s
npm run test:security
```

---

> [!NOTE]
> Esta skill cumple estrictamente el contrato transversal [`_shared/skill-contract.md`](../_shared/skill-contract.md).
