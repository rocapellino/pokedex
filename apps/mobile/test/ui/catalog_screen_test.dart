import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pokedex_mobile/data/services/pokedex_api_client.dart';
import 'package:pokedex_mobile/domain/models/pokemon.dart';
import 'package:pokedex_mobile/domain/repositories/pokemon_repository.dart';
import 'package:pokedex_mobile/ui/core/theme/pokedex_theme.dart';
import 'package:pokedex_mobile/ui/core/theme/theme_mode_controller.dart';
import 'package:pokedex_mobile/ui/core/widgets/pokeball_logo.dart';
import 'package:pokedex_mobile/ui/core/widgets/theme_mode_switcher.dart';
import 'package:pokedex_mobile/ui/features/catalog/view_models/catalog_view_model.dart';
import 'package:pokedex_mobile/ui/features/catalog/views/catalog_screen.dart';
import 'package:shared_preferences/shared_preferences.dart';

class _StubRepository implements PokemonRepository {
  _StubRepository(this.items);

  final List<Pokemon> items;
  bool shouldFail = false;

  @override
  Future<PokemonPage> fetchPokemons({
    String? type,
    String? query,
    int limit = 24,
    int offset = 0,
  }) async {
    if (shouldFail) {
      throw const PokedexApiException('Sin conexión con el servidor');
    }
    final filtered = items
        .where((p) {
          final matchesType = type == null || p.allTypes.contains(type);
          final matchesQuery =
              query == null ||
              p.name.toLowerCase().contains(query.toLowerCase());
          return matchesType && matchesQuery;
        })
        .toList(growable: false);
    return PokemonPage(
      items: filtered,
      total: filtered.length,
      offset: offset,
      limit: limit,
    );
  }

  @override
  Future<Pokemon> fetchPokemonById(int id, {bool forceRefresh = false}) async {
    return items.firstWhere((p) => p.id == id);
  }
}

void main() {
  final fixtures = [
    const Pokemon(
      id: 25,
      name: 'Pikachu',
      imageUrl: 'https://example.com/25.png',
      primaryType: 'Eléctrico',
      types: ['Eléctrico'],
      characteristics: PokemonCharacteristics(
        weightKg: 6.0,
        heightMeters: 0.4,
        power: 55,
        description: 'Almacena electricidad en sus mejillas.',
      ),
      abilities: ['Electricidad Estática'],
    ),
    const Pokemon(
      id: 4,
      name: 'Charmander',
      imageUrl: 'https://example.com/4.png',
      primaryType: 'Fuego',
      types: ['Fuego'],
      characteristics: PokemonCharacteristics(
        weightKg: 8.5,
        heightMeters: 0.6,
        power: 52,
      ),
      abilities: ['Mar Llamas'],
    ),
  ];

  testWidgets('renderiza tarjetas, filtra por tipo y navega al detalle', (
    tester,
  ) async {
    final repo = _StubRepository(fixtures);
    final vm = CatalogViewModel(
      repository: repo,
      searchDebounce: Duration.zero,
    );

    await tester.pumpWidget(
      MaterialApp(
        theme: PokedexTheme.light(),
        home: CatalogScreen(viewModel: vm, repository: repo),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Pikachu'), findsOneWidget);
    expect(find.text('Charmander'), findsOneWidget);

    await tester.tap(find.widgetWithText(FilterChip, 'Fuego'));
    await tester.pumpAndSettle();

    expect(find.text('Charmander'), findsOneWidget);
    expect(find.text('Pikachu'), findsNothing);

    await tester.tap(find.text('Charmander'));
    await tester.pumpAndSettle();

    expect(find.text('#0004 · Charmander'), findsOneWidget);
    expect(find.text('Mar Llamas'), findsOneWidget);
  });

  testWidgets('muestra estado de error y permite reintentar', (tester) async {
    final repo = _StubRepository(fixtures)..shouldFail = true;
    final vm = CatalogViewModel(
      repository: repo,
      searchDebounce: Duration.zero,
    );

    await tester.pumpWidget(
      MaterialApp(
        theme: PokedexTheme.light(),
        home: CatalogScreen(viewModel: vm, repository: repo),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Sin conexión con el servidor'), findsOneWidget);

    repo.shouldFail = false;
    await tester.tap(find.text('Reintentar'));
    await tester.pumpAndSettle();

    expect(find.text('Pikachu'), findsOneWidget);
  });

  testWidgets(
    'incluye PokeballLogo y permite cambiar el tema desde la cabecera',
    (tester) async {
      SharedPreferences.setMockInitialValues({});
      final repo = _StubRepository(fixtures);
      final vm = CatalogViewModel(
        repository: repo,
        searchDebounce: Duration.zero,
      );
      final themeController = ThemeModeController();

      await tester.pumpWidget(
        MaterialApp(
          theme: PokedexTheme.light(),
          darkTheme: PokedexTheme.dark(),
          home: CatalogScreen(
            viewModel: vm,
            repository: repo,
            themeModeController: themeController,
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.byType(PokeballLogo), findsOneWidget);
      expect(find.byType(ThemeModeSwitcher), findsOneWidget);

      await tester.tap(find.byKey(const Key('theme_option_dark')));
      await tester.pumpAndSettle();

      expect(themeController.themeMode, ThemeMode.dark);
      themeController.dispose();
    },
  );

  testWidgets('incluye PokeballLogo y permite cambiar el tema desde la cabecera', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    final repo = _StubRepository(fixtures);
    final vm = CatalogViewModel(
      repository: repo,
      searchDebounce: Duration.zero,
    );
    final themeController = ThemeModeController();

    await tester.pumpWidget(
      MaterialApp(
        theme: PokedexTheme.light(),
        darkTheme: PokedexTheme.dark(),
        home: CatalogScreen(
          viewModel: vm,
          repository: repo,
          themeModeController: themeController,
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.byType(PokeballLogo), findsOneWidget);
    expect(find.byType(ThemeModeSwitcher), findsOneWidget);

    await tester.tap(find.byKey(const Key('theme_option_dark')));
    await tester.pumpAndSettle();

    expect(themeController.themeMode, ThemeMode.dark);
    themeController.dispose();
  });
}
