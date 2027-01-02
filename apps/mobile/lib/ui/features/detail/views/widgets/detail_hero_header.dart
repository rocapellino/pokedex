import 'package:flutter/material.dart';

import '../../../../../domain/models/pokemon.dart';
import '../../../../core/theme/pokedex_theme.dart';
import '../../../../core/theme/pokedex_tokens.g.dart';
import '../../../../core/widgets/pokemon_type_badge.dart';

/// Cabecera principal de la ficha de detalle con arte, tipos y píldoras de metadatos.
class DetailHeroHeader extends StatelessWidget {
  const DetailHeroHeader({
    super.key,
    required this.pokemon,
    required this.accent,
    this.enableHero = true,
  });

  final Pokemon pokemon;
  final Color accent;
  final bool enableHero;

  @override
  Widget build(BuildContext context) {
    final tokens = context.pokedexTokens;
    final theme = Theme.of(context);
    final borderRadius = BorderRadius.circular(
      PokedexDesignTokensData.radiusLg,
    );

    final artwork = Image.network(
      pokemon.imageUrl,
      fit: BoxFit.contain,
      errorBuilder: (context, error, stackTrace) => Icon(
        Icons.catching_pokemon,
        size: 96,
        color: accent.withValues(alpha: 0.7),
      ),
    );

    return ClipRRect(
      borderRadius: borderRadius,
      child: Container(
        decoration: BoxDecoration(
          color: tokens.surfaces.bgCard,
          borderRadius: borderRadius,
          border: Border.all(color: tokens.surfaces.borderGlass),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Container(
              height: 4,
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  colors: [accent.withValues(alpha: 0.9), Colors.transparent],
                ),
              ),
            ),
            Padding(
              padding: const EdgeInsets.all(20),
              child: Column(
                children: [
                  DecoratedBox(
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(
                        PokedexDesignTokensData.radiusLg,
                      ),
                      gradient: RadialGradient(
                        colors: [
                          accent.withValues(alpha: tokens.isDark ? 0.28 : 0.2),
                          Colors.transparent,
                        ],
                        radius: 0.72,
                      ),
                    ),
                    child: SizedBox(
                      height: 180,
                      width: double.infinity,
                      child: enableHero
                          ? Hero(
                              tag: 'pokemon-artwork-${pokemon.id}',
                              child: artwork,
                            )
                          : artwork,
                    ),
                  ),
                  const SizedBox(height: 12),
                  Text(
                    '${pokemon.formattedId} · ${pokemon.name}',
                    style: theme.textTheme.headlineSmall?.copyWith(
                      fontFamily: PokedexDesignTokensData.displayFontFamily,
                      fontWeight: FontWeight.w700,
                      fontFeatures: const [FontFeature.tabularFigures()],
                    ),
                    textAlign: TextAlign.center,
                  ),
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 8,
                    runSpacing: 6,
                    alignment: WrapAlignment.center,
                    children: [
                      for (final type in pokemon.allTypes)
                        PokemonTypeBadge.official(type: type),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    alignment: WrapAlignment.center,
                    children: [
                      DetailMetaPill(label: 'Gen ${pokemon.generation}'),
                      if (pokemon.hasMegaEvolution)
                        const DetailMetaPill(
                          label: 'Mega',
                          gradient: LinearGradient(
                            colors: [Color(0xFF7C3AED), Color(0xFFDB2777)],
                          ),
                          textColor: Colors.white,
                        ),
                      if (pokemon.classification != null)
                        DetailMetaPill(
                          label: pokemon.classification!.label,
                          icon: Icons.auto_awesome,
                          backgroundColor: const Color(0xFFF59E0B)
                              .withValues(alpha: 0.2),
                          textColor: tokens.isDark
                              ? const Color(0xFFFCD34D)
                              : const Color(0xFF92400E),
                        ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Píldora compacta de metadatos (generación, clasificación o indicador Mega).
class DetailMetaPill extends StatelessWidget {
  const DetailMetaPill({
    super.key,
    required this.label,
    this.icon,
    this.backgroundColor,
    this.textColor,
    this.gradient,
  });

  final String label;
  final IconData? icon;
  final Color? backgroundColor;
  final Color? textColor;
  final Gradient? gradient;

  @override
  Widget build(BuildContext context) {
    final tokens = context.pokedexTokens;
    final fg = textColor ?? tokens.surfaces.textSecondary;

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: gradient == null
            ? (backgroundColor ?? tokens.surfaces.bgGlass)
            : null,
        gradient: gradient,
        borderRadius: BorderRadius.circular(PokedexDesignTokensData.radiusFull),
        border: gradient == null
            ? Border.all(color: tokens.surfaces.borderGlass)
            : null,
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (icon != null) ...[
            Icon(icon, size: 14, color: fg),
            const SizedBox(width: 4),
          ],
          Text(
            label,
            style: TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w700,
              color: fg,
            ),
          ),
        ],
      ),
    );
  }
}
