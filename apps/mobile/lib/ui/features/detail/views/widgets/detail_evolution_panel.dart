import 'package:flutter/material.dart';

import '../../../../../domain/models/pokemon.dart';
import '../../../../core/theme/pokedex_theme.dart';
import '../../../../core/theme/pokedex_tokens.g.dart';

/// Panel de evoluciones inspirado en `.pokedex-evolutions-official-panel`.
class DetailEvolutionPanel extends StatelessWidget {
  const DetailEvolutionPanel({
    super.key,
    required this.nodes,
    required this.currentPokemonId,
    required this.onSelect,
  });

  final List<EvolutionNode> nodes;
  final int currentPokemonId;
  final ValueChanged<EvolutionNode> onSelect;

  @override
  Widget build(BuildContext context) {
    final isDark = context.pokedexTokens.isDark;
    final panelBg = isDark ? const Color(0xFF2B303A) : const Color(0xFFE3EBF2);
    final panelText = isDark ? Colors.white : const Color(0xFF0F172A);
    final panelMuted = isDark
        ? const Color(0xFFA4ACAF)
        : const Color(0xFF475569);
    final panelBorder = isDark
        ? Colors.white.withValues(alpha: 0.1)
        : const Color(0xFF0F172A).withValues(alpha: 0.12);

    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: panelBg,
        borderRadius: BorderRadius.circular(PokedexDesignTokensData.radiusLg),
        border: Border.all(color: panelBorder),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Cadena Evolutiva',
            style: Theme.of(context).textTheme.titleMedium?.copyWith(
              fontFamily: PokedexDesignTokensData.displayFontFamily,
              fontWeight: FontWeight.w700,
              color: panelText,
            ),
          ),
          const SizedBox(height: 12),
          Wrap(
            spacing: 10,
            runSpacing: 10,
            children: [
              for (final node in nodes)
                _EvolutionNodeTile(
                  node: node,
                  isCurrent: node.id == currentPokemonId,
                  isDark: isDark,
                  textColor: panelText,
                  mutedColor: panelMuted,
                  onTap: node.id == currentPokemonId
                      ? null
                      : () => onSelect(node),
                ),
            ],
          ),
        ],
      ),
    );
  }
}

class _EvolutionNodeTile extends StatelessWidget {
  const _EvolutionNodeTile({
    required this.node,
    required this.isCurrent,
    required this.isDark,
    required this.textColor,
    required this.mutedColor,
    required this.onTap,
  });

  final EvolutionNode node;
  final bool isCurrent;
  final bool isDark;
  final Color textColor;
  final Color mutedColor;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final borderColor = isCurrent
        ? const Color(0xFF30A7D7)
        : (isDark
              ? Colors.white.withValues(alpha: 0.25)
              : const Color(0xFF0F172A).withValues(alpha: 0.2));
    final tileBg = isDark
        ? Colors.white.withValues(alpha: 0.06)
        : Colors.white.withValues(alpha: 0.72);
    final label = node.method == null
        ? '#${node.id} ${node.name}'
        : '#${node.id} ${node.name} (${node.method})';

    return Material(
      color: tileBg,
      borderRadius: BorderRadius.circular(PokedexDesignTokensData.radiusMd),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(PokedexDesignTokensData.radiusMd),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(
              PokedexDesignTokensData.radiusMd,
            ),
            border: Border.all(color: borderColor, width: isCurrent ? 2 : 1),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 36,
                height: 36,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: isDark
                      ? const Color(0xFF1F2937)
                      : const Color(0xFFF1F5F9),
                  border: Border.all(color: borderColor),
                ),
                clipBehavior: Clip.antiAlias,
                child: node.imageUrl != null && node.imageUrl!.isNotEmpty
                    ? Image.network(
                        node.imageUrl!,
                        fit: BoxFit.contain,
                        errorBuilder: (_, _, _) => Icon(
                          Icons.catching_pokemon,
                          size: 18,
                          color: mutedColor,
                        ),
                      )
                    : Icon(Icons.catching_pokemon, size: 18, color: mutedColor),
              ),
              const SizedBox(width: 8),
              Flexible(
                child: Text(
                  label,
                  style: TextStyle(
                    fontFamily: PokedexDesignTokensData.displayFontFamily,
                    fontSize: 12.5,
                    fontWeight: isCurrent ? FontWeight.w700 : FontWeight.w600,
                    color: textColor,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
