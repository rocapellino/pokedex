import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as yaml from 'js-yaml';
import { blocksOf, readHcl } from '../../helpers/hcl.js';
import { ROOT_DIR } from '../../helpers/repo.js';

interface PackageRule {
  matchManagers?: string[];
  matchPackageNames?: string[];
  matchUpdateTypes?: string[];
  enabled?: boolean;
  groupName?: string;
}

/**
 * RENOVATE-001 — PostgreSQL 16 y Redis 7 son contrato documentado y un major de PostgreSQL exige
 * migrar el volumen de datos, por lo que Renovate no debe proponerlos.
 *
 * Estas imágenes se declaran en DOS gestores: `docker-compose` (compose local y de desarrollo) y
 * `helm-values` (`infra/helm/pokedex/values.yaml`). La regla nació cubriendo solo `docker-compose`,
 * de modo que el chart seguía recibiendo propuestas de 16 a 18 y de 7 a 8. Este test fija que el
 * bloqueo cubre ambos gestores para ambos paquetes, para que no se vuelva a estrechar.
 */
test('🛡️ RENOVATE-001: los major de postgres, redis y valkey están bloqueados en docker-compose, helm-values, custom.regex y github-actions', () => {
  const config = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'renovate.json'), 'utf-8')) as {
    packageRules: PackageRule[];
  };
  const blockers = config.packageRules.filter(
    (rule) => rule.enabled === false && rule.matchUpdateTypes?.includes('major'),
  );

  for (const manager of ['docker-compose', 'helm-values', 'custom.regex', 'github-actions']) {
    for (const pkg of ['postgres', 'redis', 'valkey/valkey']) {
      assert.ok(
        blockers.some((rule) => rule.matchManagers?.includes(manager) && rule.matchPackageNames?.includes(pkg)),
        `RENOVATE-001: falta una regla que bloquee los major de '${pkg}' para el gestor '${manager}' ` +
          '(enabled: false con matchUpdateTypes: major)',
      );
    }
  }
});

/**
 * RENOVATE-002 — una opción inválida en `renovate.json` detiene a Renovate hospedado (no abre PRs de
 * dependencias y publica un issue de configuración). Una clave de comentario como `//gitsign` lo
 * provocaba, porque Renovate no admite claves arbitrarias. El validador oficial corre en Config
 * Linters; este test fija su presencia y la ausencia de claves de comentario, que es la causa
 * conocida, para que falle en local antes de llegar a CI.
 */
test('🛡️ RENOVATE-002: renovate.json no contiene claves de comentario inválidas', () => {
  const config = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'renovate.json'), 'utf-8')) as Record<string, unknown>;
  const commentKeys = Object.keys(config).filter((key) => key.startsWith('//'));

  assert.deepEqual(
    commentKeys,
    [],
    `RENOVATE-002: Renovate rechaza las claves de comentario (${commentKeys.join(', ')}) y deja de abrir PRs. ` +
      'Documenta la excepción en docs/devops/GITHUB_WORKFLOWS_GUIDE.md o usa "description" en una packageRule.',
  );
});

test('🛡️ RENOVATE-002: Config Linters valida renovate.json con el validador oficial, fijado por digest y en modo strict', () => {
  const linters = fs.readFileSync(path.join(ROOT_DIR, '.github/workflows/config-linters.yaml'), 'utf-8');

  assert.match(
    linters,
    /renovate-config-validator/,
    'RENOVATE-002: Config Linters debe ejecutar renovate-config-validator',
  );
  assert.match(
    linters,
    /renovate\/renovate:[\w.-]+@sha256:[0-9a-f]{64}/,
    'RENOVATE-002: la imagen de Renovate debe fijarse por tag y digest (supply chain, ADR-008)',
  );
  assert.match(
    linters,
    /renovate-config-validator[\s\S]*?--strict/,
    'RENOVATE-002: el validador debe correr con --strict',
  );
});

/**
 * RENOVATE-003 — el chart de Helm fija el digest de cada imagen en un campo aparte del `tag`
 * (INFRA-005) y el gestor `helm-values` solo ve el `tag`: un PR de Renovate cambiaría la etiqueta y
 * dejaría el digest anterior, de modo que el despliegue seguiría usando la imagen vieja con una
 * etiqueta que no la refleja. Por eso toda imagen del chart con digest se excluye de `helm-values` y
 * la actualiza el gestor `custom.regex` (RENOVATE-004), que lee `tag` y `digest` juntos. Las imágenes
 * propias (`pokedex-api`, `pokedex-web`) tampoco existen en un registro público y Renovate las reporta
 * como fallo de búsqueda.
 */
const OWN_IMAGES = ['pokedex-api', 'pokedex-web'];

interface ChartImage {
  repository: string;
  tag: string;
  digest: string;
}

function collectChartImages(node: unknown, out: ChartImage[] = []) {
  if (node && typeof node === 'object') {
    const record = node as Record<string, unknown>;
    if (typeof record.repository === 'string' && record.repository !== '' && 'digest' in record) {
      out.push({ repository: record.repository, tag: String(record.tag ?? ''), digest: String(record.digest ?? '') });
    }
    for (const value of Object.values(record)) collectChartImages(value, out);
  }
  return out;
}

const SHA256 = /^sha256:[a-f0-9]{64}$/;
const VALUES_PATH = 'infra/helm/pokedex/values.yaml';

function loadPinnedChartImages(): ChartImage[] {
  const values = yaml.load(fs.readFileSync(path.join(ROOT_DIR, VALUES_PATH), 'utf-8'));
  return collectChartImages(values).filter((image) => SHA256.test(image.digest));
}

test('🛡️ RENOVATE-003: las imágenes del chart con digest aparte o sin registro público se excluyen de helm-values', () => {
  const config = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'renovate.json'), 'utf-8')) as {
    packageRules: PackageRule[];
  };
  const disabled = new Set(
    config.packageRules
      .filter(
        (rule) =>
          rule.enabled === false && rule.matchManagers?.includes('helm-values') && !rule.matchUpdateTypes?.length,
      )
      .flatMap((rule) => rule.matchPackageNames ?? []),
  );

  const pinned = loadPinnedChartImages().map((image) => image.repository);
  assert.ok(pinned.length > 0, 'RENOVATE-003: se esperaba al menos una imagen del chart con digest');

  const missing = [...new Set([...pinned, ...OWN_IMAGES])].filter((repo) => !disabled.has(repo));
  assert.deepEqual(
    missing,
    [],
    `RENOVATE-003: Renovate cambiaría solo el tag de ${missing.join(', ')} en values.yaml y dejaría el digest ` +
      'anterior. Añádelas a una regla helm-values con enabled: false y cúbrelas con el gestor custom.regex ' +
      '(RENOVATE-004), que cambia tag y digest en el mismo PR.',
  );
});

/**
 * RENOVATE-004 — las imágenes del chart con digest aparte (`postgres`, `pgbouncer`, `redis`, `rclone`) las
 * actualiza un gestor `custom.regex` que lee `tag` y `digest` de cada bloque de `values.yaml`, porque
 * `helm-values` solo ve el `tag` (RENOVATE-003). Depende de un regex sobre el texto del archivo: si alguien
 * reformatea un bloque (comillas, orden, claves nuevas) deja de coincidir y Renovate deja de proponer esa
 * imagen sin ningún error. Este test fija que el regex encuentra exactamente las imágenes con digest del
 * chart y captura lo mismo que dice el YAML, y que el gestor está habilitado (`enabledManagers` es una lista
 * cerrada: sin `custom.regex` se ignora en silencio) y entra en las reglas que acotan esas imágenes.
 */
test('🛡️ RENOVATE-004: el gestor custom.regex encuentra tag y digest de cada imagen con digest del chart', () => {
  const config = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'renovate.json'), 'utf-8')) as {
    enabledManagers: string[];
    customManagers?: Array<{
      customType: string;
      managerFilePatterns: string[];
      matchStrings: string[];
      datasourceTemplate?: string;
    }>;
    packageRules: PackageRule[];
  };
  assert.ok(
    config.enabledManagers.includes('custom.regex'),
    "RENOVATE-004: 'custom.regex' debe estar en enabledManagers; sin él Renovate ignora el gestor sin avisar",
  );

  const content = fs.readFileSync(path.join(ROOT_DIR, VALUES_PATH), 'utf-8');
  const manager = config.customManagers?.find((candidate) => candidate.customType === 'regex');
  assert.ok(manager, 'RENOVATE-004: falta el gestor custom.regex del chart en renovate.json');
  assert.equal(manager.datasourceTemplate, 'docker');
  // Comparación literal: Renovate interpreta el patrón como regex, pero compilar aquí un patrón leído
  // del JSON sería un RegExp no literal (ReDoS, regla de Semgrep) y basta con fijar el valor esperado.
  assert.ok(
    manager.managerFilePatterns.includes('/^infra/helm/pokedex/values\\.yaml$/'),
    `RENOVATE-004: managerFilePatterns debe apuntar solo a ${VALUES_PATH}`,
  );

  const found = [...content.matchAll(new RegExp(manager.matchStrings[0], 'g'))].map((match) => ({
    repository: match.groups?.depName ?? '',
    tag: match.groups?.currentValue ?? '',
    digest: match.groups?.currentDigest ?? '',
  }));
  const key = (image: ChartImage) => `${image.repository}:${image.tag}@${image.digest}`;
  const expected = loadPinnedChartImages().map(key).sort();
  assert.deepEqual(
    found.map(key).sort(),
    expected,
    'RENOVATE-004: el regex no encuentra exactamente las imágenes con digest de values.yaml (¿se reformateó un ' +
      'bloque o se añadió una imagen sin listarla en el regex?). Renovate dejaría de proponer esa imagen sin ' +
      'ningún error; ajusta el regex o el bloque.',
  );

  // rclone se agrupa con el compose: el gestor del chart debe entrar en esa regla o el PR quedaría partido.
  const rcloneGroup = config.packageRules.find((rule) => rule.groupName === 'rclone');
  assert.ok(rcloneGroup, 'RENOVATE-004: falta la regla que agrupa rclone');
  for (const managerName of ['docker-compose', 'custom.regex']) {
    assert.ok(
      rcloneGroup.matchManagers?.includes(managerName),
      `RENOVATE-004: la regla de rclone debe incluir '${managerName}' para que compose y chart vayan en un solo PR`,
    );
  }
});

/**
 * RENOVATE-005 — versiones fijadas dentro de los workflows.
 *
 * Ningún gestor nativo de Renovate ve una versión que vive dentro de un `run:` o de un `with:` (Helm, OpenTofu,
 * kubeconform, kube-linter, Kyverno, Gitleaks, Gitsign) ni una imagen con digest dentro de un `docker run`. Un gestor
 * `custom.regex` las lee gracias a un comentario `# renovate: datasource=... depName=...` colocado justo encima. Si
 * alguien añade una herramienta sin comentario, o reformatea la línea, Renovate deja de verla sin ningún error: este
 * test fija el inventario esperado.
 */
const ANNOTATED_TOOLS = [
  'gitleaks/gitleaks',
  'helm/helm',
  'helm/helm',
  'helm/helm',
  'helm/helm', // .tool-versions
  'kyverno/kyverno',
  'opentofu/opentofu',
  'opentofu/opentofu', // .tool-versions
  'sigstore/gitsign',
  'stackrox/kube-linter',
  'yannh/kubeconform',
];

/** Herramientas que se descargan con un SHA-256 fijado en el workflow: no pueden actualizarse solo con la versión. */
const CHECKSUM_PINNED = [
  'gitleaks/gitleaks',
  'kyverno/kyverno',
  'sigstore/gitsign',
  'stackrox/kube-linter',
  'yannh/kubeconform',
];

test('🛡️ RENOVATE-005: el gestor custom.regex encuentra todas las versiones anotadas en los workflows', () => {
  const config = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'renovate.json'), 'utf-8')) as {
    customManagers: Array<{ managerFilePatterns: string[]; matchStrings: string[] }>;
    packageRules: PackageRule[];
  };
  const manager = config.customManagers.find((candidate) =>
    candidate.matchStrings.some((s) => s.includes('# renovate: datasource=')),
  );
  assert.ok(manager, 'RENOVATE-005: falta el gestor custom.regex de las versiones anotadas en los workflows');

  const workflowsDir = path.join(ROOT_DIR, '.github/workflows');
  const found: string[] = [];
  const annotatedFiles = [
    ...fs
      .readdirSync(workflowsDir)
      .filter((name) => name.endsWith('.yaml'))
      .map((name) => path.join(workflowsDir, name)),
    path.join(ROOT_DIR, '.tool-versions'),
    path.join(ROOT_DIR, '.agents/skills/repo-tool-exec/references/tool-catalog.yaml'),
  ];
  for (const file of annotatedFiles) {
    const content = fs.readFileSync(file, 'utf-8');
    // Comparación con el patrón literal del JSON: se compila solo para este contrato.
    // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp
    for (const match of content.matchAll(new RegExp(manager.matchStrings[0], 'g'))) {
      found.push(match.groups?.depName ?? '');
    }
  }
  assert.deepEqual(
    found.sort(),
    [...ANNOTATED_TOOLS].sort(),
    'RENOVATE-005: el regex no encuentra exactamente las herramientas anotadas. ¿Se añadió una versión fija sin ' +
      'su comentario `# renovate:` encima, o se reformateó la línea? Renovate dejaría de verla sin avisar.',
  );

  // Cada setup-helm (ci.yaml e infra.yaml) debe llevar su anotación: si no, esa copia envejece sola.
  let setupHelm = 0;
  for (const file of fs.readdirSync(workflowsDir).filter((name) => name.endsWith('.yaml'))) {
    setupHelm += (fs.readFileSync(path.join(workflowsDir, file), 'utf-8').match(/uses: azure\/setup-helm@/g) ?? [])
      .length;
  }
  // Las copias de los workflows más la de .tool-versions (la SSOT con la que el contrato de paridad las compara).
  assert.equal(
    found.filter((name) => name === 'helm/helm').length,
    setupHelm + 1,
    'cada uso de azure/setup-helm y la línea de .tool-versions deben estar anotados',
  );
});

test('🛡️ RENOVATE-005: las herramientas con checksum fijado no generan PRs que fallen la verificación', () => {
  const config = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'renovate.json'), 'utf-8')) as {
    packageRules: PackageRule[];
  };
  const rule = config.packageRules.find(
    (candidate) => (candidate as { dependencyDashboardApproval?: boolean }).dependencyDashboardApproval === true,
  );
  assert.ok(rule, 'RENOVATE-005: falta la regla con dependencyDashboardApproval para las herramientas con checksum');
  const names = (rule as { matchPackageNames?: string[] }).matchPackageNames ?? [];
  assert.deepEqual([...names].sort(), [...CHECKSUM_PINNED].sort());
});

test('🛡️ RENOVATE-005: las imágenes con digest de Config Linters y tool-catalog las ve el gestor custom.regex', () => {
  const config = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'renovate.json'), 'utf-8')) as {
    customManagers: Array<{ managerFilePatterns: string[]; matchStrings: string[]; datasourceTemplate?: string }>;
  };
  const manager = config.customManagers.find((candidate) =>
    candidate.managerFilePatterns.some((p) => p.includes('config-linters')),
  );
  assert.ok(manager, 'RENOVATE-005: falta el gestor de las imágenes de config-linters.yaml');
  assert.equal(manager.datasourceTemplate, 'docker');
  assert.ok(
    manager.managerFilePatterns.some((p) => p.includes('tool-catalog')),
    'RENOVATE-005: el gestor debe incluir tool-catalog.yaml para mantener paridad en los PRs de linters',
  );

  const content = fs.readFileSync(path.join(ROOT_DIR, '.github/workflows/config-linters.yaml'), 'utf-8');
  // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp
  const images = [...content.matchAll(new RegExp(manager.matchStrings[0], 'g'))].map(
    (match) => match.groups?.depName ?? '',
  );
  assert.deepEqual(images.sort(), ['ghcr.io/zizmorcore/zizmor', 'renovate/renovate', 'rhysd/actionlint']);

  const catalogContent = fs.readFileSync(
    path.join(ROOT_DIR, '.agents/skills/repo-tool-exec/references/tool-catalog.yaml'),
    'utf-8',
  );
  // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp
  const catalogImages = [...catalogContent.matchAll(new RegExp(manager.matchStrings[0], 'g'))].map(
    (match) => match.groups?.depName ?? '',
  );
  assert.deepEqual(catalogImages.sort(), ['ghcr.io/zizmorcore/zizmor', 'renovate/renovate', 'rhysd/actionlint']);
});

test('🛡️ RENOVATE-006: sin PRs duplicados entre github-actions y custom.regex para Helm y OpenTofu, y paridad multi-archivo completa', () => {
  const config = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'renovate.json'), 'utf-8')) as {
    customManagers: Array<{ managerFilePatterns: string[]; matchStrings: string[]; datasourceTemplate?: string }>;
    packageRules: PackageRule[];
  };

  // 1. github-actions debe tener deshabilitados helm y opentofu para no abrir PRs duplicados frente a custom.regex
  const disabledGhActions = config.packageRules.find(
    (rule) =>
      rule.enabled === false &&
      rule.matchManagers?.includes('github-actions') &&
      !rule.matchUpdateTypes?.length &&
      rule.matchPackageNames?.includes('helm') &&
      rule.matchPackageNames?.includes('opentofu'),
  );
  assert.ok(
    disabledGhActions,
    'RENOVATE-006: falta la regla que deshabilita helm y opentofu en github-actions para evitar PRs duplicados con custom.regex',
  );

  // 2. Los major (v4) de Helm deben estar bloqueados igual que en RENOVATE-001
  const helmMajorBlocker = config.packageRules.find(
    (rule) =>
      rule.enabled === false &&
      rule.matchUpdateTypes?.includes('major') &&
      rule.matchPackageNames?.includes('helm/helm') &&
      rule.matchPackageNames?.includes('alpine/helm'),
  );
  assert.ok(helmMajorBlocker, 'RENOVATE-006: los major de helm/helm y alpine/helm deben estar bloqueados');

  // 3. Grupos separados y atómicos para helm (helm/helm + alpine/helm) y opentofu (opentofu/opentofu)
  const helmGroup = config.packageRules.find((rule) => rule.groupName === 'helm');
  assert.ok(helmGroup, 'RENOVATE-006: falta la regla de agrupación atómica para helm');
  assert.deepEqual(
    [...(helmGroup.matchPackageNames ?? [])].sort(),
    ['alpine/helm', 'helm/helm'],
    'RENOVATE-006: el grupo helm debe unir helm/helm y alpine/helm',
  );

  const opentofuGroup = config.packageRules.find((rule) => rule.groupName === 'opentofu');
  assert.ok(opentofuGroup, 'RENOVATE-006: falta la regla de agrupación atómica para opentofu');
  assert.deepEqual(
    [...(opentofuGroup.matchPackageNames ?? [])].sort(),
    ['ghcr.io/opentofu/opentofu', 'opentofu/opentofu'],
    'RENOVATE-006: el grupo opentofu debe unir opentofu/opentofu y ghcr.io/opentofu/opentofu',
  );

  // 4. El customManager de paridad Docker multi-archivo debe capturar todas las referencias esperadas
  const parityManager = config.customManagers.find((candidate) =>
    candidate.managerFilePatterns.some((p) => p.includes('Taskfile')),
  );
  assert.ok(parityManager, 'RENOVATE-006: falta el customManager de paridad Docker multi-archivo');
  assert.equal(parityManager.datasourceTemplate, 'docker');

  const expectedMatchesByFile: Record<string, string[]> = {
    'Taskfile.yaml': ['alpine/helm'],
    '.agents/skills/repo-tool-exec/references/tool-catalog.yaml': ['alpine/helm', 'ghcr.io/opentofu/opentofu'],
    '.github/workflows/security-trivy.yaml': ['pgbouncer/pgbouncer', 'postgres', 'postgres', 'valkey/valkey'],
    'docs/runbooks/HELM_DEPLOYMENT_GUIDE.md': ['alpine/helm'],
    'docs/architecture/SECURITY_AND_NETWORK_ISOLATION.md': ['nginx', 'pgbouncer/pgbouncer'],
    'docs/best-practices/MEJORES_PRACTICAS_DOCKERFILE.md': ['nginx', 'node', 'node', 'node'],
    'scripts/dr_verify_restore.sh': ['postgres'],
  };

  for (const [relPath, expectedDeps] of Object.entries(expectedMatchesByFile)) {
    const fileContent = fs.readFileSync(path.join(ROOT_DIR, relPath), 'utf-8');
    // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp
    const matchedDeps = [...fileContent.matchAll(new RegExp(parityManager.matchStrings[0], 'g'))]
      .map((m) => m.groups?.depName ?? '')
      .sort();
    assert.deepEqual(
      matchedDeps,
      [...expectedDeps].sort(),
      `RENOVATE-006: el customManager de paridad no encontró las imágenes esperadas en ${relPath}`,
    );
  }

  // 5. Toda packageRule con matchPackageNames debe declarar minimumReleaseAge (regla SAST de Semgrep D8l2q)
  for (const rule of config.packageRules) {
    if (rule.matchPackageNames?.length) {
      assert.equal(
        (rule as { minimumReleaseAge?: string }).minimumReleaseAge,
        '7 days',
        `RENOVATE-006: la regla para [${rule.matchPackageNames.join(', ')}] debe declarar minimumReleaseAge: "7 days"`,
      );
    }
  }
});

/**
 * RENOVATE-007 — los bloques de overrides npm deben estar completamente deshabilitados para Renovate.
 * Debido a la arquitectura de la CLI de npm, ejecutar "npm install <pkg>@<ver>" sobre cualquier paquete
 * declarado en overrides falla invariablemente con EOVERRIDE ("Override for ... conflicts with direct dependency"),
 * imposibilitando la regeneración del lockfile por bots automatizados y rompiendo el CI. Las actualizaciones
 * de overrides se gestionan de forma 100% determinista y manual en auditorías de seguridad.
 */
test('🛡️ RENOVATE-007: los overrides de npm están completamente deshabilitados en Renovate para prevenir EOVERRIDE', () => {
  const config = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'renovate.json'), 'utf-8')) as {
    packageRules: Array<PackageRule & { matchDepTypes?: string[]; isVulnerabilityAlert?: boolean }>;
  };

  const blockerIndex = config.packageRules.findIndex(
    (rule) => rule.enabled === false && rule.matchDepTypes?.includes('overrides'),
  );
  assert.ok(
    blockerIndex !== -1,
    'RENOVATE-007: falta una regla que deshabilite completamente las actualizaciones sobre matchDepTypes: ["overrides"] ' +
      'para prevenir EOVERRIDE y desincronizaciones de lockfile en PRs automáticos.',
  );

  const enablingRule = config.packageRules.find(
    (rule) => rule.enabled === true && rule.matchDepTypes?.includes('overrides'),
  );
  assert.ok(
    !enablingRule,
    'RENOVATE-007: no debe existir ninguna regla que reactive matchDepTypes: ["overrides"] (ni siquiera por vulnerabilidades), ' +
      'ya que npm install <pkg>@<ver> falla indefectiblemente con EOVERRIDE al intentar regenerar package-lock.json.',
  );
});

/**
 * RENOVATE-008 — bloqueo contractual de upgrades major de Node.js (v26+) y separación de
 * required_providers (versions.tf) frente a provider (providers.tf) en entornos OpenTofu para
 * evitar advertencias falsas en checkForPendingVersions() del Dependency Dashboard.
 */
test('🛡️ RENOVATE-008: los major de Node.js (node, @types/node y actions/node-versions) están bloqueados en dockerfile, github-actions, npm y custom.regex', () => {
  const config = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'renovate.json'), 'utf-8')) as {
    packageRules: PackageRule[];
  };
  const blockers = config.packageRules.filter(
    (rule) => rule.enabled === false && rule.matchUpdateTypes?.includes('major'),
  );

  for (const manager of ['dockerfile', 'github-actions', 'npm', 'custom.regex']) {
    for (const pkg of ['node', '@types/node', 'actions/node-versions']) {
      assert.ok(
        blockers.some((rule) => rule.matchManagers?.includes(manager) && rule.matchPackageNames?.includes(pkg)),
        `RENOVATE-008: falta una regla que bloquee los major de '${pkg}' para el gestor '${manager}' ` +
          '(enabled: false con matchUpdateTypes: major)',
      );
    }
  }
});

test('🛡️ RENOVATE-008: los entornos OpenTofu separan required_providers (versions.tf) de provider (providers.tf) para evitar warnings de Renovate', () => {
  const envs = [
    'infra/opentofu/environments/lab',
    'infra/opentofu/environments/proxmox',
    'infra/opentofu/environments/cloud-template',
  ];

  for (const envDir of envs) {
    const absDir = path.join(ROOT_DIR, envDir);
    const tfFiles = fs.readdirSync(absDir).filter((file) => file.endsWith('.tf'));

    for (const file of tfFiles) {
      const parsed = readHcl(path.join(envDir, file));
      const hasRequiredProviders = blocksOf(parsed, 'terraform').some(
        (tf) => blocksOf(tf, 'required_providers').length > 0,
      );
      const hasProviderBlock = blocksOf(parsed, 'provider').length > 0;

      assert.equal(
        hasRequiredProviders && hasProviderBlock,
        false,
        `RENOVATE-008: ${envDir}/${file} mezcla terraform.required_providers con bloques provider; ` +
          'separarlos en versions.tf y providers.tf evita warnings en el Dependency Dashboard de Renovate.',
      );
    }
  }

  for (const envDir of ['infra/opentofu/environments/lab', 'infra/opentofu/environments/proxmox']) {
    const versionsPath = path.join(envDir, 'versions.tf');
    assert.ok(fs.existsSync(path.join(ROOT_DIR, versionsPath)), `RENOVATE-008: falta ${versionsPath}`);
    const versionsHcl = readHcl(versionsPath);
    const hasRequiredProviders = blocksOf(versionsHcl, 'terraform').some(
      (tf) => blocksOf(tf, 'required_providers').length > 0,
    );
    assert.ok(hasRequiredProviders, `RENOVATE-008: ${versionsPath} debe declarar terraform.required_providers`);

    const providersPath = path.join(envDir, 'providers.tf');
    assert.ok(fs.existsSync(path.join(ROOT_DIR, providersPath)), `RENOVATE-008: falta ${providersPath}`);
    const providersHcl = readHcl(providersPath);
    assert.ok(blocksOf(providersHcl, 'provider').length >= 1, `RENOVATE-008: ${providersPath} debe declarar provider`);
    assert.equal(
      blocksOf(providersHcl, 'terraform').length,
      0,
      `RENOVATE-008: ${providersPath} no debe declarar bloques terraform`,
    );
  }
});

test('🛡️ RENOVATE-009: toda imagen con tag semver en tool-catalog.yaml coincide con al menos un customManager de Renovate', () => {
  const config = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'renovate.json'), 'utf-8')) as {
    customManagers: Array<{ managerFilePatterns: string[]; matchStrings: string[]; datasourceTemplate?: string }>;
  };
  const catalogManagers = config.customManagers.filter(
    (manager) =>
      manager.datasourceTemplate === 'docker' &&
      manager.managerFilePatterns.some((pattern) => pattern.includes('tool-catalog')),
  );
  assert.ok(catalogManagers.length >= 2, 'Deben existir customManagers de Docker que cubran tool-catalog.yaml');

  const catalogContent = fs.readFileSync(
    path.join(ROOT_DIR, '.agents/skills/repo-tool-exec/references/tool-catalog.yaml'),
    'utf-8',
  );
  const semverImages = [
    ...catalogContent.matchAll(/^\s+image:\s*"([^\s:@]+):(v?\d+\.\d+\.\d+@sha256:[a-f0-9]{64})"/gm),
  ].map((m) => `${m[1]}:${m[2]}`);
  assert.ok(
    semverImages.length >= 12,
    `Se esperaban al menos 12 imágenes semver en tool-catalog.yaml; encontradas: ${semverImages.length}`,
  );

  const matched = new Set<string>();
  for (const manager of catalogManagers) {
    for (const pattern of manager.matchStrings) {
      // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp
      for (const m of catalogContent.matchAll(new RegExp(pattern, 'g'))) {
        matched.add(`${m.groups?.depName}:${m.groups?.currentValue}@${m.groups?.currentDigest}`);
      }
    }
  }

  const uncovered = semverImages.filter((img) => !matched.has(img));
  assert.deepEqual(
    uncovered,
    [],
    `RENOVATE-009: las siguientes imágenes semver de tool-catalog.yaml no están cubiertas por ningún customManager de Renovate:\n${uncovered.join('\n')}`,
  );
});
