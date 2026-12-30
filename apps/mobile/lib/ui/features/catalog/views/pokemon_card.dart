import 'package:flutter/material.dart';

import '../../../../domain/models/pokemon.dart';
import '../../../core/theme/pokedex_theme.dart';
import '../../../core/theme/pokedex_tokens.g.dart';
import '../../../core/widgets/pokemon_type_badge.dart';

/// Tarjeta compacta de un Pokémon alineada con `.pokemon-card` de la web.
class PokemonCard extends StatelessWidget {
  const PokemonCard({super.key, required this.pokemon, required this.onTap});

  final Pokemon pokemon;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final tokens = context.pokedexTokens;
    final palette = pokemonTypePalette(pokemon.primaryType);
    final accent = palette.color;
    final theme = Theme.of(context);
    final classification = pokemon.classification;
    final borderRadius = BorderRadius.circular(
      PokedexDesignTokensData.radiusLg,
    );

    return Semantics(
      button: true,
      label:
          '${pokemon.name}, ${pokemon.formattedId}, generación ${pokemon.generation}, tipo ${pokemon.allTypes.join(' y ')}',
      child: Container(
        decoration: BoxDecoration(
          color: tokens.surfaces.bgCard,
          borderRadius: borderRadius,
          border: Border.all(color: tokens.surfaces.borderGlass),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withValues(
                alpha: tokens.isDark ? 0.35 : 0.08,
              ),
              blurRadius: 16,
              offset: const Offset(0, 6),
            ),
          ],
        ),
        child: ClipRRect(
          borderRadius: borderRadius,
          child: Material(
            color: Colors.transparent,
            child: InkWell(
              onTap: onTap,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Container(
                    height: 4,
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        colors: [
                          accent.withValues(alpha: 0.9),
                          Colors.transparent,
                        ],
                      ),
                    ),
                  ),
                  Expanded(
                    child: Padding(
                      padding: const EdgeInsets.fromLTRB(10, 8, 10, 10),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              _IdPill(formattedId: pokemon.formattedId),
                              const SizedBox(width: 4),
                              Expanded(
                                child: Align(
                                  alignment: Alignment.topRight,
                                  child: Wrap(
                                    spacing: 4,
                                    runSpacing: 4,
                                    alignment: WrapAlignment.end,
                                    children: [
                                      _MetaBadge(
                                        label: 'Gen ${pokemon.generation}',
                                      ),
                                      if (pokemon.hasMegaEvolution)
                                        const _MegaBadge(),
                                      if (classification != null)
                                        _ClassificationBadge(
                                          classification: classification,
                                        ),
                                    ],
                                  ),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 6),
                          Expanded(
                            child: DecoratedBox(
                              decoration: BoxDecoration(
                                borderRadius: BorderRadius.circular(
                                  PokedexDesignTokensData.radiusMd,
                                ),
                                gradient: RadialGradient(
                                  colors: [
                                    accent.withValues(
                                      alpha: tokens.isDark ? 0.22 : 0.16,
                                    ),
                                    Colors.transparent,
                                  ],
                                  radius: 0.78,
                                ),
                              ),
                              child: Padding(
                                padding: const EdgeInsets.all(6),
                                child: Hero(
                                  tag: 'pokemon-artwork-${pokemon.id}',
                                  child: Image.network(
                                    pokemon.imageUrl,
                                    fit: BoxFit.contain,
                                    loadingBuilder: (context, child, progress) {
                                      if (progress == null) return child;
                                      return const Center(
                                        child: SizedBox(
                                          width: 22,
                                          height: 22,
                                          child: CircularProgressIndicator(
                                            strokeWidth: 2,
                                          ),
                                        ),
                                      );
                                    },
                                    errorBuilder: (context, error, stackTrace) {
                                      return Icon(
                                        Icons.catching_pokemon,
                                        size: 46,
                                        color: accent.withValues(alpha: 0.75),
                                      );
                                    },
                                  ),
                                ),
                              ),
                            ),
                          ),
                          const SizedBox(height: 6),
                          Text(
                            pokemon.name,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: theme.textTheme.titleMedium?.copyWith(
                              fontFamily:
                                  PokedexDesignTokensData.displayFontFamily,
                              fontWeight: FontWeight.w700,
                              height: 1.15,
                            ),
                          ),
                          const SizedBox(height: 6),
                          Wrap(
                            spacing: 5,
                            runSpacing: 4,
                            children: [
                              for (final type in pokemon.allTypes)
                                PokemonTypeBadge(type: type, compact: true),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _IdPill extends StatelessWidget {
  const _IdPill({required this.formattedId});

  final String formattedId;

  @override
  Widget build(BuildContext context) {
    final tokens = context.pokedexTokens;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
      decoration: BoxDecoration(
        color: tokens.surfaces.bgGlass,
        borderRadius: BorderRadius.circular(PokedexDesignTokensData.radiusSm),
        border: Border.all(color: tokens.surfaces.borderGlass),
      ),
      child: Text(
        formattedId,
        style: TextStyle(
          fontFamily: PokedexDesignTokensData.displayFontFamily,
          fontSize: 10.5,
          fontWeight: FontWeight.w700,
          color: tokens.surfaces.textSecondary,
          fontFeatures: const [FontFeature.tabularFigures()],
        ),
      ),
    );
  }
}

class _MetaBadge extends StatelessWidget {
  const _MetaBadge({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    final tokens = context.pokedexTokens;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 2),
      decoration: BoxDecoration(
        color: tokens.surfaces.bgGlassHover,
        borderRadius: BorderRadius.circular(PokedexDesignTokensData.radiusSm),
        border: Border.all(color: tokens.surfaces.borderGlass),
      ),
      child: Text(
        label,
        style: TextStyle(
          fontSize: 9.5,
          fontWeight: FontWeight.w700,
          color: tokens.surfaces.textSecondary,
        ),
      ),
    );
  }
}

class _MegaBadge extends StatelessWidget {
  const _MegaBadge();

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 2),
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          colors: [Color(0xFF7C3AED), Color(0xFFDB2777)],
        ),
        borderRadius: BorderRadius.circular(PokedexDesignTokensData.radiusSm),
      ),
      child: const Text(
        'Mega',
        style: TextStyle(
          fontSize: 9.5,
          fontWeight: FontWeight.w700,
          color: Colors.white,
        ),
      ),
    );
  }
}

class _ClassificationBadge extends StatelessWidget {
  const _ClassificationBadge({required this.classification});

  final PokemonClassification classification;

  @override
  Widget build(BuildContext context) {
    final tokens = context.pokedexTokens;
    final isMythical = classification == PokemonClassification.mythical;
    final background = isMythical
        ? const Color(0xFFEC4899).withValues(alpha: 0.2)
        : const Color(0xFFF59E0B).withValues(alpha: 0.2);
    final foreground = tokens.isDark
        ? (isMythical ? const Color(0xFFF9A8D4) : const Color(0xFFFCD34D))
        : (isMythical ? const Color(0xFF9D174D) : const Color(0xFF92400E));

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 2),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(PokedexDesignTokensData.radiusSm),
      ),
      child: Text(
        classification.label,
        style: TextStyle(
          fontSize: 9.5,
          fontWeight: FontWeight.w700,
          color: foreground,
        ),
      ),
    );
  }
}
