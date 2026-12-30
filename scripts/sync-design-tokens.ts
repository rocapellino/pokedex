/**
 * Generador y verificador de paridad para la Fuente Única de Verdad (SSOT)
 * de Design Tokens (`docs/design/tokens.json`) hacia Flutter (`pokedex_tokens.g.dart`).
 *
 * Uso:
 *   npm run design:tokens:generate
 *   npm run design:tokens:check
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { REPO_ROOT } from './lib/repo-root.js';

export interface DesignTokensTypography {
  bodyFamily: string;
  displayFamily: string;
}

export interface DesignTokensRadius {
  sm: number;
  md: number;
  lg: number;
  full: number;
}

export interface DesignTokensAccents {
  red: string;
  yellow: string;
  blue: string;
  green: string;
  purple: string;
}

export interface DesignTokensThemeSurface {
  bgPrimary: string;
  bgSecondary: string;
  bgCard: string;
  bgGlass: string;
  bgGlassHover: string;
  borderGlass: string;
  borderFocus: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  bgInput: string;
  bgStatsMatrix: string;
  bgModalOverlay: string;
  scrollbarTrack: string;
  scrollbarThumb: string;
  scrollbarThumbHover: string;
}

export interface DesignTokensStats {
  scaleMax: number;
  labels: {
    hp: string;
    attack: string;
    defense: string;
    sp_attack: string;
    sp_defense: string;
    speed: string;
  };
  tiers: {
    low: { maxExclusive: number; color: string };
    mid: { maxExclusive: number; color: string };
    high: { maxExclusive: number; color: string };
    top: { minInclusive: number; color: string };
  };
}

export interface PokemonTypeToken {
  label: string;
  color: string;
  fg: string;
  official: string;
  officialFg: string;
}

export interface DesignTokensSpec {
  version: string;
  typography: DesignTokensTypography;
  radius: DesignTokensRadius;
  accents: DesignTokensAccents;
  themes: {
    dark: DesignTokensThemeSurface;
    light: DesignTokensThemeSurface;
  };
  stats: DesignTokensStats;
  pokemonTypes: Record<string, PokemonTypeToken>;
}

export const DESIGN_TOKENS_PATH = 'docs/design/tokens.json';
export const DART_TOKENS_OUTPUT_PATH = 'apps/mobile/lib/ui/core/theme/pokedex_tokens.g.dart';

export function loadDesignTokens(rootDir = REPO_ROOT): DesignTokensSpec {
  const fullPath = path.join(rootDir, DESIGN_TOKENS_PATH);
  const raw = fs.readFileSync(fullPath, 'utf8');
  return JSON.parse(raw) as DesignTokensSpec;
}

export function cssColorToDartColor(cssColor: string): string {
  const trimmed = cssColor.trim();
  const hexMatch = trimmed.match(/^#([0-9a-fA-F]{6})$/);
  if (hexMatch) {
    return `Color(0xFF${hexMatch[1].toUpperCase()})`;
  }

  const rgbaMatch = trimmed.match(/^rgba\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*([0-9]*\.?[0-9]+)\s*\)$/);
  if (rgbaMatch) {
    const r = Number.parseInt(rgbaMatch[1], 10);
    const g = Number.parseInt(rgbaMatch[2], 10);
    const b = Number.parseInt(rgbaMatch[3], 10);
    const alphaFloat = Number.parseFloat(rgbaMatch[4]);
    if (r > 255 || g > 255 || b > 255 || alphaFloat < 0 || alphaFloat > 1) {
      throw new Error(`Color rgba fuera de rango en tokens.json: "${cssColor}"`);
    }
    const a = Math.round(alphaFloat * 255);
    const toHex2 = (n: number) => n.toString(16).toUpperCase().padStart(2, '0');
    return `Color(0x${toHex2(a)}${toHex2(r)}${toHex2(g)}${toHex2(b)})`;
  }

  throw new Error(`Formato de color CSS no soportado para conversión a Dart: "${cssColor}"`);
}

function escapeDartSingleQuote(value: string): string {
  return value.replaceAll('\\', '\\\\').replaceAll("'", "\\'");
}

function renderSurfaceConst(surface: DesignTokensThemeSurface): string {
  const fields: Array<[keyof DesignTokensThemeSurface, string]> = [
    ['bgPrimary', 'bgPrimary'],
    ['bgSecondary', 'bgSecondary'],
    ['bgCard', 'bgCard'],
    ['bgGlass', 'bgGlass'],
    ['bgGlassHover', 'bgGlassHover'],
    ['borderGlass', 'borderGlass'],
    ['borderFocus', 'borderFocus'],
    ['textPrimary', 'textPrimary'],
    ['textSecondary', 'textSecondary'],
    ['textMuted', 'textMuted'],
    ['bgInput', 'bgInput'],
    ['bgStatsMatrix', 'bgStatsMatrix'],
    ['bgModalOverlay', 'bgModalOverlay'],
    ['scrollbarTrack', 'scrollbarTrack'],
    ['scrollbarThumb', 'scrollbarThumb'],
    ['scrollbarThumbHover', 'scrollbarThumbHover'],
  ];

  const lines = fields.map(([srcKey, dartKey]) => `    ${dartKey}: ${cssColorToDartColor(surface[srcKey])},`);
  return ['  PokedexSurfacePalette(', ...lines, '  )'].join('\n');
}

export function renderDartDesignTokens(spec: DesignTokensSpec): string {
  const typeEntries = Object.values(spec.pokemonTypes).map((token) =>
    [
      `    '${escapeDartSingleQuote(token.label)}': PokemonTypePalette(`,
      `      label: '${escapeDartSingleQuote(token.label)}',`,
      `      color: ${cssColorToDartColor(token.color)},`,
      `      fg: ${cssColorToDartColor(token.fg)},`,
      `      official: ${cssColorToDartColor(token.official)},`,
      `      officialFg: ${cssColorToDartColor(token.officialFg)},`,
      '    ),',
    ].join('\n'),
  );

  const statLabelEntries = Object.entries(spec.stats.labels).map(
    ([key, label]) => `    '${escapeDartSingleQuote(key)}': '${escapeDartSingleQuote(label)}',`,
  );

  return [
    '// GENERATED CODE - DO NOT MODIFY BY HAND',
    `// Origen canónico: ${DESIGN_TOKENS_PATH}`,
    '// Regenerar con: npm run design:tokens:generate',
    '',
    "import 'package:flutter/material.dart';",
    '',
    '/// Paleta cromática de un tipo elemental sincronizada con la web.',
    'final class PokemonTypePalette {',
    '  const PokemonTypePalette({',
    '    required this.label,',
    '    required this.color,',
    '    required this.fg,',
    '    required this.official,',
    '    required this.officialFg,',
    '  });',
    '',
    '  final String label;',
    '  final Color color;',
    '  final Color fg;',
    '  final Color official;',
    '  final Color officialFg;',
    '}',
    '',
    '/// Superficies, bordes y textos de un tema (claro u oscuro).',
    'final class PokedexSurfacePalette {',
    '  const PokedexSurfacePalette({',
    '    required this.bgPrimary,',
    '    required this.bgSecondary,',
    '    required this.bgCard,',
    '    required this.bgGlass,',
    '    required this.bgGlassHover,',
    '    required this.borderGlass,',
    '    required this.borderFocus,',
    '    required this.textPrimary,',
    '    required this.textSecondary,',
    '    required this.textMuted,',
    '    required this.bgInput,',
    '    required this.bgStatsMatrix,',
    '    required this.bgModalOverlay,',
    '    required this.scrollbarTrack,',
    '    required this.scrollbarThumb,',
    '    required this.scrollbarThumbHover,',
    '  });',
    '',
    '  final Color bgPrimary;',
    '  final Color bgSecondary;',
    '  final Color bgCard;',
    '  final Color bgGlass;',
    '  final Color bgGlassHover;',
    '  final Color borderGlass;',
    '  final Color borderFocus;',
    '  final Color textPrimary;',
    '  final Color textSecondary;',
    '  final Color textMuted;',
    '  final Color bgInput;',
    '  final Color bgStatsMatrix;',
    '  final Color bgModalOverlay;',
    '  final Color scrollbarTrack;',
    '  final Color scrollbarThumb;',
    '  final Color scrollbarThumbHover;',
    '}',
    '',
    '/// Tokens canónicos generados desde `docs/design/tokens.json`.',
    'final class PokedexDesignTokensData {',
    '  const PokedexDesignTokensData._();',
    '',
    `  static const String version = '${escapeDartSingleQuote(spec.version)}';`,
    `  static const String bodyFontFamily = '${escapeDartSingleQuote(spec.typography.bodyFamily)}';`,
    `  static const String displayFontFamily = '${escapeDartSingleQuote(spec.typography.displayFamily)}';`,
    '',
    `  static const double radiusSm = ${spec.radius.sm.toFixed(1)};`,
    `  static const double radiusMd = ${spec.radius.md.toFixed(1)};`,
    `  static const double radiusLg = ${spec.radius.lg.toFixed(1)};`,
    `  static const double radiusFull = ${spec.radius.full.toFixed(1)};`,
    '',
    `  static const Color accentRed = ${cssColorToDartColor(spec.accents.red)};`,
    `  static const Color accentYellow = ${cssColorToDartColor(spec.accents.yellow)};`,
    `  static const Color accentBlue = ${cssColorToDartColor(spec.accents.blue)};`,
    `  static const Color accentGreen = ${cssColorToDartColor(spec.accents.green)};`,
    `  static const Color accentPurple = ${cssColorToDartColor(spec.accents.purple)};`,
    '',
    `  static const int statScaleMax = ${spec.stats.scaleMax};`,
    `  static const int statTierLowMax = ${spec.stats.tiers.low.maxExclusive};`,
    `  static const int statTierMidMax = ${spec.stats.tiers.mid.maxExclusive};`,
    `  static const int statTierHighMax = ${spec.stats.tiers.high.maxExclusive};`,
    `  static const Color statTierLowColor = ${cssColorToDartColor(spec.stats.tiers.low.color)};`,
    `  static const Color statTierMidColor = ${cssColorToDartColor(spec.stats.tiers.mid.color)};`,
    `  static const Color statTierHighColor = ${cssColorToDartColor(spec.stats.tiers.high.color)};`,
    `  static const Color statTierTopColor = ${cssColorToDartColor(spec.stats.tiers.top.color)};`,
    '',
    '  static const Map<String, String> statLabels = {',
    ...statLabelEntries,
    '  };',
    '',
    `  static const PokedexSurfacePalette dark = ${renderSurfaceConst(spec.themes.dark).trimStart()};`,
    '',
    `  static const PokedexSurfacePalette light = ${renderSurfaceConst(spec.themes.light).trimStart()};`,
    '',
    '  static const Map<String, PokemonTypePalette> pokemonTypePalettes = {',
    ...typeEntries,
    '  };',
    '}',
    '',
  ].join('\n');
}

function main(): void {
  const args = process.argv.slice(2);
  const checkOnly = args.includes('--check');
  const rootDir = REPO_ROOT;
  const spec = loadDesignTokens(rootDir);
  const expected = renderDartDesignTokens(spec);
  const outputPath = path.join(rootDir, DART_TOKENS_OUTPUT_PATH);

  if (checkOnly) {
    if (!fs.existsSync(outputPath)) {
      console.error(`❌ Falta el archivo generado: ${DART_TOKENS_OUTPUT_PATH}`);
      console.error('   Ejecuta: npm run design:tokens:generate');
      process.exit(1);
    }
    const current = fs.readFileSync(outputPath, 'utf8').replaceAll('\r\n', '\n');
    if (current !== expected) {
      console.error(`❌ Drift detectado en ${DART_TOKENS_OUTPUT_PATH} respecto a ${DESIGN_TOKENS_PATH}.`);
      console.error('   Regenera con: npm run design:tokens:generate');
      process.exit(1);
    }
    console.log(
      `✅ Paridad verificada: ${DART_TOKENS_OUTPUT_PATH} coincide con ${DESIGN_TOKENS_PATH} (v${spec.version}).`,
    );
    return;
  }

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, expected, 'utf8');
  console.log(`✅ Generado ${DART_TOKENS_OUTPUT_PATH} desde ${DESIGN_TOKENS_PATH} (v${spec.version}).`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
