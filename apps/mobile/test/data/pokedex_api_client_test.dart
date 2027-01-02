import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:pokedex_mobile/config/app_config.dart';
import 'package:pokedex_mobile/data/services/pokedex_api_client.dart';

void main() {
  group('PokedexApiClient', () {
    test(
      'getPokemons envía parámetros de filtro y lee X-Total-Count',
      () async {
        Uri? capturedUri;
        final mockClient = MockClient((request) async {
          capturedUri = request.url;
          return http.Response(
            jsonEncode([
              {
                'id': 25,
                'nombre': 'Pikachu',
                'imagen': 'https://example.com/25.png',
                'tipo': 'Eléctrico',
                'tipos': ['Eléctrico'],
                'caracteristicas': {'peso': 6.0, 'altura': 0.4, 'fuerza': 55},
                'habilidades': ['Electricidad Estática'],
              },
            ]),
            200,
            headers: const {
              'content-type': 'application/json; charset=utf-8',
              'x-total-count': '1025',
            },
          );
        });

        final api = PokedexApiClient(
          baseUri: Uri.parse('http://localhost:3000/'),
          client: mockClient,
        );

        final page = await api.getPokemons(
          type: 'Eléctrico',
          query: 'pika',
          limit: 20,
          offset: 0,
        );

        expect(capturedUri?.path, '/pokemons');
        expect(capturedUri?.queryParameters['tipo'], 'Eléctrico');
        expect(capturedUri?.queryParameters['nombre'], 'pika');
        expect(capturedUri?.queryParameters['limit'], '20');
        expect(capturedUri?.queryParameters['offset'], '0');
        expect(page.total, 1025);
        expect(page.items.single.name, 'Pikachu');
        expect(page.hasMore, isTrue);
      },
    );

    test('getPokemonById devuelve el Pokémon en 200', () async {
      final mockClient = MockClient((request) async {
        expect(request.url.path, '/pokemons/1');
        return http.Response(
          jsonEncode({
            'id': 1,
            'nombre': 'Bulbasaur',
            'imagen': 'https://example.com/1.png',
            'tipo': 'Planta',
            'tipos': ['Planta', 'Veneno'],
            'caracteristicas': {'peso': 6.9, 'altura': 0.7, 'fuerza': 49},
            'habilidades': ['Espesura'],
          }),
          200,
          headers: const {'content-type': 'application/json; charset=utf-8'},
        );
      });

      final api = PokedexApiClient(
        baseUri: Uri.parse('http://localhost:3000'),
        client: mockClient,
      );

      final pokemon = await api.getPokemonById(1);
      expect(pokemon.id, 1);
      expect(pokemon.name, 'Bulbasaur');
    });

    test('getPokemonById lanza PokedexApiException en 404', () async {
      final mockClient = MockClient((_) async {
        return http.Response(jsonEncode({'detail': 'No encontrado'}), 404);
      });

      final api = PokedexApiClient(
        baseUri: Uri.parse('http://localhost:3000'),
        client: mockClient,
      );

      expect(
        () => api.getPokemonById(99999),
        throwsA(
          isA<PokedexApiException>().having(
            (error) => error.statusCode,
            'statusCode',
            404,
          ),
        ),
      );
    });

    test('getPokemons lanza PokedexApiException con mensaje en 500', () async {
      final mockClient = MockClient((_) async {
        return http.Response(
          jsonEncode({'detail': 'Error interno temporal'}),
          500,
        );
      });

      final api = PokedexApiClient(
        baseUri: Uri.parse('http://localhost:3000'),
        client: mockClient,
      );

      expect(
        () => api.getPokemons(),
        throwsA(
          isA<PokedexApiException>()
              .having((error) => error.statusCode, 'statusCode', 500)
              .having(
                (error) => error.message,
                'message',
                'Error interno temporal',
              ),
        ),
      );
    });

    test(
      'decodifica mensajes de error UTF-8 con acentos sin mojibake',
      () async {
        final utf8Bytes = utf8.encode(
          jsonEncode({'detail': 'Pokémon inválido: configuración dañada'}),
        );
        final mockClient = MockClient((_) async {
          return http.Response.bytes(
            utf8Bytes,
            422,
            headers: const {'content-type': 'application/json'},
          );
        });

        final api = PokedexApiClient(
          baseUri: Uri.parse('http://localhost:3000'),
          client: mockClient,
        );

        expect(
          () => api.getPokemons(),
          throwsA(
            isA<PokedexApiException>()
                .having((error) => error.statusCode, 'statusCode', 422)
                .having(
                  (error) => error.message,
                  'message',
                  'Pokémon inválido: configuración dañada',
                ),
          ),
        );
      },
    );

    test(
      'maneja cuerpos de error HTTP con bytes no-UTF8 sin lanzar FormatException',
      () async {
        final mockClient = MockClient((_) async {
          return http.Response.bytes(
            const [0xFF, 0xFE, 0xFD],
            502,
            headers: const {'content-type': 'text/plain'},
          );
        });

        final api = PokedexApiClient(
          baseUri: Uri.parse('http://localhost:3000'),
          client: mockClient,
        );

        expect(
          () => api.getPokemons(),
          throwsA(
            isA<PokedexApiException>().having(
              (error) => error.statusCode,
              'statusCode',
              502,
            ),
          ),
        );
        expect(
          () => api.getPokemonById(1),
          throwsA(
            isA<PokedexApiException>().having(
              (error) => error.statusCode,
              'statusCode',
              502,
            ),
          ),
        );
      },
    );

    test('maneja cuerpos de error HTTP con bytes no-UTF8 sin lanzar FormatException', () async {
      final mockClient = MockClient((_) async {
        return http.Response.bytes(
          const [0xFF, 0xFE, 0xFD],
          502,
          headers: const {'content-type': 'text/plain'},
        );
      });

      final api = PokedexApiClient(
        baseUri: Uri.parse('http://localhost:3000'),
        client: mockClient,
      );

      expect(
        () => api.getPokemons(),
        throwsA(
          isA<PokedexApiException>().having(
            (error) => error.statusCode,
            'statusCode',
            502,
          ),
        ),
      );
      expect(
        () => api.getPokemonById(1),
        throwsA(
          isA<PokedexApiException>().having(
            (error) => error.statusCode,
            'statusCode',
            502,
          ),
        ),
      );
    });
  });

  group('AppConfig', () {
    test('rechaza HTTP en compilaciones release (fail-closed)', () {
      expect(
        () => AppConfig.resolve(
          overrideBaseUrl: 'http://api.ejemplo.com',
          isReleaseMode: true,
        ),
        throwsStateError,
      );
    });

    test('permite HTTPS en release y usa loopback apropiado en dev', () {
      final releaseConfig = AppConfig.resolve(
        overrideBaseUrl: 'https://api.ejemplo.com',
        isReleaseMode: true,
      );
      expect(releaseConfig.apiBaseUrl.scheme, 'https');

      final androidDev = AppConfig.resolve(
        overrideBaseUrl: '',
        isReleaseMode: false,
        platform: TargetPlatform.android,
      );
      expect(androidDev.apiBaseUrl.toString(), 'http://10.0.2.2:3000');

      final iosDev = AppConfig.resolve(
        overrideBaseUrl: '',
        isReleaseMode: false,
        platform: TargetPlatform.iOS,
      );
      expect(iosDev.apiBaseUrl.toString(), 'http://localhost:3000');
    });
  });
}
