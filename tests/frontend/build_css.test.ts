import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { readFrontendStyles, STYLES_DIR, styleModuleFiles } from '../helpers/frontend-css.js';

test('🎨 Modular CSS (AUD-CODE-CSS-001): index.css importa todos los módulos en orden sin huérfanos', () => {
  const modules = styleModuleFiles();
  assert.ok(modules.length >= 14, `Se esperaban al menos 14 módulos de estilos, encontrados: ${modules.length}`);

  const indexContent = fs.readFileSync(path.join(STYLES_DIR, 'index.css'), 'utf-8');
  const imported = [...indexContent.matchAll(/@import\s+['"]\.\/([^'"]+)['"];/g)].map((m) => m[1]);
  assert.deepEqual(
    imported,
    modules,
    'apps/frontend/src/styles/index.css debe importar exactamente todos los módulos NN-*.css en orden ascendente',
  );

  const combined = readFrontendStyles();
  assert.match(combined, /@font-face/, 'Debe contener declaraciones de fuentes');
  assert.match(combined, /--type-color/, 'Debe contener variables de tipos Pokémon');
});

test('🎨 Modular CSS (AUD-CODE-CSS-001): cada módulo individual cumple el límite de complejidad (< 600 líneas)', () => {
  const files = fs.readdirSync(STYLES_DIR).filter((f) => f.endsWith('.css'));

  for (const file of files) {
    const filePath = path.join(STYLES_DIR, file);
    const lines = fs.readFileSync(filePath, 'utf-8').split('\n').length;
    assert.ok(lines < 600, `El módulo ${file} supera el umbral de 600 líneas (${lines} líneas). Debe subdividirse.`);
  }
});
