import 'package:flutter/material.dart';

/// Paleta de colores por tipo elemental sincronizada con el diseño de la web.
const Map<String, Color> pokemonTypeColors = {
  'Eléctrico': Color(0xFFF59E0B),
  'Fuego': Color(0xFFEF4444),
  'Agua': Color(0xFF3B82F6),
  'Planta': Color(0xFF10B981),
  'Psíquico': Color(0xFFEC4899),
  'Roca': Color(0xFFB45309),
  'Tierra': Color(0xFFD97706),
  'Hielo': Color(0xFF06B6D4),
  'Fantasma': Color(0xFF8B5CF6),
  'Dragón': Color(0xFF6366F1),
  'Normal': Color(0xFF6B7280),
  'Lucha': Color(0xFFDC2626),
  'Veneno': Color(0xFFA855F7),
  'Bicho': Color(0xFF84CC16),
  'Volador': Color(0xFF38BDF8),
  'Acero': Color(0xFF94A3B8),
  'Siniestro': Color(0xFF334155),
  'Hada': Color(0xFFF472B6),
};

final List<String> supportedPokemonTypes = pokemonTypeColors.keys.toList(
  growable: false,
);

/// Devuelve el color semántico asociado a un tipo elemental en español.
Color pokemonTypeColor(String type) =>
    pokemonTypeColors[type] ?? const Color(0xFF6B7280);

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
