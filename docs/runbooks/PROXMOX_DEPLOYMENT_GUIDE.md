# 🖥️ Guía de Operación y Despliegue en Proxmox VE (On-Premises & Private Cloud)

Esta guía detalla los procedimientos oficiales para aprovisionar, configurar y operar la infraestructura de **Pokédex** en servidores **Proxmox Virtual Environment (PVE)**.

De acuerdo con **[ADR-030](../decisions/ADR-030-environment-model-local-dev-proxmox-preprod-cloud-prod.md) (Modelo de Entornos)** y **ADR-025 (Separación de Management Plane y Runtime Plane)**:

- **On-Premise (Proxmox VE):** Aloja únicamente el entorno de Pre-producción (K3s en el LXC 800, `10.10.13.100`). La producción en VM KVM se retiró (paso 5 de ADR-030).
- **Cloud:** Producción se declara como un **blueprint agnóstico e inactivo**, que garantiza que el Helm chart universal y los contratos de la aplicación puedan migrar a la nube sin rediseñar la arquitectura.

---

## 📑 Tabla de Contenidos

1. [Arquitectura por Planos (Management Plane vs Runtime Plane)](#1-arquitectura-por-planos-management-plane-vs-runtime-plane)
2. [Gestión Canónica de Secretos (ESO + Vault) y Justificación de Redeploy](#2-gestión-canónica-de-secretos-eso--vault-y-justificación-de-redeploy)
3. [Aprovisionamiento de Infraestructura con OpenTofu (IaaS)](#3-aprovisionamiento-de-infraestructura-con-opentofu-iaas)
4. [Bastion Host como Management Plane On-Premise (LXC 820)](#4-bastion-host-como-management-plane-on-premise-lxc-820)
5. [Hardening del Sistema Operativo y Firewall con Ansible](#5-hardening-del-sistema-operativo-y-firewall-con-ansible)
6. [Aprovisionamiento y Configuración Endurecida de Vault CE con Ansible](#6-aprovisionamiento-y-configuración-endurecida-de-vault-ce-con-ansible)
7. [Instalación de Kubernetes Runtime (K3s) y CNI](#7-instalación-de-kubernetes-runtime-k3s-y-cni)
8. [Despliegue y Sincronización GitOps con ArgoCD](#8-despliegue-y-sincronización-gitops-con-argocd)
9. [Verificación en Vivo de Aislamiento Egress y Anti-SSRF](#9-verificación-en-vivo-de-aislamiento-egress-y-anti-ssrf)
10. [Procedimiento de Rotación de Secretos y Reinicio Progresivo (Rollout Restart)](#10-procedimiento-de-rotación-de-secretos-y-reinicio-progresivo-rollout-restart)

---

## 1. Arquitectura por Planos (Management Plane vs Runtime Plane)

```text
                               GitHub
                                 │
                          GitHub Actions
                                 │
                   ┌─────────────┴─────────────┐
                   │                           │
              Prod Cloud                  On-Premise
             (Blueprint)                   Proxmox
             (Inactivo)                   (Operativo)
                                               │
                                ┌──────────────┴──────────────┐
                                ▼                             ▼
                     ┌─────────────────────┐       ┌─────────────────────┐
                     │  Management Plane   │       │    Runtime Plane    │
                     │  • Bastion (LXC 820)│       │  • K3s (ID 800)     │
                     │  • OpenTofu (IaaS)  │       │    - API & Web      │
                     │  • Ansible (Config) │       │    - PostgreSQL/Redis│
                     │  • ArgoCD (GitOps)  │       │    - Grafana Alloy  │
                     │  • Vault/K8s CLIs   │       │  • Vault CE (LXC 810│
                     └─────────────────────┘       └─────────────────────┘
```

### Cadena Estricta de Responsabilidad On-Premise (Source of Truth)

1. **OpenTofu (IaaS):** Crea infraestructura inmutable (VMs, LXCs, CPU, RAM, disco, redes, IPs y firewall perimetral).
2. **Ansible (Config):** Configura sistemas operativos (paquetes base, hardening de kernel/SSH, UFW, runtime K3s, HashiCorp Vault y herramientas en Bastion).
3. **ArgoCD (GitOps):** Reconcilia el estado deseado en Kubernetes (Deployments, Services, ConfigMaps, ExternalSecrets, NetworkPolicies).
4. **GitHub Actions (CI/CD):** Ejecuta validaciones de calidad y seguridad, compila y firma imágenes OCI, y publica manifiestos.

---

## 2. Gestión Canónica de Secretos (ESO + Vault) y Justificación de Redeploy

- **Cero Archivos de Secretos en Disco Productivo:** No se almacenan archivos `.env` ni credenciales en texto claro en los servidores de Proxmox.
- **Exclusión Estricta en Automatizaciones:** Las tareas de Ansible aplican la lista canónica de exclusiones [`infra/ansible/deploy_excludes.txt`](../../infra/ansible/deploy_excludes.txt), impidiendo la transferencia accidental de archivos locales hacia los nodos.
- **Mecanismo Canónico Universal (ESO):** Conforme al estándar de arquitectura consolidado, la sincronización de secretos en Proxmox se realiza exclusivamente mediante **External Secrets Operator (ESO)** conectado a **HashiCorp Vault (Community Edition)**:

  - **Topología Canónica:**

    ```text
    Proxmox (LXC 810: Vault CE @ 10.10.13.110:8200)
       ↓ (k8s auth method / pokedex-preprod-role [Least Privilege])
    ESO (External Secrets Operator en K3s)
       ↓ (ClusterSecretStore / vault-backend-preprod)
    ExternalSecret (pokedex-secrets @ secret/data/pokedex/preprod)
       ↓
    pokemon-secrets (K8s Secret nativo consumido vía envFrom)
       ↓
    Deployment Pods (pokemon-api / pokedex-preprod-web)
    ```

  - **Instancia de Vault en Proxmox:** Desplegada en un contenedor LXC dedicado (ID `810`, IP `10.10.13.110`, hostname `vault`) gestionado por OpenTofu y configurado por Ansible.
  - **Definición Canónica ESO:** [`infra/k8s/eso/cluster-secret-store.yaml`](../../infra/k8s/eso/cluster-secret-store.yaml) (`ClusterSecretStore/vault-backend-preprod`).
  - **Secret Generado en Clúster:** `v1/Secret` llamado `pokemon-secrets` en el namespace `pokemon-app`.

### ¿Es necesario un redeploy de la app para que utilice el Vault?

**SÍ, ES ESTRICTAMENTE NECESARIO.** Las razones arquitectónicas y técnicas son:

1. **Snapshot de Variables de Entorno en Linux (`execve`):** El servicio backend Node.js (`pokemon-api`) lee sus credenciales desde `process.env` (inyectadas vía `envFrom: secretRef: name: pokemon-secrets`). El frontend (`pokedex-preprod-web` en pre-prod) corre Nginx y solo sustituye variables de entorno públicas de plantilla (`envsubst`) al iniciar el contenedor. En sistemas operativos basados en Linux, las variables de entorno se copian al espacio de memoria del proceso en el momento exacto de su ejecución inicial (`execve()`). Las modificaciones en Secrets de Kubernetes **no mutan** el entorno de procesos ya en ejecución.
2. **Ausencia Intencional de Stakater Reloader en Proxmox:** Conforme al ADR-030 (perfil Lean de pre-prod), el controlador de Stakater Reloader está expresamente **desactivado** (`reloader.enabled: false`) en Proxmox para ahorrar recursos (CPU/RAM y overhead de RBAC), por lo que el chart omite la anotación `reloader.stakater.com/auto: "true"` en los Deployments ([ADR-005](../decisions/ADR-005-secret-management.md)). Por ende, no existe ningún proceso automático forzando reinicios ante mutaciones de Secrets externos.
3. **Invisibilidad del Hash `checksum/config`:** El mecanismo nativo de Helm `checksum/config` calcula únicamente el hash de ConfigMaps renderizados estáticamente durante `helm upgrade`. No tiene visibilidad sobre cambios asíncronos generados por ESO en el Secret `pokemon-secrets`.
4. **Garantía Zero-Downtime:** El reinicio progresivo (`kubectl rollout restart`) asegura que los nuevos pods carguen las credenciales frescas de Vault pasando exitosamente las sondas de salud (`liveness` y `readiness`) antes de terminar los pods antiguos, garantizando cero tiempo de inactividad.

---

## 3. Aprovisionamiento de Infraestructura con OpenTofu (IaaS)

El módulo en [`infra/opentofu/environments/proxmox/`](../../infra/opentofu/environments/proxmox) es la **única fuente de verdad** para aprovisionar el cómputo en Proxmox VE. No se requiere configuración manual de templates ni cloud-init externo:

### Parámetros de Seguridad Obligatorios

- **Autenticación Exclusiva por API Token:** `proxmox_api_token = "USER@REALM!TOKENID=UUID"` (se prohíbe `root@pam + password`).
- **Verificación TLS Estricta:** `proxmox_insecure = false` por defecto.
- **Acceso por SSH Key:** `ssh_public_key` obligatorio; passwords de usuario nulos.
- **Cadena de Suministro Segura:** Plantillas descargadas exclusivamente vía HTTPS con validación criptográfica SHA256.
- **Aprovisionamiento Conjunto de HashiCorp Vault CE:** El módulo aprovisiona automáticamente el contenedor LXC dedicado para HashiCorp Vault (`vault_enabled = true`, ID `810`, IP `10.10.13.110/24`) para servir como backend de secretos para ESO.

```bash
# Validar sintaxis y planificar con OpenTofu (comandos canónicos)
task infra:validate
task infra:plan:proxmox

# O mediante comandos directos de OpenTofu:
cd infra/opentofu/environments/proxmox
tofu init
tofu apply \
  -var="proxmox_endpoint=https://10.10.13.10:8006/" \
  -var="proxmox_api_token=devops@pve!opentofu=00000000-0000-0000-0000-000000000000" \
  -var="ssh_public_key=$(cat ~/.ssh/id_ed25519.pub)" \
  -var="environment_tier=preprod" \
  -var="vault_enabled=true"
```

---

## 4. Bastion Host como Management Plane On-Premise (LXC 820)

Conforme a **ADR-025**, el contenedor **`820 (bastion)`** (`10.10.13.120/24`) actúa formalmente como el componente central del **Management Plane** dentro de la infraestructura on-premise en Proxmox:

```text
Internet / GitHub Actions
           │  (SSH / Runner Automation)
           ▼
     Bastion LXC (Management Plane)
           │
           ├── kubectl / Helm
           ├── Ansible Orchestration
           ├── Vault CLI & PKI
           └── Herramientas de Diagnóstico
           │
           ▼ (Red de Administración 10.10.13.0/24)
  ┌────────┼────────┐
  ▼        ▼        ▼
Proxmox   K3s     Vault
```

### 🛡️ Guardarraíles Operativos de Bastion (Anti-Drift y SSOT)

Para evitar que el Bastion degenere en un punto de divergencia manual ("snowflake server"), se establecen las siguientes reglas estrictas:

- **Prohibido:** El Bastion **NO** se utiliza para aplicar cambios manuales persistentes, `kubectl apply` ad-hoc, `git pull` manuales ni edición de manifiestos en caliente.
- **Permitido:** Se reserva exclusivamente para:
  1. **Administración y Orquestación:** Ejecución de playbooks de Ansible controlados.
  2. **Troubleshooting y Diagnóstico:** Comprobación de conectividad de red, DNS y salud de endpoints internos.
  3. **Break-Glass:** Operaciones de emergencia y recuperación ante desastres cuando la automatización remota no esté disponible.
- **Git como Única Fuente de Verdad:** El flujo operativo normal es siempre declarativo: `Git -> CI -> ArgoCD -> K3s`. Bastion no almacena el estado del sistema.

### Herramientas Centralizadas en Bastion

- **Orquestación:** `ansible` y `ansible-playbook` con los playbooks del repositorio.
- **Kubernetes:** `kubectl` y `helm` preinstalados para interactuar con el clúster (`10.10.13.100`).
- **Secretos:** `vault` CLI para inspeccionar y operar HashiCorp Vault (`10.10.13.110:8200`).
- **DevOps Core:** `git`, `curl`, `wget`, `jq`, `python3`, `dnsutils`, `netcat-openbsd`.

### Puesta en Marcha y Centralización de Herramientas

Desde la consola web de Proxmox (LXC 820 -> `>_ Console`):

```bash
# 1. Instalar el ecosistema completo de herramientas DevOps
apt-get update && apt-get install -y ansible git curl wget jq python3-pip python3-venv dnsutils netcat-openbsd

# 2. Instalar herramientas CLI oficiales (kubectl, helm, vault)
curl -fsSL https://raw.githubusercontent.com/helm/helm/main/scripts/get-helm-4 | bash
curl -LO "https://dl.k8s.io/release/$(curl -L -s https://dl.k8s.io/release/stable.txt)/bin/linux/amd64/kubectl" && chmod +x kubectl && mv kubectl /usr/local/bin/

# 3. Clonar el repositorio Pokédex para orquestación interna (anclado a Commit SHA inmutable)
git clone https://github.com/rocapellino/pokedex.git /opt/devops/pokedex
cd /opt/devops/pokedex
git checkout <KNOWN_GOOD_COMMIT_SHA_OR_TAG>

# 4. Orquestar el setup de Vault en 10.10.13.110 directamente desde la LAN
ansible-playbook -i infra/ansible/inventories/proxmox/hosts.yaml infra/ansible/playbooks/setup_vault.yaml
```

---

## 5. Hardening del Sistema Operativo y Firewall con Ansible

Una vez que el nodo Proxmox está accesible por SSH, se ejecutan los playbooks de Ansible para estandarizar la configuración del sistema operativo, cargar módulos de kernel y blindar el perímetro de red:

### Baseline de Nodo (Recomendado)

```bash
# Vía Taskfile (comando canónico)
task ansible:prepare -- -e "ansible_host=10.10.13.100"

# O mediante Ansible CLI directo:
ansible-playbook -i infra/ansible/inventories/proxmox/hosts.yaml infra/ansible/playbooks/host_baseline.yaml
```

### Hardening Perimetral y Reglas de Firewall (UFW)

Para restringir los puertos de control de Kubernetes (`6443`, `10250`, `2379`) exclusivamente a las subredes autorizadas:

```bash
ansible-playbook -i infra/ansible/inventories/proxmox/hosts.yaml infra/ansible/playbooks/security_hardening.yaml
```

---

## 6. Aprovisionamiento y Configuración Endurecida de Vault CE con Ansible

El playbook [`infra/ansible/playbooks/setup_vault.yaml`](../../infra/ansible/playbooks/setup_vault.yaml) automatiza el ciclo de vida y blindaje de HashiCorp Vault CE dentro del contenedor LXC (ID 810, IP `10.10.13.110`) bajo un estándar de seguridad de producción y Zero-Trust:

1. **Cifrado en Tránsito (HTTPS / TLS 1.2+):**
   - Se genera una PKI interna con una CA raíz (`vault-ca.crt`) y un certificado emitido para `vault.proxmox.internal.lan` con SANs para `10.10.13.110`, `127.0.0.1` y `localhost`.
   - Se activa el listener TLS estricto en el puerto 8200 (`tls_disable = 0`, `tls_min_version = "tls12"`).
2. **Almacenamiento Transaccional Raft y Anti-Swap:**
   - Se configura `storage "raft"` en `/opt/vault/data` con permisos restrictivos `0700` (`vault:vault`).
   - `disable_mlock = true`: con almacenamiento Raft integrado HashiCorp recomienda desactivar mlock, y el LXC 810 sin privilegios no puede elevar `RLIMIT_MEMLOCK`. El riesgo de volcado a swap se acota con el swap limitado del LXC y el cifrado de disco del host.
3. **Firewall Perimetral UFW:**
   - Se aplica política por defecto de denegación (`default deny incoming`).
   - El puerto API `8200/tcp` se restringe de forma estricta para ser alcanzable únicamente desde los nodos del clúster K8s (`10.10.13.100`), el host Bastion (`10.10.13.120`) y loopback.
   - El puerto `22/tcp` (SSH) solo se permite desde Bastion y subredes autorizadas.
4. **Shamir Secret Sharing Multipartito (5 llaves / umbral 3):**
   - Inicialización con esquema robusto de Shamir (`key-shares=5`, `key-threshold=3`).
5. **Zero-Disk Persistence (Sin Resguardo de Root Token en LXC):**
   - El proceso de inicialización captura las claves de unseal y el root token en memoria de Ansible, aplica el unseal inicial con 3 llaves y configura las entidades de Vault.
   - Se garantiza la eliminación permanente de cualquier archivo `vault-init.json` en el contenedor LXC.
   - Las credenciales se entregan al operador en el nodo de control (Bastion) como `~/vault-init-vault-01.json` con permisos `0600` auditados (`vault_init_export_path`). El playbook incluye una guarda que previene la sobrescritura destructiva si ya existiera un archivo previo. El contrato operacional estipula que este archivo existe estrictamente durante el bootstrap: el operador debe resguardar las 5 llaves Shamir y el root token en custodia offline y purgarlo inmediatamente con `shred -u ~/vault-init-vault-01.json`. Sin esta entrega, Vault queda sellado sin recuperación tras el primer reinicio.
6. **Integración con External Secrets Operator (ESO):**
   - El certificado público de la CA interna se exporta a `infra/k8s/eso/vault-ca.crt` y se enlaza al `ClusterSecretStore/vault-backend-preprod` mediante `caProvider: { type: ConfigMap, name: vault-ca, key: ca.crt, namespace: external-secrets }`, garantizando validación TLS completa sin ignorar certificados.

```bash
# Ejecutar el playbook de aprovisionamiento endurecido de Vault:
ansible-playbook -i infra/ansible/inventories/proxmox/hosts.yaml infra/ansible/playbooks/setup_vault.yaml

# O mediante Taskfile:
task vault:setup:proxmox

# Verificar la salud de la API de Vault vía HTTPS con la CA interna:
curl --cacert infra/k8s/eso/vault-ca.crt https://10.10.13.110:8200/v1/sys/health | jq .
```

---

## 7. Instalación de Kubernetes Runtime (K3s) y CNI

En el contenedor LXC 800 de pre-producción, K3s opera por defecto con su CNI integrado (**Flannel** + `kube-router` para `NetworkPolicy` L3/L4 estándar, `cilium_enabled: false` en [`infra/ansible/playbooks/setup_k3s.yaml`](../../infra/ansible/playbooks/setup_k3s.yaml)), dado que un contenedor LXC comparte el kernel del host y no monta bpf/cgroupv2 para Cilium eBPF L7 ([ADR-013](../decisions/ADR-013-zero-trust-network-architecture.md)). Para entornos en VM KVM completa o el blueprint de producción cloud donde se requiere filtrado **Zero-Trust L7 Egress (`toFQDNs`)**, el playbook admite activar **Cilium eBPF** (`-e "cilium_enabled=true"`).

### Opción A (Recomendada): Provisión Declarativa con Ansible Playbook

El proceso está totalmente automatizado y es idempotente mediante el playbook [`infra/ansible/playbooks/setup_k3s.yaml`](../../infra/ansible/playbooks/setup_k3s.yaml):

```bash
# Ejecutar el playbook de aprovisionamiento desatendido de K3s:
ansible-playbook -i infra/ansible/inventories/proxmox/hosts.yaml infra/ansible/playbooks/setup_k3s.yaml

# O canónicamente vía Taskfile:
task k3s:setup:proxmox
```

Este playbook ejecuta de forma desatendida:

1. Verificación del binario y servicio de K3s preexistente.
2. Configuración de la redirección global HTTP → HTTPS (301) en Traefik (`/var/lib/rancher/k3s/server/manifests/traefik-config.yaml`).
3. Descarga e instalación de K3s con Flannel por defecto en LXC 800 (o con `--flannel-backend=none --disable-network-policy` si `cilium_enabled=true`).
4. Verificación de salud del Kube-apiserver en `https://127.0.0.1:6443/readyz`.
5. Si `cilium_enabled=true`, instalación de Cilium CNI v1.20.5 mediante Helm en el namespace `kube-system` (modo optimizado en memoria RAM sin Hubble UI).
6. Espera activa hasta que el nodo reporte estado `Ready`.

### Opción B: Instalación Manual con Cilium (Solo en VM KVM / Cloud)

Si se requiere instalar manualmente con Cilium en una VM KVM completa o laboratorio con soporte eBPF:

```bash
# 1. Instalación de K3s con Flannel desactivado (preparado para Cilium)
curl -sfL https://get.k3s.io | INSTALL_K3S_EXEC="--flannel-backend=none --disable-network-policy --disable servicelb --disable local-storage" sh -s - \
  --write-kubeconfig-mode 644

# 2. Despliegue de Cilium CNI en modo ligero (sin Hubble UI para optimizar RAM < 250MB)
helm repo add cilium https://helm.cilium.io/
helm repo update
helm upgrade --install cilium cilium/cilium --version 1.20.5 \
  --namespace kube-system \
  --set operator.replicas=1 \
  --set hubble.enabled=false

# 3. Verificar estado del nodo y pods del sistema
kubectl get nodes -o wide
kubectl get pods -n kube-system -l k8s-app=cilium
```

---

## 8. Despliegue y Sincronización GitOps con ArgoCD

Todo despliegue de las cargas de trabajo de Pokédex en Proxmox se realiza mediante **ArgoCD** consumiendo el Helm chart universal. Con [ADR-030](../decisions/ADR-030-environment-model-local-dev-proxmox-preprod-cloud-prod.md), Proxmox aloja un único entorno: pre-producción.

### Pre-producción On-Premise (LXC 800 K3s)

- **Definición de Aplicación ArgoCD:** [`gitops/apps/app-proxmox-preprod.yaml`](../../gitops/apps/app-proxmox-preprod.yaml) (`name: pokedex-preprod`)
- **Capa de Valores de Entorno:** [`gitops/environments/proxmox-preprod/values.yaml`](../../gitops/environments/proxmox-preprod/values.yaml)
- **Secret Backend (ESO):** `vault-backend-preprod` consumiendo `pokedex/preprod` (`secret/data/pokedex/preprod/*`)
- **Nodo K3s:** LXC 800 `pokedex-k8s-node`, IP `10.10.13.100`
- **Destino ArgoCD:** `https://kubernetes.default.svc` (ArgoCD corre dentro del mismo clúster)
- **Ingress Hosts:** `pokedex.preprod.proxmox.internal.lan` y `k8s-preprod.internal.lan`
- **Replicas:** 1 por microservicio (perfil lean para LXC), Reloader deshabilitado (rollout restart gobernado).
- **Catálogo:** completo (1025 Pokémon) mediante el seed job `PostSync` con `SEED_DATASET=full`.

> [!NOTE]
> La producción on-premise en VM KVM (`pokedex-proxmox`, VM 801, `k8s-proxmox.internal.lan`) se retiró con ADR-030; el relevamiento del 2026-10-04 confirmó que la VM nunca se había aprovisionado.

### Requisitos de Red y Resolución DNS

ArgoCD reconcilia in-cluster, por lo que no necesita resolver el apiserver por DNS. Los clientes sí necesitan resolver los hosts del ingress hacia el nodo:

- **Entorno con DNS Corporativo / CoreDNS:** registros A hacia `10.10.13.100` (LXC 800):
  - `pokedex.preprod.proxmox.internal.lan`
  - `k8s-preprod.internal.lan`
- **Entorno sin DNS Centralizado (`/etc/hosts`):**

  ```text
  10.10.13.100  pokedex.preprod.proxmox.internal.lan k8s-preprod.internal.lan
  ```

### Ingress Controller Estandarizado (Traefik)

El entorno Proxmox estandariza sobre el controlador Ingress **Traefik** nativo integrado en K3s (`ingress.className: "traefik"`). La aplicación se publica solo por HTTPS ([ADR-016](../decisions/ADR-016-ingress-tls-and-http-hardening.md), enmienda 2026-10-03):

```yaml
traefik.ingress.kubernetes.io/router.entrypoints: "websecure"
traefik.ingress.kubernetes.io/router.tls: "true"
```

- **Redirección permanente (301) `web → websecure`:** es global de Traefik (`ports.web.http.redirections`). La configura `setup_k3s.yaml` (`task k3s:setup:proxmox`) con el manifiesto `/var/lib/rancher/k3s/server/manifests/traefik-config.yaml`, que K3s aplica sin intervención.
- **Certificado:** un único certificado por entorno con todos los hosts de `ingress.tls`, firmado por la CA interna que ya valida Vault. ESO lo sincroniza como Secret `pokedex-tls-cert` (`kubernetes.io/tls`).

No se requiere desplegar Nginx Ingress Controller adicional en Proxmox, reduciendo el consumo de memoria y la complejidad operacional.

### Alta y Renovación del Certificado TLS del Ingress

Ejecutar en el LXC de Vault, donde reside la CA (`/etc/vault.d/tls/`):

```bash
cd /etc/vault.d/tls
openssl req -new -newkey rsa:2048 -nodes -keyout pokedex-preprod.key -out pokedex-preprod.csr \
  -subj "/CN=pokedex.preprod.proxmox.internal.lan" \
  -addext "subjectAltName=DNS:pokedex.preprod.proxmox.internal.lan,DNS:k8s-preprod.internal.lan"
openssl x509 -req -in pokedex-preprod.csr -CA vault-ca.crt -CAkey vault-ca.key -CAcreateserial \
  -out pokedex-preprod.crt -days 825 -sha256 -copy_extensions copy

# Agregar las propiedades sin pisar el resto del secreto
vault kv patch secret/pokedex/preprod TLS_CRT=@pokedex-preprod.crt TLS_KEY=@pokedex-preprod.key
shred -u pokedex-preprod.key pokedex-preprod.csr
```

ESO refresca el Secret según `externalSecrets.refreshInterval` (1 h); para aplicarlo de
inmediato: `kubectl -n pokemon-app annotate externalsecret <release>-ingress-tls force-sync=$(date +%s) --overwrite`.
Los clientes deben confiar en `vault-ca.crt` (ver
[sección 6](#6-aprovisionamiento-y-configuración-endurecida-de-vault-ce-con-ansible)).

> [!IMPORTANT]
> **Orden de despliegue:** cargar el certificado en Vault y ejecutar `setup_k3s.yaml` **antes**
> de sincronizar la versión que publica el ingress en `websecure`. Sin el Secret, Traefik sirve su
> certificado por defecto y el navegador rechaza la conexión. Validar primero en pre-producción.

### Orígenes CORS por Entorno

Cada `values.yaml` de entorno declara `api.env.corsOrigins` con un origen por host del
ingress, usando el esquema que ve el navegador. Si un entorno no lo declara, hereda el
valor de ejemplo del chart y el backend rechaza el login y las mutaciones del backoffice:
el navegador envía `Origin` en todo `POST`, aunque sea del mismo origen.

Al agregar o renombrar un host en `ingress.hosts`, agregar su origen en `corsOrigins`.
El contrato [`tests/gitops/environment_http_contract.test.ts`](../../tests/gitops/environment_http_contract.test.ts)
falla si un entorno activo omite un host o hereda un dominio de ejemplo.

### Bootstrap de GitOps en el LXC 800 y Pasaje desde el Release Manual

El relevamiento del 2026-10-04 encontró pre-prod desplegado con un `helm install` manual (release `pokedex`), sin ArgoCD ni ESO. El pasaje a GitOps se hace una vez, con estos pasos (desde el Bastion o cualquier estación con `kubectl` y `helm` contra el LXC 800):

1. **Backup verificado:** `pg_dump -Fc` de `pokedex_db` fuera del clúster y restauración de prueba en una base temporal.
2. **Vault (LXC 810):** `task vault:setup:proxmox`. Inicializa Vault, la política y el rol `pokedex-preprod-*` y configura el auth `kubernetes` contra `https://10.10.13.100:6443`. Después cargar `secret/pokedex/preprod` con las claves del Secret `pokemon-secrets` actual y el certificado TLS (sección anterior).
3. **Plataforma:** `task platform:bootstrap:preprod VAULT_CA=/etc/vault.d/tls/vault-ca.crt` instala ESO (`external-secrets.io/v1`), el `ClusterSecretStore`, ArgoCD, los health checks y la Application raíz.
4. **Verificar secretos antes de soltar Helm:** `kubectl -n pokemon-app get externalsecret` en `SecretSynced`.
5. **Retirar la propiedad de Helm sin borrar recursos:** guardar `helm get values pokedex -n pokemon-app` y eliminar los Secrets `sh.helm.release.v1.pokedex.*`. Luego `kubectl -n pokemon-app delete sts postgres --cascade=orphan`: el Pod y el PVC quedan y ArgoCD recrea el StatefulSet con el mismo `volumeClaimTemplate`.
6. **Sincronización:** ArgoCD adopta los recursos de `pokedex-preprod`. Los objetos con nombre derivado del release (`pokedex-*`) se crean con el prefijo `pokedex-preprod-*`, y los huérfanos del release manual se eliminan a mano.
7. **DNS y CA:** `pokedex.preprod.proxmox.internal.lan` y `k8s-preprod.internal.lan` → `10.10.13.100`, y distribuir la CA interna a los clientes.
8. **Redirección HTTP → HTTPS:** si K3s no se instaló con `setup_k3s.yaml`, aplicar a mano su `HelmChartConfig` de Traefik (`ports.web.http.redirections`).

**Lecciones del pasaje del 2026-10-04:**

- El PVC de backup queda `Pending` hasta la primera ejecución del CronJob (`local-path` es `WaitForFirstConsumer`). Sin el health check de `PersistentVolumeClaim` de `gitops/health-checks/`, ArgoCD espera ese PVC indefinidamente.
- Huérfanos del release manual que se eliminaron a mano: `deploy/pokedex-web`, `ingress/pokedex-ingress`, los CronJobs `pokedex-db-backup` y `pokedex-dr-restore-verify` (y sus Jobs), `cm/postgres-init-sql`, las NetworkPolicies, PDBs, `ResourceQuota` y `LimitRange` con prefijo `pokedex-`. Una `ResourceQuota` duplicada suma restricciones, así que no conviene dejarla.
- El `ExternalSecret` adopta el Secret `pokemon-secrets` existente sin cortar los Pods, porque sus variables ya están cargadas.
- Los CronJobs de backup y DR Verify usan `backup.image` (`postgres:17-bookworm`), no la imagen del servidor: `postgres:17-alpine` no trae `openssl` y el backup fallaba con `openssl: not found`. En Debian `/bin/sh` es `dash`, sin `pipefail`, así que los scripts corren con `/bin/bash`. Para probar el ciclo a mano: `kubectl -n pokemon-app create job --from=cronjob/pokedex-preprod-db-backup <nombre>` y luego lo mismo con `pokedex-preprod-dr-restore-verify`.

**Rollback:** antes del paso 5 alcanza con desinstalar ArgoCD y ESO, porque el release manual sigue intacto. Después, `helm install pokedex` con los values guardados y `pg_restore` del backup.

### Sincronización Manual o Automatizada

```bash
# Sincronizar pre-producción vía Taskfile (equivale a argocd app sync pokedex-preprod)
task gitops:sync:preprod

# O verificar el estado de los Pods en el namespace pokemon-app:
task k8s:status
```

---

## 9. Verificación en Vivo de Aislamiento Egress y Anti-SSRF

Para certificar que el clúster Proxmox cumple de manera efectiva con los controles de salida de red:

```bash
# 1. Ejecutar el Job de sonda de seguridad de red en el namespace pokemon-app:
kubectl apply -f infra/k8s/jobs/egress-anti-ssrf-probe-job.yaml

# 2. Inspeccionar los resultados de la sonda:
kubectl logs -n pokemon-app job/pokedex-egress-anti-ssrf-probe -f

# 3. Validar los 6 criterios obligatorios:
#    - https://generativelanguage.googleapis.com -> OK (Permitido por Cilium toFQDNs)
#    - https://pokeapi.co                       -> OK (Permitido por Cilium toFQDNs)
#    - https://example.com                      -> FAIL (Bloqueado por Cilium eBPF L7)
#    - http://169.254.169.254                   -> FAIL (Bloqueado Anti-SSRF IMDS)
#    - http://10.0.0.1                          -> FAIL (Bloqueado Anti-SSRF RFC1918)
#    - http://192.168.1.1                       -> FAIL (Bloqueado Anti-SSRF RFC1918)
```

---

## 10. Procedimiento de Rotación de Secretos y Reinicio Progresivo (Rollout Restart)

Una vez que Vault se encuentra aprovisionado y sincronizado por ESO en `v1/Secret pokemon-secrets`:

### Ejecución del Reinicio Progresivo Canónico

```bash
# Opción 1: Mediante la herramienta TypeScript automatizada del repositorio (con verificación de estado)
npm run k8s:rollout-restart -- --live

# Opción 2: Mediante Taskfile
task k8s:rollout-restart -- --live

# Opción 3: Comandos nativos de kubectl directos
kubectl rollout restart deployment pokemon-api pokemon-web -n pokemon-app
kubectl rollout status deployment pokemon-api -n pokemon-app --timeout=120s
kubectl rollout status deployment pokemon-web -n pokemon-app --timeout=120s
```

### Verificación de Arquitectura y Simulación de Contrato

Para validar en cualquier entorno de CI o local que la arquitectura cumple con todos los contratos de Vault y necesidad de redeploy:

```bash
npm run k8s:verify-vault-architecture
# o ejecutar la suite de pruebas de contrato:
npm test -- tests/security/vault_redeploy_contract.test.ts
```

---

## 11. Operaciones Excepcionales: Procedimiento "Break-Glass" en Bastion Host

En caso de indisponibilidad de GitHub Actions, falla en el controlador de ArgoCD o emergencias P1 que requieran intervención manual directa sobre el clúster K3s o Vault, se debe invocar el **Procedimiento Break-Glass**:

- **Topología:** `Administrador -> SSH -> Bastion Host (LXC 820) -> kubectl / helm / vault / ansible -> K3s`.
- **Auditoría Activa:** Todos los comandos ejecutados quedan registrados con usuario, IP, comando, timestamp y código de salida en `/var/log/bastion/audit.log` y en syslog (`authpriv.notice`).
- **Zero-Drift:** Cualquier modificación manual ejecutada durante la emergencia debe ser reconciliada en Git dentro de las 4 horas posteriores para evitar discrepancias con ArgoCD.
- **Guía Completa:** Ver el documento detallado en [Procedimiento Break-Glass](BREAK_GLASS_PROCEDURE.md).

---

## 12. Aislamiento de Entornos y Dominio de Fallas (SPOF) On-Premise

- **Plataforma Física Única:** Pre-producción (LXC 800) es el único entorno de runtime en Proxmox VE; Vault (LXC 810) y Bastion (LXC 820) comparten el mismo hardware físico (CPU, RAM, storage NVMe, NIC física).
- **Particionamiento Lógico de Vault:** Para no duplicar recursos, Vault utiliza aislamiento lógico de secretos: `secret/data/pokedex/preprod/*` con rol `pokedex-preprod-role`. La ruta `pokedex/prod` queda reservada para el blueprint prod cloud (ADR-030).
- **SPOF Explícito y Mitigación:** La caída del hipervisor físico o corte de energía detiene pre-producción y Vault. Las mitigaciones incluyen copias de seguridad automáticas con Proxmox Backup Server (PBS), snapshots de Raft en Vault y reprovisionamiento 100% reproducible con OpenTofu y Ansible.
- **Análisis Detallado:** Ver [Análisis de Dominios de Falla y SPOF](../architecture/ONPREM_SPOF_AND_FAILURE_DOMAIN_ANALYSIS.md).
