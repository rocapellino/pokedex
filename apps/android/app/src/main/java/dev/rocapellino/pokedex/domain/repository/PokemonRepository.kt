package dev.rocapellino.pokedex.domain.repository

import dev.rocapellino.pokedex.domain.model.Pokemon
import dev.rocapellino.pokedex.domain.model.PokemonPage

interface PokemonRepository {
    suspend fun getPokemons(
        limit: Int = DEFAULT_PAGE_SIZE,
        offset: Int = 0,
        type: String? = null,
        search: String? = null,
    ): Result<PokemonPage>

    suspend fun getPokemonById(id: Int): Result<Pokemon>

    companion object {
        const val DEFAULT_PAGE_SIZE = 48
    }
}
