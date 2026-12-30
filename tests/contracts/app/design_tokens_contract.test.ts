/**
 * Contrato entre la SSOT de Design Tokens (`docs/design/tokens.json`), los estilos web
 * (`02-tokens.css`, `12-types.css`, `base-stats.ts`) y los tokens generados para Flutter
 * (`apps/mobile/lib/ui/core/theme/pokedex_tokens.g.dart`).
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { BASE_STAT_DEFS, STAT_SCALE_MAX, statTier } from '../../../apps/frontend/src/shared/base-stats.js';
import {
  DART_TOKENS_OUTPUT_PATH,
  DESIGN_TOKENS_PATH,
  loadDesignTokens,
  renderDartDesignTokens,
} from '../../../scripts/sync-design-tokens.js';
import { ROOT_DIR } from '../../helpers/repo.js';

function relativeLuminance(hex: string): number {
  const numeric = Number.parseInt(hex.slice(1), 16);
  const channels = [(numeric >> 16) & 255, (numeric >> 8) & 255, numeric & 255].map((value) => {
    const normalized = value / 255;
    return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  return (Math.max(lumA, lumB) + 0.05) / (Math.min(lumA, lumB) + 0.05);
}

function extractCssBlock(css: string, headerPattern: RegExp): string {
  const match = css.match(headerPattern);
  assert.ok(match, `No se encontró el bloque CSS esperado: ${headerPattern}`);
  return match[1];
}

function readCssVars(block: string): Map<string, string> {
  const vars = new Map<string, string>();
  for (const match of block.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
    vars.set(match[1].toLowerCase(), match[2].trim().toLowerCase());
  }
  return vars;
}

const SURFACE_KEY_TO_CSS_VAR: Record<string, string> = {
  bgPrimary: '--bg-primary',
  bgSecondary: '--bg-secondary',
  bgCard: '--bg-card',
  bgGlass: '--bg-glass',
  bgGlassHover: '--bg-glass-hover',
  borderGlass: '--border-glass',
  borderFocus: '--border-focus',
  textPrimary: '--text-primary',
  textSecondary: '--text-secondary',
  textMuted: '--text-muted',
  bgInput: '--bg-input',
  bgStatsMatrix: '--bg-stats-matrix',
  bgModalOverlay: '--bg-modal-overlay',
  scrollbarTrack: '--scrollbar-track',
  scrollbarThumb: '--scrollbar-thumb',
  scrollbarThumbHover: '--scrollbar-thumb-hover',
};

test('🎨 Design Tokens SSOT: docs/design/tokens.json define los 18 tipos, temas, radios y stats', () => {
  assert.ok(fs.existsSync(path.join(ROOT_DIR, DESIGN_TOKENS_PATH)), `${DESIGN_TOKENS_PATH} debe existir`);
  const spec = loadDesignTokens(ROOT_DIR);

  assert.ok(spec.version, 'Debe declarar version');
  assert.equal(spec.typography.bodyFamily, 'Outfit');
  assert.equal(spec.typography.displayFamily, 'Space Grotesk');
  assert.equal(Object.keys(spec.pokemonTypes).length, 18, 'Deben existir exactamente los 18 tipos Pokémon');
});

test('🎨 Design Tokens Web: 02-tokens.css coincide 1:1 con docs/design/tokens.json', () => {
  const spec = loadDesignTokens(ROOT_DIR);
  const css = fs.readFileSync(path.join(ROOT_DIR, 'apps/frontend/src/styles/02-tokens.css'), 'utf8');

  const darkVars = readCssVars(extractCssBlock(css, /:root,\s*\[data-theme="dark"\]\s*\{([\s\S]*?)\n\}/));
  const lightVars = readCssVars(extractCssBlock(css, /\[data-theme="light"\]\s*\{([\s\S]*?)\n\}/));

  for (const [key, cssVar] of Object.entries(SURFACE_KEY_TO_CSS_VAR)) {
    const darkVal = spec.themes.dark[key as keyof typeof spec.themes.dark].toLowerCase();
    const lightVal = spec.themes.light[key as keyof typeof spec.themes.light].toLowerCase();
    assert.equal(darkVars.get(cssVar), darkVal, `dark ${cssVar} debe coincidir con tokens.json`);
    assert.equal(lightVars.get(cssVar), lightVal, `light ${cssVar} debe coincidir con tokens.json`);
  }

  for (const [name, value] of Object.entries(spec.accents)) {
    assert.equal(darkVars.get(`--accent-${name}`), value.toLowerCase(), `--accent-${name} debe coincidir`);
  }

  for (const [name, value] of Object.entries(spec.radius)) {
    assert.equal(darkVars.get(`--radius-${name}`), `${value}px`, `--radius-${name} debe coincidir`);
  }

  for (const [typeKey, token] of Object.entries(spec.pokemonTypes)) {
    assert.equal(
      darkVars.get(`--type-${typeKey}`),
      token.color.toLowerCase(),
      `--type-${typeKey} en 02-tokens.css debe coincidir con tokens.json y 12-types.css`,
    );
  }
});

test('🎨 Design Tokens Web: 12-types.css coincide 1:1 con docs/design/tokens.json y cumple WCAG AA', () => {
  const spec = loadDesignTokens(ROOT_DIR);
  const css = fs.readFileSync(path.join(ROOT_DIR, 'apps/frontend/src/styles/12-types.css'), 'utf8');

  const foundTypes = new Set<string>();
  for (const match of css.matchAll(/\[data-type="([a-z]+)"\]\s*\{([^}]+)\}/gi)) {
    const vars = readCssVars(match[2]);
    if (!vars.has('--type-color')) continue;
    const typeKey = match[1].toLowerCase();
    foundTypes.add(typeKey);
    const token = spec.pokemonTypes[typeKey];
    assert.ok(token, `Tipo no registrado en tokens.json: ${typeKey}`);
    assert.equal(vars.get('--type-color'), token.color.toLowerCase(), `${typeKey} --type-color`);
    assert.equal(vars.get('--type-fg'), token.fg.toLowerCase(), `${typeKey} --type-fg`);
    assert.equal(vars.get('--type-official'), token.official.toLowerCase(), `${typeKey} --type-official`);
    assert.equal(vars.get('--official-fg'), token.officialFg.toLowerCase(), `${typeKey} --official-fg`);
  }

  assert.equal(foundTypes.size, 18, '12-types.css debe definir los 18 tipos');

  for (const [typeKey, token] of Object.entries(spec.pokemonTypes)) {
    const solidRatio = contrastRatio(token.color, token.fg);
    const officialRatio = contrastRatio(token.official, token.officialFg);
    assert.ok(
      solidRatio >= 4.5,
      `Contraste WCAG AA insuficiente para badge '${typeKey}' (${token.color}/${token.fg}): ${solidRatio.toFixed(2)}`,
    );
    assert.ok(
      officialRatio >= 4.5,
      `Contraste WCAG AA insuficiente para pill oficial '${typeKey}' (${token.official}/${token.officialFg}): ${officialRatio.toFixed(2)}`,
    );
  }
});

test('📊 Design Tokens Stats: escala, etiquetas y umbrales coinciden con base-stats.ts', () => {
  const spec = loadDesignTokens(ROOT_DIR);

  assert.equal(spec.stats.scaleMax, STAT_SCALE_MAX);

  for (const def of BASE_STAT_DEFS) {
    assert.equal(
      spec.stats.labels[def.key],
      def.label,
      `La etiqueta de estadística '${def.key}' debe coincidir con BASE_STAT_DEFS`,
    );
  }

  assert.equal(statTier(spec.stats.tiers.low.maxExclusive - 1), 'low');
  assert.equal(statTier(spec.stats.tiers.low.maxExclusive), 'mid');
  assert.equal(statTier(spec.stats.tiers.mid.maxExclusive - 1), 'mid');
  assert.equal(statTier(spec.stats.tiers.mid.maxExclusive), 'high');
  assert.equal(statTier(spec.stats.tiers.high.maxExclusive - 1), 'high');
  assert.equal(statTier(spec.stats.tiers.top.minInclusive), 'top');
});

test('📱 Design Tokens Mobile: pokedex_tokens.g.dart está sincronizado con tokens.json', () => {
  const spec = loadDesignTokens(ROOT_DIR);
  const expected = renderDartDesignTokens(spec);
  const dartPath = path.join(ROOT_DIR, DART_TOKENS_OUTPUT_PATH);

  assert.ok(fs.existsSync(dartPath), `${DART_TOKENS_OUTPUT_PATH} debe existir`);
  const actual = fs.readFileSync(dartPath, 'utf8').replaceAll('\r\n', '\n');
  assert.equal(actual, expected, 'Regenerar pokedex_tokens.g.dart con: npm run design:tokens:generate');
});
