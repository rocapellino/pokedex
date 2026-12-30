import 'dart:async';

import 'package:flutter/material.dart';

import '../../../../domain/models/pokemon.dart';
import '../../../../domain/repositories/pokemon_repository.dart';
import '../../../core/theme/pokedex_theme.dart';
import '../../../core/widgets/pokedex_backdrop.dart';
import '../view_models/pokemon_detail_view_model.dart';

/// Pantalla de detalle completo de un Pokémon.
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
              title: Text(title),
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
    final theme = Theme.of(context);
    final flatEvolutions = _flattenEvolutions(pokemon.evolutions);

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        if (widget.viewModel.isLoading)
          const Padding(
            padding: EdgeInsets.only(bottom: 12),
            child: LinearProgressIndicator(),
          ),
        Container(
          padding: const EdgeInsets.all(20),
          decoration: BoxDecoration(
            color: accent.withValues(alpha: 0.12),
            borderRadius: BorderRadius.circular(20),
          ),
          child: Column(
            children: [
              SizedBox(
                height: 180,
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
              const SizedBox(height: 12),
              Text(
                '${pokemon.formattedId} · ${pokemon.name}',
                style: theme.textTheme.headlineSmall?.copyWith(
                  fontWeight: FontWeight.w800,
                ),
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 8),
              Wrap(
                spacing: 8,
                runSpacing: 6,
                alignment: WrapAlignment.center,
                children: [
                  for (final type in pokemon.allTypes)
                    Chip(
                      label: Text(type),
                      backgroundColor: pokemonTypeColor(type)
                          .withValues(alpha: 0.18),
                    ),
                  if (pokemon.classification != null)
                    Chip(
                      label: Text(pokemon.classification!.label),
                      avatar: const Icon(Icons.auto_awesome, size: 16),
                    ),
                ],
              ),
            ],
          ),
        ),
        const SizedBox(height: 16),
        if (pokemon.characteristics.description != null) ...[
          _SectionCard(
            title: 'Descripción',
            child: Text(
              pokemon.characteristics.description!,
              style: theme.textTheme.bodyMedium,
            ),
          ),
          const SizedBox(height: 12),
        ],
        _SectionCard(
          title: 'Características',
          child: Wrap(
            spacing: 16,
            runSpacing: 12,
            children: [
              _InfoTile(
                label: 'Peso',
                value: '${pokemon.characteristics.weightKg} kg',
              ),
              _InfoTile(
                label: 'Altura',
                value: '${pokemon.characteristics.heightMeters} m',
              ),
              if (pokemon.characteristics.category != null)
                _InfoTile(
                  label: 'Categoría',
                  value: pokemon.characteristics.category!,
                ),
              if (pokemon.habitat != null)
                _InfoTile(label: 'Hábitat', value: pokemon.habitat!),
            ],
          ),
        ),
        if (pokemon.abilities.isNotEmpty) ...[
          const SizedBox(height: 12),
          _SectionCard(
            title: 'Habilidades',
            child: Wrap(
              spacing: 8,
              runSpacing: 6,
              children: [
                for (final ability in pokemon.abilities)
                  Chip(label: Text(ability)),
              ],
            ),
          ),
        ],
        if (pokemon.stats != null) ...[
          const SizedBox(height: 12),
          _SectionCard(
            title: 'Estadísticas Base',
            child: _StatsSection(stats: pokemon.stats!, accent: accent),
          ),
        ],
        if (flatEvolutions.isNotEmpty) ...[
          const SizedBox(height: 12),
          _SectionCard(
            title: 'Cadena Evolutiva',
            child: Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final node in flatEvolutions)
                  ActionChip(
                    avatar: const Icon(Icons.catching_pokemon, size: 16),
                    label: Text(
                      node.method == null
                          ? '#${node.id} ${node.name}'
                          : '#${node.id} ${node.name} (${node.method})',
                    ),
                    onPressed: node.id == pokemon.id
                        ? null
                        : () => _openEvolution(node),
                  ),
              ],
            ),
          ),
        ],
        if (pokemon.megaEvolutions.isNotEmpty) ...[
          const SizedBox(height: 12),
          _SectionCard(
            title: 'Megaevoluciones',
            child: Column(
              children: [
                for (final mega in pokemon.megaEvolutions)
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(Icons.flash_on),
                    title: Text(mega.name),
                    subtitle: Text(
                      '${mega.types.join(' / ')} · Total ${mega.stats.total}',
                    ),
                  ),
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

class _SectionCard extends StatelessWidget {
  const _SectionCard({required this.title, required this.child});

  final String title;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              title,
              style: Theme.of(context).textTheme.titleMedium
                  ?.copyWith(fontWeight: FontWeight.w700),
            ),
            const SizedBox(height: 10),
            child,
          ],
        ),
      ),
    );
  }
}

class _InfoTile extends StatelessWidget {
  const _InfoTile({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: [
        Text(
          label,
          style: theme.textTheme.labelSmall?.copyWith(
            color: theme.colorScheme.onSurface.withValues(alpha: 0.65),
          ),
        ),
        const SizedBox(height: 2),
        Text(
          value,
          style: theme.textTheme.bodyMedium?.copyWith(
            fontWeight: FontWeight.w600,
          ),
        ),
      ],
    );
  }
}

class _StatsSection extends StatelessWidget {
  const _StatsSection({required this.stats, required this.accent});

  final PokemonStats stats;
  final Color accent;

  @override
  Widget build(BuildContext context) {
    final rows = <(String, int)>[
      ('HP', stats.hp),
      ('Ataque', stats.attack),
      ('Defensa', stats.defense),
      ('At. Esp.', stats.spAttack),
      ('Def. Esp.', stats.spDefense),
      ('Velocidad', stats.speed),
    ];

    return Column(
      children: [
        for (final (label, value) in rows)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 4),
            child: Row(
              children: [
                SizedBox(width: 78, child: Text(label)),
                SizedBox(
                  width: 36,
                  child: Text(
                    '$value',
                    style: const TextStyle(fontWeight: FontWeight.w700),
                  ),
                ),
                Expanded(
                  child: ClipRRect(
                    borderRadius: BorderRadius.circular(999),
                    child: LinearProgressIndicator(
                      value: (value / 255).clamp(0.0, 1.0),
                      minHeight: 8,
                      color: accent,
                    ),
                  ),
                ),
              ],
            ),
          ),
        const Divider(height: 20),
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            const Text('Total', style: TextStyle(fontWeight: FontWeight.w700)),
            Text(
              '${stats.total}',
              style: const TextStyle(fontWeight: FontWeight.w800),
            ),
          ],
        ),
      ],
    );
  }
}
