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

String _normalizeTypeKey(String raw) {
  return raw
      .trim()
      .toLowerCase()
      .replaceAll('á', 'a')
      .replaceAll('é', 'e')
      .replaceAll('í', 'i')
      .replaceAll('ó', 'o')
      .replaceAll('ú', 'u')
      .replaceAll('ü', 'u')
      .replaceAll('ñ', 'n');
}

final Map<String, PokemonTypePalette> _normalizedTypePalettes =
    Map.unmodifiable({
      for (final entry in PokedexDesignTokensData.pokemonTypePalettes.entries)
        _normalizeTypeKey(entry.key): entry.value,
    });

/// Devuelve el color semántico asociado a un tipo elemental en español.
Color pokemonTypeColor(String type) =>
    _normalizedTypePalettes[_normalizeTypeKey(type)]?.color ??
    const Color(0xFF9CA3AF);

/// Devuelve la paleta completa (sólida, texto WCAG y oficial) para un tipo en español.
PokemonTypePalette pokemonTypePalette(String type) =>
    _normalizedTypePalettes[_normalizeTypeKey(type)] ??
    PokedexDesignTokensData.pokemonTypePalettes['Normal']!;

/// Devuelve el color de tier de una estadística base según los umbrales de la SSOT.
Color statTierColor(int value) {
  if (value < PokedexDesignTokensData.statTierLowMax) {
    return PokedexDesignTokensData.statTierLowColor;
  }
  if (value < PokedexDesignTokensData.statTierMidMax) {
    return PokedexDesignTokensData.statTierMidColor;
  }
  if (value < PokedexDesignTokensData.statTierHighMax) {
    return PokedexDesignTokensData.statTierHighColor;
  }
  return PokedexDesignTokensData.statTierTopColor;
}

/// Extensión de tema con las superficies glassmorphism y tokens propios de Pokédex.
@immutable
final class PokedexDesignTokens extends ThemeExtension<PokedexDesignTokens> {
  const PokedexDesignTokens({
    required this.surfaces,
    required this.isDark,
    required this.themeSwitchActiveBg,
    required this.themeSwitchActiveFg,
  });

  final PokedexSurfacePalette surfaces;
  final bool isDark;
  final Color themeSwitchActiveBg;
  final Color themeSwitchActiveFg;

  static const PokedexDesignTokens light = PokedexDesignTokens(
    surfaces: PokedexDesignTokensData.light,
    isDark: false,
    themeSwitchActiveBg: Color(0xFFFFFFFF),
    themeSwitchActiveFg: Color(0xFFB91C1C),
  );

  static const PokedexDesignTokens dark = PokedexDesignTokens(
    surfaces: PokedexDesignTokensData.dark,
    isDark: true,
    themeSwitchActiveBg: Color(0x1FFFFFFF),
    themeSwitchActiveFg: Color(0xFFFFFFFF),
  );

  @override
  PokedexDesignTokens copyWith({
    PokedexSurfacePalette? surfaces,
    bool? isDark,
    Color? themeSwitchActiveBg,
    Color? themeSwitchActiveFg,
  }) {
    return PokedexDesignTokens(
      surfaces: surfaces ?? this.surfaces,
      isDark: isDark ?? this.isDark,
      themeSwitchActiveBg: themeSwitchActiveBg ?? this.themeSwitchActiveBg,
      themeSwitchActiveFg: themeSwitchActiveFg ?? this.themeSwitchActiveFg,
    );
  }

  @override
  PokedexDesignTokens lerp(
    ThemeExtension<PokedexDesignTokens>? other,
    double t,
  ) {
    if (other is! PokedexDesignTokens) return this;
    return PokedexDesignTokens(
      surfaces: PokedexSurfacePalette(
        bgPrimary: Color.lerp(surfaces.bgPrimary, other.surfaces.bgPrimary, t)!,
        bgSecondary: Color.lerp(
          surfaces.bgSecondary,
          other.surfaces.bgSecondary,
          t,
        )!,
        bgCard: Color.lerp(surfaces.bgCard, other.surfaces.bgCard, t)!,
        bgGlass: Color.lerp(surfaces.bgGlass, other.surfaces.bgGlass, t)!,
        bgGlassHover: Color.lerp(
          surfaces.bgGlassHover,
          other.surfaces.bgGlassHover,
          t,
        )!,
        borderGlass: Color.lerp(
          surfaces.borderGlass,
          other.surfaces.borderGlass,
          t,
        )!,
        borderFocus: Color.lerp(
          surfaces.borderFocus,
          other.surfaces.borderFocus,
          t,
        )!,
        textPrimary: Color.lerp(
          surfaces.textPrimary,
          other.surfaces.textPrimary,
          t,
        )!,
        textSecondary: Color.lerp(
          surfaces.textSecondary,
          other.surfaces.textSecondary,
          t,
        )!,
        textMuted: Color.lerp(surfaces.textMuted, other.surfaces.textMuted, t)!,
        bgInput: Color.lerp(surfaces.bgInput, other.surfaces.bgInput, t)!,
        bgStatsMatrix: Color.lerp(
          surfaces.bgStatsMatrix,
          other.surfaces.bgStatsMatrix,
          t,
        )!,
        bgModalOverlay: Color.lerp(
          surfaces.bgModalOverlay,
          other.surfaces.bgModalOverlay,
          t,
        )!,
        scrollbarTrack: Color.lerp(
          surfaces.scrollbarTrack,
          other.surfaces.scrollbarTrack,
          t,
        )!,
        scrollbarThumb: Color.lerp(
          surfaces.scrollbarThumb,
          other.surfaces.scrollbarThumb,
          t,
        )!,
        scrollbarThumbHover: Color.lerp(
          surfaces.scrollbarThumbHover,
          other.surfaces.scrollbarThumbHover,
          t,
        )!,
      ),
      isDark: t < 0.5 ? isDark : other.isDark,
      themeSwitchActiveBg: Color.lerp(
        themeSwitchActiveBg,
        other.themeSwitchActiveBg,
        t,
      )!,
      themeSwitchActiveFg: Color.lerp(
        themeSwitchActiveFg,
        other.themeSwitchActiveFg,
        t,
      )!,
    );
  }
}

/// Acceso ergonómico a [PokedexDesignTokens] desde cualquier `BuildContext`.
extension PokedexThemeContext on BuildContext {
  PokedexDesignTokens get pokedexTokens {
    final theme = Theme.of(this);
    return theme.extension<PokedexDesignTokens>() ??
        (theme.brightness == Brightness.dark
            ? PokedexDesignTokens.dark
            : PokedexDesignTokens.light);
  }
}

/// Definición de temas Material 3 (claro y oscuro) de Pokédex Mobile.
final class PokedexTheme {
  const PokedexTheme._();

  static TextTheme _buildTextTheme(
    TextTheme base,
    PokedexSurfacePalette surfaces,
  ) {
    const displayFont = PokedexDesignTokensData.displayFontFamily;
    const bodyFont = PokedexDesignTokensData.bodyFontFamily;

    final colored = base.apply(
      fontFamily: bodyFont,
      bodyColor: surfaces.textPrimary,
      displayColor: surfaces.textPrimary,
    );

    return colored.copyWith(
      displayLarge: colored.displayLarge?.copyWith(fontFamily: displayFont),
      displayMedium: colored.displayMedium?.copyWith(fontFamily: displayFont),
      displaySmall: colored.displaySmall?.copyWith(fontFamily: displayFont),
      headlineLarge: colored.headlineLarge?.copyWith(fontFamily: displayFont),
      headlineMedium: colored.headlineMedium?.copyWith(fontFamily: displayFont),
      headlineSmall: colored.headlineSmall?.copyWith(fontFamily: displayFont),
      titleLarge: colored.titleLarge?.copyWith(fontFamily: displayFont),
      titleMedium: colored.titleMedium?.copyWith(fontFamily: displayFont),
      bodySmall: colored.bodySmall?.copyWith(color: surfaces.textSecondary),
      labelSmall: colored.labelSmall?.copyWith(color: surfaces.textSecondary),
    );
  }

  static ThemeData _build({
    required Brightness brightness,
    required PokedexDesignTokens tokens,
    required Color primary,
    required Color onSecondary,
  }) {
    final surfaces = tokens.surfaces;
    final scheme = ColorScheme(
      brightness: brightness,
      primary: primary,
      onPrimary: Colors.white,
      secondary: PokedexDesignTokensData.accentBlue,
      onSecondary: onSecondary,
      error: PokedexDesignTokensData.accentRed,
      onError: Colors.white,
      surface: surfaces.bgSecondary,
      onSurface: surfaces.textPrimary,
      surfaceContainerHighest: surfaces.bgGlassHover,
      outline: surfaces.borderGlass,
    );

    final base = ThemeData(
      useMaterial3: true,
      brightness: brightness,
      colorScheme: scheme,
      fontFamily: PokedexDesignTokensData.bodyFontFamily,
    );

    final borderRadiusMd = BorderRadius.circular(
      PokedexDesignTokensData.radiusMd,
    );

    return base.copyWith(
      scaffoldBackgroundColor: surfaces.bgPrimary,
      textTheme: _buildTextTheme(base.textTheme, surfaces),
      appBarTheme: AppBarTheme(
        backgroundColor: Colors.transparent,
        foregroundColor: surfaces.textPrimary,
        centerTitle: false,
        elevation: 0,
        scrolledUnderElevation: 0,
      ),
      cardTheme: CardThemeData(
        color: surfaces.bgCard,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(PokedexDesignTokensData.radiusLg),
          side: BorderSide(color: surfaces.borderGlass),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: surfaces.bgCard,
        hintStyle: TextStyle(color: surfaces.textMuted),
        prefixIconColor: surfaces.textMuted,
        suffixIconColor: surfaces.textSecondary,
        border: OutlineInputBorder(
          borderRadius: borderRadiusMd,
          borderSide: BorderSide(color: surfaces.borderGlass),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: borderRadiusMd,
          borderSide: BorderSide(color: surfaces.borderGlass),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: borderRadiusMd,
          borderSide: const BorderSide(
            color: PokedexDesignTokensData.accentBlue,
            width: 1.5,
          ),
        ),
      ),
      chipTheme: base.chipTheme.copyWith(
        backgroundColor: surfaces.bgGlass,
        side: BorderSide(color: surfaces.borderGlass),
        labelStyle: TextStyle(
          fontFamily: PokedexDesignTokensData.bodyFontFamily,
          color: surfaces.textPrimary,
          fontWeight: FontWeight.w500,
        ),
      ),
      extensions: [tokens],
    );
  }

  static ThemeData light() => _build(
    brightness: Brightness.light,
    tokens: PokedexDesignTokens.light,
    primary: const Color(0xFFDC2626),
    onSecondary: Colors.white,
  );

  static ThemeData dark() => _build(
    brightness: Brightness.dark,
    tokens: PokedexDesignTokens.dark,
    primary: PokedexDesignTokensData.accentRed,
    onSecondary: Colors.white,
  );
}
