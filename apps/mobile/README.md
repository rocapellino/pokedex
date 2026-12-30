# 📱 Pokédex Mobile (`apps/mobile/`)

Cliente móvil multiplataforma (**Android e iOS**) de la plataforma **Pokédex**, desarrollado con **Flutter / Dart** y **Material 3** conforme a [ADR-032](../../docs/decisions/ADR-032-flutter-mobile-strategy-and-openapi-contract.md).

---

## 1. Arquitectura en Capas (MVVM + Repository)

```text
apps/mobile/
├── pubspec.yaml                  # Dependencias mínimas (flutter, http, shared_preferences) y fuentes
├── analysis_options.yaml         # Reglas estáticas de flutter_lints
├── assets/fonts/                 # Fuentes autoalojadas Outfit y Space Grotesk (.ttf, SIL OFL 1.1)
├── lib/
│   ├── main.dart                 # Punto de entrada, ensamblado de dependencias y ThemeMode
│   ├── config/
│   │   └── app_config.dart       # Resolución de API_BASE_URL con guard HTTPS en release
│   ├── domain/
│   │   ├── models/               # Modelos inmutables (Pokemon, Stats, Evoluciones, Megas)
│   │   └── repositories/         # Interfaz PokemonRepository
│   ├── data/
│   │   ├── models/               # Deserialización defensiva desde OpenAPI 3.1
│   │   ├── services/             # Cliente HTTP PokedexApiClient
│   │   └── repositories/         # PokemonRepositoryImpl con caché en memoria por ID
│   └── ui/
│       ├── core/
│       │   ├── theme/            # Tokens SSOT generados, ThemeExtension, ThemeModeController
│       │   └── widgets/          # PokedexBackdrop, PokeballLogo y ThemeModeSwitcher
│       └── features/
│           ├── catalog/          # CatalogViewModel, CatalogScreen, PokemonCard, filters sheet y chips activos
│           └── detail/           # PokemonDetailViewModel y PokemonDetailScreen
└── test/                         # Pruebas unitarias y de widgets (sin acceso a red)
```

- **Contrato API:** consume exclusivamente los endpoints públicos descritos en [`docs/api/openapi.yaml`](../../docs/api/openapi.yaml) (`GET /pokemons`, `GET /pokemons/{id}`). Los filtros `tipo` y `nombre` se ejecutan en el servidor; los filtros de generación, clasificación, megaevolución y el ordenamiento (número, nombre y estadísticas) se aplican sobre las páginas ya cargadas para mantener paridad con la web sin alterar el contrato REST.
- **Seguridad fail-closed:** el backoffice administrativo y los endpoints de mutación/IA quedan fuera de la app móvil pública.

---

## 2. Seguridad de Transporte

- **Android:** `android:usesCleartextTraffic="false"` en `android/app/src/main/AndroidManifest.xml`. Solo el source set `debug` permite HTTP en claro hacia `10.0.2.2`, `localhost` y `127.0.0.1` mediante `android/app/src/debug/res/xml/network_security_config.xml`.
- **iOS:** ATS estricto en `ios/Runner/Info.plist` con únicamente `NSAllowsLocalNetworking = true` (sin `NSAllowsArbitraryLoads`).
- **Runtime Dart:** en compilaciones `release`, `AppConfig.resolve()` exige `API_BASE_URL` explícita con esquema `https://` y lanza `StateError` en caso contrario.

### Tipografía y tokens compartidos

- **Design Tokens SSOT:** `lib/ui/core/theme/pokedex_tokens.g.dart` se genera desde [`docs/design/tokens.json`](../../docs/design/tokens.json) con `npm run design:tokens:generate` y se verifica con `npm run design:tokens:check`.
- **Fuentes autoalojadas (SIL OFL 1.1):** `Outfit` (`400`, `500`, `600`, `700`) para cuerpo/UI y `Space Grotesk` (`500`, `700`) para títulos y cifras en `assets/fonts/`, empaquetadas en `.ttf` estático para renderizado consistente offline (mismas versiones que la web: Outfit `v15` y Space Grotesk `v22`).
- **Tema persistido:** `ThemeModeController` guarda la preferencia `Claro` / `Oscuro` / `Sistema` mediante `shared_preferences` (tolerante a fallos si el almacenamiento no está disponible).

---

## 3. Requisitos Locales

- **Flutter SDK** (`stable`, probado con `3.47.9` / Dart `3.13.7`).
- **Android:** Android Studio con SDK, `platform-tools` (`adb`) y emulador AVD.
- **iOS:** macOS + Xcode (no requerido para desarrollar, analizar o ejecutar `flutter test` desde Windows).

---

## 4. Configuración de `API_BASE_URL`

Por defecto en desarrollo:

- **Android (emulador):** `http://10.0.2.2:3000`
- **iOS / otros:** `http://localhost:3000`

Para sobrescribirla:

```bash
# Desarrollo local contra backend en otro host o puerto
flutter run --dart-define=API_BASE_URL=http://localhost:8080

# Compilación release (HTTPS obligatorio)
flutter build apk --release --dart-define=API_BASE_URL=https://pokedex.ejemplo.com
```

---

## 5. Comandos Canónicos (`Taskfile.yaml`)

```bash
# Verificar entorno Flutter/Dart
task mobile:doctor

# Instalar dependencias Dart/Flutter
task mobile:pub-get

# Análisis estático (flutter analyze)
task mobile:analyze

# Verificar formato estándar de Dart
task mobile:format-check

# Ejecutar pruebas unitarias y de widgets
task mobile:test

# Compilar APK de depuración para Android
task mobile:build:android

# Limpiar artefactos de compilación
task mobile:clean
```

---

## 6. CI/CD en GitHub Actions

El workflow reusable [`.github/workflows/mobile.yaml`](../../.github/workflows/mobile.yaml) está orquestado por `change-impact.yaml` y se activa automáticamente ante cambios bajo `apps/mobile/**` o `taskfiles/mobile.yaml`:

- **`ubuntu-latest`:** `flutter pub get`, `dart format --output=none --set-exit-if-changed lib test`, `flutter analyze`, `flutter test` y `flutter build apk --debug`.
- **`macos-latest`:** `flutter pub get` y `flutter build ios --release --no-codesign --dart-define=API_BASE_URL=https://pokedex.example.invalid` para validar la compilación real de iOS con Xcode sin requerir macOS local ni certificados de firma.
