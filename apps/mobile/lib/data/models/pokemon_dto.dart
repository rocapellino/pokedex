import '../../domain/models/pokemon.dart';

/// Parsea una respuesta JSON de `GET /pokemons` o `GET /pokemons/:id`
/// conforme al esquema `docs/api/openapi.yaml`.
Pokemon parsePokemon(Map<String, dynamic> json) {
  final characteristicsMap = _asMap(json['caracteristicas']);
  final statsMap = _asMap(json['stats']);
  final habitat =
      _asOptionalString(json['habitat']) ??
      _asOptionalString(characteristicsMap['habitat']);
  final primaryType = _asString(json['tipo'], fallback: 'Normal');
  final rawTypes = _asStringList(json['tipos']);
  final types = rawTypes.isEmpty ? [primaryType] : rawTypes;

  return Pokemon(
    id: _asInt(json['id']),
    name: _asString(json['nombre']),
    imageUrl: _asString(json['imagen']),
    primaryType: primaryType,
    types: types,
    habitat: habitat,
    characteristics: PokemonCharacteristics(
      weightKg: _asDouble(characteristicsMap['peso'] ?? json['peso']),
      heightMeters: _asDouble(characteristicsMap['altura'] ?? json['altura']),
      power: _asDouble(characteristicsMap['fuerza'] ?? json['fuerza']),
      age: _asOptionalInt(characteristicsMap['edad'] ?? json['edad']),
      category: _asOptionalString(characteristicsMap['categoria']),
      description: _asOptionalString(characteristicsMap['descripcion']),
      habitat: habitat,
    ),
    abilities: _asStringList(json['habilidades']),
    stats: statsMap.isEmpty ? null : parsePokemonStats(statsMap),
    evolutions: parseEvolutions(json['evoluciones']),
    megaEvolutions: _parseMegaEvolutions(json['megaevoluciones']),
    classification: PokemonClassification.fromApiValue(
      _asOptionalString(json['clasificacion']),
    ),
  );
}

/// Parsea las 6 estadísticas base de combate.
PokemonStats parsePokemonStats(Map<String, dynamic> json) {
  return PokemonStats(
    hp: _asInt(json['hp']),
    attack: _asInt(json['attack']),
    defense: _asInt(json['defense']),
    spAttack: _asInt(json['sp_attack']),
    spDefense: _asInt(json['sp_defense']),
    speed: _asInt(json['speed']),
  );
}

/// Parsea `evoluciones` admitiendo tanto lista plana (`List`) como objeto
/// con árbol (`{ arbol: EvolutionNode, es_ramificada: bool }`).
List<EvolutionNode> parseEvolutions(Object? raw) {
  if (raw is List) {
    return raw
        .whereType<Map<Object?, Object?>>()
        .map((entry) => _parseEvolutionNode(entry.cast<String, dynamic>()))
        .toList(growable: false);
  }

  if (raw is Map<Object?, Object?>) {
    final map = raw.cast<String, dynamic>();
    final tree = map['arbol'];
    if (tree is Map<Object?, Object?>) {
      return [_parseEvolutionNode(tree.cast<String, dynamic>())];
    }
  }

  return const [];
}

EvolutionNode _parseEvolutionNode(Map<String, dynamic> json) {
  final nestedRaw = json['evolves_to'] ?? json['evoluciones'];
  final nested = nestedRaw is List
      ? nestedRaw
            .whereType<Map<Object?, Object?>>()
            .map((entry) => _parseEvolutionNode(entry.cast<String, dynamic>()))
            .toList(growable: false)
      : const <EvolutionNode>[];

  return EvolutionNode(
    id: _asInt(json['id']),
    name: _asString(json['nombre']),
    stage: _asOptionalString(json['etapa']),
    method: _asOptionalString(json['metodo']),
    imageUrl: _asOptionalString(json['imagen']),
    evolvesTo: nested,
  );
}

List<MegaEvolution> _parseMegaEvolutions(Object? raw) {
  if (raw is! List) return const [];

  return raw
      .whereType<Map<Object?, Object?>>()
      .map((entry) {
        final map = entry.cast<String, dynamic>();
        return MegaEvolution(
          key: _asString(map['clave']),
          name: _asString(map['nombre']),
          imageUrl: _asString(map['imagen']),
          types: _asStringList(map['tipos']),
          abilities: _asStringList(map['habilidades']),
          stats: parsePokemonStats(_asMap(map['stats'])),
          weightKg: _asDouble(map['peso']),
          heightMeters: _asDouble(map['altura']),
        );
      })
      .toList(growable: false);
}

Map<String, dynamic> _asMap(Object? value) {
  if (value is Map<String, dynamic>) return value;
  if (value is Map<Object?, Object?>) return value.cast<String, dynamic>();
  return const {};
}

String _asString(Object? value, {String fallback = ''}) {
  if (value is String) return value.trim();
  return fallback;
}

String? _asOptionalString(Object? value) {
  if (value is! String) return null;
  final trimmed = value.trim();
  return trimmed.isEmpty ? null : trimmed;
}

List<String> _asStringList(Object? value) {
  if (value is! List) return const [];
  return value
      .whereType<String>()
      .map((entry) => entry.trim())
      .where((entry) => entry.isNotEmpty)
      .toList(growable: false);
}

int _asInt(Object? value) {
  if (value is int) return value;
  if (value is num) return value.toInt();
  if (value is String) return int.tryParse(value.trim()) ?? 0;
  return 0;
}

int? _asOptionalInt(Object? value) {
  if (value == null) return null;
  if (value is int) return value;
  if (value is num) return value.toInt();
  if (value is String) return int.tryParse(value.trim());
  return null;
}

double _asDouble(Object? value) {
  if (value is double) return value;
  if (value is num) return value.toDouble();
  if (value is String) return double.tryParse(value.trim()) ?? 0.0;
  return 0.0;
}
