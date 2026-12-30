import test from 'node:test';
import assert from 'node:assert/strict';
import * as path from 'node:path';
import * as fs from 'node:fs';
import { ROOT_DIR } from '../../helpers/repo.js';
import { readYaml } from '../../helpers/yaml.js';

// Los workflows se verifican parseados (triggers, jobs, pasos, permisos): una clave comentada o una mención en un
// comentario siguen "apareciendo" en el texto sin que GitHub Actions las evalúe. Solo se leen como texto los
// comentarios de gobernanza (que son lo que se verifica) y los archivos que no son YAML.

const WORKFLOWS = '.github/workflows';
const ACTIONS_DIR = '.github/actions';
const workflow = (file: string): any => readYaml(`${WORKFLOWS}/${file}`);
const workflowText = (file: string) => fs.readFileSync(path.join(ROOT_DIR, WORKFLOWS, file), 'utf8');
const workflowFiles = () =>
  fs.readdirSync(path.join(ROOT_DIR, WORKFLOWS)).filter((f) => f.endsWith('.yaml') || f.endsWith('.yml'));
const compositeActionFiles = (): string[] => {
  const actionsRoot = path.join(ROOT_DIR, ACTIONS_DIR);
  if (!fs.existsSync(actionsRoot)) return [];
  return fs
    .readdirSync(actionsRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => `${ACTIONS_DIR}/${entry.name}/action.yaml`)
    .filter((relPath) => fs.existsSync(path.join(ROOT_DIR, relPath)));
};
/** Triggers de un workflow (`on`; YAML 1.1 puede interpretar la clave como el booleano `true`). */
const triggersOf = (doc: any): Record<string, unknown> => (doc.on ?? doc.true ?? {}) as Record<string, unknown>;
const jobsOf = (doc: any): Array<[string, any]> => Object.entries(doc.jobs ?? {});
const stepsOf = (doc: any): any[] => jobsOf(doc).flatMap(([, job]) => job.steps ?? []);
const usesAction = (step: any, action: string) => String(step.uses ?? '').startsWith(`${action}@`);
/** Scripts `run:` de un conjunto de pasos, sin las líneas de shell comentadas. */
const scriptsOf = (steps: any[]): string[] =>
  steps
    .filter((s) => typeof s.run === 'string')
    .map((s) =>
      s.run
        .split('\n')
        .filter((line: string) => !line.trimStart().startsWith('#'))
        .join('\n'),
    );

// ==============================================================================
// Topología de CI / Orquestación Reutilizable
// ==============================================================================

test('🎯 CI topology: workflows condicionales delegan la decisión a change-impact.yaml', () => {
  const orchestrator = workflow('change-impact.yaml');
  const invoked = jobsOf(orchestrator).map(([, job]) => job.uses);
  for (const file of ['web.yaml', 'mobile.yaml', 'config-linters.yaml', 'security-code-scanning.yaml']) {
    const triggers = triggersOf(workflow(file));
    assert.ok('workflow_call' in triggers, `${file} debe ser reutilizable`);
    assert.ok(!('pull_request' in triggers), `${file} no debe decidir por paths en PR`);
    assert.ok(invoked.includes(`./.github/workflows/${file}`), `change-impact.yaml debe invocar ${file}`);
  }
});

test('⚙️ CI topology (REGRESIÓN): los reusable workflows no deben declarar concurrency', () => {
  // En un reusable workflow, `github.workflow` conserva el nombre del workflow
  // INVOCADOR. Todos los reusables calculaban por tanto el mismo grupo de
  // concurrencia y, con `cancel-in-progress: true`, cada uno cancelaba al
  // siguiente. Los jobs `infra`, `frontend-web` y `security-code-scanning`
  // nunca se ejecutaban pese a que sus triggers fueran `true`, dejando la
  // validación de IaC, Ansible, OpenTofu, Kyverno y K8s completamente muda.
  // La serialización por PR ya la aplica `change-impact.yaml` a nivel superior.
  const reusables = [
    'ci.yaml',
    'infra.yaml',
    'web.yaml',
    'mobile.yaml',
    'config-linters.yaml',
    'security-code-scanning.yaml',
  ];

  for (const file of reusables) {
    assert.equal(
      workflow(file).concurrency,
      undefined,
      `${file} no debe declarar concurrency: colisiona con los demás reusables y cancela jobs`,
    );
  }
});

test('⚙️ CI topology: el orquestador serializa por PR y no cancela las corridas de push a main', () => {
  const { concurrency } = workflow('change-impact.yaml');
  assert.ok(concurrency?.group, 'change-impact.yaml debe mantener su concurrency');
  // En un PR cancela la corrida previa del mismo PR (mismo `github.ref`).
  assert.match(concurrency.group, /github\.ref/, 'el grupo de un PR se calcula por ref');
  assert.equal(
    concurrency['cancel-in-progress'],
    "${{ github.event_name == 'pull_request' }}",
    'solo los PR cancelan corridas previas',
  );
  // En un push a main el grupo es único por commit: release-tag.yaml espera la imagen firmada de ese SHA
  // por `publish`, y una corrida cancelada por una fusión posterior la dejaría sin publicar.
  assert.match(concurrency.group, /github\.event_name == 'push' && github\.sha/, 'un push usa su SHA como grupo');
});

test('🤖 CI topology: evals de agentes corren en code-quality y aas-governance está retirado', () => {
  const orchestrator = workflow('change-impact.yaml');
  const ci = workflow('ci.yaml');

  assert.equal(
    ci.jobs['aas-governance'],
    undefined,
    'el job aas-governance debe estar retirado tras la eliminación de AAS',
  );
  assert.equal(
    orchestrator.jobs['detect-impact'].outputs.agent_governance,
    undefined,
    'detect-impact no debe exponer la salida retirada agent_governance',
  );
  assert.equal(
    orchestrator.jobs['ci-core'].with.agent_governance,
    undefined,
    'ci-core no debe pasar el input retirado agent_governance',
  );
  assert.equal(
    (triggersOf(ci).workflow_call as any).inputs.agent_governance,
    undefined,
    'ci.yaml no debe declarar el input retirado agent_governance',
  );

  const codeQuality = scriptsOf(ci.jobs['code-quality'].steps).join('\n');
  assert.match(codeQuality, /npm run evals/, 'code-quality debe ejecutar las evaluaciones de .agents/evals');
});

test('⚡ CI-002: los Config Linters no son un Quality Gate propio y su fallo sí bloquea', () => {
  // La decisión está documentada en el propio workflow (comentarios), por eso se lee como texto.
  const linters = workflowText('config-linters.yaml');
  assert.match(linters, /CI-002/, 'config-linters.yaml debe referenciar la decisión CI-002');
  assert.match(
    linters,
    /no es un Quality Gate por si mismo/,
    'config-linters.yaml debe declarar que no es un Quality Gate por si mismo',
  );
  assert.match(linters, /Quality Gate/, 'config-linters.yaml debe remitir al Quality Gate único y bloqueante');

  // Sin continue-on-error: el fallo debe ser una señal real, no silenciada (MegaLinter
  // corría con continue-on-error y DISABLE_ERRORS y por eso no aportaba señal).
  const doc = workflow('config-linters.yaml');
  const silenced = [...jobsOf(doc).map(([, job]) => job), ...stepsOf(doc)].filter(
    (node) => node['continue-on-error'] === true || node['continue-on-error'] === 'true',
  );
  assert.deepEqual(silenced, [], 'El job de Config Linters no debe usar continue-on-error');

  // La imagen de actionlint se fija por digest (supply chain).
  assert.match(
    scriptsOf(stepsOf(doc)).join('\n'),
    /rhysd\/actionlint:[\d.]+@sha256:[a-f0-9]{64}/,
    'actionlint debe ejecutarse desde una imagen fijada por digest',
  );

  // MegaLinter ya no existe en el repositorio.
  assert.ok(
    !fs.existsSync(path.join(ROOT_DIR, '.github/workflows/mega-linter.yaml')),
    'mega-linter.yaml debe estar retirado',
  );
  assert.ok(!fs.existsSync(path.join(ROOT_DIR, '.mega-linter.yml')), '.mega-linter.yml debe estar retirado');
});

test('🛡️ El ruleset declarativo debe registrar los tres required checks', () => {
  const rulesetPath = path.join(ROOT_DIR, '.github/rulesets/main-protection.json');
  const ruleset = JSON.parse(fs.readFileSync(rulesetPath, 'utf-8'));

  const rsc = ruleset.rules.find((r: { type: string }) => r.type === 'required_status_checks');
  assert.ok(rsc, 'El ruleset debe declarar la regla required_status_checks');

  const contexts: string[] = rsc.parameters.required_status_checks.map((c: { context: string }) => c.context);

  // El gate agregador debe estar registrado: es lo que convierte a bloqueantes
  // los pipelines que el orquestador decide no ejecutar por radio de impacto.
  assert.ok(
    contexts.includes('🚦 Quality Gate'),
    'main-protection.json debe registrar `🚦 Quality Gate` como required check',
  );

  // Gitleaks corre standalone: el gate NO lo espera en su `needs`, asi que
  // eliminarlo del ruleset dejaria la deteccion de secretos sin bloquear merge.
  assert.ok(
    contexts.includes('🛡️ Gitleaks Secret Detection'),
    'main-protection.json debe conservar `🛡️ Gitleaks Secret Detection` (workflow standalone)',
  );
  assert.ok(
    contexts.includes('🚀 Core CI / 🔍 Auditoría de Calidad y Complejidad'),
    'main-protection.json debe conservar el check nativo de Core CI',
  );

  // Regresión (PR #850): si `ci-core` declara `if:` en el workflow invocador y se
  // omite por completo (p. ej. en PRs de OpenTofu o Ansible), GitHub Actions no
  // expande `ci.yaml` y jamás emite `🚀 Core CI / 🔍 Auditoría de Calidad y Complejidad`
  // (ni siquiera como `SKIPPED`), dejando el PR bloqueado en `main-protection`.
  const orchestrator = workflow('change-impact.yaml');
  assert.equal(
    orchestrator.jobs['ci-core'].if,
    undefined,
    'ci-core no debe declarar `if:` en change-impact.yaml; cada job de ci.yaml evalúa su propio `if:` para emitir `SKIPPED` sin bloquear el ruleset',
  );

  // La documentacion de arquitectura no debe seguir marcando el gate como pendiente.
  const lifecycle = fs.readFileSync(path.join(ROOT_DIR, 'docs/architecture/APPLICATION_LIFECYCLE.md'), 'utf-8');
  assert.doesNotMatch(
    lifecycle,
    /Pendiente de aplicacion en el ruleset/,
    'APPLICATION_LIFECYCLE.md no debe afirmar que el gate sigue pendiente de aplicar',
  );
  assert.match(
    lifecycle,
    /Registrado en el ruleset/,
    'APPLICATION_LIFECYCLE.md debe declarar el gate como registrado en el ruleset',
  );
});

test('🚦 Quality Gate: el agregador existe y es fail-closed con if: always()', () => {
  const orchestrator = workflow('change-impact.yaml');
  const gate = orchestrator.jobs['quality-gate'];

  // El gate existe para que el ruleset pueda declarar UN solo required check.
  assert.ok(gate, 'change-impact.yaml debe definir el job quality-gate');

  // `needs` debe cubrir TODOS los demás jobs del orquestador: si falta alguno,
  // un fallo en ese pipeline no bloquearia el merge.
  const needs: string[] = gate.needs;
  assert.ok(Array.isArray(needs), 'quality-gate debe declarar needs');
  const others = jobsOf(orchestrator)
    .map(([id]) => id)
    .filter((id) => id !== 'quality-gate');
  assert.deepEqual(
    others.filter((id) => !needs.includes(id)),
    [],
    'quality-gate debe depender de todos los demás jobs del orquestador',
  );

  // Sin `if: always()` el gate no se ejecuta cuando un job previo falla u se omite,
  // que es justamente el escenario que debe bloquear.
  assert.equal(String(gate.if).trim(), 'always()', 'quality-gate debe ejecutarse aunque sus dependencias no corran');

  // La semántica: `skipped` no bloquea (el radio de impacto no lo requería),
  // cualquier otro resultado distinto de success sí bloquea.
  const script = scriptsOf(gate.steps).join('\n');
  assert.match(
    script,
    /success\|skipped\)/,
    'El gate debe tratar `skipped` como no bloqueante (evita deadlocks por jobs condicionales)',
  );
  assert.match(script, /exit 1/, 'El gate debe salir con error cuando un pipeline no cumple');
});

test('🚦 Quality Gate: el check del gate tiene el nombre que espera el ruleset', () => {
  // El ruleset referencia los checks por su nombre mostrado. Este job no es
  // reusable, por lo que el context es exactamente el `name:` del job.
  const ruleset = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, '.github/rulesets/main-protection.json'), 'utf-8'));
  const contexts: string[] = ruleset.rules
    .filter((r: { type: string }) => r.type === 'required_status_checks')
    .flatMap((r: any) => r.parameters.required_status_checks.map((c: { context: string }) => c.context));

  const name = workflow('change-impact.yaml').jobs['quality-gate'].name;
  assert.equal(name, '🚦 Quality Gate', 'El nombre visible del gate debe ser "🚦 Quality Gate" para branch protection');
  assert.ok(contexts.includes(name), 'el nombre del job quality-gate debe coincidir con un required check del ruleset');
});

test('⚙️ CI topology: change-impact.yaml es el único propietario de Trivy para imágenes de aplicación', () => {
  const ci = workflow('ci.yaml');
  const scheduled = workflow('security-trivy.yaml');
  assert.ok(ci.jobs['trivy-scan'], 'ci.yaml debe definir el job trivy-scan');

  const triggers = triggersOf(scheduled);
  assert.ok(!('pull_request' in triggers) && !('push' in triggers), 'el Trivy programado no debe correr en PR ni push');
  assert.ok('schedule' in triggers, 'el Trivy programado debe correr por schedule');
  assert.ok(scheduled.jobs['infra-images-scan'], 'el Trivy programado debe escanear las imágenes de infraestructura');
  assert.doesNotMatch(
    scriptsOf(stepsOf(scheduled)).join('\n'),
    /docker build|pokedex-server:test|pokedex-web:test/,
    'el Trivy programado no debe construir imágenes de aplicación',
  );
});

test('📊 CI topology: SonarQube Cloud tiene un único propietario de análisis real', () => {
  const ci = workflow('ci.yaml');
  const orchestrator = workflow('change-impact.yaml');
  const sync = workflow('sonar-linear-sync.yaml');
  const sonarProperties = fs.readFileSync(path.join(ROOT_DIR, 'sonar-project.properties'), 'utf-8');

  const scanners = stepsOf(ci).filter((s) => usesAction(s, 'SonarSource/sonarqube-scan-action'));
  assert.equal(scanners.length, 1, 'ci.yaml debe contener exactamente un scanner SonarQube Cloud');
  assert.match(
    scanners[0].uses,
    /^SonarSource\/sonarqube-scan-action@[a-f0-9]{40}$/,
    'La acción Sonar debe estar fijada por SHA completo',
  );
  // La versión documentada es un comentario al lado del SHA: se lee como texto.
  assert.match(
    workflowText('ci.yaml'),
    /SonarSource\/sonarqube-scan-action@[a-f0-9]{40} # v\d+\.\d+\.\d+/,
    'La acción Sonar debe llevar su versión documentada junto al SHA',
  );

  const steps: any[] = ci.jobs.sonarcloud.steps;
  const indexOfStep = (predicate: (step: any) => boolean) => steps.findIndex(predicate);
  const scan = indexOfStep((s) => usesAction(s, 'SonarSource/sonarqube-scan-action'));
  const coverage = indexOfStep((s) => s.run === 'npm run test:coverage');
  assert.ok(coverage >= 0 && coverage < scan, 'Sonar debe recibir cobertura LCOV actualizada');
  const credential = indexOfStep((s) => (s.run ?? '').includes('test -n "$SONAR_TOKEN"'));
  assert.ok(
    credential >= 0 && credential < scan,
    'El análisis debe fallar cerrado cuando SONAR_TOKEN no está disponible',
  );
  const credentialScript = scriptsOf([steps[credential]])[0];
  assert.match(
    credentialScript,
    /\bexit 1\b/,
    'SONAR_TOKEN ausente debe fallar cerrado fuera de PRs de dependabot[bot]',
  );
  assert.match(
    credentialScript,
    /dependabot\[bot\]/,
    'AUD-WF-DEPBOT-001: solo PRs de dependabot[bot] pueden omitir la subida a Sonar tras aprobar cobertura',
  );
  assert.equal(
    steps[scan].if,
    "steps.sonar-auth.outputs.run_sonar == 'true'",
    'El scanner de SonarQube debe condicionarse al resultado de validación de credencial',
  );
  assert.equal(
    orchestrator.jobs['ci-core'].secrets.SONAR_TOKEN,
    '${{ secrets.SONAR_TOKEN }}',
    'change-impact.yaml debe propagar SONAR_TOKEN al reusable workflow',
  );

  const version = steps.find((s) => s.id === 'project-version');
  assert.ok(version?.run, 'Sonar debe resolver la versión en un paso project-version');
  const script = scriptsOf([version])[0];
  assert.ok(
    script.includes("readFileSync('package.json', 'utf8')).version"),
    'La versión de Sonar debe derivarse del package.json canónico',
  );
  const validation = script.indexOf('.test(process.argv[1])) process.exit(1)');
  assert.ok(
    script.includes('node -e "if (!/^(0|[1-9]\\\\d*)') &&
      script.includes('.test(process.argv[1])) process.exit(1)" "$VERSION"') &&
      validation !== -1 &&
      validation < script.indexOf('echo "version=$VERSION" >> "$GITHUB_OUTPUT"'),
    'El workflow debe rechazar versiones que no cumplan SemVer antes de publicar el output',
  );
  const args = String(steps[scan].with?.args);
  assert.ok(
    args.includes('-Dsonar.projectVersion=${{ steps.project-version.outputs.version }}'),
    'Sonar debe recibir la versión SemVer validada mediante un output del job',
  );
  assert.ok(
    args.includes('-Dsonar.qualitygate.wait=true'),
    'El scanner debe esperar y propagar el resultado del Quality Gate',
  );

  assert.deepEqual(
    stepsOf(sync).filter((s) => usesAction(s, 'SonarSource/sonarqube-scan-action')),
    [],
    'sonar-linear-sync.yaml solo debe consumir resultados, no ejecutar otro scanner',
  );
  assert.doesNotMatch(
    sonarProperties,
    /^sonar\.region=/m,
    'La instancia europea de SonarQube Cloud debe usar la región predeterminada sin sonar.region',
  );
  assert.match(
    sonarProperties,
    /^sonar\.exclusions=.*apps\/backend\/src\/db\/migrations\/\*\*/m,
    'Las migraciones PostgreSQL generadas no deben activar el analizador PLSQL',
  );
  assert.doesNotMatch(
    sonarProperties,
    /^sonar\.projectVersion=/m,
    'La versión de Sonar no debe fijarse estáticamente en sonar-project.properties',
  );
  assert.doesNotMatch(
    `${JSON.stringify(ci)}\n${sonarProperties}`,
    /data[ ._-]?dictionary|sonar\.plsql/i,
    'El repositorio no debe configurar un Data Dictionary de Oracle para migraciones PostgreSQL',
  );
});

test('🔒 CI topology: Gitleaks conserva el Required Check independiente y sin filtros', () => {
  const triggers = triggersOf(workflow('security-gitleaks.yaml')) as Record<string, any>;
  assert.ok('pull_request' in triggers, 'Gitleaks debe correr en todo PR');
  assert.equal(triggers.pull_request?.paths, undefined, 'Gitleaks no debe filtrar por paths');
  assert.equal(triggers.pull_request?.['paths-ignore'], undefined, 'Gitleaks no debe filtrar por paths-ignore');
  assert.ok(!('workflow_call' in triggers), 'Gitleaks no debe ser reusable: su check debe ser independiente');
});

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
