import 'package:flutter/material.dart';

import '../../../../../domain/models/pokemon.dart';
import '../../../../core/theme/pokedex_theme.dart';
import '../../../../core/theme/pokedex_tokens.g.dart';

/// Sección de estadísticas base con barras cromáticas por tier y total (BST).
class DetailStatsSection extends StatelessWidget {
  const DetailStatsSection({
    super.key,
    required this.stats,
    this.compact = false,
  });

  final PokemonStats stats;
  final bool compact;

  @override
  Widget build(BuildContext context) {
    final tokens = context.pokedexTokens;
    final labels = PokedexDesignTokensData.statLabels;

    final rows = <(String, int)>[
      (labels['hp'] ?? 'PS', stats.hp),
      (labels['attack'] ?? 'Ataque', stats.attack),
      (labels['defense'] ?? 'Defensa', stats.defense),
      (labels['sp_attack'] ?? 'At. Esp.', stats.spAttack),
      (labels['sp_defense'] ?? 'Def. Esp.', stats.spDefense),
      (labels['speed'] ?? 'Velocidad', stats.speed),
    ];

    return Column(
      children: [
        for (final (label, value) in rows)
          Padding(
            padding: EdgeInsets.symmetric(vertical: compact ? 2 : 4),
            child: Row(
              children: [
                SizedBox(
                  width: compact ? 64 : 78,
                  child: Text(
                    label,
                    style: TextStyle(
                      fontSize: compact ? 11.5 : 13,
                      fontWeight: FontWeight.w600,
                      color: tokens.surfaces.textSecondary,
                    ),
                  ),
                ),
                SizedBox(
                  width: compact ? 32 : 38,
                  child: Text(
                    '$value',
                    textAlign: TextAlign.right,
                    style: TextStyle(
                      fontFamily: PokedexDesignTokensData.displayFontFamily,
                      fontSize: compact ? 11.5 : 13,
                      fontWeight: FontWeight.w700,
                      color: tokens.surfaces.textPrimary,
                      fontFeatures: const [FontFeature.tabularFigures()],
                    ),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: ClipRRect(
                    borderRadius: BorderRadius.circular(
                      PokedexDesignTokensData.radiusFull,
                    ),
                    child: LinearProgressIndicator(
                      value: (value / PokedexDesignTokensData.statScaleMax)
                          .clamp(0.0, 1.0),
                      minHeight: compact ? 6 : 8,
                      color: statTierColor(value),
                      backgroundColor: tokens.surfaces.bgGlassHover,
                    ),
                  ),
                ),
              ],
            ),
          ),
        Divider(height: compact ? 14 : 20, color: tokens.surfaces.borderGlass),
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text(
              'Total',
              style: TextStyle(
                fontWeight: FontWeight.w700,
                color: tokens.surfaces.textPrimary,
              ),
            ),
            Text(
              '${stats.total}',
              style: TextStyle(
                fontFamily: PokedexDesignTokensData.displayFontFamily,
                fontSize: compact ? 13 : 15,
                fontWeight: FontWeight.w700,
                color: tokens.surfaces.textPrimary,
                fontFeatures: const [FontFeature.tabularFigures()],
              ),
            ),
          ],
        ),
      ],
    );
  }
}
