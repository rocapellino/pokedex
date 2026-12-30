import 'dart:async';

import 'package:flutter/material.dart';

import '../../../core/theme/pokedex_theme.dart';
import '../view_models/catalog_view_model.dart';

/// Barra horizontal de chips removibles para los filtros y orden activos.
class ActiveFilterChipsBar extends StatelessWidget {
  const ActiveFilterChipsBar({
    super.key,
    required this.viewModel,
    required this.onClearAll,
  });

  final CatalogViewModel viewModel;
  final VoidCallback onClearAll;

  @override
  Widget build(BuildContext context) {
    final chips = <Widget>[];
    final tokens = context.pokedexTokens;

    if (viewModel.selectedType != null) {
      final type = viewModel.selectedType!;
      chips.add(
        InputChip(
          key: const Key('active_chip_type'),
          avatar: CircleAvatar(
            radius: 5,
            backgroundColor: pokemonTypeColor(type),
          ),
          label: Text('Tipo: $type'),
          deleteIcon: const Icon(Icons.close, size: 16),
          onDeleted: () => unawaited(viewModel.selectType(null)),
        ),
      );
    }

    if (viewModel.selectedGeneration != null) {
      chips.add(
        InputChip(
          key: const Key('active_chip_generation'),
          label: Text('Gen ${viewModel.selectedGeneration}'),
          deleteIcon: const Icon(Icons.close, size: 16),
          onDeleted: () => viewModel.selectGeneration(null),
        ),
      );
    }

    if (viewModel.selectedClassification != null) {
      chips.add(
        InputChip(
          key: const Key('active_chip_classification'),
          label: Text(viewModel.selectedClassification!.label),
          deleteIcon: const Icon(Icons.close, size: 16),
          onDeleted: () => viewModel.selectClassification(null),
        ),
      );
    }

    if (viewModel.onlyMega) {
      chips.add(
        InputChip(
          key: const Key('active_chip_mega'),
          label: const Text('Solo Mega'),
          deleteIcon: const Icon(Icons.close, size: 16),
          onDeleted: () => viewModel.setOnlyMega(false),
        ),
      );
    }

    if (viewModel.hasCustomSort) {
      final arrow = viewModel.sortAscending ? '↑' : '↓';
      chips.add(
        InputChip(
          key: const Key('active_chip_sort'),
          label: Text('Orden: ${viewModel.sortKey.label} $arrow'),
          deleteIcon: const Icon(Icons.close, size: 16),
          onDeleted: viewModel.resetSort,
        ),
      );
    }

    if (chips.isEmpty) {
      return const SizedBox.shrink();
    }

    return Padding(
      padding: const EdgeInsets.only(top: 6),
      child: SizedBox(
        height: 38,
        child: SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsets.symmetric(horizontal: 16),
          child: Row(
            children: [
              for (var i = 0; i < chips.length; i++) ...[
                if (i > 0) const SizedBox(width: 8),
                chips[i],
              ],
              const SizedBox(width: 4),
              TextButton(
                key: const Key('active_filters_clear_all'),
                onPressed: onClearAll,
                style: TextButton.styleFrom(
                  visualDensity: VisualDensity.compact,
                  foregroundColor: tokens.surfaces.textSecondary,
                ),
                child: const Text('Limpiar'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
