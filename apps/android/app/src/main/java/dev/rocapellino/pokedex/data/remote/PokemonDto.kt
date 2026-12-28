package dev.rocapellino.pokedex.data.remote

import dev.rocapellino.pokedex.domain.model.MegaEvolution
import dev.rocapellino.pokedex.domain.model.Pokemon
import dev.rocapellino.pokedex.domain.model.PokemonCharacteristics
import dev.rocapellino.pokedex.domain.model.PokemonClassification
import dev.rocapellino.pokedex.domain.model.PokemonStats
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class PokemonStatsDto(
    val hp: Int = 0,
    val attack: Int = 0,
    val defense: Int = 0,
    @SerialName("sp_attack")
    val spAttack: Int = 0,
    @SerialName("sp_defense")
    val spDefense: Int = 0,
    val speed: Int = 0,
) {
    fun toDomain(): PokemonStats = PokemonStats(
        hp = hp,
        attack = attack,
        defense = defense,
        spAttack = spAttack,
        spDefense = spDefense,
        speed = speed,
    )
}

@Serializable
data class PokemonCharacteristicsDto(
    val peso: Double = 0.0,
    val altura: Double = 0.0,
    val fuerza: Double = 0.0,
    val edad: Int? = null,
    val categoria: String? = null,
    val descripcion: String? = null,
    val habitat: String? = null,
) {
    fun toDomain(fallbackHabitat: String?): PokemonCharacteristics = PokemonCharacteristics(
        weightKg = peso,
        heightMeters = altura,
        power = fuerza,
        age = edad,
        category = categoria,
        description = descripcion,
        habitat = habitat ?: fallbackHabitat,
    )
}

@Serializable
data class MegaEvolutionDto(
    val clave: String,
    val nombre: String,
    val imagen: String = "",
    val tipos: List<String> = emptyList(),
    val habilidades: List<String> = emptyList(),
    val stats: PokemonStatsDto = PokemonStatsDto(),
    val peso: Double = 0.0,
    val altura: Double = 0.0,
) {
    fun toDomain(): MegaEvolution = MegaEvolution(
        key = clave,
        name = nombre,
        imageUrl = imagen,
        types = tipos,
        abilities = habilidades,
        stats = stats.toDomain(),
        weightKg = peso,
        heightMeters = altura,
    )
}

@Serializable
data class PokemonDto(
    val id: Int,
    val nombre: String,
    val imagen: String = "",
    val tipo: String,
    val tipos: List<String> = emptyList(),
    val habitat: String? = null,
    val caracteristicas: PokemonCharacteristicsDto = PokemonCharacteristicsDto(),
    val habilidades: List<String> = emptyList(),
    val stats: PokemonStatsDto? = null,
    val megaevoluciones: List<MegaEvolutionDto> = emptyList(),
    val clasificacion: String? = null,
) {
    fun toDomain(): Pokemon = Pokemon(
        id = id,
        name = nombre,
        imageUrl = imagen,
        primaryType = tipo,
        types = tipos.ifEmpty { listOf(tipo) },
        habitat = habitat ?: caracteristicas.habitat,
        characteristics = caracteristicas.toDomain(fallbackHabitat = habitat),
        abilities = habilidades,
        stats = stats?.toDomain(),
        megaEvolutions = megaevoluciones.map { it.toDomain() },
        classification = PokemonClassification.fromApiValue(clasificacion),
    )
}
