import 'dart:async';

import 'package:flutter/material.dart';

import '../../../../domain/models/pokemon.dart';
import '../../../../domain/repositories/pokemon_repository.dart';
import '../../../core/theme/pokedex_theme.dart';
import '../../../core/theme/pokedex_tokens.g.dart';
import '../../../core/widgets/pokedex_backdrop.dart';
import '../../../core/widgets/pokemon_type_badge.dart';
import '../view_models/pokemon_detail_view_model.dart';

/// Pantalla de detalle completo de un Pokémon alineada con `10-modal-detail.css`.
class PokemonDetailScreen extends StatefulWidget {
  const PokemonDetailScreen({
    super.key,
    required this.viewModel,
    required this.repository,
    this.ownsViewModel = false,
  });

  final PokemonDetailViewModel viewModel;
  final PokemonRepository repository;
  final bool ownsViewModel;

  @override
  State<PokemonDetailScreen> createState() => _PokemonDetailScreenState();
}

class _PokemonDetailScreenState extends State<PokemonDetailScreen> {
  @override
  void initState() {
    super.initState();
    unawaited(widget.viewModel.load());
  }

  @override
  void dispose() {
    if (widget.ownsViewModel) {
      widget.viewModel.dispose();
    }
    super.dispose();
  }

  Future<void> _openEvolution(EvolutionNode node) async {
    if (node.id == widget.viewModel.pokemonId) return;
    await Navigator.of(context).push<void>(
      MaterialPageRoute<void>(
        builder: (_) => PokemonDetailScreen(
          viewModel: PokemonDetailViewModel(
            repository: widget.repository,
            pokemonId: node.id,
          ),
          repository: widget.repository,
          ownsViewModel: true,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: widget.viewModel,
      builder: (context, _) {
        final pokemon = widget.viewModel.pokemon;
        final title = pokemon?.name ?? 'Pokémon #${widget.viewModel.pokemonId}';

        return PokedexBackdrop(
          child: Scaffold(
            backgroundColor: Colors.transparent,
            appBar: AppBar(
              backgroundColor: Colors.transparent,
              title: Text(
                title,
                style: Theme.of(context).textTheme.titleLarge?.copyWith(
                  fontFamily: PokedexDesignTokensData.displayFontFamily,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
            body: _buildBody(context, pokemon),
          ),
        );
      },
    );
  }

  Widget _buildBody(BuildContext context, Pokemon? pokemon) {
    if (pokemon == null && widget.viewModel.isLoading) {
      return const Center(child: CircularProgressIndicator());
    }

    if (pokemon == null && widget.viewModel.errorMessage != null) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(Icons.error_outline, size: 48),
              const SizedBox(height: 12),
              Text(widget.viewModel.errorMessage!, textAlign: TextAlign.center),
              const SizedBox(height: 16),
              FilledButton.icon(
                onPressed: () => widget.viewModel.load(forceRefresh: true),
                icon: const Icon(Icons.refresh),
                label: const Text('Reintentar'),
              ),
            ],
          ),
        ),
      );
    }

    if (pokemon == null) {
      return const Center(child: Text('No hay información disponible.'));
    }

    final accent = pokemonTypeColor(pokemon.primaryType);
    final tokens = context.pokedexTokens;
    final theme = Theme.of(context);
    final flatEvolutions = _flattenEvolutions(pokemon.evolutions);

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 4, 16, 28),
      children: [
        if (widget.viewModel.isLoading)
          const Padding(
            padding: EdgeInsets.only(bottom: 12),
            child: LinearProgressIndicator(),
          ),
        _HeroHeaderCard(pokemon: pokemon, accent: accent),
        const SizedBox(height: 14),
        if (pokemon.characteristics.description != null) ...[
          _GlassSectionCard(
            title: 'Descripción',
            child: Text(
              pokemon.characteristics.description!,
              style: theme.textTheme.bodyMedium?.copyWith(height: 1.5),
            ),
          ),
          const SizedBox(height: 12),
        ],
        _AttributesBlueCard(pokemon: pokemon),
        if (pokemon.abilities.isNotEmpty) ...[
          const SizedBox(height: 12),
          _GlassSectionCard(
            title: 'Habilidades',
            child: Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final ability in pokemon.abilities)
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 10,
                      vertical: 6,
                    ),
                    decoration: BoxDecoration(
                      color: tokens.surfaces.bgGlass,
                      borderRadius: BorderRadius.circular(
                        PokedexDesignTokensData.radiusSm,
                      ),
                      border: Border.all(color: tokens.surfaces.borderGlass),
                    ),
                    child: Text(
                      ability,
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: tokens.surfaces.textPrimary,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
              ],
            ),
          ),
        ],
        if (pokemon.stats != null) ...[
          const SizedBox(height: 12),
          _GlassSectionCard(
            title: 'Estadísticas Base',
            child: _StatsSection(stats: pokemon.stats!),
          ),
        ],
        if (flatEvolutions.isNotEmpty) ...[
          const SizedBox(height: 12),
          _EvolutionPanel(
            nodes: flatEvolutions,
            currentPokemonId: pokemon.id,
            onSelect: _openEvolution,
          ),
        ],
        if (pokemon.megaEvolutions.isNotEmpty) ...[
          const SizedBox(height: 12),
          _GlassSectionCard(
            title: 'Megaevoluciones',
            child: Column(
              children: [
                for (var i = 0; i < pokemon.megaEvolutions.length; i++) ...[
                  if (i > 0) const SizedBox(height: 10),
                  _MegaEvolutionCard(mega: pokemon.megaEvolutions[i]),
                ],
              ],
            ),
          ),
        ],
      ],
    );
  }

  List<EvolutionNode> _flattenEvolutions(List<EvolutionNode> roots) {
    final result = <EvolutionNode>[];
    final seen = <int>{};

    void visit(EvolutionNode node) {
      if (!seen.add(node.id)) return;
      result.add(node);
      for (final child in node.evolvesTo) {
        visit(child);
      }
    }

    for (final root in roots) {
      visit(root);
    }
    return result;
  }
}

class _HeroHeaderCard extends StatelessWidget {
  const _HeroHeaderCard({required this.pokemon, required this.accent});

  final Pokemon pokemon;
  final Color accent;

  @override
  Widget build(BuildContext context) {
    final tokens = context.pokedexTokens;
    final theme = Theme.of(context);
    final borderRadius = BorderRadius.circular(
      PokedexDesignTokensData.radiusLg,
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
                      child: Hero(
                        tag: 'pokemon-artwork-${pokemon.id}',
                        child: Image.network(
                          pokemon.imageUrl,
                          fit: BoxFit.contain,
                          errorBuilder: (context, error, stackTrace) => Icon(
                            Icons.catching_pokemon,
                            size: 96,
                            color: accent.withValues(alpha: 0.7),
                          ),
                        ),
                      ),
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
                      _DetailMetaPill(label: 'Gen ${pokemon.generation}'),
                      if (pokemon.hasMegaEvolution)
                        const _DetailMetaPill(
                          label: 'Mega',
                          gradient: LinearGradient(
                            colors: [Color(0xFF7C3AED), Color(0xFFDB2777)],
                          ),
                          textColor: Colors.white,
                        ),
                      if (pokemon.classification != null)
                        _DetailMetaPill(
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

class _DetailMetaPill extends StatelessWidget {
  const _DetailMetaPill({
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

class _GlassSectionCard extends StatelessWidget {
  const _GlassSectionCard({required this.title, required this.child});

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

/// Tarjeta azul de atributos equivalente a `.pokedex-blue-card` de `10-modal-detail.css`.
class _AttributesBlueCard extends StatelessWidget {
  const _AttributesBlueCard({required this.pokemon});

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
          final tileWidth = (constraints.maxWidth - 16) / 2;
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

class _StatsSection extends StatelessWidget {
  const _StatsSection({required this.stats, this.compact = false});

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

/// Panel de evoluciones inspirado en `.pokedex-evolutions-official-panel`.
class _EvolutionPanel extends StatelessWidget {
  const _EvolutionPanel({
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

class _MegaEvolutionCard extends StatelessWidget {
  const _MegaEvolutionCard({required this.mega});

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
          _StatsSection(stats: mega.stats, compact: true),
        ],
      ),
    );
  }
}
