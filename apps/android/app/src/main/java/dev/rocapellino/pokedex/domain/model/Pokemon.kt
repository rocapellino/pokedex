package dev.rocapellino.pokedex.domain.model

enum class PokemonClassification(val apiValue: String, val label: String) {
    LEGENDARY("legendario", "Legendario"),
    MYTHICAL("mitico", "Mítico");

    companion object {
        fun fromApiValue(value: String?): PokemonClassification? =
            entries.firstOrNull { it.apiValue.equals(value, ignoreCase = true) }
    }
}

data class PokemonStats(
    val hp: Int,
    val attack: Int,
    val defense: Int,
    val spAttack: Int,
    val spDefense: Int,
    val speed: Int,
) {
    val total: Int
        get() = hp + attack + defense + spAttack + spDefense + speed
}

data class PokemonCharacteristics(
    val weightKg: Double,
    val heightMeters: Double,
    val power: Double,
    val age: Int? = null,
    val category: String? = null,
    val description: String? = null,
    val habitat: String? = null,
)

data class EvolutionNode(
    val id: Int,
    val name: String,
    val stage: String? = null,
    val method: String? = null,
    val imageUrl: String? = null,
    val evolvesTo: List<EvolutionNode> = emptyList(),
)

data class MegaEvolution(
    val key: String,
    val name: String,
    val imageUrl: String,
    val types: List<String>,
    val abilities: List<String>,
    val stats: PokemonStats,
    val weightKg: Double,
    val heightMeters: Double,
)

data class Pokemon(
    val id: Int,
    val name: String,
    val imageUrl: String,
    val primaryType: String,
    val types: List<String>,
    val habitat: String? = null,
    val characteristics: PokemonCharacteristics,
    val abilities: List<String>,
    val stats: PokemonStats? = null,
    val megaEvolutions: List<MegaEvolution> = emptyList(),
    val classification: PokemonClassification? = null,
) {
    val allTypes: List<String>
        get() = types.ifEmpty { listOf(primaryType) }.distinct()

    val formattedId: String
        get() = "#${id.toString().padStart(4, '0')}"
}

data class PokemonPage(
    val items: List<Pokemon>,
    val total: Int,
    val offset: Int,
    val limit: Int,
) {
    val hasMore: Boolean
        get() = offset + items.size < total
}
