package dev.rocapellino.pokedex

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import dev.rocapellino.pokedex.data.remote.PokedexApiFactory
import dev.rocapellino.pokedex.data.repository.PokemonRepositoryImpl
import dev.rocapellino.pokedex.ui.theme.PokedexTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()

        val api = PokedexApiFactory.create(BuildConfig.API_BASE_URL)
        val repository = PokemonRepositoryImpl(api)

        setContent {
            PokedexTheme {
                PokedexApp(repository = repository)
            }
        }
    }
}
