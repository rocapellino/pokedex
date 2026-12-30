import 'package:flutter/material.dart';

import '../theme/pokedex_theme.dart';
import '../theme/pokedex_tokens.g.dart';

/// Selector cápsula `Claro` / `Oscuro` / `Sistema` equivalente al switcher de la web.
class ThemeModeSwitcher extends StatelessWidget {
  const ThemeModeSwitcher({
    super.key,
    required this.currentMode,
    required this.onChanged,
    this.showLabels = false,
  });

  final ThemeMode currentMode;
  final ValueChanged<ThemeMode> onChanged;
  final bool showLabels;

  @override
  Widget build(BuildContext context) {
    final tokens = context.pokedexTokens;

    return Container(
      padding: const EdgeInsets.all(3),
      decoration: BoxDecoration(
        color: tokens.surfaces.bgGlass,
        borderRadius: BorderRadius.circular(PokedexDesignTokensData.radiusFull),
        border: Border.all(color: tokens.surfaces.borderGlass),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          _ThemeOptionButton(
            mode: ThemeMode.light,
            selected: currentMode == ThemeMode.light,
            icon: Icons.light_mode_rounded,
            label: 'Claro',
            semanticLabel: 'Modo Claro',
            showLabel: showLabels,
            onTap: () => onChanged(ThemeMode.light),
          ),
          const SizedBox(width: 2),
          _ThemeOptionButton(
            mode: ThemeMode.dark,
            selected: currentMode == ThemeMode.dark,
            icon: Icons.dark_mode_rounded,
            label: 'Oscuro',
            semanticLabel: 'Modo Oscuro',
            showLabel: showLabels,
            onTap: () => onChanged(ThemeMode.dark),
          ),
          const SizedBox(width: 2),
          _ThemeOptionButton(
            mode: ThemeMode.system,
            selected: currentMode == ThemeMode.system,
            icon: Icons.desktop_windows_rounded,
            label: 'Sistema',
            semanticLabel: 'Igual al Sistema',
            showLabel: showLabels,
            onTap: () => onChanged(ThemeMode.system),
          ),
        ],
      ),
    );
  }
}

class _ThemeOptionButton extends StatelessWidget {
  const _ThemeOptionButton({
    required this.mode,
    required this.selected,
    required this.icon,
    required this.label,
    required this.semanticLabel,
    required this.showLabel,
    required this.onTap,
  });

  final ThemeMode mode;
  final bool selected;
  final IconData icon;
  final String label;
  final String semanticLabel;
  final bool showLabel;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final tokens = context.pokedexTokens;
    final foreground = selected
        ? tokens.themeSwitchActiveFg
        : tokens.surfaces.textSecondary;

    return Semantics(
      button: true,
      selected: selected,
      label: semanticLabel,
      child: Tooltip(
        message: semanticLabel,
        child: Material(
          color: selected ? tokens.themeSwitchActiveBg : Colors.transparent,
          borderRadius: BorderRadius.circular(
            PokedexDesignTokensData.radiusFull,
          ),
          elevation: selected ? 1 : 0,
          shadowColor: Colors.black.withValues(alpha: 0.25),
          child: InkWell(
            key: Key('theme_option_${mode.name}'),
            borderRadius: BorderRadius.circular(
              PokedexDesignTokensData.radiusFull,
            ),
            onTap: onTap,
            child: ConstrainedBox(
              constraints: const BoxConstraints(minWidth: 36, minHeight: 36),
              child: Padding(
                padding: EdgeInsets.symmetric(
                  horizontal: showLabel ? 10 : 8,
                  vertical: 6,
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Icon(icon, size: 16, color: foreground),
                    if (showLabel) ...[
                      const SizedBox(width: 5),
                      Text(
                        label,
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                          color: foreground,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
