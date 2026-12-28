package dev.rocapellino.pokedex.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val DarkColorScheme = darkColorScheme(
    primary = Color(0xFFEF4444),
    onPrimary = Color.White,
    secondary = Color(0xFF38BDF8),
    background = Color(0xFF0F172A),
    surface = Color(0xFF1E293B),
    onBackground = Color(0xFFF8FAFC),
    onSurface = Color(0xFFF8FAFC),
)

private val LightColorScheme = lightColorScheme(
    primary = Color(0xFFDC2626),
    onPrimary = Color.White,
    secondary = Color(0xFF0284C7),
    background = Color(0xFFF8FAFC),
    surface = Color.White,
    onBackground = Color(0xFF0F172A),
    onSurface = Color(0xFF0F172A),
)

/**
 * Paleta de tipos sincronizada con apps/frontend/src/shared/constants.ts (TYPE_COLORS).
 */
val POKEMON_TYPE_COLORS: Map<String, Color> = mapOf(
    "Eléctrico" to Color(0xFFF59E0B),
    "Fuego" to Color(0xFFEF4444),
    "Agua" to Color(0xFF3B82F6),
    "Planta" to Color(0xFF10B981),
    "Psíquico" to Color(0xFFEC4899),
    "Roca" to Color(0xFFB45309),
    "Tierra" to Color(0xFFD97706),
    "Hielo" to Color(0xFF06B6D4),
    "Fantasma" to Color(0xFF8B5CF6),
    "Dragón" to Color(0xFF6366F1),
    "Normal" to Color(0xFF6B7280),
    "Lucha" to Color(0xFFDC2626),
    "Veneno" to Color(0xFFA855F7),
    "Bicho" to Color(0xFF84CC16),
    "Volador" to Color(0xFF38BDF8),
    "Acero" to Color(0xFF94A3B8),
    "Siniestro" to Color(0xFF334155),
    "Hada" to Color(0xFFF472B6),
)

val SUPPORTED_TYPES: List<String> = POKEMON_TYPE_COLORS.keys.toList()

fun pokemonTypeColor(type: String): Color = POKEMON_TYPE_COLORS[type] ?: Color(0xFF6B7280)

@Composable
fun PokedexTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit,
) {
    MaterialTheme(
        colorScheme = if (darkTheme) DarkColorScheme else LightColorScheme,
        content = content,
    )
}
