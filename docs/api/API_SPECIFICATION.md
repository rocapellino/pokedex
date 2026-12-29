# 📡 Especificación de Contratos y Endpoints de la API REST

Esta guía define formalmente todos los endpoints REST, parámetros, estructuras de payload, esquemas de autenticación, validaciones de seguridad y códigos de estado HTTP expuestos por el backend **Pokémon API** (Node.js 24 LTS + Express 5.x + TypeScript 7.x).

---

## 📑 Tabla de Contenidos

1. [Información General y Arquitectura de Middlewares](#1-información-general-y-arquitectura-de-middlewares)
2. [Diagrama de Flujo del Pipeline de Procesamiento HTTP](#2-diagrama-de-flujo-del-pipeline-de-procesamiento-http)
3. [Autenticación, Sesiones y Seguridad Criptográfica](#3-autenticación-sesiones-y-seguridad-criptográfica)
4. [Endpoints de Autenticación y Sesiones](#4-endpoints-de-autenticación-y-sesiones)
5. [Endpoints del Catálogo de Pokémon](#5-endpoints-del-catálogo-de-pokémon)
6. [Endpoints de Inteligencia Artificial (AI Services)](#6-endpoints-de-inteligencia-artificial-ai-services)
7. [Endpoints del Sistema, Salud y Monitoreo](#7-endpoints-del-sistema-salud-y-monitoreo)
8. [Endpoints Administrativos y de Utilidad](#8-endpoints-administrativos-y-de-utilidad)
9. [Esquema de Datos de Pokémon (TypeScript Interfaces)](#9-esquema-de-datos-de-pokémon-typescript-interfaces)
10. [Códigos de Estado HTTP y Manejo de Errores](#10-códigos-de-estado-http-y-manejo-de-errores)
11. [Referencia Canónica de Rate Limiters](#11-referencia-canónica-de-rate-limiters)

---

## 1. Información General y Arquitectura de Middlewares

- **Base URL Local:** `http://localhost:3000` (Backend API) / `http://localhost:8080` (vía Nginx Ingress Proxy).
- **Formato de Comunicación:** `application/json; charset=utf-8`.
- **Runtime:** Node.js 24 LTS compilado con esbuild sobre contenedor Alpine endurecido (`USER 1000:1000` en imagen, `runAsUser: 10001` en Kubernetes).
- **Límite de Payload:** Máximo de 250 KB (`express.json({ limit: '250kb' })`) para prevenir ataques DoS por saturación de memoria.
- **Cabeceras de Seguridad:** Inyección automática de `Content-Security-Policy`, `Strict-Transport-Security`, `Permissions-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `X-XSS-Protection: 0` y `Referrer-Policy: strict-origin-when-cross-origin`. Supresión de `X-Powered-By`.
- **Políticas CORS:** Configuración en modo *fail-closed*. En producción exige definición explícita de `CORS_ORIGINS`; en desarrollo restringe estrictamente a loopback (`localhost:3000`, `localhost:8080`, `127.0.0.1`).
- **Estrategia de Caché y Validación Condicional:** Catálogo en memoria y Valkey 8 con resolución sub-3ms mediante claves `pokedex:list:*` e invalidación automática ante mutaciones. Validación condicional de clientes mediante cabeceras `ETag` y `Cache-Control: public, max-age=60, stale-while-revalidate=300`.
- **Contrato OpenAPI 3.1 (Clientes Móviles):** Los endpoints públicos de lectura y salud consumidos por el cliente móvil Flutter (`apps/mobile`) están formalizados en [openapi.yaml](./openapi.yaml) y validados contra `@pokedex/contracts` (ADR-032).

---

## 2. Diagrama de Flujo del Pipeline de Procesamiento HTTP

```mermaid
flowchart TD
    REQ(["Petición Entrante HTTP"]) --> MW1["1. Headers de Hardening\n(CSP, HSTS, nosniff, SAMEORIGIN)"]
    MW1 --> MW2{"2. CORS Policy\n(¿Origen permitido?)"}
    MW2 -->|No permitido| ERR_CORS["❌ 403 / Error CORS\nFail-closed en producción"]
    MW2 -->|Permitido| MW3["3. Body Parser\n(JSON limit: 250kb)"]
    MW3 --> MW4["4. Métricas Prometheus\n(Tracker de duración y status)"]
    MW4 --> MW5{"5. Rate Limiting Híbrido\n(Redis Lua / Memoria Local)"}
    MW5 -->|Excedido o Redis Down en Fail-Closed| ERR_429["❌ 429 Too Many Requests / 503"]
    MW5 -->|Permitido| ROUTE_HANDLER{"6. Despachador de Rutas"}

    ROUTE_HANDLER -->|Pública GET /pokemons| H_READ["Lectura Caché ETag"]
    ROUTE_HANDLER -->|Auth POST /auth/*| H_AUTH["Gestor de Sesiones"]
    ROUTE_HANDLER -->|Admin CRUD POST/PUT/DEL| H_ADMIN["verifyAdmin & requireWritableStorage"]
    ROUTE_HANDLER -->|IA POST /api/v1/ai/*| H_AI["aiRateLimiter & aiDailyQuotaLimiter"]
    ROUTE_HANDLER -->|Salud /readyz /metrics| H_MON["Health & Metrics"]

    H_ADMIN --> VAL_DATA{"Validación & XSS"}
    VAL_DATA -->|Contiene HTML/<script>| ERR_422["❌ 422 Unprocessable Entity"]
    VAL_DATA -->|Válido| PG_MUT[("PostgreSQL 17\nPersistencia Segura")]

    classDef normal fill:#2563eb,stroke:#1d4ed8,color:#fff;
    classDef error fill:#dc2626,stroke:#b91c1c,color:#fff;
    classDef branch fill:#f59e0b,stroke:#d97706,color:#fff;
    classDef data fill:#10b981,stroke:#047857,color:#fff;

    class MW1,MW3,MW4 normal;
    class MW2,MW5,ROUTE_HANDLER,VAL_DATA branch;
    class ERR_CORS,ERR_429,ERR_422 error;
    class PG_MUT,H_READ,H_AUTH,H_ADMIN,H_AI,H_MON data;
```

---

## 3. Autenticación, Sesiones y Seguridad Criptográfica

El backend implementa un esquema de autenticación **timing-safe** de doble capa con desacoplamiento estricto de secretos:

1. **`ADMIN_API_KEY`:** Secreto administrativo utilizado exclusivamente para:
   - Autenticación directa de scripts/máquinas mediante cabecera `Authorization: Bearer <ADMIN_API_KEY>` o `X-API-Key: <ADMIN_API_KEY>`.
   - Intercambio por tokens de sesión temporales vía `POST /api/v1/auth/session`.
2. **`ADMIN_SESSION_SECRET`:** Clave criptográfica simétrica dedicada exclusivamente a:
   - Firmar tokens de sesión HMAC SHA-256 (`Bearer <base64url_payload>.<base64url_signature>`).
   - Verificar la validez de los tokens sin exponer la clave administrativa maestra.
3. **Prevención de Timing Attacks:** Todas las comparaciones de contraseñas y claves se ejecutan mediante `crypto.timingSafeEqual` sobre hashes SHA-256 de longitud constante fija.
4. **Estructura del Token de Sesión:**

   ```json
   {
     "role": "admin",
     "exp": 1725814400,
     "jti": "5a7f9b0c2e3d4a1b"
   }
   ```

5. **Revocación Distribuida Fail-Closed:** Al cerrar sesión (`POST /api/v1/auth/logout`), se valida primero la firma HMAC del token para rechazar firmas apócrifas con `400 Bad Request`. Si es válido, se almacena el `jti` en Redis bajo la clave `revoked:<jti>` con TTL exacto al tiempo restante de expiración. Si Redis no está disponible, el sistema responde `503 Service Unavailable` bloqueando el logout en modo *fail-closed*.

---

## 4. Endpoints de Autenticación y Sesiones

### 4.1. Iniciar Sesión / Emitir Cookie de Sesión

- **Ruta:** `POST /api/v1/auth/session`
- **Autenticación:** Requiere `{ "apiKey": "<ADMIN_API_KEY>" }` en el cuerpo JSON (`req.body`).
- **Entrega del Token:** El token HMAC se emite exclusivamente en una cookie `HttpOnly` (`Set-Cookie`) para mitigar XSS y no se expone en el cuerpo JSON.
- **Rate Limit:** 5 solicitudes/minuto por IP (`authRateLimiterStandard` + `authRateLimiter`, *fail-closed* si Redis está configurado y fuera de línea).
- **Respuesta Exitosa (`200 OK`):**

  ```json
  {
    "authenticated": true,
    "expires_in": 14400,
    "expiresAt": 1725814400000
  }
  ```

- **Respuesta de Error (`401 Unauthorized`):**

  ```json
  {
    "detail": "Clave administrativa inválida."
  }
  ```

- **Respuesta de Error (`503 Service Unavailable`):** Retornada si `ADMIN_API_KEY` no está configurada en el servidor (`{ "detail": "Servicio de autenticación no disponible: ADMIN_API_KEY no configurada en el servidor." }`).

---

### 4.2. Verificar Sesión Activa

- **Ruta:** `GET /api/v1/auth/session`
- **Autenticación:** Cookie `HttpOnly` de sesión (o credencial de sesión extraída por `extractSessionTokenFromRequest`).
- **Rate Limit:** 60 solicitudes/minuto por IP (`sessionReadRateLimiterStandard` + `sessionReadRateLimiter`, con fallback a memoria local).
- **Respuesta Exitosa (`200 OK` — sesión válida):**

  ```json
  {
    "authenticated": true,
    "expiresAt": 1725814400000
  }
  ```

- **Respuesta Exitosa (`200 OK` — sin sesión o token inválido/expirado/revocado):**

  ```json
  {
    "authenticated": false
  }
  ```

---

### 4.3. Cerrar Sesión y Revocar Token

- **Ruta:** `POST /api/v1/auth/logout`
- **Autenticación:** Cookie `HttpOnly` de sesión (u origen de token aceptado por `extractSessionTokenFromRequest`).
- **Protección CSRF:** Ejecuta `validateSessionCsrf` antes de revocar el token.
- **Rate Limit:** 5 solicitudes/minuto por IP (`authRateLimiterStandard` + `authRateLimiter`).
- **Comportamiento Fail-Closed:**
  1. Valida criptográficamente la firma HMAC del token con `ADMIN_SESSION_SECRET`.
  2. Si la firma es falsa o corrupta: **`400 Bad Request`** (`Token de sesión inválido o firma HMAC apócrifa.`).
  3. Si la firma es válida: almacena `revoked:<jti>` en Redis con TTL.
  4. Si Redis está caído: **`503 Service Unavailable`** (`No fue posible registrar la revocación de la sesión en el clúster distribuido (Redis no disponible).`).
  5. Limpia la cookie de sesión mediante `Set-Cookie` (`buildLogoutCookie`).
- **Respuesta Exitosa (`200 OK`):**

  ```json
  {
    "detail": "Sesión finalizada y token revocado correctamente."
  }
  ```

---

## 5. Endpoints del Catálogo de Pokémon

### 5.1. Listar y Filtrar Pokémon (Con Paginación Segura Anti-DoS)

- **Ruta:** `GET /pokemons`
- **Autenticación:** Pública (sin credenciales).
- **Parámetros de Consulta (Query Params):**

  | Parámetro | Tipo | Restricción Anti-DoS | Descripción |
  | :--- | :--- | :--- | :--- |
  | `tipo` | `string` | Máx. 50 caracteres | Filtra por tipo elemental en español (ej: `Fuego`, `Agua`, `Eléctrico`). |
  | `nombre` | `string` | Máx. 100 caracteres | Búsqueda por subcadena insensible a mayúsculas/minúsculas. |
  | `limit` | `integer` | Rango: **1 a 100** (defecto: 50) | Límite máximo de resultados por página. |
  | `offset` | `integer` | Rango: **0 a 10.000** (defecto: 0) | Desplazamiento inicial para paginación segura. |

- **Cabeceras de Respuesta:**
  - `ETag`: Hash determinista de la colección para validación del lado del cliente (`If-None-Match`).
  - `Cache-Control`: `public, max-age=60, stale-while-revalidate=300`.
- **Respuesta Exitosa (`200 OK`):** Array JSON de objetos Pokémon.
- **Respuesta Condicional (`304 Not Modified`):** Retornada si `If-None-Match` coincide con el ETag actual.

---

### 5.2. Obtener Detalle de un Pokémon por ID

- **Ruta:** `GET /pokemons/:id`
- **Parámetros de Ruta:** `:id` (Entero positivo, ej: `25`).
- **Respuesta Exitosa (`200 OK`):** Objeto Pokémon completo. Si la especie tiene megaevoluciones, incluye `megaevoluciones`, y si es legendaria o mítica, `clasificacion` (ver [sección 9](#9-esquema-de-datos-de-pokémon-typescript-interfaces)); ambos son campos de solo lectura.
- **Respuesta de Error (`404 Not Found`):**

  ```json
  {
    "detail": "Pokémon con id 9999 no encontrado"
  }
  ```

---

### 5.3. Crear un Nuevo Pokémon

- **Ruta:** `POST /pokemons`
- **Autenticación:** Requiere `Bearer <Token>` o `ADMIN_API_KEY`.
- **Rate Limit:** 30 solicitudes/minuto por IP (`mutationRateLimiter`).
- **Protección Writable Storage:** Si PostgreSQL está inaccesible, responde inmediatamente con **`503 Service Unavailable`** impidiendo escrituras en memoria desincronizadas.
- **Sanitización XSS:** Valida que ningún campo contenga `<...>` o `javascript:`. En caso de detección responde **`422 Unprocessable Entity`**.
- **Asignación de ID:** Si no se especifica `id`, la secuencia atómica `pokedex_id_seq` asigna automáticamente el siguiente valor disponible a partir del máximo actual o 1008+.
- **Cuerpo de la Petición (Request Body):**

  ```json
  {
    "nombre": "Pecharunt",
    "tipo": "Veneno",
    "tipos": ["Veneno", "Fantasma"],
    "habilidades": ["Títere Tóxico"],
    "habitat": "Desconocido",
    "imagen": "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/1025.png",
    "caracteristicas": {
      "altura": 0.3,
      "peso": 0.3,
      "fuerza": 88,
      "edad": 1,
      "categoria": "Pokémon Subyugador",
      "descripcion": "Almacena toxinas en su caparazón con forma de melocotón."
    },
    "stats": {
      "hp": 88,
      "attack": 88,
      "defense": 160,
      "sp_attack": 88,
      "sp_defense": 88,
      "speed": 88
    }
  }
  ```

- **Respuesta Exitosa (`201 Created`):** Objeto JSON del Pokémon creado con su `id` asignado.

---

### 5.4. Actualizar un Pokémon Existente

- **Ruta:** `PUT /pokemons/:id`
- **Autenticación:** Requiere `Bearer <Token>` o `ADMIN_API_KEY`.
- **Rate Limit:** 30 solicitudes/minuto.
- **Descripción:** Actualiza de forma parcial o total las propiedades de un Pokémon, persiste los cambios en PostgreSQL e invalida inmediatamente las claves de caché de Redis (`pokedex:list:*`).
- **Respuesta Exitosa (`200 OK`):** Objeto Pokémon actualizado.
- **Campos de solo lectura:** `megaevoluciones` y `clasificacion` provienen del catálogo y no se pueden crear, editar ni borrar desde la API: se ignoran en `POST` y se conservan sin cambios en `PUT`.

---

### 5.5. Eliminar un Pokémon

- **Ruta:** `DELETE /pokemons/:id`
- **Autenticación:** Requiere `Bearer <Token>` o `ADMIN_API_KEY`.
- **Rate Limit:** 30 solicitudes/minuto.
- **Descripción:** Elimina el registro de PostgreSQL e invalida la caché en Redis.
- **Respuesta Exitosa (`200 OK`):**

  ```json
  {
    "mensaje": "Pokémon con id 25 eliminado con éxito"
  }
  ```

---

## 6. Endpoints de Inteligencia Artificial (AI Services)

Servicios de IA generativa integrados nativamente con **Google AI Studio (`@google/genai`)** utilizando el modelo **Gemini 2.5 Flash**:

- **Autenticación:** `verifyAIKey` exige que `AI_API_KEY` esté configurada en el servidor (si falta responde `503 Service Unavailable`) y acepta `X-API-Key` o `Authorization: Bearer` con `<AI_API_KEY>` o `<ADMIN_API_KEY>` (no tokens de sesión HMAC).
- **Validación de Payload (Zod):** Los cuerpos de petición se validan con esquemas Zod estrictos; ante payload inválido responde **`400 Bad Request`** (`{ "error": "<mensaje>" }`).
- **Control de Tasa y Cuotas:**
  - Rate Limiter por minuto: **10 solicitudes/minuto** por IP (`aiRateLimiterStandard` + `aiRateLimiter`).
  - Cuota diaria fail-closed: **200 solicitudes/día** por IP (`aiDailyQuotaLimiter`). Si Redis está configurado y caído, aplica política *fail-closed* (`503 Service Unavailable`) para prevenir consumo descontrolado de tokens.
- **Timeout y Resiliencia:** Todas las llamadas a la API de Gemini están protegidas por un timeout estricto de **12 segundos** (`withTimeout(12000)`). En caso de timeout o indisponibilidad de API Key, se activa de forma transparente un generador determinista local de respaldo.
- **Tokens Máximos:** `maxOutputTokens: 1024` para garantizar tiempos de respuesta ágiles.

---

### 6.1. Generar Diagrama de Arquitectura

- **Ruta:** `POST /api/v1/ai/diagram`
- **Cuerpo de la Petición:** `prompt` obligatorio (texto no vacío, truncado a máx. 1000 caracteres) y `diagram_type` opcional (máx. 64 caracteres).

  ```json
  {
    "prompt": "Flujo de lectura con caché Redis y fallback en PostgreSQL",
    "diagram_type": "flowchart"
  }
  ```

- **Respuesta Exitosa (`200 OK`):** Objeto JSON retornado por `generateDiagram` con el diagrama generado y sus metadatos.

---

### 6.2. Generar Especificación de Mockup de UI

- **Ruta:** `POST /api/v1/ai/mock`
- **Cuerpo de la Petición:** `prompt` obligatorio (texto no vacío, truncado a máx. 1000 caracteres) y `framework` opcional (máx. 64 caracteres).

  ```json
  {
    "prompt": "Componente de cadena evolutiva de Pokémon",
    "framework": "html-css"
  }
  ```

- **Respuesta Exitosa (`200 OK`):** Retorna la especificación JSON estructurada del componente.

---

### 6.3. Generar Prompt de Asset de Imagen

- **Ruta:** `POST /api/v1/ai/image`
- **Aspect Ratios Soportados:** `"1:1"` (por defecto si se omite), `"16:9"`, `"9:16"`, `"4:3"`, `"3:4"`.
- **Cuerpo de la Petición:**

  ```json
  {
    "prompt": "Ilustración estilo Sugimori de un Pokémon dragón eléctrico",
    "aspect_ratio": "1:1"
  }
  ```

- **Respuesta Exitosa (`200 OK`):** Retorna el prompt estructurado y metadata del asset.

---

## 7. Endpoints del Sistema, Salud y Monitoreo

| Endpoint | Método | Autenticación | SLA / Propósito | Respuesta Típica |
| :--- | :---: | :--- | :--- | :--- |
| **`/healthz`** | `GET` | Pública | **Liveness Probe**: Verifica que el proceso Express responda al event loop. | `healthy\n` (`200 OK`) |
| **`/readyz`** | `GET` | Pública | **Readiness Probe**: Verifica conectividad contra PostgreSQL (*fail-closed*) y reporta el estado de Redis (*fail-open*, ADR-027). | `{"status":"ready","database":"postgres","postgres_connected":true,"redis_connected":true,"postgres_total_records":1025,"memory_total_records":0,"pokemons_count":1025}` (`200 OK` o `503 Service Unavailable`) |
| **`/version`** (alias **`/api/v1/version`**) | `GET` | Pública | **Metadatos de Versión (VER-002)**: Expone versión semántica (`APP_VERSION`), commit (`GIT_SHA`/`COMMIT_SHA`) y estado de persistencia como campos independientes (`unknown` si faltan en runtime). | `ServiceVersionResponse` (`app`, `version`, `git_sha`, `node_version`, `uptime_seconds`, `environment`, `database`) |
| **`/metrics`** | `GET` | **Fail-Closed en producción** (`Authorization: Bearer <METRICS_BEARER_TOKEN>`) | **Prometheus Scrape Endpoint**: Expone contadores, histogramas de latencia y uptime en formato OpenMetrics. En `NODE_ENV=production` responde `503` si falta `METRICS_BEARER_TOKEN` y `401` si el token es inválido; abierto en desarrollo/test. | Texto plano de métricas estándar |

---

## 8. Endpoints Administrativos y de Utilidad

### 8.1. Panel de Backoffice (`/backoffice.html`)

- **Rutas alternativas:** `/admin`, `/backoffice`, `/backoffice.html`
- **Control de Acceso:** Middleware `adminIpRestricted` que restringe el acceso al panel a la lista `ADMIN_ALLOWED_IPS` (IPs exactas o rangos CIDR IPv4/IPv6) más el loopback (`127.0.0.1`, `::1`). En `NODE_ENV=production` opera en modo **fail-closed**: si `ADMIN_ALLOWED_IPS` está vacía, solo permite acceso desde loopback y responde `403` al resto (`AUD-SEC-IP-001`). Las entradas inválidas se ignoran y el prefijo IPv4-mapeado (`::ffff:a.b.c.d`) se normaliza.

---

## 9. Esquema de Datos de Pokémon (TypeScript Interfaces)

```typescript
export interface PokemonStats {
  hp: number;
  attack: number;
  defense: number;
  sp_attack: number;
  sp_defense: number;
  speed: number;
}

export interface PokemonCharacteristics {
  altura: number;        // En metros
  peso: number;          // En kilogramos
  fuerza: number;
  edad: number;
  categoria?: string;
  descripcion?: string;
}

/**
 * Megaevolución: transformación de combate de la especie base. No tiene número de Pokédex
 * Nacional propio ni `id`: cuelga de `Pokemon.megaevoluciones` y se identifica por `clave`.
 * Solo lectura (se carga desde el catálogo). `habilidades` puede ir vacía si PokeAPI aún no
 * publica las de una megaevolución reciente.
 */
export interface MegaEvolution {
  clave: string;         // Slug estable, ej: "charizard-mega-x"
  nombre: string;        // Ej: "Mega-Charizard X"
  imagen: string;        // Arte oficial (HTTPS)
  tipos: string[];       // 1 a 2 tipos
  habilidades: string[]; // 0 a 3 habilidades
  stats: PokemonStats;   // Las seis estadísticas base
  peso: number;          // En kilogramos
  altura: number;        // En metros
}

export interface Pokemon {
  id: number;
  nombre: string;
  tipo: string;
  tipos?: string[];
  habilidades?: string[];
  habitat?: string;
  imagen: string;
  caracteristicas?: PokemonCharacteristics;
  stats?: PokemonStats;
  evoluciones?: any;
  megaevoluciones?: MegaEvolution[]; // Hasta 6, solo lectura
  clasificacion?: 'legendario' | 'mitico'; // Según PokeAPI; ausente en el resto de especies, solo lectura
}
```

---

## 10. Códigos de Estado HTTP y Manejo de Errores

| Código HTTP | Nombre Estándar | Causa en Pokédex API |
| :---: | :--- | :--- |
| **`200 OK`** | Success | Consulta `GET`, actualización `PUT`, eliminación `DELETE` o sesión `POST /auth/*`. |
| **`201 Created`** | Created | Pokémon creado exitosamente vía `POST /pokemons`. |
| **`304 Not Modified`** | Not Modified | La cabecera `If-None-Match` del cliente coincide con el `ETag` actual. |
| **`400 Bad Request`** | Bad Request | Payload JSON malformado o intento de logout con token de firma apócrifa/corrupta. |
| **`401 Unauthorized`** | Unauthorized | Credencial ausente, token revocado, expirado o con firma HMAC inválida. |
| **`403 Forbidden`** | Forbidden | Violación de directiva de seguridad CORS o intento de acceso desde IP no autorizada. |
| **`404 Not Found`** | Not Found | ID de Pokémon no existente en la base de datos o catálogo. |
| **`422 Unprocessable Entity`** | Unprocessable Entity | Payload inválido o detección de vectores XSS (etiquetas HTML `<...>` o `javascript:`). |
| **`429 Too Many Requests`** | Rate Limit Exceeded | Superado el límite de solicitudes por ventana de tiempo. Cabecera `Retry-After: <segundos>`. |
| **`503 Service Unavailable`** | Service Unavailable | **Fail-Closed**: Fallo en PostgreSQL al intentar mutación de escritura, o fallo en Redis al intentar revocación de sesión o cálculo de cuota de IA. |

---

## 11. Referencia Canónica de Rate Limiters

> [!NOTE]
> Estos valores deben mantenerse sincronizados con las definiciones en `apps/backend/src/middleware/rate-limiter.ts`.
> El backend aplica **defensa en doble capa**: junto a cada limitador híbrido Redis/memoria corre su homólogo `*Standard` basado en `express-rate-limit` (`globalRateLimiterStandard`, `sessionReadRateLimiterStandard`, `authRateLimiterStandard`, `mutationRateLimiterStandard` y `aiRateLimiterStandard`). Si se modifica un límite en el código, actualizar la tabla correspondiente en este documento.

| Middleware | Endpoint(s) | Límite | Ventana | Fail-Closed en Redis? |
| :--- | :--- | :--- | :--- | :--- |
| `globalRateLimiter` | Global (excepto `/healthz`, `/readyz`, `/metrics`) | **300 req** | 1 min | No (fallback a memoria) |
| `sessionReadRateLimiter` | `GET /api/v1/auth/session` | **60 req** | 1 min | No (fallback a memoria) |
| `authRateLimiter` | `POST /api/v1/auth/session`, `POST /api/v1/auth/logout` | **5 req** | 1 min | **Sí** (`503` si Redis configurado y offline) |
| `mutationRateLimiter` | `POST /pokemons`, `PUT /pokemons/:id`, `DELETE /pokemons/:id` | **30 req** | 1 min | **Sí** (`503` si Redis configurado y offline) |
| `aiRateLimiter` | `POST /api/v1/ai/*` | **10 req** | 1 min | **Sí** (`503` si Redis configurado y offline) |
| `aiDailyQuotaLimiter` | `POST /api/v1/ai/*` | **200 req** | 24 h | **Sí** (`503` si Redis configurado y offline) |

**Fuente de verdad:** [`apps/backend/src/middleware/rate-limiter.ts`](../../apps/backend/src/middleware/rate-limiter.ts)
