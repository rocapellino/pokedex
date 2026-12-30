import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pokedex_mobile/domain/models/pokemon.dart';
import 'package:pokedex_mobile/ui/core/theme/pokedex_theme.dart';
import 'package:pokedex_mobile/ui/core/theme/pokedex_tokens.g.dart';
import 'package:pokedex_mobile/ui/core/widgets/pokemon_type_badge.dart';
import 'package:pokedex_mobile/ui/features/catalog/views/pokemon_card.dart';

Pokemon _samplePokemon({
  int id = 6,
  String name = 'Charizard',
  String primaryType = 'Fuego',
  List<String> types = const ['Fuego', 'Volador'],
  List<MegaEvolution> megas = const [],
  PokemonClassification? classification,
}) {
  return Pokemon(
    id: id,
    name: name,
    imageUrl: 'https://example.com/$id.png',
    primaryType: primaryType,
    types: types,
    characteristics: const PokemonCharacteristics(
      weightKg: 90.5,
      heightMeters: 1.7,
      power: 109,
    ),
    abilities: const ['Mar Llamas'],
    megaEvolutions: megas,
    classification: classification,
  );
}

void main() {
  group('Dominio y helpers visuales', () {
    test('calcula la generación correcta en los 9 rangos oficiales', () {
      const cases = <(int, int)>[
        (1, 1),
        (151, 1),
        (152, 2),
        (251, 2),
        (252, 3),
        (386, 3),
        (387, 4),
        (493, 4),
        (494, 5),
        (649, 5),
        (650, 6),
        (721, 6),
        (722, 7),
        (809, 7),
        (810, 8),
        (905, 8),
        (906, 9),
      ];
      for (final (id, expectedGen) in cases) {
        expect(
          _samplePokemon(id: id).generation,
          expectedGen,
          reason: 'id=$id',
        );
      }
    });

    test('statTierColor asigna los 4 tiers exactos de la SSOT', () {
      expect(statTierColor(40), PokedexDesignTokensData.statTierLowColor);
      expect(statTierColor(50), PokedexDesignTokensData.statTierMidColor);
      expect(statTierColor(79), PokedexDesignTokensData.statTierMidColor);
      expect(statTierColor(80), PokedexDesignTokensData.statTierHighColor);
      expect(statTierColor(109), PokedexDesignTokensData.statTierHighColor);
      expect(statTierColor(110), PokedexDesignTokensData.statTierTopColor);
    });
  });

  group('PokemonCard', () {
    final megaSample = const MegaEvolution(
      key: 'charizard-mega-x',
      name: 'Mega Charizard X',
      imageUrl: 'https://example.com/mega-x.png',
      types: ['Fuego', 'Dragón'],
      abilities: ['Garra Dura'],
      stats: PokemonStats(
        hp: 78,
        attack: 130,
        defense: 111,
        spAttack: 130,
        spDefense: 85,
        speed: 100,
      ),
      weightKg: 110.5,
      heightMeters: 1.7,
    );

    for (final (label, theme) in [
      ('claro', PokedexTheme.light()),
      ('oscuro', PokedexTheme.dark()),
    ]) {
      testWidgets(
        'renderiza sin overflow en 360x640 (tema $label) con badges sólidos WCAG',
        (tester) async {
          tester.view.physicalSize = const Size(360, 640);
          tester.view.devicePixelRatio = 1.0;
          addTearDown(() {
            tester.view.resetPhysicalSize();
            tester.view.resetDevicePixelRatio();
          });

          var tapped = false;
          final pokemon = _samplePokemon(
            megas: [megaSample],
            classification: PokemonClassification.legendary,
          );

          await tester.pumpWidget(
            MaterialApp(
              theme: theme,
              home: Scaffold(
                body: Padding(
                  padding: const EdgeInsets.all(16),
                  child: GridView.count(
                    crossAxisCount: 2,
                    crossAxisSpacing: 12,
                    mainAxisSpacing: 12,
                    childAspectRatio: 0.74,
                    children: [
                      PokemonCard(pokemon: pokemon, onTap: () => tapped = true),
                    ],
                  ),
                ),
              ),
            ),
          );
          await tester.pumpAndSettle();

          expect(tester.takeException(), isNull);
          expect(find.text('#0006'), findsOneWidget);
          expect(find.text('Gen 1'), findsOneWidget);
          expect(find.text('Mega'), findsOneWidget);
          expect(find.text('Legendario'), findsOneWidget);
          expect(find.byType(Hero), findsOneWidget);
          expect(find.byType(PokemonTypeBadge), findsNWidgets(2));

          final firePalette = pokemonTypePalette('Fuego');
          final fireBadgeText = tester.widget<Text>(find.text('Fuego'));
          expect(fireBadgeText.style?.color, firePalette.fg);

          await tester.tap(find.byType(PokemonCard));
          expect(tapped, isTrue);
        },
      );
    }
  });
}
