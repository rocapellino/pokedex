import 'package:flutter/material.dart';

import '../theme/pokedex_theme.dart';
import '../theme/pokedex_tokens.g.dart';

/// Fondo atmosférico que reproduce los halos radiales de `--body-bg-gradient` en la web.
class PokedexBackdrop extends StatelessWidget {
  const PokedexBackdrop({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    final tokens = context.pokedexTokens;
    final redAlpha = tokens.isDark ? 0.12 : 0.09;
    final blueAlpha = tokens.isDark ? 0.12 : 0.09;
    final yellowAlpha = tokens.isDark ? 0.05 : 0.04;

    return DecoratedBox(
      decoration: BoxDecoration(color: tokens.surfaces.bgPrimary),
      child: Stack(
        fit: StackFit.expand,
        children: [
          IgnorePointer(
            child: DecoratedBox(
              decoration: BoxDecoration(
                gradient: RadialGradient(
                  center: const Alignment(-0.7, -0.7),
                  radius: 0.9,
                  colors: [
                    PokedexDesignTokensData.accentRed.withValues(
                      alpha: redAlpha,
                    ),
                    Colors.transparent,
                  ],
                ),
              ),
            ),
          ),
          IgnorePointer(
            child: DecoratedBox(
              decoration: BoxDecoration(
                gradient: RadialGradient(
                  center: const Alignment(0.7, 0.7),
                  radius: 0.9,
                  colors: [
                    PokedexDesignTokensData.accentBlue.withValues(
                      alpha: blueAlpha,
                    ),
                    Colors.transparent,
                  ],
                ),
              ),
            ),
          ),
          IgnorePointer(
            child: DecoratedBox(
              decoration: BoxDecoration(
                gradient: RadialGradient(
                  center: Alignment.center,
                  radius: 1.1,
                  colors: [
                    PokedexDesignTokensData.accentYellow.withValues(
                      alpha: yellowAlpha,
                    ),
                    Colors.transparent,
                  ],
                ),
              ),
            ),
          ),
          child,
        ],
      ),
    );
  }
}
