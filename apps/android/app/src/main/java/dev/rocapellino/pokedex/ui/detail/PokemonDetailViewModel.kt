package dev.rocapellino.pokedex.ui.detail

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import dev.rocapellino.pokedex.domain.model.Pokemon
import dev.rocapellino.pokedex.domain.repository.PokemonRepository
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class PokemonDetailUiState(
    val pokemon: Pokemon? = null,
    val isLoading: Boolean = true,
    val errorMessage: String? = null,
)

class PokemonDetailViewModel(
    private val pokemonId: Int,
    private val repository: PokemonRepository,
    private val ioDispatcher: CoroutineDispatcher = Dispatchers.IO,
) : ViewModel() {

    private val _uiState = MutableStateFlow(PokemonDetailUiState())
    val uiState: StateFlow<PokemonDetailUiState> = _uiState.asStateFlow()

    init {
        load()
    }

    fun load() {
        _uiState.update { it.copy(isLoading = true, errorMessage = null) }
        viewModelScope.launch(ioDispatcher) {
            repository.getPokemonById(pokemonId)
                .onSuccess { pokemon ->
                    _uiState.update { it.copy(pokemon = pokemon, isLoading = false, errorMessage = null) }
                }
                .onFailure { error ->
                    _uiState.update {
                        it.copy(
                            isLoading = false,
                            errorMessage = error.message ?: "No se pudo cargar la ficha del Pokémon.",
                        )
                    }
                }
        }
    }

    companion object {
        fun factory(pokemonId: Int, repository: PokemonRepository): ViewModelProvider.Factory =
            object : ViewModelProvider.Factory {
                @Suppress("UNCHECKED_CAST")
                override fun <T : ViewModel> create(modelClass: Class<T>): T {
                    require(modelClass.isAssignableFrom(PokemonDetailViewModel::class.java)) {
                        "ViewModel desconocido: ${modelClass.name}"
                    }
                    return PokemonDetailViewModel(pokemonId, repository) as T
                }
            }
    }
}
