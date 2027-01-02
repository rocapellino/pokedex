import 'package:flutter_test/flutter_test.dart';
import 'package:pokedex_mobile/data/models/pokemon_dto.dart';
import 'package:pokedex_mobile/domain/models/pokemon.dart';

void main() {
  group('parsePokemon', () {
    test('deserializa un Pokémon completo con clasificación, evoluciones en lista y megas', () {
      final pokemon = parsePokemon({
        'id': 6,
        'nombre': 'Charizard',
        'imagen': 'https://example.com/charizard.png',
        'tipo': 'Fuego',
        'tipos': ['Fuego', 'Volador', 'Fuego'],
        'habitat': 'Montaña',
        'caracteristicas': {
          'peso': 90.5,
          'altura': 1.7,
          'fuerza': 109,
          'categoria': 'Llama',
          'descripcion': 'Escupe fuego tan caliente que funde rocas.',
        },
        'habilidades': ['Mar Llamas', 'Poder Solar'],
        'stats': {
          'hp': 78,
          'attack': 84,
          'defense': 78,
          'sp_attack': 109,
          'sp_defense': 85,
          'speed': 100,
        },
        'evoluciones': [
          {
            'id': 4,
            'nombre': 'Charmander',
            'etapa': 'Base',
            'metodo': null,
            'imagen': 'https://example.com/4.png',
          },
          {
            'id': 6,
            'nombre': 'Charizard',
            'etapa': 'Fase 2',
            'metodo': 'Nivel 36',
            'imagen': 'https://example.com/6.png',
          },
        ],
        'megaevoluciones': [
          {
            'clave': 'charizard-mega-x',
            'nombre': 'Mega Charizard X',
            'imagen': 'https://example.com/mega-x.png',
            'tipos': ['Fuego', 'Dragón'],
            'habilidades': ['Garra Dura'],
            'stats': {
              'hp': 78,
              'attack': 130,
              'defense': 111,
              'sp_attack': 130,
              'sp_defense': 85,
              'speed': 100,
            },
            'peso': 110.5,
            'altura': 1.7,
          },
        ],
        'clasificacion': 'legendario',
      });

      expect(pokemon.id, 6);
      expect(pokemon.formattedId, '#0006');
      expect(pokemon.name, 'Charizard');
      expect(pokemon.allTypes, ['Fuego', 'Volador']);
      expect(pokemon.habitat, 'Montaña');
      expect(pokemon.characteristics.weightKg, 90.5);
      expect(pokemon.characteristics.heightMeters, 1.7);
      expect(pokemon.characteristics.category, 'Llama');
      expect(pokemon.stats?.total, 534);
      expect(pokemon.classification, PokemonClassification.legendary);
      expect(pokemon.evolutions.length, 2);
      expect(pokemon.megaEvolutions.single.key, 'charizard-mega-x');
      expect(pokemon.megaEvolutions.single.stats.total, 634);
    });

    test(
      'soporta evoluciones en formato árbol ramificado y clasificación mítica',
      () {
        final pokemon = parsePokemon({
          'id': 151,
          'nombre': 'Mew',
          'imagen': 'https://example.com/mew.png',
          'tipo': 'Psíquico',
          'caracteristicas': {'peso': 4, 'altura': 0.4, 'fuerza': 100},
          'habilidades': ['Sincronía'],
          'clasificacion': 'mitico',
          'evoluciones': {
            'es_ramificada': true,
            'arbol': {
              'id': 133,
              'nombre': 'Eevee',
              'evolves_to': [
                {'id': 134, 'nombre': 'Vaporeon', 'metodo': 'Piedra Agua'},
                {'id': 135, 'nombre': 'Jolteon', 'metodo': 'Piedra Trueno'},
              ],
            },
          },
        });

        expect(pokemon.allTypes, ['Psíquico']);
        expect(pokemon.formattedId, '#0151');
        expect(pokemon.classification, PokemonClassification.mythical);
        expect(pokemon.evolutions.length, 1);
        expect(pokemon.evolutions.first.name, 'Eevee');
        expect(pokemon.evolutions.first.evolvesTo.length, 2);
      },
    );

    test('acepta clasificación mítica con o sin tilde', () {
      expect(
        PokemonClassification.fromApiValue('mítico'),
        PokemonClassification.mythical,
      );
      expect(
        PokemonClassification.fromApiValue(' MÍTICO '),
        PokemonClassification.mythical,
      );
      expect(
        PokemonClassification.fromApiValue('mitico'),
        PokemonClassification.mythical,
      );
    });
  });
}
