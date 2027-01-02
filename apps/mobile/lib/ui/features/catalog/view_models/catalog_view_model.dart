import 'dart:async';

import 'package:flutter/foundation.dart';

import '../../../../data/services/pokedex_api_client.dart';
import '../../../../domain/models/pokemon.dart';
import '../../../../domain/repositories/pokemon_repository.dart';

/// Criterios de ordenamiento del catálogo alineados con `catalog-sort.ts` de la web.
enum CatalogSortKey {
  id('Número', defaultAscending: true),
  name('Nombre', defaultAscending: true),
  total('Total', defaultAscending: false),
  hp('PS', defaultAscending: false),
  attack('Ataque', defaultAscending: false),
  defense('Defensa', defaultAscending: false),
  spAttack('At. Esp.', defaultAscending: false),
  spDefense('Def. Esp.', defaultAscending: false),
  speed('Velocidad', defaultAscending: false);

  const CatalogSortKey(this.label, {required this.defaultAscending});

  final String label;
  final bool defaultAscending;
}

/// ViewModel del catálogo público con búsqueda, filtros, ordenamiento y paginación.
class CatalogViewModel extends ChangeNotifier {
  CatalogViewModel({
    required this._repository,
    this.pageSize = 24,
    this.searchDebounce = const Duration(milliseconds: 300),
  });

  final PokemonRepository _repository;
  final int pageSize;
  final Duration searchDebounce;

  final List<Pokemon> _loadedItems = [];
  int _total = 0;
  bool _isLoading = false;
  bool _isLoadingMore = false;
  String? _errorMessage;
  String? _selectedType;
  String _searchQuery = '';
  int? _selectedGeneration;
  PokemonClassification? _selectedClassification;
  bool _onlyMega = false;
  CatalogSortKey _sortKey = CatalogSortKey.id;
  bool _sortAscending = true;
  int _requestToken = 0;
  Timer? _debounceTimer;
  bool _disposed = false;

  void _safeNotifyListeners() {
    if (!_disposed) {
      notifyListeners();
    }
  }

  /// Elementos visibles aplicando filtros locales y criterio de ordenamiento.
  List<Pokemon> get items => List.unmodifiable(_computeVisibleItems());

  /// Cantidad de elementos ya descargados desde el servidor (antes del filtrado local).
  int get loadedCount => _loadedItems.length;

  int get total => _total;
  bool get isLoading => _isLoading;
  bool get isLoadingMore => _isLoadingMore;
  String? get errorMessage => _errorMessage;
  String? get selectedType => _selectedType;
  String get searchQuery => _searchQuery;
  int? get selectedGeneration => _selectedGeneration;
  PokemonClassification? get selectedClassification => _selectedClassification;
  bool get onlyMega => _onlyMega;
  CatalogSortKey get sortKey => _sortKey;
  bool get sortAscending => _sortAscending;
  bool get hasCustomSort => _sortKey != CatalogSortKey.id || !_sortAscending;
  bool get hasLocalFilters =>
      _selectedGeneration != null ||
      _selectedClassification != null ||
      _onlyMega;

  /// Cantidad de filtros/criterios activos (sin contar la barra de búsqueda).
  int get activeFilterCount {
    var count = 0;
    if (_selectedType != null) count++;
    if (_selectedGeneration != null) count++;
    if (_selectedClassification != null) count++;
    if (_onlyMega) count++;
    if (hasCustomSort) count++;
    return count;
  }

  bool get hasActiveFilters => _searchQuery.isNotEmpty || activeFilterCount > 0;
  bool get hasMore => _loadedItems.length < _total;

  /// Carga la primera página si aún no hay datos cargados.
  Future<void> loadInitial() async {
    if (_loadedItems.isNotEmpty || _isLoading) return;
    await _loadPage(reset: true);
  }

  /// Fuerza la recarga de la primera página conservando los filtros activos.
  Future<void> refresh() => _loadPage(reset: true);

  /// Solicita la siguiente página cuando existen más registros disponibles.
  Future<void> loadMore() async {
    if (_isLoading || _isLoadingMore || !hasMore) return;
    await _loadPage(reset: false);
  }

  /// Alterna el filtro de tipo elemental; repetir el mismo tipo lo limpia.
  Future<void> selectType(String? type) async {
    final normalized = (type == null || type.trim().isEmpty)
        ? null
        : type.trim();
    if (_selectedType == normalized) return;
    _selectedType = normalized;
    _safeNotifyListeners();
    await _loadPage(reset: true);
  }

  /// Filtra localmente por generación (1 a 9). Pasar `null` limpia el filtro.
  void selectGeneration(int? generation) {
    final normalized =
        (generation != null && generation >= 1 && generation <= 9)
        ? generation
        : null;
    if (_selectedGeneration == normalized) return;
    _selectedGeneration = normalized;
    _safeNotifyListeners();
  }

  /// Filtra localmente por clasificación (`legendario` / `mitico`).
  void selectClassification(PokemonClassification? classification) {
    if (_selectedClassification == classification) return;
    _selectedClassification = classification;
    _safeNotifyListeners();
  }

  /// Activa o desactiva el filtro local de especies con megaevolución.
  void setOnlyMega(bool value) {
    if (_onlyMega == value) return;
    _onlyMega = value;
    _safeNotifyListeners();
  }

  /// Cambia el criterio y sentido de ordenamiento del catálogo.
  void setSort(CatalogSortKey key, {bool? ascending}) {
    final nextAscending = ascending ?? key.defaultAscending;
    if (_sortKey == key && _sortAscending == nextAscending) return;
    _sortKey = key;
    _sortAscending = nextAscending;
    _safeNotifyListeners();
  }

  /// Restablece el orden natural por número de Pokédex ascendente.
  void resetSort() => setSort(CatalogSortKey.id, ascending: true);

  /// Aplica filtros y orden en un único paso atómico.
  ///
  /// Solo ejecuta una nueva petición al servidor si cambió `selectedType`.
  Future<void> applyFilters({
    String? type,
    bool clearType = false,
    int? generation,
    bool clearGeneration = false,
    PokemonClassification? classification,
    bool clearClassification = false,
    bool? onlyMega,
    CatalogSortKey? sortKey,
    bool? sortAscending,
  }) async {
    final nextType = clearType
        ? null
        : (type != null
              ? (type.trim().isEmpty ? null : type.trim())
              : _selectedType);
    final nextGeneration = clearGeneration
        ? null
        : (generation != null
              ? (generation >= 1 && generation <= 9 ? generation : null)
              : _selectedGeneration);
    final nextClassification = clearClassification
        ? null
        : (classification ?? _selectedClassification);
    final nextOnlyMega = onlyMega ?? _onlyMega;
    final nextSortKey = sortKey ?? _sortKey;
    final nextSortAscending = sortAscending ?? _sortAscending;

    final typeChanged = nextType != _selectedType;
    final anyChanged =
        typeChanged ||
        nextGeneration != _selectedGeneration ||
        nextClassification != _selectedClassification ||
        nextOnlyMega != _onlyMega ||
        nextSortKey != _sortKey ||
        nextSortAscending != _sortAscending;

    _selectedType = nextType;
    _selectedGeneration = nextGeneration;
    _selectedClassification = nextClassification;
    _onlyMega = nextOnlyMega;
    _sortKey = nextSortKey;
    _sortAscending = nextSortAscending;

    if (typeChanged) {
      _safeNotifyListeners();
      await _loadPage(reset: true);
    } else if (anyChanged) {
      _safeNotifyListeners();
    }
  }

  /// Actualiza el término de búsqueda aplicando debounce para evitar tráfico excesivo.
  void updateSearchQuery(String query) {
    final normalized = query.trim();
    if (_searchQuery == normalized) return;
    _searchQuery = normalized;
    _safeNotifyListeners();

    _debounceTimer?.cancel();
    if (searchDebounce == Duration.zero) {
      unawaited(_loadPage(reset: true));
      return;
    }

    _debounceTimer = Timer(searchDebounce, () {
      unawaited(_loadPage(reset: true));
    });
  }

  /// Limpia búsqueda, filtros y ordenamiento y recarga el catálogo completo.
  Future<void> clearFilters() async {
    _debounceTimer?.cancel();
    _selectedType = null;
    _searchQuery = '';
    _selectedGeneration = null;
    _selectedClassification = null;
    _onlyMega = false;
    _sortKey = CatalogSortKey.id;
    _sortAscending = true;
    _safeNotifyListeners();
    await _loadPage(reset: true);
  }

  List<Pokemon> _computeVisibleItems() {
    final filtered = _loadedItems
        .where((pokemon) {
          if (_selectedGeneration != null &&
              pokemon.generation != _selectedGeneration) {
            return false;
          }
          if (_selectedClassification != null &&
              pokemon.classification != _selectedClassification) {
            return false;
          }
          if (_onlyMega && !pokemon.hasMegaEvolution) {
            return false;
          }
          return true;
        })
        .toList(growable: true);

    final sign = _sortAscending ? 1 : -1;
    filtered.sort((a, b) {
      switch (_sortKey) {
        case CatalogSortKey.id:
          return a.id.compareTo(b.id) * sign;
        case CatalogSortKey.name:
          final cmp = a.name.toLowerCase().compareTo(b.name.toLowerCase());
          return cmp != 0 ? cmp * sign : a.id.compareTo(b.id);
        case CatalogSortKey.total:
        case CatalogSortKey.hp:
        case CatalogSortKey.attack:
        case CatalogSortKey.defense:
        case CatalogSortKey.spAttack:
        case CatalogSortKey.spDefense:
        case CatalogSortKey.speed:
          final va = _statValue(a, _sortKey);
          final vb = _statValue(b, _sortKey);
          if (va == null && vb == null) return a.id.compareTo(b.id);
          if (va == null) return 1;
          if (vb == null) return -1;
          final cmp = va.compareTo(vb);
          return cmp != 0 ? cmp * sign : a.id.compareTo(b.id);
      }
    });

    return filtered;
  }

  static int? _statValue(Pokemon pokemon, CatalogSortKey key) {
    final stats = pokemon.stats;
    if (stats == null) return null;
    return switch (key) {
      CatalogSortKey.total => stats.total,
      CatalogSortKey.hp => stats.hp,
      CatalogSortKey.attack => stats.attack,
      CatalogSortKey.defense => stats.defense,
      CatalogSortKey.spAttack => stats.spAttack,
      CatalogSortKey.spDefense => stats.spDefense,
      CatalogSortKey.speed => stats.speed,
      CatalogSortKey.id || CatalogSortKey.name => null,
    };
  }

  Future<void> _loadPage({required bool reset}) async {
    if (reset) {
      _debounceTimer?.cancel();
    }
    final token = ++_requestToken;
    final offset = reset ? 0 : _loadedItems.length;

    if (reset) {
      _isLoading = true;
      _errorMessage = null;
    } else {
      _isLoadingMore = true;
      _errorMessage = null;
    }
    _safeNotifyListeners();

    try {
      final page = await _repository.fetchPokemons(
        type: _selectedType,
        query: _searchQuery.isEmpty ? null : _searchQuery,
        limit: pageSize,
        offset: offset,
      );

      // Descarta respuestas tardías si el usuario lanzó otra consulta o el VM fue descartado.
      if (_disposed || token != _requestToken) return;

      if (reset) {
        _loadedItems
          ..clear()
          ..addAll(page.items);
      } else {
        final existingIds = _loadedItems.map((p) => p.id).toSet();
        for (final pokemon in page.items) {
          if (existingIds.add(pokemon.id)) {
            _loadedItems.add(pokemon);
          }
        }
      }
      _total = page.total;
      _errorMessage = null;
    } on PokedexApiException catch (error) {
      if (_disposed || token != _requestToken) return;
      _errorMessage = error.message;
    } on Object {
      if (_disposed || token != _requestToken) return;
      _errorMessage = 'Ocurrió un error inesperado al cargar el catálogo.';
    } finally {
      if (!_disposed && token == _requestToken) {
        _isLoading = false;
        _isLoadingMore = false;
        _safeNotifyListeners();
      }
    }
  }

  @override
  void dispose() {
    _disposed = true;
    _debounceTimer?.cancel();
    super.dispose();
  }
}
