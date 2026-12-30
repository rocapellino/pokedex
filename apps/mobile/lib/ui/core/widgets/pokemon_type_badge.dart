import 'package:flutter/material.dart';

import '../theme/pokedex_theme.dart';
import '../theme/pokedex_tokens.g.dart';

/// Insignia de tipo elemental con contraste WCAG AA sincronizado con la web.
class PokemonTypeBadge extends StatelessWidget {
  const PokemonTypeBadge({super.key, required this.type, this.compact = false})
    : official = false;

  /// Variante rectangular oficial (`.official-type-pill` de `10-modal-detail.css`).
  const PokemonTypeBadge.official({
    super.key,
    required this.type,
    this.compact = false,
  }) : official = true;

  final String type;
  final bool compact;
  final bool official;

  @override
  Widget build(BuildContext context) {
    final palette = pokemonTypePalette(type);
    final background = official ? palette.official : palette.color;
    final foreground = official ? palette.officialFg : palette.fg;
    final radius = official
        ? PokedexDesignTokensData.radiusSm
        : PokedexDesignTokensData.radiusFull;

    return Container(
      padding: EdgeInsets.symmetric(
        horizontal: compact ? 8 : (official ? 14 : 10),
        vertical: compact ? 3 : (official ? 6 : 4),
      ),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(radius),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.16),
            blurRadius: official ? 6 : 4,
            offset: const Offset(0, 2),
          ),
        ],
      ),
      child: Text(
        type,
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
        style: TextStyle(
          fontFamily: PokedexDesignTokensData.bodyFontFamily,
          fontSize: compact ? 11 : 12,
          fontWeight: FontWeight.w700,
          color: foreground,
          height: 1.15,
        ),
      ),
    );
  }
}
