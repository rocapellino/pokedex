import 'dart:async';
import 'dart:ui';

import 'package:flutter/material.dart';

import '../../../../domain/models/pokemon.dart';
import '../../../core/theme/pokedex_theme.dart';
import '../../../core/theme/pokedex_tokens.g.dart';
import '../view_models/catalog_view_model.dart';

/// Muestra el *bottom sheet* glass de filtros avanzados y ordenamiento.
Future<void> showCatalogFiltersSheet(
  BuildContext context,
  CatalogViewModel viewModel,
) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: Colors.transparent,
    builder: (_) => CatalogFiltersSheet(viewModel: viewModel),
  );
}

/// Panel modal inferior para configurar ordenamiento, generación, clasificación,
/// megaevolución y tipo elemental.
class CatalogFiltersSheet extends StatefulWidget {
  const CatalogFiltersSheet({super.key, required this.viewModel});

  final CatalogViewModel viewModel;

  @override
  State<CatalogFiltersSheet> createState() => _CatalogFiltersSheetState();
}

class _CatalogFiltersSheetState extends State<CatalogFiltersSheet> {
  late String? _draftType;
  late int? _draftGeneration;
  late PokemonClassification? _draftClassification;
  late bool _draftOnlyMega;
  late CatalogSortKey _draftSortKey;
  late bool _draftSortAscending;

  @override
  void initState() {
    super.initState();
    final vm = widget.viewModel;
    _draftType = vm.selectedType;
    _draftGeneration = vm.selectedGeneration;
    _draftClassification = vm.selectedClassification;
    _draftOnlyMega = vm.onlyMega;
    _draftSortKey = vm.sortKey;
    _draftSortAscending = vm.sortAscending;
  }

  void _resetDraft() {
    setState(() {
      _draftType = null;
      _draftGeneration = null;
      _draftClassification = null;
      _draftOnlyMega = false;
      _draftSortKey = CatalogSortKey.id;
      _draftSortAscending = true;
    });
  }

  void _applyAndClose() {
    unawaited(
      widget.viewModel.applyFilters(
        type: _draftType,
        clearType: _draftType == null,
        generation: _draftGeneration,
        clearGeneration: _draftGeneration == null,
        classification: _draftClassification,
        clearClassification: _draftClassification == null,
        onlyMega: _draftOnlyMega,
        sortKey: _draftSortKey,
        sortAscending: _draftSortAscending,
      ),
    );
    Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    final tokens = context.pokedexTokens;
    final theme = Theme.of(context);
    final maxHeight = MediaQuery.sizeOf(context).height * 0.85;
    final topRadius = const BorderRadius.vertical(top: Radius.circular(24));

    return ConstrainedBox(
      constraints: BoxConstraints(maxHeight: maxHeight),
      child: ClipRRect(
        borderRadius: topRadius,
        child: BackdropFilter(
          filter: ImageFilter.blur(sigmaX: 16, sigmaY: 16),
          child: Container(
            decoration: BoxDecoration(
              color: tokens.surfaces.bgSecondary.withValues(alpha: 0.94),
              borderRadius: topRadius,
              border: Border(
                top: BorderSide(color: tokens.surfaces.borderGlass),
              ),
            ),
            child: SafeArea(
              top: false,
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const SizedBox(height: 10),
                  Container(
                    width: 40,
                    height: 4,
                    decoration: BoxDecoration(
                      color: tokens.surfaces.borderGlass,
                      borderRadius: BorderRadius.circular(
                        PokedexDesignTokensData.radiusFull,
                      ),
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(20, 14, 12, 8),
                    child: Row(
                      children: [
                        Expanded(
                          child: Text(
                            'Filtros y orden',
                            style: theme.textTheme.titleLarge?.copyWith(
                              fontFamily:
                                  PokedexDesignTokensData.displayFontFamily,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                        IconButton(
                          tooltip: 'Cerrar',
                          onPressed: () => Navigator.of(context).pop(),
                          icon: const Icon(Icons.close),
                        ),
                      ],
                    ),
                  ),
                  Divider(height: 1, color: tokens.surfaces.borderGlass),
                  Flexible(
                    child: SingleChildScrollView(
                      padding: const EdgeInsets.fromLTRB(20, 16, 20, 16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              const _SectionLabel(label: 'Ordenar por'),
                              TextButton.icon(
                                key: const Key('sort_direction_toggle'),
                                onPressed: () {
                                  setState(() {
                                    _draftSortAscending = !_draftSortAscending;
                                  });
                                },
                                icon: Icon(
                                  _draftSortAscending
                                      ? Icons.arrow_upward_rounded
                                      : Icons.arrow_downward_rounded,
                                  size: 16,
                                ),
                                label: Text(
                                  _draftSortAscending
                                      ? 'Ascendente'
                                      : 'Descendente',
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 6),
                          Wrap(
                            spacing: 8,
                            runSpacing: 8,
                            children: [
                              for (final key in CatalogSortKey.values)
                                ChoiceChip(
                                  key: Key('sort_chip_${key.name}'),
                                  label: Text(key.label),
                                  selected: _draftSortKey == key,
                                  onSelected: (_) {
                                    setState(() {
                                      if (_draftSortKey != key) {
                                        _draftSortKey = key;
                                        _draftSortAscending =
                                            key.defaultAscending;
                                      }
                                    });
                                  },
                                ),
                            ],
                          ),
                          const SizedBox(height: 20),
                          const _SectionLabel(label: 'Generación'),
                          const SizedBox(height: 8),
                          Wrap(
                            spacing: 8,
                            runSpacing: 8,
                            children: [
                              for (var gen = 1; gen <= 9; gen++)
                                FilterChip(
                                  key: Key('gen_chip_$gen'),
                                  label: Text('Gen $gen'),
                                  selected: _draftGeneration == gen,
                                  onSelected: (selected) {
                                    setState(() {
                                      _draftGeneration = selected ? gen : null;
                                    });
                                  },
                                ),
                            ],
                          ),
                          const SizedBox(height: 20),
                          const _SectionLabel(
                            label: 'Clasificación y especiales',
                          ),
                          const SizedBox(height: 8),
                          Wrap(
                            spacing: 8,
                            runSpacing: 8,
                            children: [
                              FilterChip(
                                key: const Key('class_chip_legendary'),
                                label: const Text('Legendario'),
                                selected:
                                    _draftClassification ==
                                    PokemonClassification.legendary,
                                onSelected: (selected) {
                                  setState(() {
                                    _draftClassification = selected
                                        ? PokemonClassification.legendary
                                        : null;
                                  });
                                },
                              ),
                              FilterChip(
                                key: const Key('class_chip_mythical'),
                                label: const Text('Mítico'),
                                selected:
                                    _draftClassification ==
                                    PokemonClassification.mythical,
                                onSelected: (selected) {
                                  setState(() {
                                    _draftClassification = selected
                                        ? PokemonClassification.mythical
                                        : null;
                                  });
                                },
                              ),
                              FilterChip(
                                key: const Key('filter_chip_mega'),
                                label: const Text('Solo con Megaevolución'),
                                selected: _draftOnlyMega,
                                onSelected: (selected) {
                                  setState(() {
                                    _draftOnlyMega = selected;
                                  });
                                },
                              ),
                            ],
                          ),
                          const SizedBox(height: 20),
                          const _SectionLabel(label: 'Tipo elemental'),
                          const SizedBox(height: 8),
                          Wrap(
                            spacing: 8,
                            runSpacing: 8,
                            children: [
                              for (final type in supportedPokemonTypes)
                                FilterChip(
                                  key: Key('sheet_type_chip_$type'),
                                  avatar: CircleAvatar(
                                    radius: 5,
                                    backgroundColor: pokemonTypeColor(type),
                                  ),
                                  label: Text(type),
                                  selected: _draftType == type,
                                  onSelected: (selected) {
                                    setState(() {
                                      _draftType = selected ? type : null;
                                    });
                                  },
                                ),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ),
                  Divider(height: 1, color: tokens.surfaces.borderGlass),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(20, 12, 20, 16),
                    child: Row(
                      children: [
                        Expanded(
                          child: OutlinedButton(
                            key: const Key('filters_reset_button'),
                            onPressed: _resetDraft,
                            child: const Text('Limpiar todo'),
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: FilledButton(
                            key: const Key('filters_apply_button'),
                            onPressed: _applyAndClose,
                            child: const Text('Aplicar'),
                          ),
                        ),
                      ],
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

class _SectionLabel extends StatelessWidget {
  const _SectionLabel({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    return Text(
      label,
      style: Theme.of(context).textTheme.titleSmall?.copyWith(
        fontFamily: PokedexDesignTokensData.displayFontFamily,
        fontWeight: FontWeight.w700,
      ),
    );
  }
}
