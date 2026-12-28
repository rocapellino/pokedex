import '../../domain/models/pokemon.dart';
import '../../domain/repositories/pokemon_repository.dart';
import '../services/pokedex_api_client.dart';

/// Implementación del repositorio con caché en memoria por ID.
class PokemonRepositoryImpl implements PokemonRepository {
  PokemonRepositoryImpl({required this._apiClient});

  final PokedexApiClient _apiClient;
  final Map<int, Pokemon> _cache = {};

  @override
  Future<PokemonPage> fetchPokemons({
    String? type,
    String? query,
    int limit = 24,
    int offset = 0,
  }) async {
    final page = await _apiClient.getPokemons(
      type: type,
      query: query,
      limit: limit,
      offset: offset,
    );

    for (final pokemon in page.items) {
      _cache[pokemon.id] = pokemon;
    }

    return page;
  }

  @override
  Future<Pokemon> fetchPokemonById(int id, {bool forceRefresh = false}) async {
    if (!forceRefresh) {
      final cached = _cache[id];
      if (cached != null) return cached;
    }

    final pokemon = await _apiClient.getPokemonById(id);
    _cache[id] = pokemon;
    return pokemon;
  }
}
