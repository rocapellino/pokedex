import 'package:flutter/material.dart';

import '../../../../../domain/models/pokemon.dart';
import '../../../../core/theme/pokedex_theme.dart';
import '../../../../core/theme/pokedex_tokens.g.dart';
import '../../../../core/widgets/pokemon_type_badge.dart';
import 'detail_stats_section.dart';

/// Tarjeta compacta de una megaevolución con sprite, tipos, habilidades y stats.
class DetailMegaEvolutionCard extends StatelessWidget {
  const DetailMegaEvolutionCard({super.key, required this.mega});

  final MegaEvolution mega;

  @override
  Widget build(BuildContext context) {
    final tokens = context.pokedexTokens;
    final theme = Theme.of(context);

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: tokens.surfaces.bgGlass,
        borderRadius: BorderRadius.circular(PokedexDesignTokensData.radiusMd),
        border: Border.all(color: tokens.surfaces.borderGlass),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 64,
                height: 64,
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(
                    PokedexDesignTokensData.radiusMd,
                  ),
                  gradient: RadialGradient(
                    colors: [
                      const Color(0xFF7C3AED).withValues(alpha: 0.25),
                      Colors.transparent,
                    ],
                  ),
                ),
                child: Image.network(
                  mega.imageUrl,
                  fit: BoxFit.contain,
                  errorBuilder: (_, _, _) => const Icon(
                    Icons.flash_on,
                    size: 32,
                    color: Color(0xFF8B5CF6),
                  ),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      mega.name,
                      style: theme.textTheme.titleMedium?.copyWith(
                        fontFamily: PokedexDesignTokensData.displayFontFamily,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Wrap(
                      spacing: 6,
                      runSpacing: 4,
                      children: [
                        for (final type in mega.types)
                          PokemonTypeBadge.official(type: type, compact: true),
                      ],
                    ),
                    const SizedBox(height: 6),
                    Text(
                      '${mega.weightKg} kg · ${mega.heightMeters} m'
                      '${mega.abilities.isNotEmpty ? ' · ${mega.abilities.join(', ')}' : ''}',
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: tokens.surfaces.textSecondary,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          DetailStatsSection(stats: mega.stats, compact: true),
        ],
      ),
    );
  }
}
