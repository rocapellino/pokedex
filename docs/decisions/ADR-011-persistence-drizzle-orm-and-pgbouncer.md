# ADR-011: Estrategia de Persistencia Relacional, Migraciones Declarativas con Drizzle ORM y Connection Pooling con PgBouncer

## Estado

Aceptado (Activo — Consolida y absorbe ADR-029; enmendado el 2026-10-07: tamaño del pool; el 2026-10-15:
segregación de URLs; y el 2026-10-28: Job de migración dedicado, ver las secciones de Enmienda)

## Contexto

La plataforma Pokédex opera en un entorno de producción distribuido en Kubernetes con escalabilidad horizontal dinámica (HPA hasta 5 réplicas de `pokemon-api`). La capa de persistencia debe resolver desafíos críticos de rendimiento, consistencia y tipado:

1. **Patrón de Tráfico Asimétrico**: El sistema exhibe un patrón de carga dominado por lecturas (99% lecturas contra 1% mutaciones administrativas), donde las consultas requieren búsqueda por nombre, filtrado por tipo elemental y paginación determinista eficiente.
2. **Saturación de Conexiones de Base de Datos en Kubernetes**: Cada réplica de la API Node.js/Express mantiene un pool de conexiones locales. Sin un intermediario, el escalado automático de pods puede agotar rápidamente el límite de conexiones concurrentes (`max_connections`) de PostgreSQL, donde cada conexión asigna memoria dedicada y procesos backend en el motor relacional.
3. **Seguridad de Tipado y Prevención de Deriva de Esquemas (*Schema Drift*)**: El uso de SQL sin tipar o de ORMs pesados basados en abstracciones opacas incrementa el riesgo de desajustes entre la base de datos y la aplicación, aumentando la sobrecarga en tiempo de ejecución (*runtime overhead*).
4. **Modelo Híbrido Relacional y Documental (JSONB)**: Las propiedades canónicas de los Pokémon exigen consultas rápidas e indexadas sobre atributos clave (`id`, `nombre`, `tipo`), a la vez que requieren flexibilidad para almacenar estructuras jerárquicas completas de estadísticas, movimientos y habilidades (`data JSONB`).
5. **Concurrencia Atómica en Mutaciones**: En escenarios de inserción simultánea de nuevos Pokémon, la asignación de identificadores numéricos debe ser atómica y continua, previniendo condiciones de carrera e inconsistencias con el catálogo base de Pokémon canónicos iniciales.
6. **Riesgo Histórico de Doble Fuente de Verdad (*Two Sources of Truth*)**: En etapas tempranas, la inicialización se realizaba mediante scripts estáticos `init.sql` montados en Docker Compose y un ConfigMap en Kubernetes. Esta dualidad competía con las migraciones tipadas de Drizzle y causaba riesgo de divergencia de esquemas y dispersión de datos.

## Decisión

Se adopta una arquitectura de persistencia relacional, migraciones declarativas y multiplexación de conexiones basada en seis directivas técnicas:

### 1. Adopción de Drizzle ORM para Tipado Estricto en Tiempo de Compilación

- Se utiliza **Drizzle ORM** (`drizzle-orm/node-postgres`) para modelar la base de datos en TypeScript puro (`apps/backend/src/db/schema.ts`).
- Drizzle no impone capas de abstracción opacas ni metaprogramación pesada, proporcionando inferencia de tipos estricta (`$inferSelect`, `$inferInsert`) y consultas SQL transparentes y optimizadas.

### 2. Modelo de Datos Híbrido Relacional + JSONB con Índices Especializados

Tabla canónica `pokedex_entries`:

- `id`: Entero clave primaria (`INT PRIMARY KEY`).
- `nombre`: Cadena (`VARCHAR(100)`), indexada mediante `idx_pokedex_nombre` para búsquedas case-insensitive rápidas.
- `tipo`: Cadena (`VARCHAR(50)`), indexada mediante `idx_pokedex_tipo` para filtrado por afinidad elemental.
- `data`: Documento JSONB (`jsonb('data').$type<Pokemon>()`) que almacena la entidad completa validada.
- `updated_at`: Marca temporal con zona horaria (`TIMESTAMP WITH TIME ZONE`) para auditoría y consistencia de réplica.

### 3. Secuencias Atómicas Nativas de PostgreSQL (`pokedex_id_seq`)

- Se implementa la secuencia nativa `pokedex_id_seq` con valor inicial `START WITH 1009`.
- La reserva de nuevos identificadores se ejecuta a nivel de motor relacional mediante `nextval('pokedex_id_seq')`, garantizando unicidad estricta y atomicidad aún bajo alta concurrencia de mutaciones sin requerir bloqueos de tabla (*table locks*).

### 4. Multiplexación de Conexiones con PgBouncer (Perfil Enterprise vs. Lean)

- **Plantilla Canónica en Helm**: El chart (`infra/helm/pokedex/templates/pgbouncer-deployment.yaml`) provee la plantilla de PgBouncer con `pool_mode = transaction` y aislamiento de red listo para alta concurrencia.
- **Perfil On-Premise Lean (Proxmox VE - ADR-030)**: Para optimizar memoria (< 150MB) en el clúster K3s mononodo, PgBouncer se mantiene como capacidad preparada pero **desactivada** (`pgbouncer.enabled: false`). La API utiliza el pool nativo de Node.js (`pg.Pool` con `max: 10` conexiones por pod; con la réplica única de pre-prod, 10 conexiones totales), satisfaciendo plenamente la carga actual sin sobrecosto de pods intermediarios.
- **Perfil Cloud-Ready (AWS EKS)**: Se activa bajo demanda para gestionar picos elásticos con HPA sin agotar conexiones en Amazon RDS.

### 5. Drizzle ORM como SSOT Exclusivo y Retiro Definitivo de `init.sql`

- **Drizzle ORM y sus migraciones versionadas son la única fuente de verdad (Single Source of Truth - SSOT)** para la definición, evolución y estructura de la base de datos PostgreSQL.
- **Retiro de `init.sql` en Docker Compose**: Se eliminó el archivo físico `infra/docker/postgres/init.sql` y su montaje en `docker-compose.yaml`. PostgreSQL arranca como motor limpio; al iniciar el backend, este aplica automáticamente las migraciones.
- **Retiro en Manifiestos de Kubernetes**: Se eliminó el template `postgres-init-configmap.yaml` y los montajes en `postgres-statefulset.yaml`. En su lugar, el `seed-job` oficial (Sync Wave 1) y el deployment de la API gestionan la evolución y siembra mediante código de la aplicación.
- **Siembra Canónica Idempotente**: El catálogo inicial de Pokémon se gestiona exclusivamente mediante `apps/backend/src/seed.ts` (ejecutable vía `npm run seed` o `task k8s:seed`), garantizando tipado estricto y prevención de re-siembra accidental en producción. Por defecto solo inserta los IDs ausentes, `SEED_DATASET` elige entre la muestra (`sample`) y el catálogo completo (`full`, ADR-030), y al terminar resincroniza `pokedex_id_seq`. Una base creada antes del journal de Drizzle (tabla `pokedex_entries` sin `drizzle.__drizzle_migrations`) se registra automáticamente con la migración inicial como aplicada (`baselineLegacySchema`); si su esquema no coincide, la conexión falla (fail-closed).

### 6. Migraciones Declarativas Versionadas y Fallback Resiliente Dual

- Las migraciones se definen de forma declarativa y versionada en `apps/backend/src/db/migrations/`, gestionadas mediante `drizzle-kit` y aplicadas a través de `apps/backend/src/db/migrate.ts` con control transaccional e idempotencia.
- En ausencia de PostgreSQL (ej. suites de pruebas unitarias o desarrollo desconectado), el servicio `apps/backend/src/services/db.ts` activa un fallback transparente en memoria (`memoryMap`) pre-poblado con los 1.008 Pokémon iniciales, emulando la secuencia de IDs (`inMemorySequence`) y sincronizando la salud del almacenamiento en `/version`.

## Consecuencias

### Positivas

- Inferencia estricta de tipos de punta a punta entre la base de datos PostgreSQL, la API Express y los contratos de TypeScript.
- Cero divergencia de esquemas (*zero schema drift*) al consolidar Drizzle como SSOT y erradicar scripts SQL estáticos paralelos.
- Mitigación absoluta de la saturación de conexiones en PostgreSQL ante picos de escalado de réplicas en Kubernetes gracias a PgBouncer.
- Consultas optimizadas con índices dedicados en atributos de alta cardinalidad combinados con la flexibilidad de JSONB para datos de combate y evoluciones.
- Cero condiciones de carrera en la asignación de IDs de Pokémon mediante secuencias atómicas nativas.
- Alta resiliencia operativa: la plataforma se degrada elegantemente a almacenamiento en memoria cuando la base de datos no está disponible.

### Compensaciones

- El uso de PgBouncer en modo transacción (`pool_mode = transaction`) restringe el uso de sentencias preparadas a nivel de sesión (`PREPARE` persistente entre transacciones) y variables de configuración de sesión (`SET SESSION`), requiriendo que todas las consultas sean transaccionalmente autocontenidas.
- La sincronización dual (PostgreSQL + Fallback en memoria) exige mantener la coherencia de la secuencia en ambos almacenes durante el ciclo de vida del proceso.

---

## Enmienda 2026-10-07: tamaño del pool nativo (AUD-ARCH-ADR-001)

El ADR declaraba `max: 20` por pod, pero el código fija `max: 10` en
`apps/backend/src/services/postgres.ts`. El historial de git no muestra un `max: 20` en código de la
aplicación: el valor de 10 está desde la primera implementación de persistencia, de modo que el 20
solo existió en la documentación.

Decisión: **se mantiene `max: 10`** y se corrige el ADR, sin modificar el código.

- Pre-prod: una réplica de API sin autoscaling (`api.replicaCount: 1`), es decir, 10 conexiones totales.
- Perfil por defecto del chart: HPA hasta 5 réplicas, es decir, 50 conexiones como máximo, por debajo del
  `max_connections` por defecto de PostgreSQL (100), que ningún values del repositorio sobrescribe.
- Perfil de producción cloud (blueprint): HPA hasta 10 réplicas con PgBouncer activo, que multiplexa las conexiones.
- Con `max: 20`, el máximo del HPA por defecto (5 réplicas) ya agotaría las 100 conexiones.

El contrato lo fija el test `AUD-ARCH-ADR-001` en `tests/contracts/adr/adr_application_contracts.test.ts`: el
`max` declarado en este ADR debe coincidir con el del código.

---

## Enmienda 2026-10-15: Segregación de URLs y Protocolo Expand-Contract (3ª Generación)

Con la actualización a PostgreSQL 17 (ADR-031) y PgBouncer 1.25.2, se formaliza la segregación de cadenas de conexión y la gobernanza de migraciones:

1. **Segregación `DATABASE_URL` vs. `DIRECT_DATABASE_URL`**:
   - `DATABASE_URL`: Dirigida hacia PgBouncer en puerto `6432` con `pool_mode = transaction` para el runtime de la API Express.
   - `DIRECT_DATABASE_URL`: Conexión TCP directa hacia PostgreSQL 17 (puerto `5432`) con `pool_mode = session` reservada exclusivamente para `drizzle-kit migrate`, `runMigrations` y el `seed-job` (Sync Wave 1), evitando fallos de bloqueos transaccionales y asegurando compatibilidad con DDL.
2. **Prevención de Double Pooling y Compatibilidad con Modo Transacción**:
   - Drizzle ORM opera con consultas parametrizadas transparentes sin registrar sentencias preparadas de sesión (`PREPARE`), permitiendo que PgBouncer recicle conexiones de backend de inmediato tras cada consulta sin riesgo de colisiones entre clientes.
   - Cada pod mantiene un pool acotado (`pg.Pool` con `max: 10`), garantizando que la multiplexación masiva ocurra en PgBouncer.
3. **Protocolo Expand-Contract e Índices Concurrentes**:
   - Toda creación incremental de índices debe realizarse mediante `CREATE INDEX CONCURRENTLY IF NOT EXISTS`.
   - Toda eliminación de índices debe realizarse mediante `DROP INDEX CONCURRENTLY IF EXISTS` o `IF EXISTS`.
   - Verificado de forma automatizada mediante el script `scripts/check-migration-hygiene.ts` (`npm run db:lint-migrations`).

---

## Enmienda 2026-10-28: Job de migración dedicado y verificación de esquema en la API (AUD-ARCH-DB-001)

La auditoría de arquitectura del 2026-10-28 detectó que el código no cumplía la enmienda anterior. La API
aplicaba las migraciones en cada arranque y el `seed-job` corría como hook `PostSync`, después de la API.
Además, External Secrets no sincroniza `DIRECT_DATABASE_URL`, de modo que con PgBouncer activo (blueprint
prod cloud) el DDL habría pasado por el pool en modo transacción y cada réplica del HPA lo habría
ejecutado en paralelo.

Decisión: **las migraciones las aplica un Job dedicado y la API productiva solo verifica el esquema.**
Esta enmienda reemplaza la referencia al `seed-job` (Sync Wave 1) de las secciones 5 y de la enmienda del
2026-10-15.

1. **Job de migración** ([`migrate-job.yaml`](../../infra/helm/pokedex/templates/migrate-job.yaml)): hook
   `Sync` en la wave 1, entre PostgreSQL (wave 0) y la API (wave 2), con la misma imagen y digest que la API
   (`node dist/migrate.js`). No es `PreSync` porque correría antes del StatefulSet de PostgreSQL en la
   primera instalación. Un fallo detiene el sync antes de desplegar la API nueva y las réplicas previas siguen
   sirviendo.
2. **Conexión directa garantizada**: el migrador resuelve `DIRECT_DATABASE_URL`, luego `POSTGRES_*` y por
   último `DATABASE_URL`; el Job fija `POSTGRES_HOST` y `POSTGRES_PORT` al PostgreSQL directo, así que el DDL no
   depende de que el backend de secretos publique `DIRECT_DATABASE_URL`. Una NetworkPolicy propia
   (`allow-db-migrator-egress`) le permite solo DNS y PostgreSQL.
3. **La API verifica, no migra** (`NODE_ENV=production`): al conectar compara la última migración del journal
   incluido en su imagen con `drizzle.__drizzle_migrations` (`getSchemaStatus`). Si hay migraciones pendientes
   o no puede verificarlas, aborta el arranque con `MigrationFailedError` (fail-closed, ADR-027). En
   desarrollo y test sigue migrando al arrancar, de forma tolerante.
4. **Docker Compose**: el servicio `migrate` de ejecución única cumple el rol del Job y el API declara
   `depends_on: migrate: service_completed_successfully`.
5. **Expand-contract obligatorio**: durante el rolling update conviven réplicas de la versión anterior con el
   esquema nuevo, así que toda migración debe ser compatible hacia atrás; la eliminación de columnas o tablas
   se difiere a una release posterior.

Pendiente fuera de esta enmienda: separar los roles de base de datos (DDL para el Job, solo DML para la
API) para que el runtime no conserve privilegios de esquema.

Contratos: `tests/gitops/migrate_job_contract.test.ts`, `tests/unit/postgres_fail_closed.test.ts`,
`tests/unit/migration_schema_check.test.ts`, `tests/unit/compose_migrate_service.test.ts` y el caso de
`getSchemaStatus` en `tests/integration/db/postgres_migrations.test.ts`.

---

## Trazabilidad y Decisiones Consolidadas

- **ADR-029 (Database Schema Unification and init.sql Retirement)**: Absorbido íntegramente en esta decisión. ADR-029 formalizó el retiro de los scripts estáticos `init.sql` en Compose y el ConfigMap de Helm, estableciendo a Drizzle ORM y sus migraciones versionadas como la única fuente de verdad (SSOT) del esquema de base de datos.

## Enmienda 2026-12-30: Módulos de Persistencia, Dataset Muestra y Secuencia (`AUD-DOC-ADR-001`)

- El repositorio y fallback en memoria (`memoryMap`) se separaron desde `db.ts` hacia `apps/backend/src/services/pokemon.repository.ts` y `apps/backend/src/services/postgres.ts`.
- El dataset `sample` embebido en memoria contiene `35` Pokémon (el catálogo completo `full` alcanza el ID `1025`); `syncPokedexIdSequence()` en `postgres.ts` alinea `pokedex_id_seq` a un piso mínimo de `1025` sobre el baseline inmutable `START WITH 1009` de la migración `0000_greedy_luckman.sql`.
