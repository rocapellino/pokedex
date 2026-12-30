---
name: repo-security
description: "Evaluación DevSecOps: secretos, autenticación, cabeceras, supply chain, CI y Kubernetes. Usar al tocar middleware de auth, cabeceras HTTP, secretos, permisos de workflows o políticas de red, o ante alertas de seguridad."
---

# repo-security

## Objetivo

Ejecutar auditorías y evaluaciones de seguridad DevSecOps profundas, repetibles y rigurosas sobre todas las capas de `rocapellino/pokedex`: código de aplicación, dependencias, pipelines de CI/CD, infraestructura de contenedores, políticas de clúster Kubernetes y supply chain.

## Alcance y Verificaciones de Dominio

- **Gestión de Secretos y Rotación:**
  - Búsqueda de secretos, tokens o credenciales expuestas en código, historial git o artefactos de build.
  - Verificación del contrato de External Secrets Operator (ESO) con HashiCorp Vault CE (`pokedex/preprod` operativo; `pokedex/prod` reservado al blueprint prod cloud inactivo, ADR-030).
  - Cumplimiento de la rotación automatizada con Reloader en blueprint prod cloud y `rollout restart` controlado en `proxmox-preprod` ([ADR-005](../../../docs/decisions/ADR-005-secret-management.md), [ADR-030](../../../docs/decisions/ADR-030-environment-model-local-dev-proxmox-preprod-cloud-prod.md)).
- **Seguridad de Aplicación y API:**
  - Validación de esquemas Zod en todas las entradas de datos externos.
  - Aislamiento Egress y protección anti-SSRF mediante Cilium L7 NetworkPolicies en blueprint prod cloud y NetworkPolicies estándar L3/L4 en `proxmox-preprod` (ADR-013, ADR-030).
  - Cabeceras de seguridad HTTP (CSP, Permissions-Policy, X-Content-Type-Options, Referrer-Policy).
  - Rate limiting distribuido respaldado en Valkey / Redis.
- **Seguridad en Contenedores y Kubernetes:**
  - Dockerfiles multi-stage basados en imágenes mínimas (Alpine/distroless), sin usuarios root: `USER` numérico no privilegiado verificado contra los Dockerfiles vigentes (`apps/*/Dockerfile`), nunca contra un UID fijo copiado en esta skill.
  - Pod Security Standards (`baseline` / `restricted`), `readOnlyRootFilesystem: true`, y supresión de `ALL` capabilities.
  - Restricciones de admisión mediante políticas Kyverno.
- **Supply Chain Security:**
  - Pinning estricto de imágenes mediante digest SHA256 inmutable en Helm y GitOps.
  - Verificación de firma criptográfica con Cosign y atestaciones SLSA Provenance.
  - Generación obligatoria de SBOM en formato CycloneDX.
- **Hardening de CI/CD:**
  - Permisos de menor privilegio (`permissions:`) explícitos por job en GitHub Actions.
  - Pinning de acciones de terceros por SHA de commit.
  - Protección de contextos de build mediante `.dockerignore` y `.gitignore`.

## Comandos

- `/repo-security`: Evaluación integral de seguridad DevSecOps de extremo a extremo.
- `/repo-security app`: Auditoría de código backend, middlewares de seguridad, Zod y saneamiento.
- `/repo-security supply-chain`: Verificación de SBOM, firmas Cosign, OCI digests y procedencia.
- `/repo-security ci`: Auditoría de permisos de runners, secretos y workflows de GitHub Actions.
- `/repo-security k8s`: Evaluación de NetworkPolicies, Pod Security, Kyverno y secretos de K8s.

## Formato de Salida y Gobernanza

Aplica el contrato común de [skill-contract.md](../_shared/skill-contract.md): metodología, formato de hallazgos y reporte, Markdown Quality Gate e idioma.

Reglas propias de esta skill:

- **Planes de Cambio:** Toda remediación de vulnerabilidad debe planificarse con [change-plan.md](../_shared/change-plan.md) y evaluarse con `repo-impact`.
- **Integración MCP (`trivy`):** Para escaneos de vulnerabilidades en imágenes OCI, Dockerfiles, dependencias y configuraciones de infraestructura, apoyarse en el servidor gobernado `trivy` (`security-readonly`, [`.mcp/registry.yaml`](../../../.mcp/registry.yaml)).
  - *Cuándo invocar:* Al modificar `Dockerfile` o imágenes base, al alterar dependencias en `package.json`, o al modificar manifiestos de infraestructura ([`infra/helm/`](../../../infra/helm/), [`infra/ansible/`](../../../infra/ansible/), [`gitops/`](../../../gitops/)).
  - *Cuándo NO invocar:* Modificaciones puramente documentales (`docs/`, `*.md`), cambios cosméticos de estilos UI o refactorizaciones de código interno que no alteren dependencias ni empaquetado de contenedores.
  - *Criterios de Severidad:* Vulnerabilidades con severidad `CRITICAL` o `HIGH` son bloqueantes y exigen remediación inmediata o actualización de versión. Severidades `MEDIUM` o `LOW` se someten a triaje y planificación con [`change-plan.md`](../_shared/change-plan.md).
  - *Tratamiento de Falsos Positivos y Excepciones:* Prohibido eludir análisis mediante flags ad-hoc o desactivación de escáneres. Todo falso positivo o riesgo aceptado justificado debe documentarse formalmente y registrarse en la configuración de excepciones bajo principio Zero-Trust (sin ignorar categorías globales).
