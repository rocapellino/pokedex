# ADR-032: Estrategia de Clientes Móviles Nativos (Android e iOS) y Contrato OpenAPI

## Estado

Aceptado el 2026-12-28.

---

## Contexto

Tras evaluar el soporte móvil del repositorio mediante `/repo-modernize`, se decidió incorporar **desarrollo móvil nativo** para ambas plataformas principales:

1. **Android (`apps/android/`):** primera instancia, utilizando **Kotlin**, **Jetpack Compose** y **Material 3**.
2. **iOS (`apps/ios/`):** segunda instancia (futura), utilizando **Swift** y **SwiftUI**.

Al incorporar clientes compilados fuera del ecosistema TypeScript/Node.js aparecen cuatro riesgos arquitectónicos que deben acotarse desde el inicio:

- **Deriva de contratos (Contract Drift):** [`packages/contracts/`](../../packages/contracts/src/pokemon.ts) está escrito en TypeScript puro y no puede importarse directamente desde Kotlin ni Swift. Sin un esquema interoperable, los DTOs divergen respecto al backend.
- **Superficie de seguridad y backoffice:** el backoffice administrativo (`/admin`, `/backoffice`, `/backoffice.html`) está restringido por IP a la red de gestión/Bastion en [`apps/frontend/nginx.conf.template`](../../apps/frontend/nginx.conf.template) y usa cookies `HttpOnly` con protección CSRF. No debe exponerse en una app móvil pública.
- **Seguridad de transporte y entornos:** el único despliegue activo usa dominios `*.internal.lan` con CA interna privada ([ADR-030](./ADR-030-environment-model-local-dev-proxmox-preprod-cloud-prod.md)) y el backend aplica `CORS_ORIGINS` fail-closed en [`apps/backend/server.ts`](../../apps/backend/server.ts). Un build de producción móvil nunca debe permitir tráfico HTTP en claro (`cleartext`).
- **Gobernanza de monorepo y CI/CD:** la ausencia de una regla dedicada en [`.github/ci-impact.yaml`](../../.github/ci-impact.yaml) dispararía la política `unknown: fail-closed` (Full CI) ante cualquier cambio bajo `apps/android/`. Además, [`.gitignore`](../../.gitignore) excluye `.vscode/`, por lo que la orquestación de tareas debe vivir en [`Taskfile.yaml`](../../Taskfile.yaml) ([ADR-020](./ADR-020-unified-deployment-governance-and-script-retirement.md)).

---

## Decisión

1. **Estructura nativa en el monorepo:**
   - **`apps/android/`**: aplicación nativa Android (`namespace` / `applicationId`: `dev.rocapellino.pokedex`) construida con Kotlin, Jetpack Compose, Material 3, Gradle Kotlin DSL y Version Catalog (`gradle/libs.versions.toml`), siguiendo una arquitectura limpia MVVM (`domain/`, `data/`, `ui/`).
   - **`apps/ios/`** (reservada): futura aplicación nativa iOS con Swift y SwiftUI que reutilizará el mismo contrato API.

2. **Alcance funcional y seguridad fail-closed:**
   - Los clientes móviles públicos consumen exclusivamente endpoints públicos de lectura del catálogo y salud: `GET /pokemons`, `GET /pokemons/{id}`, `GET /healthz`, `GET /readyz` y `GET /api/v1/version`.
   - El backoffice administrativo y los endpoints de mutación/IA quedan fuera del alcance del cliente móvil público.

3. **Seguridad de transporte (Android):**
   - `android:usesCleartextTraffic="false"` en el manifiesto principal (`main`), manteniendo builds `release` estrictamente sobre HTTPS.
   - El tráfico HTTP en claro queda habilitado únicamente en el source set `debug` mediante `network_security_config.xml` y acotado a `10.0.2.2`, `localhost` y `127.0.0.1` para desarrollo local contra Docker Compose o el servidor Express local.

4. **Contrato OpenAPI 3.1 como fuente de verdad entre lenguajes:**
   - [`docs/api/openapi.yaml`](../api/openapi.yaml) formaliza en OpenAPI 3.1.0 los endpoints y esquemas públicos consumidos por los clientes nativos.
   - La suite `tests/contracts/app/openapi_contract.test.ts` verifica la coherencia estructural entre `docs/api/openapi.yaml` y `@pokedex/contracts` ([`packages/contracts/src/pokemon.ts`](../../packages/contracts/src/pokemon.ts)).

5. **Orquestación de desarrollo, tests e impacto:**
   - [`taskfiles/android.yaml`](../../taskfiles/android.yaml) se integra en [`Taskfile.yaml`](../../Taskfile.yaml) con las tareas canónicas `android:doctor`, `android:wrapper`, `android:test`, `android:test:ui`, `android:lint`, `android:build` y `android:clean`.
   - Desde VS Code se integran la compilación y los tests ejecutando `task android:*` o la extensión *Gradle for Java* contra el SDK/JDK instalado por Android Studio, sin versionar `.vscode/`.
   - [`.github/ci-impact.yaml`](../../.github/ci-impact.yaml) incorpora el dominio `android` (`apps/android/**` y `taskfiles/android.yaml`) activando `android`, `tests`, `linting`, `security.secrets` y `security.sast`, sin disparar pipelines de backend, frontend ni infraestructura.

6. **Hoja de ruta incremental:**
   - **Hito 1 (actual):** ADR-032, contrato OpenAPI 3.1 + test de contrato, scaffolding completo de `apps/android/` (modelos, Retrofit/Kotlinx Serialization, pantallas Compose de catálogo y detalle, tests unitarios JVM), `taskfiles/android.yaml`, higiene de `.gitignore`/`.dockerignore` y dominio `android` en `ci-impact.yaml`.
   - **Hito 2 (post-instalación de Android Studio / JDK 21):** generación de Gradle Wrapper (`gradlew`, `gradlew.bat`, `gradle-wrapper.jar`), validación de `./gradlew testDebugUnitTest lintDebug`, alta de `.github/workflows/android.yaml`, activación del gestor `gradle` en `renovate.json` y persistencia offline con Room.
   - **Hito 3:** incorporación del cliente nativo iOS en `apps/ios/` (Swift + SwiftUI) consumiendo `docs/api/openapi.yaml`.

---

## Consecuencias

### Positivas

- **Experiencia nativa real y mantenible:** Kotlin + Jetpack Compose en Android (y Swift + SwiftUI en iOS) sin wrappers WebView ni fricciones de CORS.
- **Unicidad de contrato multiplataforma:** `docs/api/openapi.yaml` validado en CI contra `@pokedex/contracts` evita drift entre TypeScript, Kotlin y Swift.
- **Aislamiento de seguridad:** se preserva el modelo fail-closed del backoffice y se bloquea cleartext HTTP fuera de loopback/emulador en `debug`.
- **Radio de impacto acotado en CI:** cambios en `apps/android/` no disparan innecesariamente builds de Docker, Helm, OpenTofu o Ansible.

### Compromisos y Mitigaciones

- **Doble/triple ecosistema de dependencias y build:** se añade Gradle/Kotlin (y en el futuro Xcode/Swift) a un monorepo mantenible por una sola persona. *Mitigación:* adopción incremental por hitos, Version Catalog centralizado (`libs.versions.toml`) y diferir el workflow de CI y Renovate Gradle hasta validar el wrapper con Android Studio.
- **Pendiente de verificación de compilación Gradle:** hasta completar el Hito 2 (instalación local de Android Studio + JDK 21 y generación de `gradle-wrapper.jar`), los archivos Kotlin y Gradle quedan versionados como scaffolding sin ejecución de compilador en este entorno.
