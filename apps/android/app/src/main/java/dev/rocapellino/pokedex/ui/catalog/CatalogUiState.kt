package dev.rocapellino.pokedex.ui.catalog

import dev.rocapellino.pokedex.domain.model.Pokemon

data class CatalogUiState(
    val items: List<Pokemon> = emptyList(),
    val total: Int = 0,
    val searchQuery: String = "",
    val selectedType: String? = null,
    val isLoading: Boolean = false,
    val isLoadingMore: Boolean = false,
    val errorMessage: String? = null,
    val canLoadMore: Boolean = false,
)
