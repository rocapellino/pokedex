/**
 * Contrato entre la especificación OpenAPI 3.1 (`docs/api/openapi.yaml`) y los tipos
 * compartidos de `@pokedex/contracts` (`packages/contracts/src/pokemon.ts`).
 * Evita deriva silenciosa entre backend, frontend y el cliente móvil Flutter en
 * `apps/mobile` (ADR-032).
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { POKEMON_CLASSIFICATIONS } from '../../../packages/contracts/src/pokemon.js';
import { ROOT_DIR } from '../../helpers/repo.js';
import { readYaml } from '../../helpers/yaml.js';

interface OpenApiSchema {
  type?: string;
  enum?: string[];
  required?: string[];
  properties?: Record<string, unknown>;
}

interface OpenApiSpec {
  openapi: string;
  info: { title: string; version: string };
  paths: Record<string, Record<string, unknown>>;
  components: { schemas: Record<string, OpenApiSchema> };
}

const OPENAPI_PATH = 'docs/api/openapi.yaml';

test('📱 OpenAPI 3.1: docs/api/openapi.yaml existe y expone las rutas públicas móviles', () => {
  assert.ok(fs.existsSync(path.join(ROOT_DIR, OPENAPI_PATH)), `${OPENAPI_PATH} debe existir`);
  const spec = readYaml<OpenApiSpec>(OPENAPI_PATH);

  assert.equal(spec.openapi, '3.1.0', 'La especificación debe declarar OpenAPI 3.1.0');
  assert.ok(spec.info?.version, 'Debe declarar info.version');

  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf-8')) as { version: string };
  assert.equal(
    spec.info.version,
    pkg.version,
    `docs/api/openapi.yaml info.version (${spec.info.version}) debe coincidir con package.json (${pkg.version})`,
  );

  for (const route of ['/pokemons', '/pokemons/{id}', '/healthz', '/readyz', '/api/v1/version']) {
    assert.ok(spec.paths[route]?.get, `OpenAPI debe exponer GET ${route}`);
  }
});

test('📱 OpenAPI 3.1: los esquemas coinciden con @pokedex/contracts', () => {
  const spec = readYaml<OpenApiSpec>(OPENAPI_PATH);
  const schemas = spec.components.schemas;

  for (const name of [
    'Pokemon',
    'PokemonCharacteristics',
    'PokemonStats',
    'MegaEvolution',
    'EvolutionNode',
    'PokemonClassification',
    'ServiceVersionResponse',
    'ErrorResponse',
  ]) {
    assert.ok(schemas[name], `Falta el esquema components.schemas.${name}`);
  }

  const pokemonProps = Object.keys(schemas.Pokemon.properties ?? {});
  for (const field of [
    'id',
    'nombre',
    'imagen',
    'tipo',
    'tipos',
    'habitat',
    'caracteristicas',
    'habilidades',
    'stats',
    'evoluciones',
    'megaevoluciones',
    'clasificacion',
  ]) {
    assert.ok(pokemonProps.includes(field), `Pokemon debe declarar la propiedad '${field}'`);
  }

  const statsProps = Object.keys(schemas.PokemonStats.properties ?? {});
  assert.deepEqual(
    statsProps.sort(),
    ['attack', 'defense', 'hp', 'sp_attack', 'sp_defense', 'speed'],
    'PokemonStats debe coincidir con las 6 estadísticas base de @pokedex/contracts',
  );

  const charProps = Object.keys(schemas.PokemonCharacteristics.properties ?? {});
  for (const field of ['peso', 'altura', 'fuerza', 'edad', 'categoria', 'descripcion', 'habitat']) {
    assert.ok(charProps.includes(field), `PokemonCharacteristics debe declarar '${field}'`);
  }

  const megaProps = Object.keys(schemas.MegaEvolution.properties ?? {});
  for (const field of ['clave', 'nombre', 'imagen', 'tipos', 'habilidades', 'stats', 'peso', 'altura']) {
    assert.ok(megaProps.includes(field), `MegaEvolution debe declarar '${field}'`);
  }

  const evoProps = Object.keys(schemas.EvolutionNode.properties ?? {});
  for (const field of ['id', 'nombre', 'etapa', 'metodo', 'imagen', 'evolves_to', 'evoluciones']) {
    assert.ok(evoProps.includes(field), `EvolutionNode debe declarar '${field}'`);
  }

  assert.deepEqual(
    [...(schemas.PokemonClassification.enum ?? [])].sort(),
    [...POKEMON_CLASSIFICATIONS].sort(),
    'PokemonClassification en OpenAPI debe coincidir con POKEMON_CLASSIFICATIONS de @pokedex/contracts',
  );
});
