import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { preparePrBody } from '../../scripts/prepare-pr-body.ts';
import { validatePrBody, discoverPrTemplate } from '../../scripts/validate-pr-body.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..', '..');

test('📋 prepare-pr-body: genera un PR body válido que cumple estrictamente el contrato canónico', () => {
  const tmpOut = path.join(REPO_ROOT, 'tmp', 'test-prepare-pr-body.md');
  try {
    const res = preparePrBody({
      outputPath: tmpOut,
    });

    assert.equal(res.isValid, true, `Infracciones encontradas: ${res.issues.join(', ')}`);
    assert.ok(fs.existsSync(tmpOut), 'El archivo de salida debe existir');

    const content = fs.readFileSync(tmpOut, 'utf-8');

    // 1. No debe contener placeholders de tabla sin resolver
    assert.equal(/\|\s*—\s*\|/.test(content), false, 'No debe tener placeholders no resueltos');

    // 2. No debe contener comentarios crudos de tabla sin sustituir
    assert.equal(/<!-- INICIO TABLA GENERADA/.test(content), false, 'Comentario de directiva debe estar sustituido');

    // 3. Debe contener la tabla de CI Impact resuelta
    assert.ok(
      content.includes('| Dominio / Calidad | Impacto | Pipeline / Quality Gate |'),
      'Debe incluir la tabla de CI Impact',
    );

    // 4. Debe validar con validatePrBody directamente
    const templatePath = discoverPrTemplate(REPO_ROOT);
    const templateContent = fs.readFileSync(templatePath, 'utf-8');
    const val = validatePrBody(templateContent, content, templatePath);
    assert.equal(val.isValid, true, `Validación directa falló: ${val.issues.map((i) => i.message).join('; ')}`);

    // 5. Integridad fáctica: no debe marcar [x] ninguna prueba sin evidencia de ejecución
    const testsSection = content.split('## 🧪 Pruebas y Verificaciones Realizadas')[1]?.split('---')[0] ?? '';
    assert.equal(/- \[[xX]\]/.test(testsSection), false, 'No debe auto-marcar casillas de pruebas sin ejecutarlas');
  } finally {
    if (fs.existsSync(tmpOut)) {
      fs.unlinkSync(tmpOut);
    }
  }
});

test('📋 prepare-pr-body: detecta y marca los 9 componentes afectados del template', () => {
  const res = preparePrBody({
    dryRun: true,
    branch: 'feat/pex-42-contratos-completos',
    commits: ['feat(contracts): ampliar tipos compartidos'],
    changedFiles: [
      'apps/backend/server.ts',
      'apps/frontend/src/pokedex.ts',
      'packages/contracts/src/index.ts',
      'gitops/environments/proxmox-preprod/values.yaml',
      'scripts/prepare-pr-body.ts',
      'tests/unit/prepare_pr_body.test.ts',
      '.agents/skills/repo-pr/SKILL.md',
      '.mcp/README.md',
      'Taskfile.yaml',
    ],
  });

  assert.equal(res.isValid, true, `Infracciones encontradas: ${res.issues.join(', ')}`);
  assert.ok(res.content.includes('- **Linear:** PEX-42'), 'Debe detectar ticket Linear en rama');
  assert.ok(res.content.includes('- [x] `feat`:'), 'Debe marcar el tipo feat desde el commit');

  const expectedChecked = [
    '- [x] `apps/backend`',
    '- [x] `apps/frontend`',
    '- [x] `packages/contracts`',
    '- [x] `infra` / `gitops`',
    '- [x] `scripts`',
    '- [x] `tests`',
    '- [x] `.agents`',
    '- [x] `.mcp`',
    '- [x] `docs` / `.github` / `Taskfile`',
  ];

  for (const line of expectedChecked) {
    assert.ok(res.content.includes(line), `Debe marcar el componente afectado: ${line}`);
  }
});

test('📋 prepare-pr-body: rechaza referencias Git maliciosas o inválidas en baseRef', () => {
  assert.throws(
    () =>
      preparePrBody({
        dryRun: true,
        baseRef: '--exec=evil',
        changedFiles: ['README.md'],
      }),
    /Referencia Git inválida/,
    'Debe rechazar flags en baseRef mediante validateGitRef',
  );
});
