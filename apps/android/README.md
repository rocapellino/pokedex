# 📱 Android App (`apps/android/`)

Cliente móvil nativo de **Pokédex** (`dev.rocapellino.pokedex`) desarrollado con **Kotlin**, **Jetpack Compose** y **Material 3**, conforme a [ADR-032](../../docs/decisions/ADR-032-native-mobile-strategy-android-and-ios.md).

---

## 1. Arquitectura y Estructura

```text
apps/android/
├── build.gradle.kts                 # Plugins raíz (apply false)
├── settings.gradle.kts              # Repositorios y módulo :app
├── gradle.properties                # Opciones de compilación y caché Gradle
├── gradle/
│   ├── libs.versions.toml           # Version Catalog centralizado
│   └── wrapper/
│       └── gradle-wrapper.properties
└── app/
    ├── build.gradle.kts             # Config Android (SDK 26..37, AGP 9.x, Compose)
    ├── proguard-rules.pro           # Reglas R8 para kotlinx.serialization y Retrofit
    └── src/
        ├── main/
        │   ├── AndroidManifest.xml  # usesCleartextTraffic="false" (fail-closed)
        │   ├── java/dev/rocapellino/pokedex/
        │   │   ├── domain/          # Modelos inmutables e interfaz PokemonRepository
        │   │   ├── data/            # DTOs, Retrofit API y PokemonRepositoryImpl
        │   │   ├── ui/              # Theme, CatalogScreen, PokemonDetailScreen y ViewModels
        │   │   ├── PokedexApp.kt    # NavHost Compose (catalog -> detail/{id})
        │   │   └── MainActivity.kt  # Punto de entrada Edge-to-Edge
        │   └── res/values/          # Strings en español y tema base
        ├── debug/
        │   ├── AndroidManifest.xml  # Habilita network_security_config solo en debug
        │   └── res/xml/network_security_config.xml
        └── test/                    # Pruebas unitarias JVM (mapper + ViewModel)
```

- **Contrato API:** consume exclusivamente los endpoints públicos descritos en [`docs/api/openapi.yaml`](../../docs/api/openapi.yaml) (`GET /pokemons`, `GET /pokemons/{id}`).
- **Seguridad:** el backoffice administrativo queda fuera de la app pública. El tráfico HTTP en claro solo está permitido en builds `debug` hacia `10.0.2.2`, `localhost` y `127.0.0.1`.

---

## 2. Requisitos Locales (Windows / macOS / Linux)

1. **Android Studio** `2026.2.3+` (incluye JDK 25 embebido en `jbr`, Android SDK, `platform-tools`/`adb` y gestor de emuladores AVD).
2. **Stack Gradle/AGP:** Gradle `9.6.0` + AGP `9.1.x` (built-in Kotlin `2.2.x`), compatible con el `jbr` (OpenJDK 25) de Android Studio y `compileSdk`/`targetSdk = 37`.
3. Variables de entorno recomendadas en Windows (PowerShell, ámbito `User`):
   - `ANDROID_HOME=%LOCALAPPDATA%\Android\Sdk`
   - `JAVA_HOME=C:\Program Files\Android\Android Studio\jbr`
   - Agregar `C:\Program Files\Android\Android Studio\jbr\bin`, `%ANDROID_HOME%\platform-tools` y `%ANDROID_HOME%\emulator` al `PATH`.
4. Generar el Gradle Wrapper una sola vez (si aún no existe `gradlew.bat`): `task android:wrapper` o abriendo `apps/android` en Android Studio.

---

## 3. Comandos Canónicos (`Taskfile.yaml`)

```bash
# Diagnóstico de JDK, ANDROID_HOME, adb y Gradle Wrapper
task android:doctor

# Generar gradlew / gradlew.bat / gradle-wrapper.jar (una sola vez)
task android:wrapper

# Ejecutar pruebas unitarias JVM (sin emulador)
task android:test

# Ejecutar pruebas instrumentadas / Compose UI (requiere emulador o dispositivo)
task android:test:ui

# Ejecutar Android Lint
task android:lint

# Compilar APK de depuración
task android:build

# Limpiar artefactos de compilación Gradle
task android:clean
```

---

## 4. Integración con VS Code

El repositorio ignora `.vscode/` en [`.gitignore`](../../.gitignore), por lo que la integración local se apoya en [`Taskfile.yaml`](../../Taskfile.yaml):

1. Instala la extensión **Gradle for Java** (`vscjava.vscode-gradle`) en VS Code para explorar y ejecutar las tareas de `apps/android/` desde el panel lateral.
2. Opcionalmente, crea un `.vscode/tasks.json` local (no versionado) que delegue en `task android:test`, `task android:lint` y `task android:build`.
3. Para probar contra el backend local (`docker compose up -d` o `task dev`), el build `debug` apunta por defecto a `http://10.0.2.2:3000/`.
