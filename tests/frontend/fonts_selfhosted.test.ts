import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PROFILES, renderChart } from '../helpers/helm-render.js';
import { readFrontendStyles, STYLES_DIR } from '../helpers/frontend-css.js';
import { ROOT_DIR as ROOT } from '../helpers/repo.js';

const FRONTEND = path.join(ROOT, 'apps/frontend');
const read = (rel: string): string => fs.readFileSync(path.join(ROOT, rel), 'utf-8');

/** Archivos que declaran la CSP de la aplicación (cada uno debe permanecer sincronizado). */
const CSP_SOURCES = [
  'apps/frontend/nginx.conf.template',
  'apps/frontend/nginx.conf',
  'apps/backend/server.ts',
  'infra/helm/pokedex/values.yaml',
];

/** Extrae el valor de una directiva (`style-src`, `font-src`) de cada CSP del archivo. */
function directives(content: string, name: string): string[] {
  const values: string[] = [];
  for (const chunk of content.split('Content-Security-Policy').slice(1)) {
    const policy = chunk.slice(0, 600);
    const start = policy.indexOf(`${name} `);
    if (start < 0) continue;
    const rest = policy.slice(start + name.length + 1);
    const end = rest.search(/[;"\n]/);
    values.push((end < 0 ? rest : rest.slice(0, end)).trim());
  }
  return values;
}

test('🔤 Fuentes: ninguna página ni hoja de estilo depende de Google Fonts', () => {
  for (const filePath of [
    path.join(FRONTEND, 'index.html'),
    path.join(FRONTEND, 'backoffice.html'),
    path.join(STYLES_DIR, 'backoffice.css'),
  ]) {
    const content = fs.readFileSync(filePath, 'utf-8');
    assert.ok(
      !/fonts\.googleapis\.com|fonts\.gstatic\.com/.test(content),
      `${filePath} no debe referenciar Google Fonts`,
    );
  }
  const styles = readFrontendStyles();
  assert.ok(!/fonts\.googleapis\.com|fonts\.gstatic\.com/.test(styles), 'src/styles no debe referenciar Google Fonts');
});

test('🔤 Fuentes: los .woff2 declarados en @font-face existen y son archivos WOFF2 válidos', () => {
  const css = readFrontendStyles();
  const urls = [...css.matchAll(/url\(['"]?(\/fonts\/[^'")]+\.woff2)['"]?\)/g)].map((m) => m[1] as string);
  assert.ok(urls.length >= 2, 'Outfit y Space Grotesk deben declararse con @font-face');

  for (const url of urls) {
    const file = path.join(FRONTEND, 'public', url);
    assert.ok(fs.existsSync(file), `${url} debe existir en apps/frontend/public`);
    assert.equal(fs.readFileSync(file).subarray(0, 4).toString('ascii'), 'wOF2', `${url} debe ser WOFF2`);
  }
  assert.match(css, /font-display:\s*swap/);
});

test('🔤 Fuentes: las familias usadas por el CSS están declaradas con @font-face', () => {
  const css = readFrontendStyles();
  for (const family of ['Outfit', 'Space Grotesk']) {
    assert.match(css, new RegExp(`@font-face\\s*{[^}]*font-family:\\s*'${family}'`), `falta @font-face de ${family}`);
  }
});

test("🔤 CSP: style-src y font-src son solo 'self' en todas las fuentes de la política", () => {
  for (const rel of CSP_SOURCES) {
    const content = read(rel);
    for (const name of ['style-src', 'font-src']) {
      const found = directives(content, name);
      assert.ok(found.length > 0, `${rel} debe declarar ${name}`);
      for (const value of found) {
        assert.equal(
          value,
          "'self'",
          `${rel}: ${name} debe ser 'self' (sin orígenes de fuentes externos), no "${value}"`,
        );
      }
    }
    assert.ok(!/fonts\.googleapis\.com|fonts\.gstatic\.com/.test(content), `${rel} no debe permitir Google Fonts`);
  }

  // values.prod.yaml hereda gatewayApi.responseHeaders desde values.yaml: verificar el HTTPRoute renderizado de prod.
  const prodRoute = renderChart(PROFILES.prod).find(
    (d) => d.kind === 'HTTPRoute' && !d.metadata.name.endsWith('-http-redirect'),
  );
  assert.ok(prodRoute, 'prod debe renderizar HTTPRoute principal con CSP');
  const headerFilter = prodRoute.spec?.rules?.[0]?.filters?.find((f: any) => f.type === 'ResponseHeaderModifier');
  const prodCsp = headerFilter?.responseHeaderModifier?.set?.find(
    (h: any) => h.name === 'Content-Security-Policy',
  )?.value;
  assert.ok(typeof prodCsp === 'string' && prodCsp.length > 0, 'prod HTTPRoute debe declarar Content-Security-Policy');
  for (const name of ['style-src', 'font-src']) {
    const found = directives(`Content-Security-Policy ${prodCsp}`, name);
    assert.ok(found.length > 0, `prod HTTPRoute debe declarar ${name}`);
    for (const value of found) {
      assert.equal(value, "'self'", `prod HTTPRoute: ${name} debe ser 'self', no "${value}"`);
    }
  }
  assert.ok(
    !/fonts\.googleapis\.com|fonts\.gstatic\.com/.test(prodCsp),
    'prod HTTPRoute no debe permitir Google Fonts',
  );
});
