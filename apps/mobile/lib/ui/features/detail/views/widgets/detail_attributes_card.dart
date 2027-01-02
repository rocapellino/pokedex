import 'package:flutter/material.dart';

import '../../../../../domain/models/pokemon.dart';
import '../../../../core/theme/pokedex_theme.dart';
import '../../../../core/theme/pokedex_tokens.g.dart';

/// Tarjeta azul de atributos equivalente a `.pokedex-blue-card` de `10-modal-detail.css`.
class DetailAttributesBlueCard extends StatelessWidget {
  const DetailAttributesBlueCard({super.key, required this.pokemon});

  final Pokemon pokemon;

  @override
  Widget build(BuildContext context) {
    final isDark = context.pokedexTokens.isDark;
    final bgColor = isDark ? const Color(0xFF0C4A6E) : const Color(0xFF30A7D7);
    final labelColor = isDark
        ? const Color(0xFFBAE6FD)
        : const Color(0xFF0B2A38);
    final valueColor = isDark ? Colors.white : const Color(0xFF212121);

    final items = <(String, String)>[
      ('Peso', '${pokemon.characteristics.weightKg} kg'),
      ('Altura', '${pokemon.characteristics.heightMeters} m'),
      if (pokemon.characteristics.category != null)
        ('Categoría', pokemon.characteristics.category!),
      if (pokemon.habitat != null) ('Hábitat', pokemon.habitat!),
    ];

    return Container(
      key: const Key('pokedex_blue_card'),
      padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 16),
      decoration: BoxDecoration(
        color: bgColor,
        borderRadius: BorderRadius.circular(PokedexDesignTokensData.radiusMd),
        boxShadow: [
          BoxShadow(
            color: bgColor.withValues(alpha: isDark ? 0.45 : 0.3),
            blurRadius: 16,
            offset: const Offset(0, 6),
          ),
        ],
      ),
      child: LayoutBuilder(
        builder: (context, constraints) {
          final tileWidth = ((constraints.maxWidth - 16) / 2).clamp(
            0.0,
            double.infinity,
          );
          return Wrap(
            spacing: 16,
            runSpacing: 14,
            children: [
              for (final (label, value) in items)
                SizedBox(
                  width: tileWidth,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        label,
                        style: TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w500,
                          color: labelColor,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        value,
                        style: TextStyle(
                          fontFamily: PokedexDesignTokensData.displayFontFamily,
                          fontSize: 16,
                          fontWeight: FontWeight.w700,
                          color: valueColor,
                        ),
                      ),
                    ],
                  ),
                ),
            ],
          );
        },
      ),
    );
  }
}
