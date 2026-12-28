package dev.rocapellino.pokedex.ui.catalog

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import dev.rocapellino.pokedex.domain.repository.PokemonRepository
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

class CatalogViewModel(
    private val repository: PokemonRepository,
    private val ioDispatcher: CoroutineDispatcher = Dispatchers.IO,
    private val pageSize: Int = PokemonRepository.DEFAULT_PAGE_SIZE,
) : ViewModel() {

    private val _uiState = MutableStateFlow(CatalogUiState(isLoading = true))
    val uiState: StateFlow<CatalogUiState> = _uiState.asStateFlow()

    private var activeLoadJob: Job? = null

    init {
        loadInitial()
    }

    fun loadInitial() {
        activeLoadJob?.cancel()
        val state = _uiState.value
        _uiState.update { it.copy(isLoading = true, isLoadingMore = false, errorMessage = null) }

        activeLoadJob = viewModelScope.launch(ioDispatcher) {
            repository.getPokemons(
                limit = pageSize,
                offset = 0,
                type = state.selectedType,
                search = state.searchQuery,
            ).onSuccess { page ->
                _uiState.update {
                    it.copy(
                        items = page.items,
                        total = page.total,
                        isLoading = false,
                        isLoadingMore = false,
                        errorMessage = null,
                        canLoadMore = page.hasMore,
                    )
                }
            }.onFailure { error ->
                _uiState.update {
                    it.copy(
                        isLoading = false,
                        isLoadingMore = false,
                        errorMessage = error.message ?: "No se pudo cargar el catálogo.",
                    )
                }
            }
        }
    }

    fun loadNextPage() {
        val current = _uiState.value
        if (current.isLoading || current.isLoadingMore || !current.canLoadMore) return

        _uiState.update { it.copy(isLoadingMore = true, errorMessage = null) }
        activeLoadJob = viewModelScope.launch(ioDispatcher) {
            repository.getPokemons(
                limit = pageSize,
                offset = current.items.size,
                type = current.selectedType,
                search = current.searchQuery,
            ).onSuccess { page ->
                _uiState.update { prev ->
                    val merged = (prev.items + page.items).distinctBy { it.id }
                    prev.copy(
                        items = merged,
                        total = page.total,
                        isLoadingMore = false,
                        canLoadMore = merged.size < page.total && page.items.isNotEmpty(),
                    )
                }
            }.onFailure { error ->
                _uiState.update {
                    it.copy(
                        isLoadingMore = false,
                        errorMessage = error.message ?: "No se pudo cargar la siguiente página.",
                    )
                }
            }
        }
    }

    fun onSearchQueryChanged(query: String) {
        if (_uiState.value.searchQuery == query) return
        _uiState.update { it.copy(searchQuery = query) }
        loadInitial()
    }

    fun onTypeSelected(type: String?) {
        val normalized = type?.takeIf { it.isNotBlank() && it != _uiState.value.selectedType }
        _uiState.update { it.copy(selectedType = normalized) }
        loadInitial()
    }

    fun retry() = loadInitial()

    companion object {
        fun factory(repository: PokemonRepository): ViewModelProvider.Factory =
            object : ViewModelProvider.Factory {
                @Suppress("UNCHECKED_CAST")
                override fun <T : ViewModel> create(modelClass: Class<T>): T {
                    require(modelClass.isAssignableFrom(CatalogViewModel::class.java)) {
                        "ViewModel desconocido: ${modelClass.name}"
                    }
                    return CatalogViewModel(repository) as T
                }
            }
    }
}
