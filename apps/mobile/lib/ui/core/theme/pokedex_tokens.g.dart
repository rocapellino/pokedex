// GENERATED CODE - DO NOT MODIFY BY HAND
// Origen canónico: docs/design/tokens.json
// Regenerar con: npm run design:tokens:generate

import 'package:flutter/material.dart';

/// Paleta cromática de un tipo elemental sincronizada con la web.
final class PokemonTypePalette {
  const PokemonTypePalette({
    required this.label,
    required this.color,
    required this.fg,
    required this.official,
    required this.officialFg,
  });

  final String label;
  final Color color;
  final Color fg;
  final Color official;
  final Color officialFg;
}

/// Superficies, bordes y textos de un tema (claro u oscuro).
final class PokedexSurfacePalette {
  const PokedexSurfacePalette({
    required this.bgPrimary,
    required this.bgSecondary,
    required this.bgCard,
    required this.bgGlass,
    required this.bgGlassHover,
    required this.borderGlass,
    required this.borderFocus,
    required this.textPrimary,
    required this.textSecondary,
    required this.textMuted,
    required this.bgInput,
    required this.bgStatsMatrix,
    required this.bgModalOverlay,
    required this.scrollbarTrack,
    required this.scrollbarThumb,
    required this.scrollbarThumbHover,
  });

  final Color bgPrimary;
  final Color bgSecondary;
  final Color bgCard;
  final Color bgGlass;
  final Color bgGlassHover;
  final Color borderGlass;
  final Color borderFocus;
  final Color textPrimary;
  final Color textSecondary;
  final Color textMuted;
  final Color bgInput;
  final Color bgStatsMatrix;
  final Color bgModalOverlay;
  final Color scrollbarTrack;
  final Color scrollbarThumb;
  final Color scrollbarThumbHover;
}

/// Tokens canónicos generados desde `docs/design/tokens.json`.
final class PokedexDesignTokensData {
  const PokedexDesignTokensData._();

  static const String version = '1.0.0';
  static const String bodyFontFamily = 'Outfit';
  static const String displayFontFamily = 'Space Grotesk';

  static const double radiusSm = 8.0;
  static const double radiusMd = 14.0;
  static const double radiusLg = 20.0;
  static const double radiusFull = 9999.0;

  static const Color accentRed = Color(0xFFEF4444);
  static const Color accentYellow = Color(0xFFF59E0B);
  static const Color accentBlue = Color(0xFF3B82F6);
  static const Color accentGreen = Color(0xFF10B981);
  static const Color accentPurple = Color(0xFF8B5CF6);

  static const int statScaleMax = 255;
  static const int statTierLowMax = 50;
  static const int statTierMidMax = 80;
  static const int statTierHighMax = 110;
  static const Color statTierLowColor = Color(0xFFEF4444);
  static const Color statTierMidColor = Color(0xFFF59E0B);
  static const Color statTierHighColor = Color(0xFF10B981);
  static const Color statTierTopColor = Color(0xFF3B82F6);

  static const Map<String, String> statLabels = {
    'hp': 'PS',
    'attack': 'Ataque',
    'defense': 'Defensa',
    'sp_attack': 'At. Esp.',
    'sp_defense': 'Def. Esp.',
    'speed': 'Velocidad',
  };

  static const PokedexSurfacePalette dark = PokedexSurfacePalette(
    bgPrimary: Color(0xFF0B0F19),
    bgSecondary: Color(0xFF111827),
    bgCard: Color(0xB3111827),
    bgGlass: Color(0x0AFFFFFF),
    bgGlassHover: Color(0x14FFFFFF),
    borderGlass: Color(0x1AFFFFFF),
    borderFocus: Color(0x80EF4444),
    textPrimary: Color(0xFFF9FAFB),
    textSecondary: Color(0xFF9CA3AF),
    textMuted: Color(0xFF6B7280),
    bgInput: Color(0x4D000000),
    bgStatsMatrix: Color(0x33000000),
    bgModalOverlay: Color(0xD105080F),
    scrollbarTrack: Color(0xFF0B0F19),
    scrollbarThumb: Color(0xFF64748B),
    scrollbarThumbHover: Color(0xFF94A3B8),
  );

  static const PokedexSurfacePalette light = PokedexSurfacePalette(
    bgPrimary: Color(0xFFF3F4F8),
    bgSecondary: Color(0xFFFFFFFF),
    bgCard: Color(0xE0FFFFFF),
    bgGlass: Color(0x09000000),
    bgGlassHover: Color(0x12000000),
    borderGlass: Color(0x14000000),
    borderFocus: Color(0x99EF4444),
    textPrimary: Color(0xFF0F172A),
    textSecondary: Color(0xFF475569),
    textMuted: Color(0xFF64748B),
    bgInput: Color(0xF2F8FAFC),
    bgStatsMatrix: Color(0xD9F1F5F9),
    bgModalOverlay: Color(0x8C0F172A),
    scrollbarTrack: Color(0xFFE2E8F0),
    scrollbarThumb: Color(0xFF475569),
    scrollbarThumbHover: Color(0xFF334155),
  );

  static const Map<String, PokemonTypePalette> pokemonTypePalettes = {
    'Normal': PokemonTypePalette(
      label: 'Normal',
      color: Color(0xFF9CA3AF),
      fg: Color(0xFF111827),
      official: Color(0xFFA8A878),
      officialFg: Color(0xFF111827),
    ),
    'Fuego': PokemonTypePalette(
      label: 'Fuego',
      color: Color(0xFFEF4444),
      fg: Color(0xFF111827),
      official: Color(0xFFF08030),
      officialFg: Color(0xFF111827),
    ),
    'Agua': PokemonTypePalette(
      label: 'Agua',
      color: Color(0xFF3B82F6),
      fg: Color(0xFF111827),
      official: Color(0xFF6890F0),
      officialFg: Color(0xFF111827),
    ),
    'Planta': PokemonTypePalette(
      label: 'Planta',
      color: Color(0xFF22C55E),
      fg: Color(0xFF111827),
      official: Color(0xFF78C850),
      officialFg: Color(0xFF111827),
    ),
    'Eléctrico': PokemonTypePalette(
      label: 'Eléctrico',
      color: Color(0xFFEAB308),
      fg: Color(0xFF111827),
      official: Color(0xFFF8D030),
      officialFg: Color(0xFF111827),
    ),
    'Hielo': PokemonTypePalette(
      label: 'Hielo',
      color: Color(0xFF06B6D4),
      fg: Color(0xFF111827),
      official: Color(0xFF98D8D8),
      officialFg: Color(0xFF111827),
    ),
    'Lucha': PokemonTypePalette(
      label: 'Lucha',
      color: Color(0xFFDC2626),
      fg: Color(0xFFFFFFFF),
      official: Color(0xFFC03028),
      officialFg: Color(0xFFFFFFFF),
    ),
    'Veneno': PokemonTypePalette(
      label: 'Veneno',
      color: Color(0xFF9840EE),
      fg: Color(0xFFFFFFFF),
      official: Color(0xFFA040A0),
      officialFg: Color(0xFFFFFFFF),
    ),
    'Tierra': PokemonTypePalette(
      label: 'Tierra',
      color: Color(0xFFD97706),
      fg: Color(0xFF111827),
      official: Color(0xFFE0C068),
      officialFg: Color(0xFF111827),
    ),
    'Volador': PokemonTypePalette(
      label: 'Volador',
      color: Color(0xFF0EA5E9),
      fg: Color(0xFF111827),
      official: Color(0xFFA890F0),
      officialFg: Color(0xFF111827),
    ),
    'Psíquico': PokemonTypePalette(
      label: 'Psíquico',
      color: Color(0xFFF43F5E),
      fg: Color(0xFF111827),
      official: Color(0xFFF85888),
      officialFg: Color(0xFF111827),
    ),
    'Bicho': PokemonTypePalette(
      label: 'Bicho',
      color: Color(0xFF84CC16),
      fg: Color(0xFF111827),
      official: Color(0xFFA8B820),
      officialFg: Color(0xFF111827),
    ),
    'Roca': PokemonTypePalette(
      label: 'Roca',
      color: Color(0xFF78716C),
      fg: Color(0xFFFFFFFF),
      official: Color(0xFFB8A038),
      officialFg: Color(0xFF111827),
    ),
    'Fantasma': PokemonTypePalette(
      label: 'Fantasma',
      color: Color(0xFF7A54EC),
      fg: Color(0xFFFFFFFF),
      official: Color(0xFF705898),
      officialFg: Color(0xFFFFFFFF),
    ),
    'Dragón': PokemonTypePalette(
      label: 'Dragón',
      color: Color(0xFF4F46E5),
      fg: Color(0xFFFFFFFF),
      official: Color(0xFF7038F8),
      officialFg: Color(0xFFFFFFFF),
    ),
    'Acero': PokemonTypePalette(
      label: 'Acero',
      color: Color(0xFF64748B),
      fg: Color(0xFFFFFFFF),
      official: Color(0xFFB8B8D0),
      officialFg: Color(0xFF111827),
    ),
    'Siniestro': PokemonTypePalette(
      label: 'Siniestro',
      color: Color(0xFF1E293B),
      fg: Color(0xFFFFFFFF),
      official: Color(0xFF705848),
      officialFg: Color(0xFFFFFFFF),
    ),
    'Hada': PokemonTypePalette(
      label: 'Hada',
      color: Color(0xFFEC4899),
      fg: Color(0xFF111827),
      official: Color(0xFFEE99AC),
      officialFg: Color(0xFF111827),
    ),
  };
}
