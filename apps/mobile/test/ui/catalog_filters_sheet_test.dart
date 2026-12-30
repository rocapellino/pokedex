import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pokedex_mobile/domain/models/pokemon.dart';
import 'package:pokedex_mobile/domain/repositories/pokemon_repository.dart';
import 'package:pokedex_mobile/ui/core/theme/pokedex_theme.dart';
import 'package:pokedex_mobile/ui/features/catalog/view_models/catalog_view_model.dart';
import 'package:pokedex_mobile/ui/features/catalog/views/catalog_screen.dart';

class _SheetStubRepository implements PokemonRepository {
  _SheetStubRepository(this.items);

  final List<Pokemon> items;

  @override
  Future<PokemonPage> fetchPokemons({
    String? type,
    String? query,
    int limit = 24,
    int offset = 0,
  }) async {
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
      id: 6,
      name: 'Charizard',
      imageUrl: 'https://example.com/6.png',
      primaryType: 'Fuego',
      types: ['Fuego', 'Volador'],
      characteristics: PokemonCharacteristics(
        weightKg: 90.5,
        heightMeters: 1.7,
        power: 109,
      ),
      abilities: ['Mar Llamas'],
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
    ),
    const Pokemon(
      id: 3,
      name: 'Venusaur',
      imageUrl: 'https://example.com/3.png',
      primaryType: 'Planta',
      types: ['Planta', 'Veneno'],
      characteristics: PokemonCharacteristics(
        weightKg: 100.0,
        heightMeters: 2.0,
        power: 100,
      ),
      abilities: ['Espesura'],
      megaEvolutions: [
        MegaEvolution(
          key: 'venusaur-mega',
          name: 'Mega Venusaur',
          imageUrl: 'https://example.com/mega-v.png',
          types: ['Planta', 'Veneno'],
          abilities: ['Sebo'],
          stats: PokemonStats(
            hp: 80,
            attack: 100,
            defense: 123,
            spAttack: 122,
            spDefense: 120,
            speed: 80,
          ),
          weightKg: 155.5,
          heightMeters: 2.4,
        ),
      ],
    ),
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
      ),
      abilities: ['Electricidad Estática'],
    ),
  ];

  for (final (label, theme) in [
    ('claro', PokedexTheme.light()),
    ('oscuro', PokedexTheme.dark()),
  ]) {
    testWidgets(
      'abre bottom sheet (tema $label), aplica filtros/orden, remueve chip y limpia',
      (tester) async {
        final repo = _SheetStubRepository(fixtures);
        final vm = CatalogViewModel(
          repository: repo,
          searchDebounce: Duration.zero,
        );

        await tester.pumpWidget(
          MaterialApp(
            theme: theme,
            home: CatalogScreen(viewModel: vm, repository: repo),
          ),
        );
        await tester.pumpAndSettle();

        expect(find.text('Pikachu'), findsOneWidget);

        await tester.tap(find.byKey(const Key('catalog_filters_button')));
        await tester.pumpAndSettle();

        await tester.tap(find.byKey(const Key('sort_chip_name')));
        await tester.pumpAndSettle();

        await tester.tap(find.byKey(const Key('sort_direction_toggle')));
        await tester.pumpAndSettle();

        final genChip = find.byKey(const Key('gen_chip_1'));
        await tester.ensureVisible(genChip);
        await tester.tap(genChip);
        await tester.pumpAndSettle();

        final megaChip = find.byKey(const Key('filter_chip_mega'));
        await tester.ensureVisible(megaChip);
        await tester.tap(megaChip);
        await tester.pumpAndSettle();

        await tester.tap(find.byKey(const Key('filters_apply_button')));
        await tester.pumpAndSettle();

        // Pikachu no tiene megaevolución: debe quedar filtrado.
        expect(find.text('Pikachu'), findsNothing);
        expect(vm.items.map((p) => p.name), ['Venusaur', 'Charizard']);
        expect(find.byKey(const Key('active_chip_generation')), findsOneWidget);
        expect(find.byKey(const Key('active_chip_mega')), findsOneWidget);
        expect(find.byKey(const Key('active_chip_sort')), findsOneWidget);

        // Quitar solo el chip "Solo Mega".
        final deleteMegaIcon = find.descendant(
          of: find.byKey(const Key('active_chip_mega')),
          matching: find.byIcon(Icons.close),
        );
        await tester.tap(deleteMegaIcon);
        await tester.pumpAndSettle();

        expect(vm.onlyMega, isFalse);
        expect(find.text('Pikachu'), findsOneWidget);

        // Limpiar todos los filtros desde la barra de chips.
        final clearAll = find.byKey(const Key('active_filters_clear_all'));
        await tester.ensureVisible(clearAll);
        await tester.tap(clearAll);
        await tester.pumpAndSettle();

        expect(vm.activeFilterCount, 0);
        expect(find.byKey(const Key('active_chip_sort')), findsNothing);
      },
    );
  }
}
