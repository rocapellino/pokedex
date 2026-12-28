import 'package:flutter/foundation.dart';

/// Configuración inmutable de ejecución del cliente móvil Pokédex.
///
/// La URL base de la API puede sobrescribirse al compilar o ejecutar con:
/// `--dart-define=API_BASE_URL=https://api.ejemplo.com`.
final class AppConfig {
  const AppConfig._({required this.apiBaseUrl});

  static const String _envApiBaseUrl = String.fromEnvironment('API_BASE_URL');

  final Uri apiBaseUrl;

  /// Resuelve la configuración actual aplicando validación fail-closed en release.
  factory AppConfig.resolve({
    String? overrideBaseUrl,
    bool? isReleaseMode,
    TargetPlatform? platform,
  }) {
    final release = isReleaseMode ?? kReleaseMode;
    final targetPlatform = platform ?? defaultTargetPlatform;
    final raw = (overrideBaseUrl ?? _envApiBaseUrl).trim();

    final String effectiveUrl;
    if (raw.isNotEmpty) {
      effectiveUrl = raw;
    } else if (release) {
      throw StateError(
        'API_BASE_URL es obligatoria en compilaciones release y debe usar HTTPS.',
      );
    } else if (targetPlatform == TargetPlatform.android) {
      effectiveUrl = 'http://10.0.2.2:3000';
    } else {
      effectiveUrl = 'http://localhost:3000';
    }

    final uri = Uri.tryParse(effectiveUrl);
    if (uri == null || !uri.hasScheme || uri.host.isEmpty) {
      throw StateError('API_BASE_URL inválida: "$effectiveUrl".');
    }

    if (release && uri.scheme.toLowerCase() != 'https') {
      throw StateError(
        'Por seguridad fail-closed, las compilaciones release solo permiten HTTPS: "$effectiveUrl".',
      );
    }

    return AppConfig._(apiBaseUrl: uri);
  }
}
