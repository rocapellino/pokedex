import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;

import '../../domain/models/pokemon.dart';
import '../models/pokemon_dto.dart';

/// Error controlado emitido por [PokedexApiClient].
final class PokedexApiException implements Exception {
  const PokedexApiException(this.message, {this.statusCode});

  final String message;
  final int? statusCode;

  @override
  String toString() => statusCode == null
      ? 'PokedexApiException: $message'
      : 'PokedexApiException ($statusCode): $message';
}

/// Cliente HTTP de solo lectura para los endpoints públicos de `docs/api/openapi.yaml`.
class PokedexApiClient {
  PokedexApiClient({
    required Uri baseUri,
    http.Client? client,
    this.timeout = const Duration(seconds: 10),
  }) : _baseUri = _normalizeBaseUri(baseUri),
       _client = client ?? http.Client(),
       _ownsClient = client == null;

  final Uri _baseUri;
  final http.Client _client;
  final bool _ownsClient;
  final Duration timeout;

  static Uri _normalizeBaseUri(Uri uri) {
    final normalizedPath = uri.path.endsWith('/')
        ? uri.path.substring(0, uri.path.length - 1)
        : uri.path;
    return uri.replace(path: normalizedPath);
  }

  Uri _buildUri(String path, [Map<String, String>? queryParameters]) {
    final combinedPath = '${_baseUri.path}$path';
    return _baseUri.replace(
      path: combinedPath,
      queryParameters: queryParameters == null || queryParameters.isEmpty
          ? null
          : queryParameters,
    );
  }

  /// Lista y filtra el catálogo público (`GET /pokemons`).
  Future<PokemonPage> getPokemons({
    String? type,
    String? query,
    int limit = 24,
    int offset = 0,
  }) async {
    final queryParams = <String, String>{
      'limit': limit.clamp(1, 100).toString(),
      'offset': offset.clamp(0, 10000).toString(),
    };

    final trimmedType = type?.trim();
    if (trimmedType != null && trimmedType.isNotEmpty) {
      queryParams['tipo'] = trimmedType;
    }

    final trimmedQuery = query?.trim();
    if (trimmedQuery != null && trimmedQuery.isNotEmpty) {
      queryParams['nombre'] = trimmedQuery;
    }

    final response = await _get(_buildUri('/pokemons', queryParams));

    if (response.statusCode != 200) {
      throw PokedexApiException(
        _extractErrorMessage(
          utf8.decode(response.bodyBytes, allowMalformed: true),
          fallback: 'No se pudo cargar el catálogo de Pokémon.',
        ),
        statusCode: response.statusCode,
      );
    }

    final Object? decoded;
    try {
      decoded = jsonDecode(utf8.decode(response.bodyBytes));
    } on FormatException {
      throw const PokedexApiException(
        'La respuesta del catálogo no tiene un formato JSON válido.',
      );
    }

    if (decoded is! List) {
      throw const PokedexApiException(
        'La respuesta del catálogo no coincide con el contrato esperado.',
      );
    }

    final items = decoded
        .whereType<Map<Object?, Object?>>()
        .map((entry) => parsePokemon(entry.cast<String, dynamic>()))
        .toList(growable: false);

    final totalHeader = _readHeaderCaseInsensitive(
      response.headers,
      'x-total-count',
    );
    final total = int.tryParse(totalHeader ?? '') ?? (offset + items.length);

    return PokemonPage(
      items: items,
      total: total < items.length ? items.length : total,
      offset: offset,
      limit: limit,
    );
  }

  /// Obtiene la ficha completa de un Pokémon por ID (`GET /pokemons/:id`).
  Future<Pokemon> getPokemonById(int id) async {
    final response = await _get(_buildUri('/pokemons/$id'));

    if (response.statusCode == 404) {
      throw PokedexApiException(
        'No se encontró el Pokémon #$id.',
        statusCode: 404,
      );
    }

    if (response.statusCode != 200) {
      throw PokedexApiException(
        _extractErrorMessage(
          utf8.decode(response.bodyBytes, allowMalformed: true),
          fallback: 'No se pudo cargar el detalle del Pokémon #$id.',
        ),
        statusCode: response.statusCode,
      );
    }

    final Object? decoded;
    try {
      decoded = jsonDecode(utf8.decode(response.bodyBytes));
    } on FormatException {
      throw const PokedexApiException(
        'La respuesta del detalle no tiene un formato JSON válido.',
      );
    }

    if (decoded is! Map<Object?, Object?>) {
      throw const PokedexApiException(
        'La respuesta del detalle no coincide con el contrato esperado.',
      );
    }

    return parsePokemon(decoded.cast<String, dynamic>());
  }

  Future<http.Response> _get(Uri uri) async {
    try {
      return await _client
          .get(uri, headers: const {'Accept': 'application/json'})
          .timeout(timeout);
    } on TimeoutException {
      throw const PokedexApiException(
        'La conexión con la API excedió el tiempo de espera.',
      );
    } on http.ClientException catch (error) {
      throw PokedexApiException(
        'No se pudo conectar con la API: ${error.message}',
      );
    }
  }

  String? _readHeaderCaseInsensitive(Map<String, String> headers, String name) {
    final target = name.toLowerCase();
    for (final entry in headers.entries) {
      if (entry.key.toLowerCase() == target) {
        return entry.value;
      }
    }
    return null;
  }

  String _extractErrorMessage(String body, {required String fallback}) {
    if (body.trim().isEmpty) return fallback;
    try {
      final decoded = jsonDecode(body);
      if (decoded is Map<String, dynamic>) {
        final message =
            decoded['detail'] ?? decoded['message'] ?? decoded['error'];
        if (message is String && message.trim().isNotEmpty) {
          return message.trim();
        }
      }
    } on FormatException {
      return fallback;
    }
    return fallback;
  }

  /// Libera el cliente HTTP únicamente si fue creado por esta instancia.
  void dispose() {
    if (_ownsClient) {
      _client.close();
    }
  }
}
