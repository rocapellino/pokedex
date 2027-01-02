import 'package:flutter/material.dart';

import '../../../../core/theme/pokedex_theme.dart';
import '../../../../core/theme/pokedex_tokens.g.dart';

/// Contenedor glassmorphism reutilizable para secciones de la ficha de detalle.
class DetailGlassSectionCard extends StatelessWidget {
  const DetailGlassSectionCard({
    super.key,
    required this.title,
    required this.child,
  });

  final String title;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final tokens = context.pokedexTokens;

    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: tokens.surfaces.bgCard,
        borderRadius: BorderRadius.circular(PokedexDesignTokensData.radiusLg),
        border: Border.all(color: tokens.surfaces.borderGlass),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            title,
            style: Theme.of(context).textTheme.titleMedium?.copyWith(
              fontFamily: PokedexDesignTokensData.displayFontFamily,
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 12),
          child,
        ],
      ),
    );
  }
}
