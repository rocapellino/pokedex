import 'package:flutter/material.dart';

import 'pokedex_tokens.g.dart';

/// Paleta de colores por tipo elemental sincronizada con `docs/design/tokens.json`.
final Map<String, Color> pokemonTypeColors = Map.unmodifiable({
  for (final entry in PokedexDesignTokensData.pokemonTypePalettes.entries)
    entry.key: entry.value.color,
});

final List<String> supportedPokemonTypes = pokemonTypeColors.keys.toList(
  growable: false,
);

/// Devuelve el color semántico asociado a un tipo elemental en español.
Color pokemonTypeColor(String type) =>
    pokemonTypeColors[type] ?? const Color(0xFF9CA3AF);

/// Devuelve la paleta completa (sólida, texto WCAG y oficial) para un tipo en español.
PokemonTypePalette pokemonTypePalette(String type) =>
    PokedexDesignTokensData.pokemonTypePalettes[type] ??
    PokedexDesignTokensData.pokemonTypePalettes['Normal']!;

/// Definición de temas Material 3 (claro y oscuro) de Pokédex Mobile.
final class PokedexTheme {
  const PokedexTheme._();

  static ThemeData light() {
    const scheme = ColorScheme.light(
      primary: Color(0xFFDC2626),
      onPrimary: Colors.white,
      secondary: Color(0xFF0284C7),
      onSecondary: Colors.white,
      surface: Colors.white,
      onSurface: Color(0xFF0F172A),
      surfaceContainerHighest: Color(0xFFE2E8F0),
    );
    return ThemeData(
      useMaterial3: true,
      colorScheme: scheme,
      scaffoldBackgroundColor: const Color(0xFFF8FAFC),
      appBarTheme: const AppBarTheme(
        backgroundColor: Color(0xFFF8FAFC),
        foregroundColor: Color(0xFF0F172A),
        centerTitle: false,
        elevation: 0,
      ),
      cardTheme: CardThemeData(
        color: Colors.white,
        elevation: 1,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: Colors.white,
        border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
      ),
    );
  }

  static ThemeData dark() {
    const scheme = ColorScheme.dark(
      primary: Color(0xFFEF4444),
      onPrimary: Colors.white,
      secondary: Color(0xFF38BDF8),
      onSecondary: Color(0xFF0F172A),
      surface: Color(0xFF1E293B),
      onSurface: Color(0xFFF8FAFC),
      surfaceContainerHighest: Color(0xFF334155),
    );
    return ThemeData(
      useMaterial3: true,
      colorScheme: scheme,
      scaffoldBackgroundColor: const Color(0xFF0F172A),
      appBarTheme: const AppBarTheme(
        backgroundColor: Color(0xFF0F172A),
        foregroundColor: Color(0xFFF8FAFC),
        centerTitle: false,
        elevation: 0,
      ),
      cardTheme: CardThemeData(
        color: const Color(0xFF1E293B),
        elevation: 1,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: const Color(0xFF1E293B),
        border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
      ),
    );
  }
}
