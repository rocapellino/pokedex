# 🛡️ Arquitectura de Seguridad, DMZ y Aislamiento de Red

Este documento describe el modelo de **Defensa en Profundidad (*Defense in Depth*)**, segmentación de red (*DMZ*), principio de mínimo privilegio (*Least Privilege*), políticas *fail-closed*, mitigación de SSRF a nivel de kernel de red y seguridad de la cadena de suministro aplicadas en **Kubernetes**, **Docker Compose** y en la integración con **Grafana Cloud** mediante **Grafana Alloy**.

---

## 📑 Tabla de Contenidos

1. [Principios Rectores de Seguridad](#1-principios-rectores-de-seguridad)
2. [Diagrama de Flujo: Topología de Red y Aislamiento de 4 Capas](#2-diagrama-de-flujo-topología-de-red-y-aislamiento-de-4-capas)
3. [Matriz de Control de Acceso, Redes y Puertos](#3-matriz-de-control-de-acceso-redes-y-puertos)
4. [Segmentación en Docker Compose](#4-segmentación-en-docker-compose)
5. [Aislamiento en Kubernetes (`NetworkPolicies`)](#5-aislamiento-en-kubernetes-networkpolicies)
   - [5.1. Denegación por Defecto (Default Deny)](#51-denegación-por-defecto-default-deny)
   - [5.2. Aislamiento Estricto de PostgreSQL Mediado por PgBouncer](#52-aislamiento-estricto-de-postgresql-mediado-por-pgbouncer)
   - [5.3. Egress Anti-SSRF y Protección de Metadatos Cloud (IMDS)](#53-egress-anti-ssrf-y-protección-de-metadatos-cloud-imds)
   - [5.4. Aislamiento L7 Egress: Cilium FQDN NetworkPolicy (Consolidado)](#54-aislamiento-l7-egress-cilium-fqdn-networkpolicy-consolidado)
   - [5.5. Restricción de Tráfico DNS a CoreDNS](#55-restricción-de-tráfico-dns-a-coredns)
6. [Seguridad en la Cadena de Suministro y Control de Admisión (Kyverno + Cosign)](#6-seguridad-en-la-cadena-de-suministro-y-control-de-admisión-kyverno--cosign)
7. [Inmutabilidad de Artefactos OCI y Digest Pinning](#7-inmutabilidad-de-artefactos-oci-y-digest-pinning)
8. [Mecanismos Fail-Closed en la Aplicación](#8-mecanismos-fail-closed-en-la-aplicación)
9. [Manejo Seguro de Secretos y Credenciales](#9-manejo-seguro-de-secretos-y-credenciales)

---

## 1. Principios Rectores de Seguridad

1. **Superficie de Ataque Mínima:** Únicamente la capa de presentación Web (Nginx / Ingress Controller) y las consolas de observabilidad autorizadas exponen puertos hacia el exterior.
2. **Cero Exposición de Bases de Datos:** Ni PostgreSQL (`5432`) ni Redis (`6379`) exponen puertos públicos en producción. Operan en redes internas aisladas sin enrutamiento a Internet.
3. **Aislamiento Lateral (Zero-Trust):**
   - El frontend (`pokemon-web`) no tiene conectividad de red hacia PostgreSQL ni Redis.
   - El backend (`pokemon-api`, Express en puerto `:3000`) es el único intermediario validado.
   - En producción con PgBouncer activo, la API **no puede comunicarse directamente con PostgreSQL**: toda conexión pasa obligatoriamente por el pooler de conexiones.
   - La observabilidad y telemetría están centralizadas en **Grafana Cloud** mediante Grafana Alloy, eliminando acoplamientos de red locales como `monitoring-net` en Docker Compose.
4. **Protección Egress Anti-SSRF:** La salida a Internet de los pods de aplicación está restringida a HTTPS (443) y filtra explícitamente mediante `ipBlock` los rangos de metadatos de Cloud (IMDS `169.254.169.254/32`), redes privadas RFC 1918 y loopback.
5. **Ejecución No-Root:** Todos los contenedores corren bajo usuarios sin privilegios (UID numérico no privilegiado en el backend y en el frontend, verificado en `apps/*/Dockerfile`).
6. **Cifrado en Tránsito en el Ingress:** En los entornos Proxmox, Traefik termina TLS en el entrypoint `websecure` con un certificado de la CA interna entregado por ESO desde Vault, y redirige `web` con una redirección permanente 301 (`permanent: true` en `setup_k3s.yaml`) ([ADR-016](../decisions/ADR-016-ingress-tls-and-http-hardening.md), enmienda 2026-10-03). La cookie de sesión `Secure` y los orígenes CORS `https://` dependen de esa terminación; [`tests/gitops/environment_http_contract.test.ts`](../../tests/gitops/environment_http_contract.test.ts) exige la coherencia.
7. **Arquitectura Fail-Closed:** Ante fallos de componentes auxiliares de seguridad (Redis o PostgreSQL), las operaciones sensibles se bloquean preventivamente en lugar de continuar en estado vulnerable.

---

## 2. Diagrama de Flujo: Topología de Red y Aislamiento de 4 Capas

```mermaid
flowchart TD
    subgraph PUBLIC_ZONE["🌐 CAPA 1: ZONA DMZ / PÚBLICA (pokedex-frontend-net)"]
        CLIENT["👤 Usuarios / Navegadores"] -->|HTTP :8080| WEB["🌐 pokemon-web (Nginx Reverse Proxy)\n• Servido de HTML/CSS/JS estáticos\n• Cabeceras de seguridad CSP\n• Ejecución no-root (UID 101)"]
    end

    subgraph APP_ZONE["⚙️ CAPA 2: ZONA DE APLICACIÓN (pokedex-backend-net)"]
        WEB -->|HTTP interno :3000\nProxy /api/*, /pokemons| API["⚙️ pokemon-api (Node.js 24 + Express)\n• Escucha en puerto 3000\n• Validador XSS y anti-DoS\n• Rate limiting Lua y timing-safe auth\n• Usuario no-root UID 10001"]
    end

    subgraph DATA_ZONE["🗄️ CAPA 3: ZONA DE DATOS AISLADA (internal: true)"]
        API -->|TCP :6432| PGB["🛡️ PgBouncer (Pooler)\n• Mediador obligatorio en prod\n• Rate limit de sockets"]
        PGB -->|TCP :5432| DB[("🗄️ pokemon-postgres (PostgreSQL 17)\n• Tabla pokedex_entries JSONB\n• Secuencia atómica pokedex_id_seq\n• Ingress exclusivo de PgBouncer/Seeder")]
        API -->|TCP :6379\nRESP Protocol| REDIS[("⚡ pokemon-redis-svc (Valkey 8)\n• Caché pokedex:list:*\n• Revocación distribuida revoked:jti\n• Rate limiter scripts Lua")]
    end

    subgraph OBS_ZONE["📊 CAPA 4: ZONA DE OBSERVABILIDAD (Grafana Alloy / Cloud)"]
        API -->|HTTP interno :3000\nScrape /metrics + OTLP :4317| ALLOY["📡 Grafana Alloy (Agente K8s)\n• Scrape Prometheus /metrics\n• Logs JSON stdout y trazas OTLP"]
        ALLOY -->|HTTPS :443 Egress| GCLOUD["📈 Grafana Cloud (Mimir / Loki / Tempo)"]
    end

    subgraph EGRESS_OUT["🌍 EGRESS EXTERNO (Internet / Gemini AI)"]
        API -->|HTTPS :443 con ipBlock Anti-SSRF| GEMINI["🤖 Google Gemini AI API"]
    end

    %% Reglas de bloqueo estricto
    WEB -.->|🚫 BLOQUEADO: Sin ruta de red| DB
    WEB -.->|🚫 BLOQUEADO: Sin ruta de red| REDIS
    API -.->|🚫 BLOQUEADO en prod: By-pass PgBouncer prohibido| DB
    API -.->|🚫 BLOQUEADO: IMDS 169.254.169.254 / RFC 1918| METADATA["☁️ Cloud Metadata IMDS"]
    CLIENT -.->|🚫 BLOQUEADO: Puertos cerrados| API
    CLIENT -.->|🚫 BLOQUEADO: Puertos cerrados| DB
    CLIENT -.->|🚫 BLOQUEADO: Puertos cerrados| REDIS

    classDef public fill:#0284c7,stroke:#0369a1,color:#fff;
    classDef app fill:#6366f1,stroke:#4338ca,color:#fff;
    classDef data fill:#059669,stroke:#047857,color:#fff;
    classDef obs fill:#ea580c,stroke:#c2410c,color:#fff;
    classDef egress fill:#8b5cf6,stroke:#7c3aed,color:#fff;
    classDef blocked fill:#ef4444,stroke:#b91c1c,color:#fff;

    class PUBLIC_ZONE public;
    class APP_ZONE app;
    class DATA_ZONE data;
    class OBS_ZONE obs;
    class EGRESS_OUT egress;
    class METADATA blocked;
```

---

## 3. Matriz de Control de Acceso, Redes y Puertos

| Componente | Repositorio | Redes Asignadas | Puerto Interno | Puerto Host | Accesible Desde | Bloqueado Para |
| :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| **Frontend (`pokemon-web`)** | `pokedex` | `pokedex-frontend-net` | `8080` (HTTP) | `8080` | Internet / Clientes | `pokedex-backend-net` |
| **Backend API (`pokemon-api`)** | `pokedex` | `pokedex-frontend-net` / `pokedex-backend-net` | `3000` | `3000` *(dev)* | `pokemon-web` | Acceso directo sin proxy en producción |
| **PgBouncer (`pgbouncer`)** | `pokedex` | `pokedex-backend-net` | `6432` | — | `pokemon-api` | `pokemon-web`, Internet |
| **PostgreSQL 17** | `pokedex` | `pokedex-backend-net` | `5432` | `5432` *(dev)* | `pgbouncer`, `db-seeder` | `pokemon-web`, `pokemon-api` *(en prod)*, Internet |
| **Valkey 8 (`pokemon-redis-svc`)** | `pokedex` | `pokedex-backend-net` | `6379` | `6379` *(dev)* | `pokemon-api` | `pokemon-web`, Internet |
| **Grafana Cloud / Alloy** | N/A (SaaS) | Egress HTTPS (443) | — | — | Agentes de telemetría K8s / host | Tráfico Ingress no solicitado |

---

## 4. Segmentación en Docker Compose

En [`docker-compose.yaml`](../../docker-compose.yaml) se definen dos redes aisladas bajo el patrón DMZ (la observabilidad fue migrada a Grafana Cloud y ya no requiere una red local compartida):

```yaml
networks:
  frontend-net:
    name: pokedex-frontend-net
    driver: bridge
    internal: false  # Permite al contenedor web publicar el puerto 8080 hacia el host

  backend-net:
    name: pokedex-backend-net
    driver: bridge
    internal: true   # Aislamiento total: sin enrutamiento ni acceso a internet
```

---

## 5. Aislamiento en Kubernetes (`NetworkPolicies`)

Implementado en [`infra/helm/pokedex/templates/network-policies.yaml`](../../infra/helm/pokedex/templates/network-policies.yaml):

### 5.1. Denegación por Defecto (Default Deny)

La política `default-deny-all-ingress` bloquea por defecto cualquier tráfico no explícitamente autorizado en el namespace de la aplicación.

#### Ingreso a la API

La política `allow-api-ingress` admite tráfico en el puerto de la API solo desde tres orígenes, sin `ipBlock`
(AUD-ARCH-NET-001, [ADR-013](../decisions/ADR-013-zero-trust-network-architecture.md)):

1. El frontend web del mismo namespace.
2. El controlador de entrada del entorno (`networkPolicies.ingressController`), porque el Gateway/Ingress enruta `/api/` y
   `/pokemons` directo a la API. Cada entorno declara su namespace y etiquetas en su values: Cilium Gateway API
   (`kube-system` / `cilium-envoy`) por defecto y Traefik de K3s en [`proxmox-preprod/values.yaml`](../../gitops/environments/proxmox-preprod/values.yaml).
3. El scraper de métricas (`networkPolicies.metricsScraper`), que además presenta `METRICS_BEARER_TOKEN`.

[`tests/security/network_policies_security.test.ts`](../../tests/security/network_policies_security.test.ts) verifica
estos orígenes sobre el chart renderizado en cada perfil.

### 5.2. Aislamiento Estricto de PostgreSQL Mediado por PgBouncer

Cuando `pgbouncer.enabled: true` está activo (por defecto en producción):

1. **API Egress:** La API pierde la regla de salida hacia `component: database` y **solo** se le concede salida a `component: pgbouncer` en el puerto 6432.
2. **PostgreSQL Ingress:** La política de entrada de la base de datos restringe el origen exclusivamente a los pods etiquetados con:
   - `app.kubernetes.io/component: pgbouncer`
   - `app.kubernetes.io/component: db-seeder` (Job de siembra del catálogo)
   - `app.kubernetes.io/component: db-migrator` (Job de migración del esquema, única vía de DDL; su política
     `allow-db-migrator-egress` solo le permite DNS y PostgreSQL, [ADR-011](../decisions/ADR-011-persistence-drizzle-orm-and-pgbouncer.md))
   - `backup` y `dr-verification` cuando `backup.enabled` está activo
   Cualquier paquete TCP directo desde un pod de la API hacia PostgreSQL es descartado por el CNI.

### 5.3. Egress Anti-SSRF y Protección de Metadatos Cloud (IMDS)

Para prevenir ataques de Server-Side Request Forgery (SSRF) dirigidos a endpoints de metadatos o reconocimiento de subredes internas del clúster, la regla de egress HTTPS en el puerto 443 implementa filtrado CIDR estricto:

```yaml
- ports:
    - protocol: TCP
      port: 443
  to:
    - ipBlock:
        cidr: 0.0.0.0/0
        except:
          - 169.254.169.254/32  # AWS/GCP/Azure Cloud Metadata IMDS
          - 10.0.0.0/8          # RFC 1918 Private Class A
          - 172.16.0.0/12       # RFC 1918 Private Class B
          - 192.168.0.0/16      # RFC 1918 Private Class C
          - 127.0.0.0/8         # Loopback
```

### 5.4. Aislamiento L7 Egress: Cilium FQDN NetworkPolicy (Consolidado)

Para neutralizar por completo el riesgo de exfiltración externa de datos y ataques Command and Control (C2), se ha consolidado el control perimetral de salida bajo el principio de menor complejidad operativa (ADR-020 / Plan de Consolidación):

1. **Cilium eBPF con FQDN Allowlist (`CiliumNetworkPolicy` - Estándar L7):**
   El kernel eBPF inspecciona a nivel de socket el tráfico de salida y autoriza exclusivamente conexiones a nombres de dominio plenamente cualificados autorizados:
   - `generativelanguage.googleapis.com` (API de Google Gemini)
   - `*.githubusercontent.com` / `raw.githubusercontent.com` (Sprites y avatares oficiales)
   - `*.pokeapi.co` / `pokeapi.co` (Datos públicos de Pokémon)

2. **NetworkPolicy L4 Baseline con Anti-SSRF Estricto:**
   Como salvaguarda complementaria o en entornos sin inspección FQDN activa, se bloquea por defecto todo tráfico hacia metadatos de nube (`169.254.169.254/32`) y subredes privadas RFC1918 (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`). El proxy Envoy satélite previo fue podado para eliminar saltos innecesarios y consumo redundante de recursos.

### 5.5. Restricción de Tráfico DNS a CoreDNS

La resolución de nombres de dominio (puerto 53 TCP/UDP) no queda abierta a cualquier IP externa; está restringida exclusivamente a los pods del clúster etiquetados con `k8s-app: kube-dns`.

---

## 6. Seguridad en la Cadena de Suministro y Control de Admisión (Kyverno + Cosign)

```mermaid
flowchart LR
    GH_ACTIONS["🤖 GitHub Actions (ci.yaml)\nRama main"] -->|1. Genera SBOM CycloneDX| TRIVY["📋 Trivy"]
    GH_ACTIONS -->|2. Firma OIDC Keyless| COSIGN["✍️ Cosign"]
    COSIGN -->|3. Registra transparencia| REKOR["📜 Rekor Public Ledger"]
    COSIGN -->|4. Push Imagen + Firma + SBOM| GHCR["📦 GitHub Container Registry"]

    GHCR -->|5. Intento de despliegue Pod| K8S_API["☸️ Kubernetes API Server"]
    K8S_API -->|6. Validación de Admisión| KYVERNO["🛡️ Kyverno Admission Controller\n(ImageValidatingPolicy / ValidatingPolicy: Enforce)"]
    KYVERNO -->|7. Consulta firma y ledger| REKOR
    KYVERNO -->|Firma OIDC legítima de ci.yaml@refs/heads/main| ADMIT["✅ Pod Aceptado"]
    KYVERNO -->|Imagen sin firma o workflow ajeno| REJECT["🚫 Pod Rechazado"]
```

- **Política Kyverno:** Definida en [`infra/k8s/kyverno-cosign-policy.yaml`](../../infra/k8s/kyverno-cosign-policy.yaml).
- **Modo `Enforce`:** Bloquea en tiempo de admisión cualquier intento de ejecutar una imagen que no haya sido firmada por el workflow oficial de GitHub Actions:
  - Emisor OIDC: `https://token.actions.githubusercontent.com`
  - Sujeto: `https://github.com/rocapellino/pokedex/.github/workflows/ci.yaml@refs/heads/main`
  - Ledger Rekor: `https://rekor.sigstore.dev`

---

## 7. Inmutabilidad de Artefactos OCI y Digest Pinning

Para evitar descargas no deterministas, colisiones de tags y ataques de sustitución de imágenes:

1. **Eliminación del tag `latest`:** Los despliegues de Helm fijan la versión semántica del chart (`appVersion`) o un digest SHA-256 inmutable.
2. **Soporte de Digest Criptográfico:** Los despliegues de Helm permiten parametrizar `digest: "sha256:..."` garantizando que Kubernetes verifique el hash inmutable antes de la ejecución.
3. **Imágenes de Infraestructura Fijadas por Digest:**
   - PgBouncer está anclado a `pgbouncer/pgbouncer:1.25.2@sha256:c0c55b277858ca308eb5df7baf8b83fbaea60b2c666604f29d8fe25e9decac68`.
   - Frontend Nginx está anclado a `nginx:1.31-alpine@sha256:25a0ee122bb000ec1286aa01f6dd34c8e01fb1a2c730e723398c513093cdc2c8`. La **fuente única de verdad** es la línea `FROM` de `apps/frontend/Dockerfile`: el job *Frontend Web CI* extrae de ahí la versión y el digest para validar la configuración de Nginx, de modo que la versión validada nunca puede divergir de la desplegada.

---

## 8. Mecanismos Fail-Closed en la Aplicación

El backend `server.ts` implementa principios de seguridad estricta para evitar estados intermedios vulnerables:

1. **Logout Fail-Closed:**
   - Al revocar una sesión, primero se comprueba la firma criptográfica HMAC con `ADMIN_SESSION_SECRET`.
   - Si la firma es inválida, se responde **`400 Bad Request`** impidiendo la inyección de identificadores arbitrarios.
   - Si Redis está caído y no se puede registrar la revocación distribuida, se responde inmediatamente con **`503 Service Unavailable`** impidiendo aceptar una sesión como "cerrada" cuando otros nodos del clúster aún la considerarían válida.
2. **Mutaciones Protegidas (`requireWritableStorage`):**
   - Si la base de datos PostgreSQL se encuentra en fallo, se bloquean preventivamente todas las solicitudes `POST /pokemons`, `PUT` y `DELETE` con **`503 Service Unavailable`**, evitando escrituras en memoria desincronizadas.
3. **Cuota Diaria de IA Fail-Closed:**
   - La cuota de 200 peticiones/día por IP para llamadas a Gemini se gestiona en Redis. Si Redis no está disponible, el middleware deniega el acceso con **`503 Service Unavailable`** para evitar el agotamiento de presupuesto o saturación de la API de IA.
4. **Validación Timing-Safe:**
   - Comparaciones criptográficas seguras contra ataques de canal lateral basados en tiempo (`crypto.timingSafeEqual`).
5. **Sanitización contra Inyección XSS:**
   - Todo campo de entrada se analiza contra patrones de scripts HTML o esquemas `javascript:`, retornando **`422 Unprocessable Entity`**.

---

## 9. Manejo Seguro de Secretos y Credenciales

- **Cero Secretos en Claro en Git:** Ningún archivo de configuración contiene contraseñas reales. Se provee exclusivamente [`.env.example`](../../.env.example).
- **Detección Preventiva con Gitleaks:** Hook local de pre-commit y pipeline [`.github/workflows/security-gitleaks.yaml`](../../.github/workflows/security-gitleaks.yaml) con reglas estrictas ([`.gitleaks.toml`](../../.gitleaks.toml)).
- **Desacoplamiento Canónico con External Secrets Operator (ESO) y HashiCorp Vault CE:**
  - En entornos on-premise (Proxmox VE), ESO sincroniza credenciales desde **HashiCorp Vault CE** (LXC 810 con almacenamiento Raft, TLS 1.2+ y el rol RBAC `pokedex-preprod-role`; `pokedex/prod` queda reservada para el blueprint cloud, ADR-030).
  - En el blueprint prod cloud (inactivo, ADR-030), ESO sincroniza desde el backend elegido al activarlo, mediante `ClusterSecretStore/cloud-secret-store`.
  - El Chart de Helm desacopla el nombre mediante `pokedex.secretName` (`secrets.existingSecret: "pokemon-secrets"`), erradicando el almacenamiento de secretos en Git. Bitnami Sealed Secrets fue formalmente retirado bajo `CLN-002`.
