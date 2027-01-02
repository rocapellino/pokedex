import 'dart:async';
import 'dart:ui';

import 'package:flutter/material.dart';

import '../../../../domain/models/pokemon.dart';
import '../../../../domain/repositories/pokemon_repository.dart';
import '../../../core/theme/pokedex_theme.dart';
import '../../../core/theme/pokedex_tokens.g.dart';
import '../../../core/theme/theme_mode_controller.dart';
import '../../../core/widgets/pokeball_logo.dart';
import '../../../core/widgets/pokedex_backdrop.dart';
import '../../../core/widgets/theme_mode_switcher.dart';
import '../../detail/view_models/pokemon_detail_view_model.dart';
import '../../detail/views/pokemon_detail_screen.dart';
import '../view_models/catalog_view_model.dart';
import 'active_filter_chips_bar.dart';
import 'catalog_filters_sheet.dart';
import 'pokemon_card.dart';

/// Pantalla principal del catálogo público de Pokémon.
class CatalogScreen extends StatefulWidget {
  const CatalogScreen({
    super.key,
    required this.viewModel,
    required this.repository,
    this.themeModeController,
  });

  final CatalogViewModel viewModel;
  final PokemonRepository repository;
  final ThemeModeController? themeModeController;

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
    final themeController = widget.themeModeController;

    return ListenableBuilder(
      listenable: viewModel,
      builder: (context, _) {
        final hasActiveFilters = viewModel.hasActiveFilters;
        void clearAll() {
          _searchController.clear();
          unawaited(viewModel.clearFilters());
        }

        return PokedexBackdrop(
          child: Scaffold(
            backgroundColor: Colors.transparent,
            body: SafeArea(
              child: Column(
                children: [
                  _CatalogGlassHeader(
                    total: viewModel.total,
                    visibleCount: viewModel.items.length,
                    loadedCount: viewModel.loadedCount,
                    hasLocalFilters: viewModel.hasLocalFilters,
                    isLoading: viewModel.isLoading,
                    onRefresh: viewModel.refresh,
                    themeModeController: themeController,
                  ),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 4, 16, 8),
                    child: Row(
                      children: [
                        Expanded(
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
                        const SizedBox(width: 8),
                        _FiltersButton(
                          activeCount: viewModel.activeFilterCount,
                          onPressed: () => unawaited(
                            showCatalogFiltersSheet(context, viewModel),
                          ),
                        ),
                      ],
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
                  ActiveFilterChipsBar(
                    viewModel: viewModel,
                    onClearAll: clearAll,
                  ),
                  const SizedBox(height: 8),
                  Expanded(
                    child: _CatalogBody(
                      viewModel: viewModel,
                      hasActiveFilters: hasActiveFilters,
                      onClearFilters: clearAll,
                      onOpenDetail: _openDetail,
                    ),
                  ),
                ],
              ),
            ),
          ),
        );
      },
    );
  }
}

class _CatalogGlassHeader extends StatelessWidget {
  const _CatalogGlassHeader({
    required this.total,
    required this.visibleCount,
    required this.loadedCount,
    required this.hasLocalFilters,
    required this.isLoading,
    required this.onRefresh,
    required this.themeModeController,
  });

  final int total;
  final int visibleCount;
  final int loadedCount;
  final bool hasLocalFilters;
  final bool isLoading;
  final VoidCallback onRefresh;
  final ThemeModeController? themeModeController;

  @override
  Widget build(BuildContext context) {
    final tokens = context.pokedexTokens;
    final theme = Theme.of(context);
    final showThemeLabels = MediaQuery.sizeOf(context).width >= 600;
    final borderRadius = BorderRadius.circular(
      PokedexDesignTokensData.radiusLg,
    );

    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
      child: ClipRRect(
        borderRadius: borderRadius,
        child: BackdropFilter(
          filter: ImageFilter.blur(sigmaX: 12, sigmaY: 12),
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
            decoration: BoxDecoration(
              color: tokens.surfaces.bgCard,
              borderRadius: borderRadius,
              border: Border.all(color: tokens.surfaces.borderGlass),
            ),
            child: Row(
              children: [
                const PokeballLogo(size: 32),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        'Pokédex',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: theme.textTheme.titleLarge?.copyWith(
                          fontFamily: PokedexDesignTokensData.displayFontFamily,
                          fontWeight: FontWeight.w700,
                          letterSpacing: -0.4,
                          height: 1.1,
                        ),
                      ),
                      if (hasLocalFilters && loadedCount > 0)
                        Text(
                          '$visibleCount de $loadedCount cargados',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: theme.textTheme.labelSmall?.copyWith(
                            color: tokens.surfaces.textSecondary,
                          ),
                        )
                      else if (total > 0)
                        Text(
                          '$total resultados',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: theme.textTheme.labelSmall?.copyWith(
                            color: tokens.surfaces.textSecondary,
                          ),
                        ),
                    ],
                  ),
                ),
                if (themeModeController != null) ...[
                  ListenableBuilder(
                    listenable: themeModeController!,
                    builder: (context, _) {
                      return ThemeModeSwitcher(
                        currentMode: themeModeController!.themeMode,
                        showLabels: showThemeLabels,
                        onChanged: (mode) =>
                            unawaited(themeModeController!.setThemeMode(mode)),
                      );
                    },
                  ),
                  const SizedBox(width: 4),
                ],
                IconButton(
                  tooltip: 'Recargar catálogo',
                  visualDensity: VisualDensity.compact,
                  onPressed: isLoading ? null : onRefresh,
                  icon: const Icon(Icons.refresh),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _FiltersButton extends StatelessWidget {
  const _FiltersButton({required this.activeCount, required this.onPressed});

  final int activeCount;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    final tokens = context.pokedexTokens;
    final hasActive = activeCount > 0;

    return Tooltip(
      message: 'Filtros y orden',
      child: Material(
        color: tokens.surfaces.bgCard,
        borderRadius: BorderRadius.circular(PokedexDesignTokensData.radiusMd),
        child: InkWell(
          key: const Key('catalog_filters_button'),
          onTap: onPressed,
          borderRadius: BorderRadius.circular(PokedexDesignTokensData.radiusMd),
          child: Container(
            height: 52,
            padding: const EdgeInsets.symmetric(horizontal: 14),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(
                PokedexDesignTokensData.radiusMd,
              ),
              border: Border.all(
                color: hasActive
                    ? PokedexDesignTokensData.accentBlue
                    : tokens.surfaces.borderGlass,
              ),
            ),
            child: Stack(
              clipBehavior: Clip.none,
              alignment: Alignment.center,
              children: [
                Icon(
                  Icons.tune_rounded,
                  color: hasActive
                      ? PokedexDesignTokensData.accentBlue
                      : tokens.surfaces.textPrimary,
                ),
                if (hasActive)
                  Positioned(
                    right: -8,
                    top: 6,
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 5,
                        vertical: 1,
                      ),
                      decoration: BoxDecoration(
                        color: PokedexDesignTokensData.accentRed,
                        borderRadius: BorderRadius.circular(
                          PokedexDesignTokensData.radiusFull,
                        ),
                      ),
                      child: Text(
                        '$activeCount',
                        style: const TextStyle(
                          fontSize: 10,
                          fontWeight: FontWeight.w700,
                          color: Colors.white,
                        ),
                      ),
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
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
              if (viewModel.hasMore) ...[
                const SizedBox(height: 10),
                viewModel.isLoadingMore
                    ? const CircularProgressIndicator()
                    : TextButton(
                        onPressed: viewModel.loadMore,
                        child: const Text('Cargar más'),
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
                    childAspectRatio: 0.74,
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
