package dev.rocapellino.pokedex.ui.catalog

import dev.rocapellino.pokedex.domain.model.Pokemon
import dev.rocapellino.pokedex.domain.model.PokemonCharacteristics
import dev.rocapellino.pokedex.domain.model.PokemonPage
import dev.rocapellino.pokedex.domain.repository.PokemonRepository
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class CatalogViewModelTest {

    private val testDispatcher = StandardTestDispatcher()

    @Before
    fun setUp() {
        Dispatchers.setMain(testDispatcher)
    }

    @After
    fun tearDown() {
        Dispatchers.resetMain()
    }

    @Test
    fun `carga inicial puebla catalogo y habilita paginacion`() = runTest(testDispatcher) {
        val fakeRepo = FakePokemonRepository(
            items = listOf(samplePokemon(1, "Bulbasaur", "Planta"), samplePokemon(4, "Charmander", "Fuego")),
            total = 4,
        )
        val vm = CatalogViewModel(repository = fakeRepo, ioDispatcher = testDispatcher, pageSize = 2)
        advanceUntilIdle()

        val state = vm.uiState.value
        assertFalse(state.isLoading)
        assertNull(state.errorMessage)
        assertEquals(2, state.items.size)
        assertEquals(4, state.total)
        assertTrue(state.canLoadMore)
    }

    @Test
    fun `loadNextPage concatena resultados sin duplicar`() = runTest(testDispatcher) {
        val all = listOf(
            samplePokemon(1, "Bulbasaur", "Planta"),
            samplePokemon(4, "Charmander", "Fuego"),
            samplePokemon(7, "Squirtle", "Agua"),
        )
        val fakeRepo = FakePokemonRepository(items = all, total = 3)
        val vm = CatalogViewModel(repository = fakeRepo, ioDispatcher = testDispatcher, pageSize = 2)
        advanceUntilIdle()

        vm.loadNextPage()
        advanceUntilIdle()

        val state = vm.uiState.value
        assertEquals(listOf(1, 4, 7), state.items.map { it.id })
        assertFalse(state.canLoadMore)
    }

    @Test
    fun `filtros por tipo y busqueda se envian al repositorio`() = runTest(testDispatcher) {
        val fakeRepo = FakePokemonRepository(
            items = listOf(
                samplePokemon(4, "Charmander", "Fuego"),
                samplePokemon(7, "Squirtle", "Agua"),
            ),
            total = 2,
        )
        val vm = CatalogViewModel(repository = fakeRepo, ioDispatcher = testDispatcher, pageSize = 10)
        advanceUntilIdle()

        vm.onTypeSelected("Fuego")
        advanceUntilIdle()
        assertEquals(listOf("Charmander"), vm.uiState.value.items.map { it.name })

        vm.onSearchQueryChanged("char")
        advanceUntilIdle()
        assertEquals("Fuego", fakeRepo.lastType)
        assertEquals("char", fakeRepo.lastSearch)
    }

    @Test
    fun `error de red se refleja en uiState y retry recupera datos`() = runTest(testDispatcher) {
        val fakeRepo = FakePokemonRepository(
            items = listOf(samplePokemon(25, "Pikachu", "Eléctrico")),
            total = 1,
            shouldFail = true,
        )
        val vm = CatalogViewModel(repository = fakeRepo, ioDispatcher = testDispatcher, pageSize = 10)
        advanceUntilIdle()

        assertNotNull(vm.uiState.value.errorMessage)
        assertTrue(vm.uiState.value.items.isEmpty())

        fakeRepo.shouldFail = false
        vm.retry()
        advanceUntilIdle()

        assertNull(vm.uiState.value.errorMessage)
        assertEquals(listOf("Pikachu"), vm.uiState.value.items.map { it.name })
    }

    private fun samplePokemon(id: Int, name: String, type: String) = Pokemon(
        id = id,
        name = name,
        imageUrl = "https://example.com/$id.png",
        primaryType = type,
        types = listOf(type),
        characteristics = PokemonCharacteristics(weightKg = 6.0, heightMeters = 0.4, power = 55.0),
        abilities = listOf("Habilidad"),
    )

    private class FakePokemonRepository(
        private val items: List<Pokemon>,
        private val total: Int,
        var shouldFail: Boolean = false,
    ) : PokemonRepository {
        var lastType: String? = null
        var lastSearch: String? = null

        override suspend fun getPokemons(
            limit: Int,
            offset: Int,
            type: String?,
            search: String?,
        ): Result<PokemonPage> {
            lastType = type
            lastSearch = search
            if (shouldFail) return Result.failure(IllegalStateException("Error simulado"))

            val filtered = items.filter { pokemon ->
                val matchesType = type == null || pokemon.allTypes.any { it.equals(type, ignoreCase = true) }
                val matchesSearch = search.isNullOrBlank() || pokemon.name.contains(search, ignoreCase = true)
                matchesType && matchesSearch
            }
            val slice = filtered.drop(offset).take(limit)
            val effectiveTotal = if (type == null && search.isNullOrBlank()) total else filtered.size
            return Result.success(PokemonPage(items = slice, total = effectiveTotal, offset = offset, limit = limit))
        }

        override suspend fun getPokemonById(id: Int): Result<Pokemon> =
            items.firstOrNull { it.id == id }
                ?.let { Result.success(it) }
                ?: Result.failure(NoSuchElementException("No encontrado"))
    }
}
