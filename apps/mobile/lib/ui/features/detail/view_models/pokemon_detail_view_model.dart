import 'package:flutter/foundation.dart';

import '../../../../data/services/pokedex_api_client.dart';
import '../../../../domain/models/pokemon.dart';
import '../../../../domain/repositories/pokemon_repository.dart';

/// ViewModel de la pantalla de detalle de un Pokémon.
class PokemonDetailViewModel extends ChangeNotifier {
  PokemonDetailViewModel({
    required this._repository,
    required this.pokemonId,
    Pokemon? initialPokemon,
  }) : _pokemon = initialPokemon;

  final PokemonRepository _repository;
  final int pokemonId;

  Pokemon? _pokemon;
  bool _isLoading = false;
  String? _errorMessage;
  bool _disposed = false;

  Pokemon? get pokemon => _pokemon;
  bool get isLoading => _isLoading;
  String? get errorMessage => _errorMessage;

  @override
  void dispose() {
    _disposed = true;
    super.dispose();
  }

  /// Carga el detalle completo del Pokémon desde el repositorio.
  Future<void> load({bool forceRefresh = false}) async {
    _isLoading = true;
    _errorMessage = null;
    if (!_disposed) notifyListeners();

    try {
      _pokemon = await _repository.fetchPokemonById(
        pokemonId,
        forceRefresh: forceRefresh,
      );
      _errorMessage = null;
    } on PokedexApiException catch (error) {
      _errorMessage = error.message;
    } on Object {
      _errorMessage = 'No se pudo cargar la ficha del Pokémon.';
    } finally {
      _isLoading = false;
      if (!_disposed) notifyListeners();
    }
  }
}
