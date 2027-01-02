import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { ROOT_DIR } from '../../helpers/repo.js';

/**
 * VER-001 / REL-001 — Contrato de sincronización de versión (gate automático).
 *
 * La cadena de trazabilidad de release exige igualdad estricta entre:
 *   package.json.version
 *     == package-lock.json.packages[""].version
 *     == Chart.yaml.version
 *     == Chart.yaml.appVersion
 *     == GitOps targetRevision (con prefijo "v")
 *
 * Este test es el gate bloqueante; la inspección manual queda eliminada.
 */
test('VER-001 🔒 Contrato de versión: package.json == package-lock.json == Chart.yaml == GitOps', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf-8'));
  const lock = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package-lock.json'), 'utf-8'));
  const chart = fs.readFileSync(path.join(ROOT_DIR, 'infra/helm/pokedex/Chart.yaml'), 'utf-8');
  // ADR-003: la raíz sigue main; el tag del release vive en las Applications hijas.
  const preprodApp = fs.readFileSync(path.join(ROOT_DIR, 'gitops/apps/app-proxmox-preprod.yaml'), 'utf-8');

  const pkgVersion = pkg.version as string;
  assert.match(pkgVersion, /^\d+\.\d+\.\d+$/, `package.json.version debe ser SemVer, recibido: ${pkgVersion}`);

  // package-lock.json: versión top-level y paquete raíz packages[""]
  assert.equal(
    (lock as { version: string }).version,
    pkgVersion,
    `package-lock.json.version (${(lock as { version: string }).version}) debe igualar package.json (${pkgVersion})`,
  );
  const lockRootVersion = (lock as { packages: Record<string, { version?: string }> }).packages[''].version;
  assert.equal(
    lockRootVersion,
    pkgVersion,
    `package-lock.json packages[""].version (${lockRootVersion}) debe igualar package.json (${pkgVersion})`,
  );

  // Chart.yaml: version y appVersion
  const chartVersion = chart.match(/^version:\s*(\S+)/m)?.[1]?.replace(/['"]/g, '');
  const chartAppVersion = chart.match(/^appVersion:\s*["']?([^"'\s#]+)/m)?.[1];
  assert.equal(
    chartVersion,
    pkgVersion,
    `Chart.yaml.version (${chartVersion}) debe igualar package.json (${pkgVersion})`,
  );
  assert.equal(
    chartAppVersion,
    pkgVersion,
    `Chart.yaml.appVersion (${chartAppVersion}) debe igualar package.json (${pkgVersion})`,
  );

  // GitOps targetRevision de las hijas (paridad estricta validada por argocd_pinning)
  const gitopsTag = preprodApp.match(/targetRevision:\s*(\S+)/)?.[1];
  assert.equal(gitopsTag, `v${pkgVersion}`, `GitOps targetRevision (${gitopsTag}) debe ser v${pkgVersion}`);

  // OpenAPI 3.1: info.version debe coincidir con package.json
  const openapi = fs.readFileSync(path.join(ROOT_DIR, 'docs/api/openapi.yaml'), 'utf-8');
  const openapiVersion = openapi.match(/^ {2}version:\s*["']?([^"'\s#]+)/m)?.[1];
  assert.equal(
    openapiVersion,
    pkgVersion,
    `docs/api/openapi.yaml info.version (${openapiVersion}) debe igualar package.json (${pkgVersion})`,
  );
});

test('VER-002 🔒 /version expone versión y commit como metadatos independientes', () => {
  const healthRoute = fs.readFileSync(path.join(ROOT_DIR, 'apps/backend/src/routes/health.ts'), 'utf-8');

  // La versión se resuelve desde APP_VERSION (no desde GIT_SHA) y viceversa.
  assert.match(
    healthRoute,
    /version:\s*process\.env\.APP_VERSION\s*\|\|\s*'unknown'/,
    '/version debe leer APP_VERSION',
  );
  assert.match(healthRoute, /git_sha:\s*process\.env\.GIT_SHA/, '/version debe leer GIT_SHA');
  assert.doesNotMatch(
    healthRoute,
    /version:\s*process\.env\.GIT_SHA/,
    '/version.version no debe derivarse de GIT_SHA (conflaría versión y commit)',
  );

  // Sin metadatos de build no se debe anunciar una versión semántica ficticia.
  assert.doesNotMatch(
    healthRoute,
    /process\.env\.APP_VERSION\s*\|\|\s*'1\.0\.0'/,
    '/version no debe hardcodear una versión de fallback ficticia',
  );
});

test('VER-001 🔒 Fase promote del workflow sincroniza package-lock.json junto a package.json', () => {
  const wf = fs.readFileSync(path.join(ROOT_DIR, '.github/workflows/release-tag.yaml'), 'utf-8');

  assert.ok(
    wf.includes('npm version "$VERSION" --no-git-tag-version'),
    'El workflow debe usar npm version para actualizar package.json y package-lock.json atómicamente',
  );
  assert.ok(
    !wf.includes('npm pkg set version='),
    'npm pkg set version= no actualiza package-lock.json y está prohibido en el flujo de release (VER-001)',
  );
  assert.ok(
    wf.includes('git add package.json package-lock.json infra/helm/pokedex/Chart.yaml gitops/apps/'),
    'El commit de promoción debe incluir package-lock.json',
  );
  assert.ok(
    wf.includes('LOCK_VERSION='),
    'La fase tag debe verificar la coherencia de package-lock.json antes de taggear',
  );
  assert.ok(wf.includes('l.packages[""].version'), 'La fase tag debe leer packages[""].version de package-lock.json');
  assert.ok(
    wf.includes('sed -i "s/^  version: .*/  version: \\"${VERSION}\\"/" docs/api/openapi.yaml'),
    'La fase promote debe actualizar info.version en docs/api/openapi.yaml',
  );
  assert.ok(
    wf.includes('OPENAPI_VERSION='),
    'La fase tag debe verificar la coherencia de docs/api/openapi.yaml antes de taggear',
  );
});

test('AUD-DEP-LOCK-001 🔒 Paridad de descriptores: cada workspace de package-lock.json coincide con su package.json', () => {
  const lock = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package-lock.json'), 'utf-8')) as {
    packages: Record<string, { dependencies?: Record<string, string>; devDependencies?: Record<string, string> }>;
  };

  for (const workspace of ['', 'apps/backend', 'apps/frontend']) {
    const manifestRel = workspace ? `${workspace}/package.json` : 'package.json';
    const manifest = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, manifestRel), 'utf-8')) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const lockEntry = lock.packages[workspace];
    assert.ok(lockEntry, `package-lock.json debe contener la entrada packages["${workspace}"]`);

    for (const section of ['dependencies', 'devDependencies'] as const) {
      assert.deepEqual(
        lockEntry[section] ?? {},
        manifest[section] ?? {},
        `AUD-DEP-LOCK-001: ${manifestRel} (${section}) diverge de package-lock.json packages["${workspace}"].${section}`,
      );
    }
  }
});

test('AUD-DEP-BIOME-001 🔒 biome.json referencia el schema local en node_modules para evitar desincronización en bumps de Renovate', () => {
  const biomeConfig = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'biome.json'), 'utf-8')) as {
    $schema?: string;
  };
  assert.equal(
    biomeConfig.$schema,
    './node_modules/@biomejs/biome/configuration_schema.json',
    'AUD-DEP-BIOME-001: biome.json debe usar ./node_modules/@biomejs/biome/configuration_schema.json para no romper biome check al actualizar @biomejs/biome',
  );
  assert.ok(
    fs.existsSync(path.join(ROOT_DIR, 'node_modules/@biomejs/biome/configuration_schema.json')),
    'AUD-DEP-BIOME-001: el archivo configuration_schema.json debe existir en node_modules/@biomejs/biome',
  );
});
