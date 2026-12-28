package dev.rocapellino.pokedex

import androidx.compose.runtime.Composable
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import dev.rocapellino.pokedex.domain.repository.PokemonRepository
import dev.rocapellino.pokedex.ui.catalog.CatalogScreen
import dev.rocapellino.pokedex.ui.catalog.CatalogViewModel
import dev.rocapellino.pokedex.ui.detail.PokemonDetailScreen
import dev.rocapellino.pokedex.ui.detail.PokemonDetailViewModel

@Composable
fun PokedexApp(repository: PokemonRepository) {
    val navController = rememberNavController()

    NavHost(navController = navController, startDestination = "catalog") {
        composable("catalog") {
            val viewModel: CatalogViewModel = viewModel(factory = CatalogViewModel.factory(repository))
            CatalogScreen(
                viewModel = viewModel,
                onPokemonClick = { pokemonId -> navController.navigate("detail/$pokemonId") },
            )
        }
        composable(
            route = "detail/{pokemonId}",
            arguments = listOf(navArgument("pokemonId") { type = NavType.IntType }),
        ) { backStackEntry ->
            val pokemonId = backStackEntry.arguments?.getInt("pokemonId") ?: return@composable
            val viewModel: PokemonDetailViewModel = viewModel(
                factory = PokemonDetailViewModel.factory(pokemonId, repository),
            )
            PokemonDetailScreen(
                viewModel = viewModel,
                onBack = { navController.popBackStack() },
            )
        }
    }
}
