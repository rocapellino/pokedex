import 'dart:async';

import 'package:flutter_test/flutter_test.dart';
import 'package:pokedex_mobile/data/services/pokedex_api_client.dart';
import 'package:pokedex_mobile/domain/models/pokemon.dart';
import 'package:pokedex_mobile/domain/repositories/pokemon_repository.dart';
import 'package:pokedex_mobile/ui/features/catalog/view_models/catalog_view_model.dart';

class _FakePokemonRepository implements PokemonRepository {
  _FakePokemonRepository(this.dataset);

  final List<Pokemon> dataset;
  bool shouldFail = false;
  int fetchCalls = 0;

  @override
  Future<PokemonPage> fetchPokemons({
    String? type,
    String? query,
    int limit = 24,
    int offset = 0,
  }) async {
    fetchCalls++;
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

Pokemon _samplePokemon(
  int id,
  String name,
  String type, {
  PokemonStats? stats,
  PokemonClassification? classification,
  bool withMega = false,
}) => Pokemon(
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
  stats: stats,
  classification: classification,
  megaEvolutions: withMega
      ? [
          MegaEvolution(
            key: '$id-mega',
            name: 'Mega $name',
            imageUrl: 'https://example.com/$id-mega.png',
            types: [type],
            abilities: const ['Poder'],
            stats: const PokemonStats(
              hp: 80,
              attack: 120,
              defense: 90,
              spAttack: 120,
              spDefense: 90,
              speed: 100,
            ),
            weightKg: 10.0,
            heightMeters: 1.0,
          ),
        ]
      : const [],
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

  test('filtra por generación, clasificación y megaevolución y actualiza activeFilterCount', () async {
    final richDataset = [
      _samplePokemon(6, 'Charizard', 'Fuego', withMega: true),
      _samplePokemon(
        150,
        'Mewtwo',
        'Psíquico',
        classification: PokemonClassification.legendary,
        withMega: true,
      ),
      _samplePokemon(
        251,
        'Celebi',
        'Psíquico',
        classification: PokemonClassification.mythical,
      ),
    ];
    final repo = _FakePokemonRepository(richDataset);
    final vm = CatalogViewModel(
      repository: repo,
      searchDebounce: Duration.zero,
    );

    await vm.loadInitial();
    expect(vm.activeFilterCount, 0);

    vm.selectGeneration(1);
    expect(vm.items.map((p) => p.name), ['Charizard', 'Mewtwo']);
    expect(vm.activeFilterCount, 1);

    vm.setOnlyMega(true);
    vm.selectClassification(PokemonClassification.legendary);
    expect(vm.items.map((p) => p.name), ['Mewtwo']);
    expect(vm.activeFilterCount, 3);

    await vm.clearFilters();
    expect(vm.activeFilterCount, 0);
    expect(vm.items.length, 3);
  });

  test(
    'ordena por id, nombre y estadísticas dejando stats nulas siempre al final',
    () async {
      final richDataset = [
        _samplePokemon(
          1,
          'Bulbasaur',
          'Planta',
          stats: const PokemonStats(
            hp: 45,
            attack: 49,
            defense: 49,
            spAttack: 65,
            spDefense: 65,
            speed: 45,
          ),
        ),
        _samplePokemon(
          6,
          'Charizard',
          'Fuego',
          stats: const PokemonStats(
            hp: 78,
            attack: 84,
            defense: 78,
            spAttack: 109,
            spDefense: 85,
            speed: 100,
          ),
        ),
        _samplePokemon(25, 'Pikachu', 'Eléctrico'),
      ];
      final repo = _FakePokemonRepository(richDataset);
      final vm = CatalogViewModel(
        repository: repo,
        searchDebounce: Duration.zero,
      );

      await vm.loadInitial();

      vm.setSort(CatalogSortKey.id, ascending: false);
      expect(vm.items.map((p) => p.id), [25, 6, 1]);

      vm.setSort(CatalogSortKey.name, ascending: true);
      expect(vm.items.map((p) => p.name), [
        'Bulbasaur',
        'Charizard',
        'Pikachu',
      ]);

      vm.setSort(CatalogSortKey.total, ascending: false);
      expect(vm.items.map((p) => p.name), [
        'Charizard',
        'Bulbasaur',
        'Pikachu',
      ]);

      vm.setSort(CatalogSortKey.attack, ascending: true);
      expect(vm.items.map((p) => p.name), [
        'Bulbasaur',
        'Charizard',
        'Pikachu',
      ]);
    },
  );

  test(
    'applyFilters solo dispara petición de red si cambia selectedType',
    () async {
      final repo = _FakePokemonRepository(sample);
      final vm = CatalogViewModel(
        repository: repo,
        searchDebounce: Duration.zero,
      );

      await vm.loadInitial();
      expect(repo.fetchCalls, 1);

      await vm.applyFilters(
        generation: 1,
        sortKey: CatalogSortKey.name,
        sortAscending: false,
      );
      expect(repo.fetchCalls, 1);
      expect(vm.items.map((p) => p.name), [
        'Squirtle',
        'Charmander',
        'Bulbasaur',
      ]);

      await vm.applyFilters(type: 'Fuego');
      expect(repo.fetchCalls, 2);
      expect(vm.items.map((p) => p.name), ['Charmander']);
    },
  );

  test('selectType cancela un debounce de búsqueda pendiente evitando doble petición', () async {
    final repo = _FakePokemonRepository(sample);
    final vm = CatalogViewModel(
      repository: repo,
      searchDebounce: const Duration(milliseconds: 50),
    );

    await vm.loadInitial();
    expect(repo.fetchCalls, 1);

    vm.updateSearchQuery('pika');
    await vm.selectType('Fuego');
    expect(repo.fetchCalls, 2);

    await Future<void>.delayed(const Duration(milliseconds: 100));
    expect(repo.fetchCalls, 2);
    vm.dispose();
  });

  test(
    'dispose con una petición pendiente no notifica ni lanza excepciones',
    () async {
      final completer = Completer<PokemonPage>();
      final repo = _PendingRepository(completer);
      final vm = CatalogViewModel(
        repository: repo,
        searchDebounce: Duration.zero,
      );

      final loadFuture = vm.loadInitial();
      vm.dispose();
      completer.complete(
        const PokemonPage(items: [], total: 0, offset: 0, limit: 24),
      );
      await loadFuture;
    },
  );
}

class _PendingRepository implements PokemonRepository {
  _PendingRepository(this._completer);

  final Completer<PokemonPage> _completer;

  @override
  Future<PokemonPage> fetchPokemons({
    String? type,
    String? query,
    int limit = 24,
    int offset = 0,
  }) => _completer.future;

  @override
  Future<Pokemon> fetchPokemonById(int id, {bool forceRefresh = false}) {
    throw UnimplementedError();
  }
}
