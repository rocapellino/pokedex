import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePositivePokemonId } from '../../../apps/backend/src/routes/pokemons.js';

test('🛡️ AUD-APP-ID-001: parsePositivePokemonId acepta únicamente enteros positivos estrictos', () => {
  assert.equal(parsePositivePokemonId('1'), 1);
  assert.equal(parsePositivePokemonId('25'), 25);
  assert.equal(parsePositivePokemonId('1025'), 1025);

  assert.equal(parsePositivePokemonId('0'), null);
  assert.equal(parsePositivePokemonId('-1'), null);
  assert.equal(parsePositivePokemonId('-25'), null);
  assert.equal(parsePositivePokemonId('25abc'), null);
  assert.equal(parsePositivePokemonId('25;drop'), null);
  assert.equal(parsePositivePokemonId('1.5'), null);
  assert.equal(parsePositivePokemonId(' 25'), null);
  assert.equal(parsePositivePokemonId('25 '), null);
  assert.equal(parsePositivePokemonId(''), null);
  assert.equal(parsePositivePokemonId(undefined), null);
  assert.equal(parsePositivePokemonId(null), null);
  assert.equal(parsePositivePokemonId(['25']), null);
  assert.equal(parsePositivePokemonId('999999999999999999999999'), null);
});
