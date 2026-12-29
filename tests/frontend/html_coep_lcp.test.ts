import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Pokemon } from '@pokedex/contracts';
import { renderPokemonCard } from '../../apps/frontend/src/components/pokemon-card.js';
import { renderDetailModalContent } from '../../apps/frontend/src/components/modal-detail.js';
import { renderTableRows } from '../../apps/frontend/src/components/admin-table.js';

const samplePokemon: Pokemon = {
  id: 25,
  nombre: 'Pikachu',
  tipo: 'Eléctrico',
  tipos: ['Eléctrico'],
  fuerza: 55,
  imagen: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/25.png',
  habilidades: ['Electricidad Estática'],
  caracteristicas: {
    altura: 0.4,
    peso: 6.0,
    fuerza: 55,
    categoria: 'Ratón',
    habitat: 'Bosque',
    descripcion: 'Almacena electricidad en sus mejillas.',
  },
  stats: {
    hp: 35,
    attack: 55,
    defense: 40,
    sp_attack: 50,
    sp_defense: 50,
    speed: 90,
  },
  evoluciones: [],
};

test('🖼️ AUD-APP-COEP-001: modal de detalle y tabla backoffice incluyen crossorigin="anonymous" en sus <img>', () => {
  const modalHtml = renderDetailModalContent(samplePokemon, [samplePokemon]).toString();
  const artworkTag = modalHtml.match(/<img[^>]*class="pokedex-artwork-img"[^>]*>/)?.[0];
  assert.ok(artworkTag, 'debe renderizar la imagen principal del modal');
  assert.ok(artworkTag.includes('crossorigin="anonymous"'), 'modal-detail debe incluir crossorigin="anonymous"');

  const tableHtml = renderTableRows([samplePokemon]).toString();
  const avatarTag = tableHtml.match(/<img[^>]*class="table-avatar"[^>]*>/)?.[0];
  assert.ok(avatarTag, 'debe renderizar el avatar de la tabla');
  assert.ok(avatarTag.includes('crossorigin="anonymous"'), 'admin-table debe incluir crossorigin="anonymous"');
});

test('⚡ AUD-APP-LCP-001: pokemon-card emite fetchpriority="high" sin escapar cuando priority=true', () => {
  const priorityHtml = renderPokemonCard(samplePokemon, { priority: true }).toString();
  assert.ok(priorityHtml.includes('fetchpriority="high"'), 'debe emitir fetchpriority="high" literal');
  assert.ok(!priorityHtml.includes('fetchpriority=&quot;high&quot;'), 'no debe escapar las comillas de fetchpriority');
  assert.ok(priorityHtml.includes('loading="eager"'), 'debe usar loading="eager" para LCP');
  assert.ok(priorityHtml.includes('crossorigin="anonymous"'), 'debe incluir crossorigin="anonymous"');

  const lazyHtml = renderPokemonCard(samplePokemon, { priority: false }).toString();
  assert.ok(!lazyHtml.includes('fetchpriority'), 'no debe emitir fetchpriority cuando priority=false');
  assert.ok(lazyHtml.includes('loading="lazy"'), 'debe usar loading="lazy" cuando priority=false');
});
