import 'dart:async';

import 'package:flutter/foundation.dart';

import '../../../../data/services/pokedex_api_client.dart';
import '../../../../domain/models/pokemon.dart';
import '../../../../domain/repositories/pokemon_repository.dart';

/// ViewModel del catálogo público con búsqueda, filtros y paginación incremental.
class CatalogViewModel extends ChangeNotifier {
  CatalogViewModel({
    required this._repository,
    this.pageSize = 24,
    this.searchDebounce = const Duration(milliseconds: 300),
  });

  final PokemonRepository _repository;
  final int pageSize;
  final Duration searchDebounce;

  final List<Pokemon> _items = [];
  int _total = 0;
  bool _isLoading = false;
  bool _isLoadingMore = false;
  String? _errorMessage;
  String? _selectedType;
  String _searchQuery = '';
  int _requestToken = 0;
  Timer? _debounceTimer;

  List<Pokemon> get items => List.unmodifiable(_items);
  int get total => _total;
  bool get isLoading => _isLoading;
  bool get isLoadingMore => _isLoadingMore;
  String? get errorMessage => _errorMessage;
  String? get selectedType => _selectedType;
  String get searchQuery => _searchQuery;
  bool get hasMore => _items.length < _total;

  /// Carga la primera página si aún no hay datos cargados.
  Future<void> loadInitial() async {
    if (_items.isNotEmpty || _isLoading) return;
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
    notifyListeners();
    await _loadPage(reset: true);
  }

  /// Actualiza el término de búsqueda aplicando debounce para evitar tráfico excesivo.
  void updateSearchQuery(String query) {
    final normalized = query.trim();
    if (_searchQuery == normalized) return;
    _searchQuery = normalized;
    notifyListeners();

    _debounceTimer?.cancel();
    if (searchDebounce == Duration.zero) {
      unawaited(_loadPage(reset: true));
      return;
    }

    _debounceTimer = Timer(searchDebounce, () {
      unawaited(_loadPage(reset: true));
    });
  }

  /// Limpia búsqueda y filtro de tipo y recarga el catálogo completo.
  Future<void> clearFilters() async {
    _debounceTimer?.cancel();
    _selectedType = null;
    _searchQuery = '';
    notifyListeners();
    await _loadPage(reset: true);
  }

  Future<void> _loadPage({required bool reset}) async {
    final token = ++_requestToken;
    final offset = reset ? 0 : _items.length;

    if (reset) {
      _isLoading = true;
      _errorMessage = null;
    } else {
      _isLoadingMore = true;
      _errorMessage = null;
    }
    notifyListeners();

    try {
      final page = await _repository.fetchPokemons(
        type: _selectedType,
        query: _searchQuery.isEmpty ? null : _searchQuery,
        limit: pageSize,
        offset: offset,
      );

      // Descarta respuestas tardías si el usuario lanzó otra consulta.
      if (token != _requestToken) return;

      if (reset) {
        _items
          ..clear()
          ..addAll(page.items);
      } else {
        final existingIds = _items.map((p) => p.id).toSet();
        for (final pokemon in page.items) {
          if (existingIds.add(pokemon.id)) {
            _items.add(pokemon);
          }
        }
      }
      _total = page.total;
      _errorMessage = null;
    } on PokedexApiException catch (error) {
      if (token != _requestToken) return;
      _errorMessage = error.message;
    } on Object {
      if (token != _requestToken) return;
      _errorMessage = 'Ocurrió un error inesperado al cargar el catálogo.';
    } finally {
      if (token == _requestToken) {
        _isLoading = false;
        _isLoadingMore = false;
        notifyListeners();
      }
    }
  }

  @override
  void dispose() {
    _debounceTimer?.cancel();
    super.dispose();
  }
}
