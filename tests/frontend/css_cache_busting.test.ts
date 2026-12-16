import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FRONTEND_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../apps/frontend');

test('🎨 Caché CSS (AUD-MOD-CSS-001): las páginas enlazan módulos fuente Vite sin versión fija ni duplicado en public/css', () => {
  const indexHtml = fs.readFileSync(path.join(FRONTEND_DIR, 'index.html'), 'utf-8');
  const backofficeHtml = fs.readFileSync(path.join(FRONTEND_DIR, 'backoffice.html'), 'utf-8');

  assert.match(
    indexHtml,
    /href="\/src\/styles\/index\.css"/,
    'index.html debe enlazar /src/styles/index.css para empaquetado con hash nativo en Vite',
  );
  assert.match(
    backofficeHtml,
    /href="\/src\/styles\/index\.css"/,
    'backoffice.html debe enlazar /src/styles/index.css para empaquetado con hash nativo en Vite',
  );
  assert.match(
    backofficeHtml,
    /href="\/src\/styles\/backoffice\.css"/,
    'backoffice.html debe enlazar /src/styles/backoffice.css para empaquetado con hash nativo en Vite',
  );

  for (const [name, html] of [
    ['index.html', indexHtml],
    ['backoffice.html', backofficeHtml],
  ]) {
    assert.doesNotMatch(html, /\?v=/, `${name} no debe fijar query strings ?v= manuales sobre hojas CSS`);
    assert.doesNotMatch(html, /\/css\/style\.css/, `${name} no debe depender del artefacto legado /css/style.css`);
  }

  assert.equal(
    fs.existsSync(path.join(FRONTEND_DIR, 'public/css/style.css')),
    false,
    'apps/frontend/public/css/style.css no debe existir como copia duplicada',
  );

  const viteConfig = fs.readFileSync(path.join(FRONTEND_DIR, 'vite.config.ts'), 'utf-8');
  assert.doesNotMatch(viteConfig, /css-version/, 'vite.config.ts no debe depender del plugin manual css-version');
});
