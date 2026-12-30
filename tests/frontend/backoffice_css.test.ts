import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const backofficeCss = fs.readFileSync(path.join(root, 'apps/frontend/src/styles/backoffice.css'), 'utf-8');
const modalDetailCss = fs.readFileSync(path.join(root, 'apps/frontend/src/styles/10-modal-detail.css'), 'utf-8');

test('🎨 Backoffice CSS: cubre las clases reales de backoffice.html sin selectores muertos', () => {
  for (const selector of [
    '.kpi-grid',
    '.kpi-header',
    '.kpi-title',
    '.kpi-meta',
    '.table-card',
    '.filter-controls',
    '.filter-select',
    '.btn-danger',
  ]) {
    assert.ok(backofficeCss.includes(selector), `falta selector activo ${selector} en backoffice.css`);
  }
  for (const dead of ['.admin-kpi-grid', '.kpi-details', '.table-search', '.toolbar-actions', '.modal-delete-card']) {
    assert.equal(backofficeCss.includes(dead), false, `no debe quedar selector muerto ${dead} en backoffice.css`);
  }
});

test('♿ Backoffice & Modal CSS: modo claro de acciones y tarjeta azul en modo oscuro garantizan contraste AA', () => {
  assert.match(backofficeCss, /\[data-theme="light"\]\s+\.btn-sync[\s\S]*?#92400e/);
  assert.match(backofficeCss, /\[data-theme="light"\]\s+\.btn-edit[\s\S]*?#1d4ed8/);
  assert.match(backofficeCss, /\[data-theme="light"\]\s+\.btn-delete[\s\S]*?#b91c1c/);
  assert.equal(
    modalDetailCss.includes('var(--border-color)'),
    false,
    'no debe quedar variable indefinida --border-color',
  );
  assert.match(modalDetailCss, /\[data-theme="dark"\]\s+\.pokedex-blue-card[\s\S]*?#0c4a6e/);
  assert.match(modalDetailCss, /\[data-theme="dark"\]\s+\.blue-card-label[\s\S]*?#bae6fd/);
});
