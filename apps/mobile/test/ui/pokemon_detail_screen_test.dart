import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pokedex_mobile/data/services/pokedex_api_client.dart';
import 'package:pokedex_mobile/domain/models/pokemon.dart';
import 'package:pokedex_mobile/domain/repositories/pokemon_repository.dart';
import 'package:pokedex_mobile/ui/core/theme/pokedex_theme.dart';
import 'package:pokedex_mobile/ui/features/detail/view_models/pokemon_detail_view_model.dart';
import 'package:pokedex_mobile/ui/features/detail/views/pokemon_detail_screen.dart';

class _DetailStubRepository implements PokemonRepository {
  _DetailStubRepository({this.pokemon, this.fail = false});

  final Pokemon? pokemon;
  bool fail;

  @override
  Future<PokemonPage> fetchPokemons({
    String? type,
    String? query,
    int limit = 24,
    int offset = 0,
  }) async => const PokemonPage(items: [], total: 0, offset: 0, limit: 24);

  @override
  Future<Pokemon> fetchPokemonById(int id, {bool forceRefresh = false}) async {
    if (fail || pokemon == null) {
      throw const PokedexApiException('No se pudo obtener la ficha');
    }
    return pokemon!;
  }
}

void main() {
  const charizard = Pokemon(
    id: 6,
    name: 'Charizard',
    imageUrl: 'https://example.com/6.png',
    primaryType: 'Fuego',
    types: ['Fuego', 'Volador'],
    habitat: 'Montaña',
    characteristics: PokemonCharacteristics(
      weightKg: 90.5,
      heightMeters: 1.7,
      power: 109,
      category: 'Llama',
      description: 'Vuela muy alto en busca de rivales fuertes.',
    ),
    abilities: ['Mar Llamas', 'Poder Solar'],
    stats: PokemonStats(
      hp: 78,
      attack: 84,
      defense: 78,
      spAttack: 109,
      spDefense: 85,
      speed: 100,
    ),
    evolutions: [
      EvolutionNode(id: 4, name: 'Charmander'),
      EvolutionNode(id: 6, name: 'Charizard', method: 'Nivel 36'),
    ],
    megaEvolutions: [
      MegaEvolution(
        key: 'charizard-mega-x',
        name: 'Mega Charizard X',
        imageUrl: 'https://example.com/mega-x.png',
        types: ['Fuego', 'Dragón'],
        abilities: ['Garra Dura'],
        stats: PokemonStats(
          hp: 78,
          attack: 130,
          defense: 111,
          spAttack: 130,
          spDefense: 85,
          speed: 100,
        ),
        weightKg: 110.5,
        heightMeters: 1.7,
      ),
    ],
    classification: PokemonClassification.legendary,
  );

  testWidgets('muestra stats, habilidades, evoluciones y megaevoluciones', (
    tester,
  ) async {
    final repo = _DetailStubRepository(pokemon: charizard);
    final vm = PokemonDetailViewModel(repository: repo, pokemonId: 6);

    await tester.pumpWidget(
      MaterialApp(
        theme: PokedexTheme.light(),
        home: PokemonDetailScreen(viewModel: vm, repository: repo),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('#0006 · Charizard'), findsOneWidget);
    expect(find.text('Legendario'), findsOneWidget);
    expect(find.text('90.5 kg'), findsOneWidget);

    await tester.scrollUntilVisible(find.text('Mar Llamas'), 200);
    expect(find.text('Mar Llamas'), findsOneWidget);

    await tester.scrollUntilVisible(find.text('534'), 200);
    expect(find.text('534'), findsOneWidget);

    await tester.scrollUntilVisible(find.text('#4 Charmander'), 200);
    expect(find.text('#4 Charmander'), findsOneWidget);

    await tester.scrollUntilVisible(find.text('Mega Charizard X'), 200);
    expect(find.text('Mega Charizard X'), findsOneWidget);
  });

  testWidgets('muestra error y reintenta cuando falla la carga inicial', (
    tester,
  ) async {
    final repo = _DetailStubRepository(pokemon: charizard, fail: true);
    final vm = PokemonDetailViewModel(repository: repo, pokemonId: 6);

    await tester.pumpWidget(
      MaterialApp(
        theme: PokedexTheme.light(),
        home: PokemonDetailScreen(viewModel: vm, repository: repo),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('No se pudo obtener la ficha'), findsOneWidget);

    repo.fail = false;
    await tester.tap(find.text('Reintentar'));
    await tester.pumpAndSettle();

    expect(find.text('#0006 · Charizard'), findsOneWidget);
  });

  testWidgets('tolera ciclos en el árbol de evoluciones sin StackOverflow', (
    tester,
  ) async {
    const cyclicNode = EvolutionNode(
      id: 4,
      name: 'Charmander',
      evolvesTo: [],
    );
    const nodeA = EvolutionNode(id: 5, name: 'Charmeleon');
    // Construye un grafo con referencia cíclica en runtime mediante subclase/lista mutable
    final cycleList = <EvolutionNode>[];
    final loopA = EvolutionNode(id: 1, name: 'Bulbasaur', evolvesTo: cycleList);
    cycleList.add(EvolutionNode(id: 2, name: 'Ivysaur', evolvesTo: [loopA]));

    final cyclicPokemon = Pokemon(
      id: 1,
      name: 'Bulbasaur',
      imageUrl: 'https://example.com/1.png',
      primaryType: 'Planta',
      types: const ['Planta'],
      habitat: 'Pradera',
      characteristics: const PokemonCharacteristics(
        weightKg: 6.9,
        heightMeters: 0.7,
        power: 49,
        category: 'Semilla',
        description: 'Prueba de ciclo.',
      ),
      abilities: const ['Espesura'],
      stats: const PokemonStats(
        hp: 45,
        attack: 49,
        defense: 49,
        spAttack: 65,
        spDefense: 65,
        speed: 45,
      ),
      evolutions: [cyclicNode, nodeA, loopA],
    );

    final repo = _DetailStubRepository(pokemon: cyclicPokemon);
    final vm = PokemonDetailViewModel(repository: repo, pokemonId: 1);

    await tester.pumpWidget(
      MaterialApp(
        theme: PokedexTheme.light(),
        home: PokemonDetailScreen(viewModel: vm, repository: repo),
      ),
    );
    await tester.pumpAndSettle();

    await tester.scrollUntilVisible(find.text('#2 Ivysaur'), 200);
    expect(find.text('#2 Ivysaur'), findsOneWidget);
  });
}
