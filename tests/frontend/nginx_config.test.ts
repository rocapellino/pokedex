import test from 'node:test';
import assert from 'node:assert/strict';
import * as path from 'node:path';
import * as fs from 'node:fs';
import { execSync, spawnSync } from 'node:child_process';
import { ROOT_DIR } from '../helpers/repo.js';

test('🌐 Nginx SSOT (DOC-003/CI-004): CI valida contra la imagen del Dockerfile, sin version hardcodeada', () => {
  const dockerfile = fs.readFileSync(path.join(ROOT_DIR, 'apps/frontend/Dockerfile'), 'utf-8');
  const webWf = fs.readFileSync(path.join(ROOT_DIR, '.github/workflows/web.yaml'), 'utf-8');

  // La imagen productiva declarada en el Dockerfile.
  const imageMatch = dockerfile.match(/^FROM (nginx:[^\s@]+@sha256:[a-f0-9]{64})/m);
  assert.ok(imageMatch, 'El Dockerfile del frontend debe declarar FROM nginx:<version>@sha256:<digest>');
  const nginxImage = imageMatch[1];

  // La version de produccion (tag, sin el prefijo `nginx:`).
  const version = nginxImage.split('@')[0].replace(/^nginx:/, '');
  const digest = nginxImage.split('@')[1];

  // 1. Ningun workflow debe hardcodear una version de Nginx: debe derivarse del
  //    Dockerfile, que es la unica SSOT.
  assert.doesNotMatch(
    webWf,
    /nginx:\d+\.\d+/,
    'web.yaml no debe hardcodear una version de Nginx: debe extraerse del Dockerfile (SSOT)',
  );

  // 2. El workflow debe resolver la imagen desde el Dockerfile.
  assert.match(
    webWf,
    /DOCKERFILE=apps\/frontend\/Dockerfile/,
    'web.yaml debe apuntar al Dockerfile del frontend como SSOT',
  );
  assert.match(webWf, /grep -oE '\^FROM nginx:/, 'web.yaml debe extraer la imagen de Nginx del Dockerfile');

  // 3. La validacion debe usar la plantilla que realmente despliega produccion.
  assert.match(
    webWf,
    /nginx\.conf\.template/,
    'web.yaml debe validar nginx.conf.template, que es lo que renderiza el Dockerfile en produccion',
  );
  // El renderizado no puede ejecutarse inline con `node -e`: los backticks y
  // los `${...}` se interpretan como command substitution en bash y la
  // validacion falla con literales sin sustituir. Debe delegar en el script.
  assert.match(
    webWf,
    /node scripts\/generate-nginx-conf\.mjs --render/,
    'web.yaml debe delegar el renderizado en scripts/generate-nginx-conf.mjs --render',
  );
  assert.doesNotMatch(webWf, /node -e/, 'web.yaml no debe usar `node -e` inline: bash expande los backticks y ${...}');
  // El template declara `proxy_pass http://api:3000`, y `nginx -t` resuelve los
  // hosts de upstream en tiempo de validacion: sin --add-host falla.
  assert.match(webWf, /proxy_pass/, 'sanity: el template debe usar proxy_pass');
  assert.match(
    webWf,
    /--add-host=api:127\.0\.0\.1/,
    'web.yaml debe resolver el host `api`, usado por proxy_pass en nginx.conf.template',
  );

  // 4. La documentacion de seguridad debe reflejar la imagen real, no una anterior.
  const securityDoc = fs.readFileSync(
    path.join(ROOT_DIR, 'docs/architecture/SECURITY_AND_NETWORK_ISOLATION.md'),
    'utf-8',
  );
  assert.ok(
    securityDoc.includes(version),
    `SECURITY_AND_NETWORK_ISOLATION.md debe documentar la version productiva ${version}`,
  );
  assert.ok(
    securityDoc.includes(digest),
    'SECURITY_AND_NETWORK_ISOLATION.md debe documentar el digest productivo real',
  );
});

test('🌐 Nginx SSOT: el generador unificado sustituye las variables y falla si faltan en modo --render', () => {
  const scriptPath = path.join(ROOT_DIR, 'scripts/generate-nginx-conf.mjs');
  assert.ok(fs.existsSync(scriptPath), 'scripts/generate-nginx-conf.mjs debe existir');

  const script = fs.readFileSync(scriptPath, 'utf-8');
  const template = fs.readFileSync(path.join(ROOT_DIR, 'apps/frontend/nginx.conf.template'), 'utf-8');

  // Toda variable usada por la plantilla debe estar contemplada por el renderizador.
  const used = [...new Set([...template.matchAll(/\$\{(\w+)\}/g)].map((m) => m[1]))];
  for (const key of used) {
    assert.ok(script.includes(key), `El renderizador debe conocer la variable ${key}`);
  }

  const outOk = path.join(ROOT_DIR, 'render-probe-ok.conf');
  try {
    execSync(`node "${scriptPath}" --render "${outOk}"`, {
      cwd: ROOT_DIR,
      encoding: 'utf-8',
      env: {
        ...process.env,
        BACKOFFICE_ALLOWED_IP_1: '10.42.0.1/32',
        BACKOFFICE_ALLOWED_IP_2: '192.168.1.50/32',
        METRICS_ALLOWED_CIDR: '10.42.0.0/24',
        NGINX_REAL_IP_TRUSTED_CIDR: '10.42.0.0/16',
      },
    });
    const rendered = fs.readFileSync(outOk, 'utf-8');
    assert.doesNotMatch(rendered, /\$\{\w+\}/, 'La configuracion renderizada no debe conservar placeholders');
    assert.ok(
      rendered.includes('allow 10.42.0.1/32;'),
      'La IP del backoffice debe quedar sustituida en la configuracion',
    );
    assert.ok(
      rendered.includes('set_real_ip_from 10.42.0.0/16;'),
      'El CIDR de confianza para real_ip debe quedar sustituido en la configuracion (AUD-ARCH-ROUTE-003)',
    );
  } finally {
    if (fs.existsSync(outOk)) fs.rmSync(outOk, { force: true });
  }

  // Fail-closed: una variable ausente debe abortar con exit 1.
  const outBad = path.join(ROOT_DIR, 'render-probe-bad.conf');
  let failed = false;
  try {
    execSync(`node "${scriptPath}" --render "${outBad}"`, {
      cwd: ROOT_DIR,
      encoding: 'utf-8',
      env: { ...process.env, METRICS_ALLOWED_CIDR: '' },
      stdio: 'pipe',
    });
  } catch {
    failed = true;
  } finally {
    if (fs.existsSync(outBad)) fs.rmSync(outBad, { force: true });
  }
  assert.equal(failed, true, 'El renderizador debe fallar si falta una variable de entorno');
});

test('📦 OCI-001: los labels de imagen usan la version y revision reales', () => {
  const dockerfiles = [
    ['apps/backend/Dockerfile', 'pokedex-api'],
    ['apps/frontend/Dockerfile', 'pokedex-web'],
  ];

  for (const [relPath, title] of dockerfiles) {
    const content = fs.readFileSync(path.join(ROOT_DIR, relPath), 'utf-8');

    // El `version="X.Y.Z"` generico debe desaparecer: no coincide con la release.
    assert.doesNotMatch(
      content,
      /^\s*version="/m,
      `${relPath} no debe declarar un label \`version\` generico (OCI-001)`,
    );

    // Version y revision OCI deben venir de los build-args inyectados por CI.
    assert.match(
      content,
      /org\.opencontainers\.image\.version="\$\{APP_VERSION\}"/,
      `${relPath} debe declarar org.opencontainers.image.version desde APP_VERSION`,
    );
    assert.match(
      content,
      /org\.opencontainers\.image\.revision="\$\{GIT_SHA\}"/,
      `${relPath} debe declarar org.opencontainers.image.revision desde GIT_SHA`,
    );

    // Los ARG deben declararse ANTES del LABEL para que puedan expandirse.
    const argIdx = content.indexOf('ARG APP_VERSION');
    const labelIdx = content.indexOf('org.opencontainers.image.version');
    assert.ok(argIdx > -1, `${relPath} debe declarar ARG APP_VERSION`);
    assert.ok(argIdx < labelIdx, `${relPath} debe declarar ARG APP_VERSION antes del LABEL`);

    assert.ok(
      content.includes(`org.opencontainers.image.title="${title}"`),
      `${relPath} debe declarar el titulo OCI ${title}`,
    );
  }
});

// Regresión: `location /api/` aplicaba `rewrite ^/api/(.*) /$1 break;`, de modo que
// /api/v1/auth/session llegaba al backend como /v1/auth/session (404) y el login del
// backoffice fallaba en Docker Compose. El test calcula la ruta que nginx entrega
// upstream para cada llamada /api/ del frontend y exige que el backend la registre.
test('🌐 nginx: cada ruta /api/ del frontend llega al backend como una ruta registrada', () => {
  const template = fs.readFileSync(path.join(ROOT_DIR, 'apps/frontend/nginx.conf.template'), 'utf-8');
  const block = template.match(/location \/api\/ \{([\s\S]*?)\n\s*\}/)?.[1];
  assert.ok(block, 'nginx.conf.template debe declarar location /api/');

  const rewrites = [...block.matchAll(/^\s*rewrite\s+(\S+)\s+(\S+)/gm)].map(([, regex, replacement]) => ({
    regex: new RegExp(regex),
    replacement: replacement.replace(/\$(\d)/g, '$$$1'),
  }));
  const upstreamPath = (requestPath: string) =>
    rewrites.reduce((current, { regex, replacement }) => current.replace(regex, replacement), requestPath);

  const listFiles = (dir: string): string[] =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(dir, entry.name);
      return entry.isDirectory() ? listFiles(full) : full.endsWith('.ts') ? [full] : [];
    });
  const read = (dir: string) =>
    listFiles(path.join(ROOT_DIR, dir))
      .map((file) => fs.readFileSync(file, 'utf-8'))
      .join('\n');

  const frontendCalls = [
    ...new Set([...read('apps/frontend/src').matchAll(/['`"](\/api\/[^'`"?$]+)/g)].map((m) => m[1])),
  ];
  // Express admite una ruta o un array de rutas por registro (p. ej. ['/version', '/api/v1/version']).
  const backendRoutes = new Set(
    [
      ...(
        read('apps/backend/src/routes') + fs.readFileSync(path.join(ROOT_DIR, 'apps/backend/server.ts'), 'utf-8')
      ).matchAll(/(?:Router|app)\.(?:get|post|put|patch|delete)\(\s*('[^']+'|\[[^\]]+\])/g),
    ].flatMap((m) => [...m[1].matchAll(/'([^']+)'/g)].map((r) => r[1])),
  );

  assert.ok(frontendCalls.length > 0, 'El frontend debe consumir al menos una ruta /api/');
  for (const call of frontendCalls) {
    const upstream = upstreamPath(call);
    assert.ok(backendRoutes.has(upstream), `${call} llega al backend como ${upstream}, que no está registrada`);
  }
});

/**
 * APPS-001 — `apps/frontend/nginx.conf` es un ARTEFACTO GENERADO.
 *
 * El SSOT unico de la configuracion de Nginx es `nginx.conf.template`, que es
 * lo que consume el Dockerfile de produccion (`envsubst`) y lo que valida CI
 * contra la imagen real (`scripts/generate-nginx-conf.mjs --render`, DOC-003).
 *
 * Antes de este contrato, `nginx.conf` era una copia paralela mantenida a mano.
 * El riesgo no era cosmetico: una directiva de seguridad (CSP, COOP, COEP,
 * allowlists) podia endurecerse en el template y quedar laxa en el fallback, y
 * ningun gate lo detectaba porque cada archivo se validaba por separado.
 *
 * Este test delega la comparacion en el generador, que es el unico que conoce
 * los valores por defecto del fallback local.
 */
test('🛡️ Nginx APPS-001: nginx.conf esta sincronizado con el template (SSOT unico)', () => {
  const result = spawnSync(process.execPath, ['scripts/generate-nginx-conf.mjs', '--check'], {
    cwd: ROOT_DIR,
    encoding: 'utf-8',
  });

  assert.equal(
    result.status,
    0,
    `APPS-001: apps/frontend/nginx.conf esta desactualizado respecto a nginx.conf.template.\n` +
      'Edita SIEMPRE la plantilla y regenera el artefacto con `npm run nginx:conf`.\n' +
      `${result.stdout || ''}${result.stderr || ''}`,
  );
});
