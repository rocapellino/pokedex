import 'dart:async';

import 'package:flutter/material.dart';

import '../../../../domain/models/pokemon.dart';
import '../../../../domain/repositories/pokemon_repository.dart';
import '../../../core/theme/pokedex_theme.dart';
import '../../../core/theme/pokedex_tokens.g.dart';
import '../../../core/widgets/pokedex_backdrop.dart';
import '../view_models/pokemon_detail_view_model.dart';
import 'widgets/detail_attributes_card.dart';
import 'widgets/detail_evolution_panel.dart';
import 'widgets/detail_glass_section.dart';
import 'widgets/detail_hero_header.dart';
import 'widgets/detail_mega_card.dart';
import 'widgets/detail_stats_section.dart';

/// Pantalla de detalle completo de un Pokémon alineada con `10-modal-detail.css`.
class PokemonDetailScreen extends StatefulWidget {
  const PokemonDetailScreen({
    super.key,
    required this.viewModel,
    required this.repository,
    this.ownsViewModel = false,
    this.enableHero = true,
  });

  final PokemonDetailViewModel viewModel;
  final PokemonRepository repository;
  final bool ownsViewModel;
  final bool enableHero;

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
          enableHero: false,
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
        DetailHeroHeader(
          pokemon: pokemon,
          accent: accent,
          enableHero: widget.enableHero,
        ),
        const SizedBox(height: 14),
        if (pokemon.characteristics.description != null) ...[
          DetailGlassSectionCard(
            title: 'Descripción',
            child: Text(
              pokemon.characteristics.description!,
              style: theme.textTheme.bodyMedium?.copyWith(height: 1.5),
            ),
          ),
          const SizedBox(height: 12),
        ],
        DetailAttributesBlueCard(pokemon: pokemon),
        if (pokemon.abilities.isNotEmpty) ...[
          const SizedBox(height: 12),
          DetailGlassSectionCard(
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
          DetailGlassSectionCard(
            title: 'Estadísticas Base',
            child: DetailStatsSection(stats: pokemon.stats!),
          ),
        ],
        if (flatEvolutions.isNotEmpty) ...[
          const SizedBox(height: 12),
          DetailEvolutionPanel(
            nodes: flatEvolutions,
            currentPokemonId: pokemon.id,
            onSelect: _openEvolution,
          ),
        ],
        if (pokemon.megaEvolutions.isNotEmpty) ...[
          const SizedBox(height: 12),
          DetailGlassSectionCard(
            title: 'Megaevoluciones',
            child: Column(
              children: [
                for (var i = 0; i < pokemon.megaEvolutions.length; i++) ...[
                  if (i > 0) const SizedBox(height: 10),
                  DetailMegaEvolutionCard(mega: pokemon.megaEvolutions[i]),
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
