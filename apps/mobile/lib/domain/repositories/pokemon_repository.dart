import '../models/pokemon.dart';

/// Contrato de acceso de solo lectura al catálogo público de Pokémon.
abstract interface class PokemonRepository {
  Future<PokemonPage> fetchPokemons({
    String? type,
    String? query,
    int limit = 24,
    int offset = 0,
  });

  Future<Pokemon> fetchPokemonById(int id, {bool forceRefresh = false});
}
