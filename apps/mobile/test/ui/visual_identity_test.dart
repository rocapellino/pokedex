import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pokedex_mobile/ui/core/theme/pokedex_theme.dart';
import 'package:pokedex_mobile/ui/core/theme/pokedex_tokens.g.dart';
import 'package:pokedex_mobile/ui/core/widgets/pokeball_logo.dart';
import 'package:pokedex_mobile/ui/core/widgets/pokedex_backdrop.dart';
import 'package:pokedex_mobile/ui/core/widgets/theme_mode_switcher.dart';

void main() {
  group('PokedexTheme & PokedexDesignTokens', () {
    test(
      'expone tokens exactos de SSOT y tipografías Outfit/Space Grotesk',
      () {
        final light = PokedexTheme.light();
        final dark = PokedexTheme.dark();

        final lightTokens = light.extension<PokedexDesignTokens>();
        final darkTokens = dark.extension<PokedexDesignTokens>();

        expect(lightTokens, isNotNull);
        expect(darkTokens, isNotNull);
        expect(lightTokens!.isDark, isFalse);
        expect(darkTokens!.isDark, isTrue);

        expect(
          light.scaffoldBackgroundColor,
          PokedexDesignTokensData.light.bgPrimary,
        );
        expect(
          dark.scaffoldBackgroundColor,
          PokedexDesignTokensData.dark.bgPrimary,
        );
        expect(
          light.textTheme.bodyMedium?.fontFamily,
          PokedexDesignTokensData.bodyFontFamily,
        );
        expect(
          dark.textTheme.titleLarge?.fontFamily,
          PokedexDesignTokensData.displayFontFamily,
        );
      },
    );

    test(
      'normaliza mayúsculas, espacios y diacríticos al resolver tipos elementales',
      () {
        expect(pokemonTypeColor('fuego'), pokemonTypeColor('Fuego'));
        expect(pokemonTypeColor('Electrico'), pokemonTypeColor('Eléctrico'));
        expect(pokemonTypeColor('  dragon '), pokemonTypeColor('Dragón'));
        expect(
          pokemonTypePalette('psiquico').label,
          pokemonTypePalette('Psíquico').label,
        );
        expect(
          pokemonTypePalette('electrico').color,
          pokemonTypePalette('Eléctrico').color,
        );
      },
    );

    test('normaliza mayúsculas, espacios y diacríticos al resolver tipos elementales', () {
      expect(pokemonTypeColor('fuego'), pokemonTypeColor('Fuego'));
      expect(pokemonTypeColor('Electrico'), pokemonTypeColor('Eléctrico'));
      expect(pokemonTypeColor('  dragon '), pokemonTypeColor('Dragón'));
      expect(
        pokemonTypePalette('psiquico').label,
        pokemonTypePalette('Psíquico').label,
      );
      expect(
        pokemonTypePalette('electrico').color,
        pokemonTypePalette('Eléctrico').color,
      );
    });
  });

  group('Widgets de identidad visual', () {
    for (final (label, theme) in [
      ('claro', PokedexTheme.light()),
      ('oscuro', PokedexTheme.dark()),
    ]) {
      testWidgets(
        'renderiza backdrop, PokeballLogo y ThemeModeSwitcher en tema $label',
        (tester) async {
          ThemeMode? selectedMode;

          await tester.pumpWidget(
            MaterialApp(
              theme: theme,
              home: PokedexBackdrop(
                child: Scaffold(
                  backgroundColor: Colors.transparent,
                  body: Center(
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const PokeballLogo(size: 40),
                        const SizedBox(height: 16),
                        ThemeModeSwitcher(
                          currentMode: ThemeMode.system,
                          showLabels: true,
                          onChanged: (mode) => selectedMode = mode,
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          );
          await tester.pumpAndSettle();

          expect(find.byType(PokeballLogo), findsOneWidget);
          expect(find.byType(ThemeModeSwitcher), findsOneWidget);

          await tester.tap(find.byKey(const Key('theme_option_dark')));
          expect(selectedMode, ThemeMode.dark);

          await tester.tap(find.byKey(const Key('theme_option_light')));
          expect(selectedMode, ThemeMode.light);

          await tester.tap(find.byKey(const Key('theme_option_system')));
          expect(selectedMode, ThemeMode.system);
        },
      );
    }
  });
}
