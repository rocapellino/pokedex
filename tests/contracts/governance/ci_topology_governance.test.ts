import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import test from 'node:test';
import {
  jobsOf,
  scriptsOf,
  stepsOf,
  triggersOf,
  usesAction,
  workflow,
  workflowText,
} from '../../helpers/ci-workflows.js';
import { ROOT_DIR } from '../../helpers/repo.js';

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
