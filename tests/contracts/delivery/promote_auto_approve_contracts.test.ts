import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT_DIR } from '../../helpers/repo.js';
import { readYaml } from '../../helpers/yaml.js';

test('🚀 Release Promote Auto-Approve: auto-aprobación consolidada en release-tag.yaml y cero pull_request_target (AUD-WF-PRT-001)', () => {
  const autoApproveWfPath = path.join(ROOT_DIR, '.github/workflows/promote-auto-approve.yaml');
  const releaseWfPath = path.join(ROOT_DIR, '.github/workflows/release-tag.yaml');
  const renovateWfPath = path.join(ROOT_DIR, '.github/workflows/renovate-linear-sync.yaml');

  // 1. Opción A (AUD-WF-PRT-001): promote-auto-approve.yaml retirado porque pull_request_target
  //    queda bloqueado con startup_failure en el repositorio.
  assert.ok(
    !fs.existsSync(autoApproveWfPath),
    'promote-auto-approve.yaml debe permanecer retirado (AUD-WF-PRT-001 Opción A)',
  );
  assert.ok(fs.existsSync(releaseWfPath), 'release-tag.yaml debe existir');
  assert.ok(fs.existsSync(renovateWfPath), 'renovate-linear-sync.yaml debe existir');

  const releaseWf = fs.readFileSync(releaseWfPath, 'utf-8');
  const renovateDoc = readYaml<{ on?: Record<string, unknown>; true?: Record<string, unknown> }>(
    '.github/workflows/renovate-linear-sync.yaml',
  );
  const renovateTriggers = renovateDoc.on ?? renovateDoc.true ?? {};

  // 2. release-tag.yaml debe incluir actions: write y el paso de auto-aprobación con reintentos
  assert.match(
    releaseWf,
    /actions:\s*write/,
    'release-tag.yaml debe declarar permiso actions: write a nivel de workflow',
  );

  assert.ok(
    releaseWf.includes('RULESET_ADMIN_TOKEN || secrets.GITHUB_TOKEN'),
    'release-tag.yaml debe emplear RULESET_ADMIN_TOKEN como credencial primaria para el PR de promoción',
  );

  assert.ok(
    releaseWf.includes('auto_approve_promote_runs'),
    'release-tag.yaml debe consolidar la auto-aprobación en una función con ventana de reintentos',
  );

  assert.ok(
    releaseWf.includes('/actions/runs/${RUN_ID}/approve'),
    'release-tag.yaml debe invocar el endpoint de auto-aprobación tras la apertura/actualización del PR',
  );

  // 3. renovate-linear-sync.yaml opera sin pull_request_target mediante workflow_run + schedule
  assert.ok(!('pull_request_target' in renovateTriggers), 'renovate-linear-sync.yaml no debe usar pull_request_target');
  assert.ok('workflow_run' in renovateTriggers, 'renovate-linear-sync.yaml debe usar trigger workflow_run');
  assert.ok('schedule' in renovateTriggers, 'renovate-linear-sync.yaml debe incluir trigger schedule de respaldo');
});

test('🚀 Release Promote: la rama de promoción refresca su referencia remota antes de forzar el push (REL-004)', () => {
  const releaseWf = fs.readFileSync(path.join(ROOT_DIR, '.github/workflows/release-tag.yaml'), 'utf-8');

  // El paso 8 espera minutos a que las imágenes estén firmadas (8b). Si alguien actualiza la rama
  // mientras tanto (p. ej. "Update branch" en el PR), `--force-with-lease` compara contra una referencia
  // vieja y rechaza el push con "stale info", dejando la release sin PR de promoción.
  const fetchIdx = releaseWf.search(/git fetch[^\n]*origin[^\n]*"\$BRANCH"/);
  const pushIdx = releaseWf.search(/git push -u --force-with-lease origin "\$BRANCH"/);

  assert.ok(pushIdx > 0, 'el push de la rama de promoción debe seguir usando --force-with-lease');
  assert.ok(fetchIdx > 0, 'debe haber un `git fetch origin "$BRANCH"` que refresque la referencia remota');
  assert.ok(fetchIdx < pushIdx, 'el fetch debe ejecutarse antes del push con lease');

  const between = releaseWf.slice(fetchIdx, pushIdx);
  assert.ok(
    !/git checkout -B/.test(between),
    'no debe recrearse la rama local entre el fetch y el push: el lease se evaluaría contra la referencia anterior',
  );
});
