package dev.rocapellino.pokedex.data.remote

import dev.rocapellino.pokedex.domain.model.PokemonClassification
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class PokemonDtoMapperTest {

    @Test
    fun `deserializa pokemon estandar con stats y campos en espanol`() {
        val rawJson = """
            {
              "id": 25,
              "nombre": "Pikachu",
              "imagen": "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/25.png",
              "tipo": "Eléctrico",
              "tipos": ["Eléctrico"],
              "habitat": "Bosque",
              "caracteristicas": {
                "peso": 6.0,
                "altura": 0.4,
                "fuerza": 55,
                "descripcion": "Almacena electricidad en sus mejillas."
              },
              "habilidades": ["Electricidad Estática", "Pararrayos"],
              "stats": {
                "hp": 35,
                "attack": 55,
                "defense": 40,
                "sp_attack": 50,
                "sp_defense": 50,
                "speed": 90
              }
            }
        """.trimIndent()

        val dto = PokedexApiFactory.json.decodeFromString<PokemonDto>(rawJson)
        val domain = dto.toDomain()

        assertEquals(25, domain.id)
        assertEquals("#0025", domain.formattedId)
        assertEquals("Pikachu", domain.name)
        assertEquals(listOf("Eléctrico"), domain.allTypes)
        assertEquals("Bosque", domain.habitat)
        assertEquals(320, domain.stats?.total)
        assertNull(domain.classification)
    }

    @Test
    fun `deserializa pokemon legendario con megaevoluciones e ignora campos extra`() {
        val rawJson = """
            {
              "id": 150,
              "nombre": "Mewtwo",
              "imagen": "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/150.png",
              "tipo": "Psíquico",
              "clasificacion": "legendario",
              "campo_futuro": "ignorado",
              "caracteristicas": { "peso": 122.0, "altura": 2.0, "fuerza": 110 },
              "habilidades": ["Presión"],
              "megaevoluciones": [
                {
                  "clave": "mewtwo-mega-x",
                  "nombre": "Mega-Mewtwo X",
                  "imagen": "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/10043.png",
                  "tipos": ["Psíquico", "Lucha"],
                  "habilidades": ["Impasible"],
                  "stats": { "hp": 106, "attack": 190, "defense": 100, "sp_attack": 154, "sp_defense": 100, "speed": 130 },
                  "peso": 127.0,
                  "altura": 2.3
                }
              ]
            }
        """.trimIndent()

        val domain = PokedexApiFactory.json.decodeFromString<PokemonDto>(rawJson).toDomain()

        assertEquals(PokemonClassification.LEGENDARY, domain.classification)
        assertEquals(listOf("Psíquico"), domain.allTypes)
        assertEquals(1, domain.megaEvolutions.size)
        assertEquals("mewtwo-mega-x", domain.megaEvolutions.first().key)
        assertEquals(780, domain.megaEvolutions.first().stats.total)
    }
}
