# ADR-032: Estrategia de Cliente Móvil Unificado con Flutter y Contrato OpenAPI

## Estado

Aceptado el 2026-12-28.

---

## Contexto

La plataforma **Pokédex** necesita ofrecer soporte móvil para **Android** e **iOS** siendo mantenida por una sola persona cuyo entorno principal de desarrollo es Windows. Se evaluaron dos alternativas:

1. **Clientes nativos separados** (`apps/android/` en Kotlin/Jetpack Compose y `apps/ios/` en Swift/SwiftUI): duplica lógica de negocio, mapeos, UI y pruebas; además impide compilar y previsualizar iOS localmente desde Windows.
2. **Cliente multiplataforma unificado con Flutter (`apps/mobile/`) en Dart**: permite compartir el 100 % de la capa de dominio, datos, UI y pruebas entre Android e iOS con un único lenguaje móvil, aprovechando que el dominio de la aplicación es un catálogo visual público de solo lectura.

Al incorporar un cliente compilado fuera del ecosistema TypeScript/Node.js aparecen cuatro riesgos arquitectónicos que deben acotarse desde el inicio:

- **Deriva de contratos (Contract Drift):** [`packages/contracts/`](../../packages/contracts/src/pokemon.ts) está escrito en TypeScript puro y no puede importarse directamente desde Dart. Sin un esquema interoperable, los DTOs divergen respecto al backend.
- **Superficie de seguridad y backoffice:** el backoffice administrativo (`/admin`, `/backoffice`, `/backoffice.html`) está restringido por IP a la red de gestión/Bastion en [`apps/frontend/nginx.conf.template`](../../apps/frontend/nginx.conf.template) y usa cookies `HttpOnly` con protección CSRF. No debe exponerse en una app móvil pública.
- **Seguridad de transporte y entornos:** el único despliegue activo usa dominios `*.internal.lan` con CA interna privada ([ADR-030](./ADR-030-environment-model-local-dev-proxmox-preprod-cloud-prod.md)) y el backend aplica `CORS_ORIGINS` fail-closed en [`apps/backend/server.ts`](../../apps/backend/server.ts). Un build `release` móvil nunca debe permitir tráfico HTTP en claro (`cleartext`).
- **Gobernanza de monorepo y CI/CD:** la ausencia de una regla dedicada en [`.github/ci-impact.yaml`](../../.github/ci-impact.yaml) dispararía la política `unknown: fail-closed` (Full CI) ante cualquier cambio bajo `apps/mobile/`. La orquestación de tareas debe vivir en [`Taskfile.yaml`](../../Taskfile.yaml) ([ADR-020](./ADR-020-unified-deployment-governance-and-script-retirement.md)).

---

## Decisión

1. **Cliente móvil único en el monorepo (`apps/mobile/`):**
   - Aplicación **Flutter / Dart** (`org`: `dev.rocapellino`, paquete: `pokedex_mobile`) para **Android e iOS** con Material 3 y arquitectura limpia en capas MVVM (`domain/`, `data/`, `ui/`).
   - Se evita mantener simultáneamente `apps/android/` nativo y `apps/ios/` nativo, consolidando la plataforma móvil en una sola base de código.

2. **Alcance funcional y seguridad fail-closed:**
   - El cliente móvil público consume exclusivamente endpoints públicos de lectura del catálogo y salud: `GET /pokemons`, `GET /pokemons/{id}`, `GET /healthz`, `GET /readyz` y `GET /api/v1/version`.
   - El backoffice administrativo y los endpoints de mutación/IA quedan fuera del alcance de `apps/mobile/`.

3. **Seguridad de transporte (Android e iOS):**
   - **Android:** `android:usesCleartextTraffic="false"` en `main/AndroidManifest.xml`. El tráfico HTTP en claro se habilita únicamente en el source set `debug` mediante `network_security_config.xml` acotado a `10.0.2.2`, `localhost` y `127.0.0.1`.
   - **iOS:** ATS (App Transport Security) estricto por defecto en `Info.plist`, permitiendo únicamente `NSAllowsLocalNetworking` para desarrollo local sin `NSAllowsArbitraryLoads`.
   - **Runtime Dart:** `AppConfig` valida en `kReleaseMode` que `API_BASE_URL` utilice `https://` y lanza `StateError` si se intenta compilar un release con `http://`.

4. **Contrato OpenAPI 3.1 como fuente de verdad entre lenguajes:**
   - [`docs/api/openapi.yaml`](../api/openapi.yaml) formaliza en OpenAPI 3.1.0 los endpoints y esquemas públicos consumidos por `apps/mobile/`.
   - La suite `tests/contracts/app/openapi_contract.test.ts` verifica la coherencia estructural entre `docs/api/openapi.yaml` y `@pokedex/contracts` ([`packages/contracts/src/pokemon.ts`](../../packages/contracts/src/pokemon.ts)).

5. **Orquestación de desarrollo, tests, CI/CD e impacto:**
   - [`taskfiles/mobile.yaml`](../../taskfiles/mobile.yaml) se integra en [`Taskfile.yaml`](../../Taskfile.yaml) con las tareas canónicas `mobile:doctor`, `mobile:pub-get`, `mobile:analyze`, `mobile:format-check`, `mobile:test`, `mobile:build:android` y `mobile:clean`.
   - [`.github/ci-impact.yaml`](../../.github/ci-impact.yaml) incorpora el dominio `mobile` (`apps/mobile/**` y `taskfiles/mobile.yaml`) activando `mobile`, `tests`, `linting`, `security.secrets` y `security.sast`, sin disparar pipelines de backend, frontend ni infraestructura.
   - [`.github/workflows/mobile.yaml`](../../.github/workflows/mobile.yaml) es el workflow reusable orquestado por [`.github/workflows/change-impact.yaml`](../../.github/workflows/change-impact.yaml): ejecuta en `ubuntu-latest` el formato, `flutter analyze`, `flutter test` y `flutter build apk --debug`, y delega en `macos-latest` la compilación real de iOS (`flutter build ios --release --no-codesign`) sin requerir hardware macOS local.

6. **Hoja de ruta incremental:**
   - **Hito 1 (actual):** ADR-032, contrato OpenAPI 3.1 + test de contrato, aplicación Flutter completa en `apps/mobile/` (modelos, DTOs, cliente HTTP, repositorio con caché en memoria, pantallas Material 3 de catálogo y detalle, pruebas unitarias y de widget), `taskfiles/mobile.yaml`, workflow reusable `.github/workflows/mobile.yaml` (Android + iOS sin firma), higiene de `.dockerignore`/`.gitignore` y dominio `mobile` en `ci-impact.yaml`.
   - **Hito 2:** habilitación del gestor `pub` en `renovate.json`, persistencia offline local y firma/distribución (Play Store / TestFlight).

---

## Consecuencias

### Positivas

- **Una sola base de código móvil (2 lenguajes de app en el monorepo):** TypeScript para backend/web y Dart para Android/iOS, evitando duplicar Kotlin y Swift para un único mantenedor.
- **Desarrollo y testing multiplataforma desde Windows:** lógica, widgets y pruebas unitarias corren localmente sin requerir macOS; la validación final de iOS puede delegarse a runners `macos` en CI.
- **Unicidad de contrato:** `docs/api/openapi.yaml` validado en CI contra `@pokedex/contracts` evita deriva silenciosa entre TypeScript y Dart.
- **Aislamiento de seguridad y CI acotado:** se preserva el modelo fail-closed del backoffice, se bloquea cleartext en release y los cambios en `apps/mobile/` no disparan builds de Docker, Helm, OpenTofu o Ansible.

### Compromisos y Mitigaciones

- **Segundo ecosistema de dependencias (`pub` / `pubspec.lock`):** se suma el toolchain de Flutter/Dart al monorepo npm. *Mitigación:* dependencias mínimas (`http` en runtime), reglas estrictas de `flutter_lints`, validación automatizada en `.github/workflows/mobile.yaml` y adopción incremental de Renovate `pub` en el Hito 2.
- **Sin importación directa de `@pokedex/contracts`:** Dart no consume paquetes TypeScript directamente. *Mitigación:* validación contractual automatizada entre `docs/api/openapi.yaml` y `@pokedex/contracts` mediante `tests/contracts/app/openapi_contract.test.ts`.

### Enmienda 2027-01-02

Estado actualizado de los ítems implementados desde la aceptación inicial (sin alterar la decisión original):

- **Design Tokens SSOT y paridad visual web-móvil:** [`docs/design/tokens.json`](../design/tokens.json) genera `apps/mobile/lib/ui/core/theme/pokedex_tokens.g.dart` (`npm run design:tokens:generate` / `--check`), verificado por `tests/contracts/app/design_tokens_contract.test.ts`. Incluye fuentes autoalojadas (`Outfit` y `Space Grotesk`), backdrop, selector de tema persistido con `shared_preferences`, tarjetas, ficha de detalle modularizada, filtros en *bottom sheet*, ordenamiento y chips activos.
- **Gestor `pub` en Renovate:** habilitado en [`renovate.json`](../../renovate.json) (`enabledManagers` incluye `"pub"`).
- **Sincronización de versión OpenAPI:** `docs/api/openapi.yaml` (`info.version`) queda incorporado a la verificación `VER-001` (`tests/contracts/governance/version_consistency.test.ts`, `tests/contracts/app/openapi_contract.test.ts`) y a las fases `promote`/`tag` de [`.github/workflows/release-tag.yaml`](../../.github/workflows/release-tag.yaml).
