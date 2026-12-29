import 'dart:async';

import 'package:flutter/material.dart';

import '../../../../domain/models/pokemon.dart';
import '../../../../domain/repositories/pokemon_repository.dart';
import '../../../core/theme/pokedex_theme.dart';
import '../../detail/view_models/pokemon_detail_view_model.dart';
import '../../detail/views/pokemon_detail_screen.dart';
import '../view_models/catalog_view_model.dart';
import 'pokemon_card.dart';

/// Pantalla principal del catálogo público de Pokémon.
class CatalogScreen extends StatefulWidget {
  const CatalogScreen({
    super.key,
    required this.viewModel,
    required this.repository,
  });

  final CatalogViewModel viewModel;
  final PokemonRepository repository;

  @override
  State<CatalogScreen> createState() => _CatalogScreenState();
}

class _CatalogScreenState extends State<CatalogScreen> {
  late final TextEditingController _searchController;

  @override
  void initState() {
    super.initState();
    _searchController = TextEditingController(
      text: widget.viewModel.searchQuery,
    );
    unawaited(widget.viewModel.loadInitial());
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  Future<void> _openDetail(Pokemon pokemon) async {
    await Navigator.of(context).push<void>(
      MaterialPageRoute<void>(
        builder: (_) => PokemonDetailScreen(
          viewModel: PokemonDetailViewModel(
            repository: widget.repository,
            pokemonId: pokemon.id,
            initialPokemon: pokemon,
          ),
          repository: widget.repository,
          ownsViewModel: true,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final viewModel = widget.viewModel;

    return ListenableBuilder(
      listenable: viewModel,
      builder: (context, _) {
        final hasActiveFilters =
            viewModel.selectedType != null || viewModel.searchQuery.isNotEmpty;

        return Scaffold(
          appBar: AppBar(
            title: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('Pokédex'),
                if (viewModel.total > 0)
                  Text(
                    '${viewModel.total} resultados',
                    style: Theme.of(context).textTheme.labelSmall,
                  ),
              ],
            ),
            actions: [
              IconButton(
                tooltip: 'Recargar catálogo',
                onPressed: viewModel.isLoading ? null : viewModel.refresh,
                icon: const Icon(Icons.refresh),
              ),
            ],
          ),
          body: SafeArea(
            child: Column(
              children: [
                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 8, 16, 8),
                  child: TextField(
                    key: const Key('catalog_search_field'),
                    controller: _searchController,
                    onChanged: viewModel.updateSearchQuery,
                    textInputAction: TextInputAction.search,
                    decoration: InputDecoration(
                      hintText: 'Buscar Pokémon por nombre...',
                      prefixIcon: const Icon(Icons.search),
                      suffixIcon: viewModel.searchQuery.isNotEmpty
                          ? IconButton(
                              tooltip: 'Limpiar búsqueda',
                              icon: const Icon(Icons.close),
                              onPressed: () {
                                _searchController.clear();
                                viewModel.updateSearchQuery('');
                              },
                            )
                          : null,
                    ),
                  ),
                ),
                SizedBox(
                  height: 44,
                  child: ListView.separated(
                    padding: const EdgeInsets.symmetric(horizontal: 16),
                    scrollDirection: Axis.horizontal,
                    itemCount: supportedPokemonTypes.length + 1,
                    separatorBuilder: (_, _) => const SizedBox(width: 8),
                    itemBuilder: (context, index) {
                      if (index == 0) {
                        final isSelected = viewModel.selectedType == null;
                        return FilterChip(
                          label: const Text('Todos'),
                          selected: isSelected,
                          onSelected: (_) => viewModel.selectType(null),
                        );
                      }
                      final type = supportedPokemonTypes[index - 1];
                      final isSelected = viewModel.selectedType == type;
                      return FilterChip(
                        label: Text(type),
                        selected: isSelected,
                        onSelected: (_) =>
                            viewModel.selectType(isSelected ? null : type),
                      );
                    },
                  ),
                ),
                const SizedBox(height: 8),
                Expanded(
                  child: _CatalogBody(
                    viewModel: viewModel,
                    hasActiveFilters: hasActiveFilters,
                    onClearFilters: () {
                      _searchController.clear();
                      unawaited(viewModel.clearFilters());
                    },
                    onOpenDetail: _openDetail,
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );
  }
}

class _CatalogBody extends StatelessWidget {
  const _CatalogBody({
    required this.viewModel,
    required this.hasActiveFilters,
    required this.onClearFilters,
    required this.onOpenDetail,
  });

  final CatalogViewModel viewModel;
  final bool hasActiveFilters;
  final VoidCallback onClearFilters;
  final ValueChanged<Pokemon> onOpenDetail;

  @override
  Widget build(BuildContext context) {
    if (viewModel.isLoading && viewModel.items.isEmpty) {
      return const Center(child: CircularProgressIndicator());
    }

    if (viewModel.errorMessage != null && viewModel.items.isEmpty) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(Icons.cloud_off, size: 48),
              const SizedBox(height: 12),
              Text(
                viewModel.errorMessage!,
                textAlign: TextAlign.center,
                style: Theme.of(context).textTheme.bodyLarge,
              ),
              const SizedBox(height: 16),
              FilledButton.icon(
                onPressed: viewModel.refresh,
                icon: const Icon(Icons.refresh),
                label: const Text('Reintentar'),
              ),
            ],
          ),
        ),
      );
    }

    if (viewModel.items.isEmpty) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(Icons.search_off, size: 48),
              const SizedBox(height: 12),
              Text(
                'No se encontraron Pokémon con los filtros actuales.',
                textAlign: TextAlign.center,
                style: Theme.of(context).textTheme.bodyLarge,
              ),
              if (hasActiveFilters) ...[
                const SizedBox(height: 16),
                OutlinedButton(
                  onPressed: onClearFilters,
                  child: const Text('Limpiar filtros'),
                ),
              ],
            ],
          ),
        ),
      );
    }

    return RefreshIndicator(
      onRefresh: viewModel.refresh,
      child: LayoutBuilder(
        builder: (context, constraints) {
          final columns = constraints.maxWidth >= 900
              ? 4
              : constraints.maxWidth >= 600
              ? 3
              : 2;

          return CustomScrollView(
            slivers: [
              if (viewModel.errorMessage != null)
                SliverToBoxAdapter(
                  child: Padding(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 16,
                      vertical: 8,
                    ),
                    child: MaterialBanner(
                      content: Text(viewModel.errorMessage!),
                      actions: [
                        TextButton(
                          onPressed: viewModel.refresh,
                          child: const Text('Reintentar'),
                        ),
                      ],
                    ),
                  ),
                ),
              SliverPadding(
                padding: const EdgeInsets.symmetric(
                  horizontal: 16,
                  vertical: 8,
                ),
                sliver: SliverGrid(
                  gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                    crossAxisCount: columns,
                    crossAxisSpacing: 12,
                    mainAxisSpacing: 12,
                    childAspectRatio: 0.78,
                  ),
                  delegate: SliverChildBuilderDelegate((context, index) {
                    final pokemon = viewModel.items[index];
                    return PokemonCard(
                      pokemon: pokemon,
                      onTap: () => onOpenDetail(pokemon),
                    );
                  }, childCount: viewModel.items.length),
                ),
              ),
              if (viewModel.hasMore)
                SliverToBoxAdapter(
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
                    child: Center(
                      child: viewModel.isLoadingMore
                          ? const CircularProgressIndicator()
                          : OutlinedButton(
                              onPressed: viewModel.loadMore,
                              child: const Text('Cargar más'),
                            ),
                    ),
                  ),
                ),
            ],
          );
        },
      ),
    );
  }
}
