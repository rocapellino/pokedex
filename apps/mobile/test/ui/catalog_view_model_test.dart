import 'package:flutter_test/flutter_test.dart';
import 'package:pokedex_mobile/data/services/pokedex_api_client.dart';
import 'package:pokedex_mobile/domain/models/pokemon.dart';
import 'package:pokedex_mobile/domain/repositories/pokemon_repository.dart';
import 'package:pokedex_mobile/ui/features/catalog/view_models/catalog_view_model.dart';

class _FakePokemonRepository implements PokemonRepository {
  _FakePokemonRepository(this.dataset);

  final List<Pokemon> dataset;
  bool shouldFail = false;

  @override
  Future<PokemonPage> fetchPokemons({
    String? type,
    String? query,
    int limit = 24,
    int offset = 0,
  }) async {
    if (shouldFail) {
      throw const PokedexApiException('API no disponible');
    }

    final filtered = dataset
        .where((p) {
          final matchesType = type == null || p.allTypes.contains(type);
          final matchesQuery =
              query == null ||
              p.name.toLowerCase().contains(query.toLowerCase());
          return matchesType && matchesQuery;
        })
        .toList(growable: false);

    final slice = filtered.skip(offset).take(limit).toList(growable: false);
    return PokemonPage(
      items: slice,
      total: filtered.length,
      offset: offset,
      limit: limit,
    );
  }

  @override
  Future<Pokemon> fetchPokemonById(int id, {bool forceRefresh = false}) async {
    if (shouldFail) {
      throw const PokedexApiException('API no disponible');
    }
    return dataset.firstWhere((p) => p.id == id);
  }
}

Pokemon _samplePokemon(int id, String name, String type) => Pokemon(
  id: id,
  name: name,
  imageUrl: 'https://example.com/$id.png',
  primaryType: type,
  types: [type],
  characteristics: const PokemonCharacteristics(
    weightKg: 6.0,
    heightMeters: 0.4,
    power: 50,
  ),
  abilities: const ['Habilidad'],
);

void main() {
  final sample = [
    _samplePokemon(1, 'Bulbasaur', 'Planta'),
    _samplePokemon(4, 'Charmander', 'Fuego'),
    _samplePokemon(7, 'Squirtle', 'Agua'),
  ];

  test(
    'loadInitial carga la primera página y loadMore agrega la siguiente',
    () async {
      final repo = _FakePokemonRepository(sample);
      final vm = CatalogViewModel(
        repository: repo,
        pageSize: 2,
        searchDebounce: Duration.zero,
      );

      await vm.loadInitial();
      expect(vm.items.map((p) => p.name), ['Bulbasaur', 'Charmander']);
      expect(vm.total, 3);
      expect(vm.hasMore, isTrue);

      await vm.loadMore();
      expect(vm.items.map((p) => p.name), [
        'Bulbasaur',
        'Charmander',
        'Squirtle',
      ]);
      expect(vm.hasMore, isFalse);
    },
  );

  test(
    'selectType, updateSearchQuery y clearFilters actualizan el catálogo',
    () async {
      final repo = _FakePokemonRepository(sample);
      final vm = CatalogViewModel(
        repository: repo,
        searchDebounce: Duration.zero,
      );

      await vm.loadInitial();
      await vm.selectType('Fuego');
      expect(vm.items.map((p) => p.name), ['Charmander']);

      vm.updateSearchQuery('saur');
      await Future<void>.delayed(Duration.zero);
      expect(vm.items, isEmpty);

      await vm.clearFilters();
      expect(vm.items.length, 3);
      expect(vm.selectedType, isNull);
      expect(vm.searchQuery, isEmpty);
    },
  );

  test('maneja error y se recupera al ejecutar refresh', () async {
    final repo = _FakePokemonRepository(sample)..shouldFail = true;
    final vm = CatalogViewModel(
      repository: repo,
      searchDebounce: Duration.zero,
    );

    await vm.loadInitial();
    expect(vm.errorMessage, 'API no disponible');
    expect(vm.items, isEmpty);

    repo.shouldFail = false;
    await vm.refresh();
    expect(vm.errorMessage, isNull);
    expect(vm.items.length, 3);
  });
}
