import 'package:flutter/foundation.dart';

/// Clasificación especial de una especie según el catálogo oficial.
enum PokemonClassification {
  legendary('legendario', 'Legendario'),
  mythical('mitico', 'Mítico');

  const PokemonClassification(this.apiValue, this.label);

  final String apiValue;
  final String label;

  /// Convierte el valor textual del contrato API en enum, o `null` si no aplica.
  static PokemonClassification? fromApiValue(String? value) {
    if (value == null) return null;
    final normalized = value.trim().toLowerCase().replaceAll('í', 'i');
    for (final entry in PokemonClassification.values) {
      if (entry.apiValue == normalized) return entry;
    }
    return null;
  }
}

/// Estadísticas base de combate de un Pokémon o megaevolución.
@immutable
final class PokemonStats {
  const PokemonStats({
    required this.hp,
    required this.attack,
    required this.defense,
    required this.spAttack,
    required this.spDefense,
    required this.speed,
  });

  final int hp;
  final int attack;
  final int defense;
  final int spAttack;
  final int spDefense;
  final int speed;

  int get total => hp + attack + defense + spAttack + spDefense + speed;

  @override
  bool operator ==(Object other) =>
      identical(this, other) ||
      other is PokemonStats &&
          hp == other.hp &&
          attack == other.attack &&
          defense == other.defense &&
          spAttack == other.spAttack &&
          spDefense == other.spDefense &&
          speed == other.speed;

  @override
  int get hashCode =>
      Object.hash(hp, attack, defense, spAttack, spDefense, speed);
}

/// Características físicas y descriptivas de un Pokémon.
@immutable
final class PokemonCharacteristics {
  const PokemonCharacteristics({
    required this.weightKg,
    required this.heightMeters,
    required this.power,
    this.age,
    this.category,
    this.description,
    this.habitat,
  });

  final double weightKg;
  final double heightMeters;
  final double power;
  final int? age;
  final String? category;
  final String? description;
  final String? habitat;

  @override
  bool operator ==(Object other) =>
      identical(this, other) ||
      other is PokemonCharacteristics &&
          weightKg == other.weightKg &&
          heightMeters == other.heightMeters &&
          power == other.power &&
          age == other.age &&
          category == other.category &&
          description == other.description &&
          habitat == other.habitat;

  @override
  int get hashCode => Object.hash(
    weightKg,
    heightMeters,
    power,
    age,
    category,
    description,
    habitat,
  );
}

/// Nodo de una cadena o árbol evolutivo.
@immutable
final class EvolutionNode {
  const EvolutionNode({
    required this.id,
    required this.name,
    this.stage,
    this.method,
    this.imageUrl,
    this.evolvesTo = const [],
  });

  final int id;
  final String name;
  final String? stage;
  final String? method;
  final String? imageUrl;
  final List<EvolutionNode> evolvesTo;

  @override
  bool operator ==(Object other) =>
      identical(this, other) ||
      other is EvolutionNode &&
          id == other.id &&
          name == other.name &&
          stage == other.stage &&
          method == other.method &&
          imageUrl == other.imageUrl &&
          listEquals(evolvesTo, other.evolvesTo);

  @override
  int get hashCode =>
      Object.hash(id, name, stage, method, imageUrl, Object.hashAll(evolvesTo));
}

/// Megaevolución asociada a una especie base.
@immutable
final class MegaEvolution {
  const MegaEvolution({
    required this.key,
    required this.name,
    required this.imageUrl,
    required this.types,
    required this.abilities,
    required this.stats,
    required this.weightKg,
    required this.heightMeters,
  });

  final String key;
  final String name;
  final String imageUrl;
  final List<String> types;
  final List<String> abilities;
  final PokemonStats stats;
  final double weightKg;
  final double heightMeters;

  @override
  bool operator ==(Object other) =>
      identical(this, other) ||
      other is MegaEvolution &&
          key == other.key &&
          name == other.name &&
          imageUrl == other.imageUrl &&
          listEquals(types, other.types) &&
          listEquals(abilities, other.abilities) &&
          stats == other.stats &&
          weightKg == other.weightKg &&
          heightMeters == other.heightMeters;

  @override
  int get hashCode => Object.hash(
    key,
    name,
    imageUrl,
    Object.hashAll(types),
    Object.hashAll(abilities),
    stats,
    weightKg,
    heightMeters,
  );
}

/// Modelo inmutable de dominio para una entrada del catálogo Pokédex.
@immutable
final class Pokemon {
  const Pokemon({
    required this.id,
    required this.name,
    required this.imageUrl,
    required this.primaryType,
    required this.characteristics,
    required this.abilities,
    this.types = const [],
    this.habitat,
    this.stats,
    this.evolutions = const [],
    this.megaEvolutions = const [],
    this.classification,
  });

  final int id;
  final String name;
  final String imageUrl;
  final String primaryType;
  final List<String> types;
  final String? habitat;
  final PokemonCharacteristics characteristics;
  final List<String> abilities;
  final PokemonStats? stats;
  final List<EvolutionNode> evolutions;
  final List<MegaEvolution> megaEvolutions;
  final PokemonClassification? classification;

  /// Lista deduplicada de tipos garantizando al menos [primaryType].
  List<String> get allTypes {
    final source = types.isEmpty ? [primaryType] : types;
    final seen = <String>{};
    final result = <String>[];
    for (final raw in source) {
      final cleaned = raw.trim();
      if (cleaned.isNotEmpty && seen.add(cleaned)) {
        result.add(cleaned);
      }
    }
    return result.isEmpty ? [primaryType] : result;
  }

  /// Identificador formateado con cuatro dígitos (`#0001`).
  String get formattedId => '#${id.toString().padLeft(4, '0')}';

  /// Generación Pokémon (1 a 9) según los límites del catálogo web.
  int get generation {
    if (id <= 151) return 1;
    if (id <= 251) return 2;
    if (id <= 386) return 3;
    if (id <= 493) return 4;
    if (id <= 649) return 5;
    if (id <= 721) return 6;
    if (id <= 809) return 7;
    if (id <= 905) return 8;
    return 9;
  }

  /// Indica si la especie posee al menos una megaevolución registrada.
  bool get hasMegaEvolution => megaEvolutions.isNotEmpty;

  @override
  bool operator ==(Object other) =>
      identical(this, other) ||
      other is Pokemon &&
          id == other.id &&
          name == other.name &&
          imageUrl == other.imageUrl &&
          primaryType == other.primaryType &&
          listEquals(types, other.types) &&
          habitat == other.habitat &&
          characteristics == other.characteristics &&
          listEquals(abilities, other.abilities) &&
          stats == other.stats &&
          listEquals(evolutions, other.evolutions) &&
          listEquals(megaEvolutions, other.megaEvolutions) &&
          classification == other.classification;

  @override
  int get hashCode => Object.hash(
    id,
    name,
    imageUrl,
    primaryType,
    Object.hashAll(types),
    habitat,
    characteristics,
    Object.hashAll(abilities),
    stats,
    Object.hashAll(evolutions),
    Object.hashAll(megaEvolutions),
    classification,
  );
}

/// Página de resultados devuelta por el catálogo público.
@immutable
final class PokemonPage {
  const PokemonPage({
    required this.items,
    required this.total,
    required this.offset,
    required this.limit,
  });

  final List<Pokemon> items;
  final int total;
  final int offset;
  final int limit;

  bool get hasMore => offset + items.length < total;
}
