import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import test from 'node:test';
import {
  compositeActionFiles,
  jobsOf,
  scriptsOf,
  stepsOf,
  triggersOf,
  usesAction,
  workflow,
  workflowFiles,
} from '../../helpers/ci-workflows.js';
import { ROOT_DIR } from '../../helpers/repo.js';
import { readYaml } from '../../helpers/yaml.js';

// Los workflows se verifican parseados (triggers, jobs, pasos, permisos).
// Suites hermanas:
//   - ci_topology_governance.test.ts (change-impact, concurrency, Quality Gate, Sonar, Trivy, Gitleaks)
//   - ci_pipeline_integrity.test.ts (Checkov SARIF, PUBDAG, COSIGN, PUBGATE, upload-artifact, GHCR)

// ==============================================================================
// GH-006: Gobernanza Integral de Workflows (Zero-Trust, Permissions & Secrets)
// ==============================================================================

test('🛡️ Workflow Governance: los 19 workflows declaran permisos explícitos y ninguno utiliza write-all', () => {
  const files = workflowFiles();

  assert.equal(
    files.length,
    19,
    `Se esperan exactamente 19 workflows en .github/workflows/, encontrados ${files.length}`,
  );

  for (const file of files) {
    const doc = workflow(file);
    const blocks = [doc.permissions, ...jobsOf(doc).map(([, job]) => job.permissions)].filter((p) => p !== undefined);

    // Debe existir declaración de permisos a nivel workflow o de jobs
    assert.ok(blocks.length > 0, `El workflow ${file} debe declarar un bloque de 'permissions:' explícito`);
    // Ningún workflow debe usar permisos globales inseguros como write-all
    assert.ok(
      blocks.every((permissions) => String(permissions).toLowerCase() !== 'write-all'),
      `El workflow ${file} no debe definir 'permissions: write-all'`,
    );
  }
});

test('🛡️ Workflow Governance: Zero-Trust Job-Level Permissions (el 100% de los jobs declara permisos explícitos)', () => {
  for (const file of workflowFiles()) {
    const parsed = workflow(file);

    // 1. Debe declarar permisos a nivel de workflow (top-level)
    assert.ok(
      parsed.permissions && typeof parsed.permissions === 'object',
      `El workflow ${file} debe declarar permissions a nivel de workflow`,
    );

    // 2. Cada job que no delegue en otro workflow (uses:) debe declarar su propio bloque permissions
    if (parsed.jobs && typeof parsed.jobs === 'object') {
      for (const [jobId, job] of jobsOf(parsed)) {
        if (job.uses) continue; // reusable invocations manejan sus permisos en el caller/callee
        assert.ok(
          job.permissions && typeof job.permissions === 'object',
          `El job '${jobId}' en ${file} debe declarar su propio bloque permissions: explícito (Least Privilege)`,
        );
      }
    }
  }
});

test('🛡️ Workflow Governance: Least Privilege en ZAP DAST (no solicita issues: write innecesario)', () => {
  const parsed = workflow('security-dast-zap.yaml');

  assert.equal(
    parsed.permissions?.issues,
    undefined,
    'security-dast-zap.yaml no debe solicitar permiso issues: write cuando allow_issue_writing es false',
  );
  assert.equal(
    parsed.jobs?.zap_scan?.permissions?.issues,
    undefined,
    'El job zap_scan no debe solicitar permiso issues: write',
  );
});

test('🛡️ Workflow Governance: Auditoría de Secretos conocidos y tipados en los 19 workflows', () => {
  const ALLOWED_SECRETS = new Set([
    'GITHUB_TOKEN',
    'SONAR_TOKEN',
    'LINEAR_API_KEY',
    'RULESET_ADMIN_TOKEN',
    'GRAFANA_CLOUD_METRICS_TOKEN',
  ]);

  for (const file of workflowFiles()) {
    // Se audita el workflow parseado: lo que se evalúa, no lo que se menciona en un comentario.
    const secretMatches = [...JSON.stringify(workflow(file)).matchAll(/secrets\.([A-Z0-9_]+)/g)].map((m) => m[1]);

    for (const secret of secretMatches) {
      assert.ok(
        ALLOWED_SECRETS.has(secret),
        `El workflow ${file} referencia el secreto '${secret}', que no pertenece a la SSOT de secretos gobernados [${Array.from(ALLOWED_SECRETS).join(', ')}]`,
      );
    }
  }
});

test('🛡️ Workflow Governance: workflows reusables no declaran trigger pull_request independiente', () => {
  const reusableWorkflows = [
    'ci.yaml',
    'infra.yaml',
    'web.yaml',
    'mobile.yaml',
    'config-linters.yaml',
    'security-code-scanning.yaml',
  ];

  for (const file of reusableWorkflows) {
    const triggers = triggersOf(workflow(file));

    assert.ok('workflow_call' in triggers, `${file} debe declarar trigger workflow_call`);
    assert.ok(
      !('pull_request' in triggers),
      `El workflow reusable ${file} no debe declarar trigger 'pull_request:' propio; debe ser orquestado por change-impact.yaml`,
    );
  }
});

// AUD-WF-GOV-001: `pr-governance` figuraba como control `always` en ci-impact.yaml y el
// orquestador lo emitía como output, pero ningún job lo consumía: `pr:validate` nunca
// corría en CI. Cada control `always` declara aquí su ejecutor; agregar uno nuevo sin
// ejecutor hace fallar el test.
test('🛡️ AUD-WF-GOV-001: cada control always del contrato de impacto tiene un ejecutor real', () => {
  const contract = readYaml<{ always: Array<{ id: string }> }>('.github/ci-impact.yaml');
  const orchestrator = workflow('change-impact.yaml') as {
    jobs: Record<string, { if?: string; needs?: string[]; steps?: Array<{ run?: string }> }>;
  };

  const executors: Record<string, { job?: string; output?: string; workflow?: string }> = {
    // Job del orquestador que consume el output y bloquea vía quality-gate.
    'pr-governance': { job: 'pr-governance', output: 'pr_governance' },
    // Workflow independiente con Required Check propio (ver test de Gitleaks).
    secrets: { workflow: 'security-gitleaks.yaml' },
  };

  for (const { id } of contract.always) {
    const executor = executors[id];
    assert.ok(executor, `El control always "${id}" no tiene ejecutor declarado`);

    if (executor.job) {
      const job = orchestrator.jobs[executor.job];
      assert.ok(job, `change-impact.yaml debe definir el job ${executor.job}`);
      assert.ok(
        String(job.if).includes(`outputs.${executor.output} == 'true'`),
        `${executor.job} debe condicionarse a outputs.${executor.output}`,
      );
      assert.ok(
        orchestrator.jobs['quality-gate'].needs?.includes(executor.job),
        `quality-gate debe depender de ${executor.job}`,
      );
    }
    if (executor.workflow) {
      assert.ok(
        'pull_request' in triggersOf(workflow(executor.workflow)),
        `${executor.workflow} debe ejecutarse en todo PR`,
      );
    }
  }

  const prGovernance = orchestrator.jobs['pr-governance'];
  const run = (prGovernance.steps ?? []).map((step) => step.run ?? '').join('\n');
  assert.match(run, /pr:validate -- --remote/, 'pr-governance debe validar el cuerpo remoto del PR');
  assert.match(
    String(prGovernance.if),
    /user\.type != 'Bot'/,
    'pr-governance debe excluir PRs de bots (promote y Renovate generan cuerpos propios)',
  );
});

test('⏱️ CI-003: todo job declara timeout-minutes y los workflows no reusables declaran concurrency', () => {
  const missingTimeout: string[] = [];
  const missingConcurrency: string[] = [];

  for (const file of workflowFiles().filter((f) => f.endsWith('.yaml'))) {
    const doc = workflow(file);
    const isReusable = 'workflow_call' in triggersOf(doc);

    // Un job que invoca un reusable (`uses:`) no admite timeout-minutes: lo declaran los jobs del reusable.
    for (const [id, job] of jobsOf(doc)) {
      if (!job.uses && typeof job['timeout-minutes'] !== 'number') {
        missingTimeout.push(`${file}:${id}`);
      }
    }
    // Los reusables no deben declarar concurrency (ver test de regresión de topología).
    if (!isReusable && !doc.concurrency) {
      missingConcurrency.push(file);
    }
  }

  assert.deepEqual(missingTimeout, [], 'Jobs sin timeout-minutes: un job colgado consumiría 6 horas de runner');
  assert.deepEqual(missingConcurrency, [], 'Workflows no reusables sin concurrency: los runs se solaparían');
});

test('🔐 CI-004: todo actions/checkout declara persist-credentials: false salvo los jobs que empujan a git', () => {
  // Con persist-credentials activo el GITHUB_TOKEN queda en .git/config y lo puede leer
  // cualquier step posterior. Solo release-tag.yaml necesita credenciales (git push de tags y ramas).
  const allowCredentials = new Set(['release-tag.yaml']);
  const offenders: string[] = [];

  for (const file of workflowFiles().filter((f) => f.endsWith('.yaml') && !allowCredentials.has(f))) {
    for (const [id, job] of jobsOf(workflow(file))) {
      for (const step of job.steps ?? []) {
        if (usesAction(step, 'actions/checkout') && step.with?.['persist-credentials'] !== false) {
          offenders.push(`${file}:${id}`);
        }
      }
    }
  }

  assert.deepEqual(offenders, [], 'Checkouts sin persist-credentials: false');
});

test('📌 CI-005: cada action se usa con un único SHA pineado en workflows y composite actions', () => {
  const pins = new Map<string, Set<string>>();
  const unpinned: string[] = [];

  for (const file of workflowFiles().filter((f) => f.endsWith('.yaml'))) {
    const doc = workflow(file);
    // `uses:` de pasos y de jobs que invocan otro workflow; las llamadas locales (./) no llevan SHA.
    const uses = [...stepsOf(doc).map((s) => s.uses), ...jobsOf(doc).map(([, job]) => job.uses)].filter(
      (value): value is string =>
        typeof value === 'string' && !value.startsWith('./') && !value.startsWith('docker://'),
    );
    for (const ref of uses) {
      const match = ref.match(/^([\w.-]+\/[\w./-]+)@([0-9a-f]{40})$/);
      if (!match) {
        unpinned.push(`${file}: ${ref}`);
        continue;
      }
      pins.set(match[1], (pins.get(match[1]) ?? new Set()).add(match[2]));
    }
  }

  for (const actionFile of compositeActionFiles()) {
    const actionDoc = readYaml<{ runs?: { steps?: Array<{ uses?: string }> } }>(actionFile);
    const uses = (actionDoc.runs?.steps ?? [])
      .map((s) => s.uses)
      .filter(
        (value): value is string =>
          typeof value === 'string' && !value.startsWith('./') && !value.startsWith('docker://'),
      );
    for (const ref of uses) {
      const match = ref.match(/^([\w.-]+\/[\w./-]+)@([0-9a-f]{40})$/);
      if (!match) {
        unpinned.push(`${actionFile}: ${ref}`);
        continue;
      }
      pins.set(match[1], (pins.get(match[1]) ?? new Set()).add(match[2]));
    }
  }

  const drift = [...pins].filter(([, shas]) => shas.size > 1).map(([action]) => action);
  assert.deepEqual(drift, [], 'Actions con más de un SHA pineado (versiones divergentes)');
  assert.deepEqual(unpinned, [], 'Actions externas sin SHA completo pineado');
});

test('🔎 CI-006: Zizmor corre en Config Linters con imagen fijada por digest y sin continue-on-error', () => {
  const doc = workflow('config-linters.yaml');
  const scripts = scriptsOf(stepsOf(doc)).join('\n');
  assert.match(
    scripts,
    /ghcr\.io\/zizmorcore\/zizmor:[\w.-]+@sha256:[0-9a-f]{64}/,
    'Zizmor debe fijarse por tag y digest',
  );
  assert.match(scripts, /--min-severity=medium/, 'Zizmor debe bloquear desde severidad medium');
  const silenced = [...jobsOf(doc).map(([, job]) => job), ...stepsOf(doc)].filter(
    (node) => node['continue-on-error'] === true || node['continue-on-error'] === 'true',
  );
  assert.deepEqual(silenced, [], 'Zizmor no debe ignorar sus fallos');
  assert.ok(
    fs.existsSync(path.join(ROOT_DIR, '.github/zizmor.yaml')),
    'Debe existir .github/zizmor.yaml con las excepciones justificadas',
  );
});

test('📚 CI-008: docs-gate lintea AGENTS.md y .agents/ y ejecuta docs:validate', () => {
  // `docs:validate` y el lint de `.agents/` solo se ejercían a través de `npm test`
  // y de rutas fijas, así que un PR puramente documental (que omite `npm test`)
  // podía pasar CI sin que nadie los ejecutara.
  const runs = scriptsOf(workflow('ci.yaml').jobs['docs-gate']?.steps ?? []);

  const lint = runs.find((run) => run.includes('lint:md'));
  assert.ok(lint, 'docs-gate debe ejecutar el Markdown Quality Gate');
  for (const target of ['README.md', 'SECURITY.md', 'AGENTS.md', 'docs/', '.agents/']) {
    assert.ok(lint.includes(target), `docs-gate debe lintear ${target}`);
  }
  assert.ok(
    runs.some((run) => run.includes('npm run docs:validate')),
    'docs-gate debe ejecutar npm run docs:validate',
  );
});

test('🔑 CI-007 / AUD-WF-PRT-001: ningún workflow utiliza pull_request_target', () => {
  // AUD-WF-PRT-001 (Opción A): pull_request_target falla con startup_failure por política
  // de GitHub Actions y corre con secretos en el contexto del repo base. Debe permanecer erradicado.
  const offenders: string[] = [];

  for (const file of workflowFiles().filter((f) => f.endsWith('.yaml'))) {
    const doc = workflow(file);
    if ('pull_request_target' in triggersOf(doc)) {
      offenders.push(file);
    }
  }

  assert.deepEqual(offenders, [], 'Ningún workflow debe declarar el trigger pull_request_target');
});
