import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pokedex_mobile/data/services/pokedex_api_client.dart';
import 'package:pokedex_mobile/domain/models/pokemon.dart';
import 'package:pokedex_mobile/domain/repositories/pokemon_repository.dart';
import 'package:pokedex_mobile/ui/core/theme/pokedex_theme.dart';
import 'package:pokedex_mobile/ui/core/theme/pokedex_tokens.g.dart';
import 'package:pokedex_mobile/ui/core/widgets/pokemon_type_badge.dart';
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
    const cyclicNode = EvolutionNode(id: 4, name: 'Charmander', evolvesTo: []);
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

  testWidgets(
    'renderiza etiqueta PS, 4 tiers de color, tarjeta azul oscura y mega completa',
    (tester) async {
      const tieredPokemon = Pokemon(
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
          description: 'Prueba de tiers y megas.',
        ),
        abilities: ['Mar Llamas'],
        stats: PokemonStats(
          hp: 40,
          attack: 65,
          defense: 95,
          spAttack: 130,
          spDefense: 85,
          speed: 100,
        ),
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
      );

      final repo = _DetailStubRepository(pokemon: tieredPokemon);
      final vm = PokemonDetailViewModel(repository: repo, pokemonId: 6);

      await tester.pumpWidget(
        MaterialApp(
          theme: PokedexTheme.dark(),
          home: PokemonDetailScreen(viewModel: vm, repository: repo),
        ),
      );
      await tester.pumpAndSettle();

      final blueCard = tester.widget<Container>(
        find.byKey(const Key('pokedex_blue_card')),
      );
      final blueDecoration = blueCard.decoration as BoxDecoration;
      expect(blueDecoration.color, const Color(0xFF0C4A6E));

      await tester.scrollUntilVisible(find.text('PS'), 200);
      expect(find.text('PS'), findsOneWidget);

      final bars = tester
          .widgetList<LinearProgressIndicator>(
            find.byType(LinearProgressIndicator),
          )
          .toList();
      expect(bars.length, greaterThanOrEqualTo(6));
      expect(bars[0].color, PokedexDesignTokensData.statTierLowColor);
      expect(bars[1].color, PokedexDesignTokensData.statTierMidColor);
      expect(bars[2].color, PokedexDesignTokensData.statTierHighColor);
      expect(bars[3].color, PokedexDesignTokensData.statTierTopColor);

      await tester.scrollUntilVisible(find.text('Mega Charizard X'), 200);
      expect(find.textContaining('Garra Dura'), findsOneWidget);
      expect(find.byType(PokemonTypeBadge), findsWidgets);
    },
  );

  testWidgets(
    'permite navegación evolutiva encadenada sin colisiones de Hero',
    (tester) async {
      const bulbasaur = Pokemon(
        id: 1,
        name: 'Bulbasaur',
        imageUrl: 'https://example.com/1.png',
        primaryType: 'Planta',
        types: ['Planta'],
        characteristics: PokemonCharacteristics(
          weightKg: 6.9,
          heightMeters: 0.7,
          power: 49,
        ),
        abilities: ['Espesura'],
        evolutions: [
          EvolutionNode(id: 1, name: 'Bulbasaur'),
          EvolutionNode(id: 2, name: 'Ivysaur', method: 'Nivel 16'),
        ],
      );
      const ivysaur = Pokemon(
        id: 2,
        name: 'Ivysaur',
        imageUrl: 'https://example.com/2.png',
        primaryType: 'Planta',
        types: ['Planta'],
        characteristics: PokemonCharacteristics(
          weightKg: 13.0,
          heightMeters: 1.0,
          power: 62,
        ),
        abilities: ['Espesura'],
        evolutions: [
          EvolutionNode(id: 1, name: 'Bulbasaur'),
          EvolutionNode(id: 2, name: 'Ivysaur', method: 'Nivel 16'),
        ],
      );
      final repo = _MapDetailRepository({1: bulbasaur, 2: ivysaur});
      final vm = PokemonDetailViewModel(repository: repo, pokemonId: 1);

      await tester.pumpWidget(
        MaterialApp(
          theme: PokedexTheme.light(),
          home: PokemonDetailScreen(viewModel: vm, repository: repo),
        ),
      );
      await tester.pumpAndSettle();

      await tester.scrollUntilVisible(find.text('#2 Ivysaur (Nivel 16)'), 200);
      await tester.tap(find.text('#2 Ivysaur (Nivel 16)'));
      await tester.pumpAndSettle();
      expect(find.text('#0002 · Ivysaur'), findsOneWidget);

      await tester.scrollUntilVisible(find.text('#1 Bulbasaur'), 200);
      await tester.tap(find.text('#1 Bulbasaur'));
      await tester.pumpAndSettle();
      expect(find.text('#0001 · Bulbasaur'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );
}

class _MapDetailRepository implements PokemonRepository {
  _MapDetailRepository(this.entries);

  final Map<int, Pokemon> entries;

  @override
  Future<PokemonPage> fetchPokemons({
    String? type,
    String? query,
    int limit = 24,
    int offset = 0,
  }) async => const PokemonPage(items: [], total: 0, offset: 0, limit: 24);

  @override
  Future<Pokemon> fetchPokemonById(int id, {bool forceRefresh = false}) async {
    return entries[id]!;
  }
}
