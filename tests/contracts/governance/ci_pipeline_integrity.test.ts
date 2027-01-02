import assert from 'node:assert/strict';
import test from 'node:test';
import {
  jobsOf,
  scriptsOf,
  stepsOf,
  usesAction,
  workflow,
  workflowFiles,
  workflowText,
} from '../../helpers/ci-workflows.js';
import { readYaml } from '../../helpers/yaml.js';

test('🔐 Checkov: el job de IaC sigue bloqueando y además sube su SARIF a Code Scanning', () => {
  const job = workflow('infra.yaml').jobs['validate-checkov'];
  const checkov = job.steps.find((step: any) => String(step.uses ?? '').startsWith('bridgecrewio/checkov-action@'));
  assert.ok(checkov, 'validate-checkov debe ejecutar checkov-action');
  assert.equal(checkov.with.soft_fail, false, 'el SARIF no debe volver no bloqueante al gate');
  assert.match(String(checkov.with.output_format), /\bsarif\b/);
  assert.match(String(checkov.with.output_file_path), /checkov\.sarif/);

  const upload = job.steps.find((step: any) =>
    String(step.uses ?? '').startsWith('github/codeql-action/upload-sarif@'),
  );
  assert.ok(upload, 'debe subir el SARIF con upload-sarif');
  assert.match(String(upload.uses), /@[a-f0-9]{40}$/, 'la acción se fija por SHA completo');
  assert.equal(upload.if, 'always()', 'el SARIF se sube aunque Checkov falle');
  assert.equal(upload.with.sarif_file, 'checkov.sarif');
  assert.equal(upload.with.category, 'checkov');
  assert.equal(job.permissions['security-events'], 'write');

  // Un reusable workflow no puede exceder los permisos que le concede el job invocador.
  const caller = workflow('change-impact.yaml').jobs.infra;
  assert.equal(
    caller.permissions['security-events'],
    'write',
    'el orquestador debe conceder security-events: write a infra',
  );
});

test('🔐 Checkov: .checkov.yaml restringe los mismos frameworks que el job validate-checkov de CI', () => {
  const job = workflow('infra.yaml').jobs['validate-checkov'];
  const checkovStep = job.steps.find((step: { uses?: string }) =>
    String(step.uses ?? '').startsWith('bridgecrewio/checkov-action@'),
  );
  assert.ok(checkovStep, 'validate-checkov debe ejecutar checkov-action');

  const ciFrameworks = String(checkovStep.with.framework ?? '')
    .split(',')
    .map((f) => f.trim())
    .filter(Boolean)
    .sort();
  assert.ok(ciFrameworks.length > 0, 'infra.yaml debe declarar framework en validate-checkov');

  const localConfig = readYaml<{ framework?: string[] }>('.checkov.yaml');
  const localFrameworks = [...(localConfig.framework ?? [])]
    .map((f) => f.trim())
    .filter(Boolean)
    .sort();
  assert.deepEqual(
    localFrameworks,
    ciFrameworks,
    '.checkov.yaml debe declarar los mismos frameworks que validate-checkov en infra.yaml (AUD-OPS-CHECKOV-001)',
  );
});

// ==============================================================================
// AUD-CI-PIPE-001: `grep -q` no debe cerrar una tubería cuyo productor sigue escribiendo
// ==============================================================================

/**
 * `grep -q` sale en el primer acierto y cierra la tubería. Si el productor (`curl`, `kubectl logs`, `gh api`)
 * aún está escribiendo, recibe un error de escritura (curl: exit 23) y, bajo `set -o pipefail`, la tubería falla
 * aunque la línea buscada exista. Con `/metrics`, donde `pokedex_storage_status` va al principio y le siguen varios
 * KB, el job de Kind falló de forma intermitente con «pokedex_storage_status no es 1» con la métrica correcta.
 * Reproducido: 29 de 300 ejecuciones con `curl | grep -q`; 0 de 300 capturando la salida antes.
 */
const PRODUCER_PIPED_INTO_GREP_Q = /\b(?:curl|wget|kubectl\s+logs|gh\s+api)\b[^|\n]*\|\s*grep\s+-[a-zA-Z]*q/;

test('🐛 AUD-CI-PIPE-001: ningún script run: encadena un productor con `grep -q` (tubería cerrada por el lector)', () => {
  const offenders: string[] = [];
  for (const file of workflowFiles()) {
    for (const script of scriptsOf(stepsOf(workflow(file)))) {
      // Une las continuaciones de línea para detectar también los comandos partidos con `\`
      const joined = script.replaceAll(/\\\r?\n\s*/g, ' ');
      for (const line of joined.split('\n')) {
        if (PRODUCER_PIPED_INTO_GREP_Q.test(line)) offenders.push(`${file}: ${line.trim()}`);
      }
    }
  }

  assert.deepEqual(
    offenders,
    [],
    'Capture la salida en una variable y busque en ella (`OUT="$(curl ...)"; grep -q ... <<<"$OUT"`), o use `grep` sin -q:\n' +
      offenders.join('\n'),
  );
});

// ==============================================================================
// AUD-CI-PUBDAG-001: El job publish debe esperar a la suite de tests (sonarcloud)
// ==============================================================================

test('🔒 AUD-CI-PUBDAG-001: publish espera a sonarcloud (tests con BD/Redis), semgrep y calidad', () => {
  const ci = workflow('ci.yaml');
  const publishJob = ci.jobs.publish;
  assert.ok(publishJob, 'ci.yaml debe definir el job publish');

  const needs: string[] = Array.isArray(publishJob.needs) ? publishJob.needs : [publishJob.needs];
  assert.ok(needs.includes('sonarcloud'), 'publish debe depender de sonarcloud para no publicar artefactos sin tests');
  assert.ok(needs.includes('code-quality'), 'publish debe depender de code-quality');
  assert.ok(needs.includes('semgrep'), 'publish debe depender de semgrep');
  assert.ok(needs.includes('trivy-scan'), 'publish debe depender de trivy-scan');
});

test('🔒 AUD-CI-PUBDAG-002: publish espera vía publish-gate a Infra CI y Frontend Web CI en push a main', () => {
  const ci = workflow('ci.yaml');
  const orchestrator = workflow('change-impact.yaml');

  assert.equal(
    orchestrator.jobs['ci-core'].permissions?.actions,
    'read',
    'ci-core debe propagar actions: read para que publish-gate consulte el estado de pipelines hermanos',
  );

  const gate = ci.jobs['publish-gate'];
  assert.ok(gate, 'ci.yaml debe definir el job publish-gate');
  assert.equal(gate.permissions?.actions, 'read', 'publish-gate debe declarar permissions.actions: read');
  const gateScript = scriptsOf(gate.steps ?? []).join('\n');
  assert.match(gateScript, /⚙️ Infra CI \//, 'publish-gate debe vigilar Infra CI');
  assert.match(gateScript, /🌐 Frontend Web CI \//, 'publish-gate debe vigilar Frontend Web CI');
  assert.match(gateScript, /⚡ Config Linters \//, 'publish-gate debe vigilar Config Linters (AUD-CI-PUBGATE-001)');
  assert.match(
    gateScript,
    /🛡️ Security Code Scanning \//,
    'publish-gate debe vigilar Security Code Scanning (AUD-CI-PUBGATE-001)',
  );
  assert.doesNotMatch(gateScript, /gh api[^\n]*--slurp[^\n]*--jq/, 'gh api no soporta combinar --slurp con --jq');
  assert.match(
    gateScript,
    /gh api[^\n]*--slurp[^\n]*\|\s*jq/,
    'publish-gate debe encadenar gh api --paginate --slurp con | jq',
  );

  const publishJob = ci.jobs.publish;
  const needs: string[] = Array.isArray(publishJob.needs) ? publishJob.needs : [publishJob.needs];
  assert.ok(needs.includes('publish-gate'), 'publish debe depender de publish-gate');
});

test('🔐 AUD-CI-COSIGN-001: cosign verify en ci.yaml exige la identidad OIDC exacta del workflow en main', () => {
  const ci = workflow('ci.yaml');
  const publishScripts = scriptsOf(ci.jobs.publish.steps ?? []).join('\n');
  const expectedIdentity =
    '--certificate-identity="https://github.com/${{ github.repository }}/.github/workflows/ci.yaml@refs/heads/main"';

  assert.doesNotMatch(
    publishScripts,
    /--certificate-identity-regexp/,
    'ci.yaml no debe usar --certificate-identity-regexp sin anclaje al verificar firmas o atestaciones Cosign',
  );

  const matches = publishScripts.match(/--certificate-identity="[^"]+"/g) ?? [];
  assert.equal(
    matches.length,
    3,
    `Se esperaban 3 verificaciones Cosign con identidad exacta en publish (actual: ${matches.length})`,
  );
  for (const flag of matches) {
    assert.equal(flag, expectedIdentity);
  }
});

test('⚙️ AUD-CI-PIPE-002: governance-ruleset-parity fija Node 24 y release-tag protege npm version con --ignore-scripts', () => {
  const parity = workflow('governance-ruleset-parity.yaml');
  const paritySteps = parity.jobs['ruleset-parity'].steps ?? [];
  assert.ok(
    paritySteps.some(
      (s: { uses?: string }) =>
        usesAction(s, 'actions/setup-node') || s.uses === './.github/actions/setup-node-monorepo',
    ),
    'governance-ruleset-parity.yaml debe fijar Node 24 mediante setup-node o setup-node-monorepo',
  );

  const composite = readYaml<{
    inputs?: { 'node-version'?: { default?: string } };
    runs?: { steps?: Array<{ uses?: string; run?: string }> };
  }>('.github/actions/setup-node-monorepo/action.yaml');
  assert.equal(composite.inputs?.['node-version']?.default, '24', 'La composite action debe fijar Node 24 por defecto');
  assert.ok(
    (composite.runs?.steps ?? []).some((s) => usesAction(s, 'actions/setup-node')),
    'setup-node-monorepo debe delegar en actions/setup-node pinneado por SHA',
  );
  assert.ok(
    (composite.runs?.steps ?? []).some((s) => (s.run ?? '').includes('npm ci --ignore-scripts')),
    'setup-node-monorepo debe instalar dependencias con --ignore-scripts',
  );

  const release = workflow('release-tag.yaml');
  const releaseScripts = scriptsOf(release.jobs['auto-tag-and-release'].steps ?? []).join('\n');
  assert.match(
    releaseScripts,
    /npm version "\$VERSION" --no-git-tag-version --allow-same-version --ignore-scripts/,
    'release-tag.yaml debe ejecutar npm version con --ignore-scripts',
  );
});

test('🚦 AUD-WF-PUBGATE-001: REQUIRED_PREFIXES en publish-gate coincide 1:1 con los pipelines hermanos de change-impact.yaml', () => {
  const orchestrator = workflow('change-impact.yaml');
  const siblingNames = jobsOf(orchestrator)
    .filter(([id, job]) => Boolean(job.uses) && id !== 'ci-core')
    .map(([, job]) => `${String(job.name)} /`)
    .sort();

  const gateScript = scriptsOf(workflow('ci.yaml').jobs['publish-gate']?.steps ?? []).join('\n');
  const prefixesMatch = gateScript.match(/REQUIRED_PREFIXES=\(([^)]+)\)/);
  assert.ok(prefixesMatch, 'publish-gate debe declarar REQUIRED_PREFIXES=(...)');
  const declaredPrefixes = [...prefixesMatch[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]).sort();

  assert.deepEqual(
    declaredPrefixes,
    siblingNames,
    'REQUIRED_PREFIXES de publish-gate debe cubrir exactamente todos los pipelines hermanos de change-impact.yaml',
  );
});

test('📦 AUD-WF-GOV-001: todo upload-artifact declara retention-days explícito (> 0)', () => {
  const missingRetention: string[] = [];

  for (const file of workflowFiles().filter((f) => f.endsWith('.yaml'))) {
    for (const [jobId, job] of jobsOf(workflow(file))) {
      for (const step of job.steps ?? []) {
        if (!usesAction(step, 'actions/upload-artifact')) continue;
        const retention = step.with?.['retention-days'];
        if (typeof retention !== 'number' || retention <= 0) {
          missingRetention.push(`${file}:${jobId}:${step.name ?? 'unnamed'}`);
        }
      }
    }
  }

  assert.deepEqual(missingRetention, [], 'Todos los upload-artifact deben definir retention-days > 0');
});

test('🧹 AUD-CI-GHCR-001: ghcr-retention.yaml no afirma que ci.yaml ejecuta delete-untagged: true', () => {
  const ghcrRetention = workflowText('ghcr-retention.yaml');
  assert.doesNotMatch(
    ghcrRetention,
    /ci\.yaml[\s\S]{0,120}delete-untagged:\s*true/,
    'ghcr-retention.yaml no debe afirmar que ci.yaml ejecuta delete-untagged: true',
  );
});
