package dev.rocapellino.pokedex.data.repository

import dev.rocapellino.pokedex.data.remote.PokedexApi
import dev.rocapellino.pokedex.domain.model.Pokemon
import dev.rocapellino.pokedex.domain.model.PokemonPage
import dev.rocapellino.pokedex.domain.repository.PokemonRepository
import java.util.concurrent.ConcurrentHashMap
import kotlinx.coroutines.CancellationException
import retrofit2.HttpException

class PokemonRepositoryImpl(
    private val api: PokedexApi,
) : PokemonRepository {
    private val memoryCache = ConcurrentHashMap<Int, Pokemon>()

    override suspend fun getPokemons(
        limit: Int,
        offset: Int,
        type: String?,
        search: String?,
    ): Result<PokemonPage> = runCatchingSuspend {
        val normalizedType = type?.trim()?.takeIf { it.isNotEmpty() && !it.equals("all", ignoreCase = true) }
        val normalizedSearch = search?.trim()?.takeIf { it.isNotEmpty() }

        val response = api.getPokemons(
            limit = limit.coerceIn(1, MAX_PAGE_SIZE),
            offset = offset.coerceAtLeast(0),
            tipo = normalizedType,
            nombre = normalizedSearch,
        )
        if (!response.isSuccessful) {
            throw HttpException(response)
        }

        val items = response.body().orEmpty().map { it.toDomain() }
        items.forEach { memoryCache[it.id] = it }

        val totalHeader = response.headers()["X-Total-Count"]?.toIntOrNull()
        PokemonPage(
            items = items,
            total = totalHeader ?: (offset + items.size),
            offset = offset,
            limit = limit,
        )
    }

    override suspend fun getPokemonById(id: Int): Result<Pokemon> = runCatchingSuspend {
        memoryCache[id] ?: api.getPokemonById(id).toDomain().also { memoryCache[it.id] = it }
    }

    private suspend fun <T> runCatchingSuspend(block: suspend () -> T): Result<T> = try {
        Result.success(block())
    } catch (e: CancellationException) {
        throw e
    } catch (e: Throwable) {
        Result.failure(e)
    }

    companion object {
        const val MAX_PAGE_SIZE = 100
    }
}
