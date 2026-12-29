# ⚙️ Backend API - Pokédex (`@pokedex/backend`)

Servicio HTTP REST en **Node.js 24 LTS**, **Express 5** y **TypeScript** que expone el catálogo oficial de 1.025 Pokémon, operaciones administrativas autenticadas, métricas Prometheus y endpoints generativos con Google Gemini.

---

## Alcance

- **Incluye:** API REST (`/pokemons`, `/api/v1/auth/*`, `/api/v1/ai/*`, `/healthz`, `/readyz`, `/version`, `/metrics`), persistencia en PostgreSQL 17 con Drizzle ORM (`pokedex_entries`), caché, rate limiting y revocación de sesiones en Valkey 8 / Redis RESP, validación de payloads con Zod, trazabilidad W3C y apagado grácil ([ADR-015](../../docs/decisions/ADR-015-pod-lifecycle-graceful-shutdown-and-probes.md)).
- **No incluye:** aplicación web cliente (reside en [`apps/frontend/`](../frontend/README.md); Express solo sirve estáticos como contingencia local cuando no hay Nginx) ni tipos compartidos entre capas (residen en [`packages/contracts/`](../../packages/contracts/README.md)).

---

## Estructura

| Ruta | Responsabilidad |
| :--- | :--- |
| `server.ts` | Entrypoint Express, cabeceras de seguridad, CORS, rate limit, montaje de rutas y graceful shutdown |
| `Dockerfile` | Imagen multi-stage `node:24-alpine` con ejecución no privilegiada (`10001:10001`) y healthcheck |
| `drizzle.config.ts` | Configuración de Drizzle Kit (esquema, carpeta de migraciones y conexión directa) |
| `package.json` | Descriptor del workspace `@pokedex/backend`, dependencias y scripts locales |
| `src/config/` | Verificación de variables de entorno obligatorias al arrancar (`startup-env-check.ts`) |
| `src/controllers/` | Mapeo y normalización de entidades Pokémon entre capas |
| `src/data/` | Catálogo nacional (`pokemon-catalog.full.json`), muestra inicial, megaevoluciones y lógica de seed |
| `src/db/` | Esquema Drizzle (`schema.ts`), migraciones SQL, cliente de pool y runner `migrate.ts` |
| `src/middleware/` | Autenticación, allowlist de IP admin, bearer de `/metrics`, métricas Prometheus, rate limit y tracing W3C |
| `src/routes/` | Routers modulares: `auth.ts`, `health.ts`, `pokemons.ts`, `ai.ts` |
| `src/services/` | Repositorio PostgreSQL, caché Valkey/Redis, autenticación/sesiones e integración Gemini con circuit breaker |
| `src/utils/` | Logger estructurado (Pino), manejo de errores, ETag, paginación, `Result` y ciclo de vida |
| `src/validation/` | Esquemas Zod y validaciones de seguridad para IA y red (anti-SSRF) |
| `src/seed.ts` | Script CLI idempotente de siembra y enriquecimiento del catálogo en PostgreSQL |

---

## Persistencia y Consideraciones Operativas (*Gotchas*)

- **Dos URLs de base de datos ([ADR-011](../../docs/decisions/ADR-011-persistence-drizzle-orm-and-pgbouncer.md)):** `DATABASE_URL` se usa en runtime (PgBouncer `:6432` en modo transacción o PostgreSQL local), mientras que `DIRECT_DATABASE_URL` se prioriza para migraciones DDL y siembra directa contra PostgreSQL `:5432`.
- **Arranque *fail-closed* en producción:** con `NODE_ENV=production`, `startup-env-check.ts` aborta si faltan variables obligatorias, CORS deniega orígenes no configurados, `/metrics` exige `Authorization: Bearer <METRICS_BEARER_TOKEN>` y la API no ejecuta migraciones al iniciar (debe correr `dist/migrate.js` previamente).
- **Siembra segura (`npm run seed`):** selecciona `SEED_DATASET=sample` (35 Pokémon por defecto) o `full` (1.025 Pokémon), no pisa ediciones existentes salvo con `FORCE_SEED=true` (en producción exige `OVERRIDE_PRODUCTION_CONFIRMED`) y falla cerrado si PostgreSQL no responde.
- **Fallback de IA ([ADR-009](../../docs/decisions/ADR-009-ai-resilience-and-contracts.md)):** si falta `GEMINI_API_KEY`, los endpoints `/api/v1/ai/*` operan en modo fallback local protegido por circuit breaker.

---

## Desarrollo y Validación

Desde la raíz del monorepo:

```bash
# Desarrollo, compilación y ejecución del bundle
npm run dev
npm run build:backend
npm run start

# Base de datos y siembra
npm run db:generate
npm run db:migrate
npm run db:lint-migrations
npm run seed

# Calidad y pruebas
npm run lint
npm run typecheck
npm run test:unit
npm run test:integration
npm run test:security
```

---

## Referencias

- [Especificación de API REST](../../docs/api/API_SPECIFICATION.md)
- [Análisis de Base de Datos](../../docs/architecture/DATABASE_ANALYSIS.md)
- [Contratos Fail-Open vs. Fail-Closed](../../docs/architecture/FAIL_OPEN_VS_FAIL_CLOSED_CONTRACTS.md)
- [Contratos Compartidos (`@pokedex/contracts`)](../../packages/contracts/README.md)
- [ADR-009: Resiliencia de IA y Contratos](../../docs/decisions/ADR-009-ai-resilience-and-contracts.md)
- [ADR-010: Autenticación y Manejo de Sesiones](../../docs/decisions/ADR-010-authentication-and-session-management.md)
- [ADR-011: Persistencia con Drizzle ORM y PgBouncer](../../docs/decisions/ADR-011-persistence-drizzle-orm-and-pgbouncer.md)
- [ADR-015: Terminación Grácil y Ciclo de Vida](../../docs/decisions/ADR-015-pod-lifecycle-graceful-shutdown-and-probes.md)
- [ADR-027: Resiliencia Fail-Open vs. Fail-Closed](../../docs/decisions/ADR-027-resilience-fail-open-vs-fail-closed-contracts.md)
