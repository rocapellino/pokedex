import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { createWorktree } from '../../scripts/worktree/creator.js';
import { auditAutomationSurface, checkUngovernedWorktreeCalls } from '../../scripts/worktree/doctor.js';
import { verifyWorktreePostCreation } from '../../scripts/worktree/resolver.js';

test('🌲 Worktree Governance: checkUngovernedWorktreeCalls detecta infracciones en workflows, Taskfiles y scripts temporales', (t) => {
  const tempRepo = fs.mkdtempSync(path.join(os.tmpdir(), 'pokedex-scanner-test-'));

  const scriptsDir = path.join(tempRepo, 'scripts');
  const workflowsDir = path.join(tempRepo, '.github', 'workflows');
  fs.mkdirSync(scriptsDir, { recursive: true });
  fs.mkdirSync(workflowsDir, { recursive: true });

  // Crear archivo con transgresión en script
  fs.writeFileSync(path.join(scriptsDir, 'bad-script.sh'), '#!/bin/bash\ngit worktree add ../temp-wt feature/bad\n');

  // Crear archivo con transgresión en workflow
  fs.writeFileSync(
    path.join(workflowsDir, 'bad-pipeline.yaml'),
    'name: Bad\njobs:\n  run:\n    steps:\n      - run: git worktree add ../dir branch\n',
  );

  // Crear Taskfile con transgresión
  fs.writeFileSync(
    path.join(tempRepo, 'Taskfile.yml'),
    'version: "3"\ntasks:\n  wt:\n    cmds:\n      - git worktree add ../custom feat\n',
  );

  t.after(() => {
    try {
      fs.rmSync(tempRepo, { recursive: true, force: true });
    } catch {
      // Ignorar fallos de limpieza
    }
  });

  const findings = checkUngovernedWorktreeCalls(tempRepo);
  assert.equal(findings.length, 3, `Se esperaban 3 infracciones detectadas, encontradas: ${findings.length}`);
  const paths = findings.map((f) => path.basename(f.worktreePath));
  assert.ok(paths.includes('bad-script.sh'));
  assert.ok(paths.includes('bad-pipeline.yaml'));
  assert.ok(paths.includes('Taskfile.yml'));
});

test('🌲 Worktree Governance: verifyWorktreePostCreation detecta TOCTOU/symlink post-creación y asegura validación estricta', (t) => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pokedex-wt-toctou-'));
  const parentDir = path.join(tempDir, 'repo_parent');
  const testRepoDir = path.join(parentDir, 'pokedex');
  const outsideDir = path.join(tempDir, 'outside_evil');

  fs.mkdirSync(testRepoDir, { recursive: true });
  fs.mkdirSync(outsideDir, { recursive: true });

  execSync('git init -b main', { cwd: testRepoDir });
  execSync('git config user.email "test@pokedex.local"', { cwd: testRepoDir });
  execSync('git config user.name "Pokedex Tester"', { cwd: testRepoDir });
  fs.writeFileSync(path.join(testRepoDir, 'README.md'), '# Test\n');
  execSync('git add README.md && git commit -m "chore: init"', { cwd: testRepoDir });

  t.after(() => {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      // Ignorar fallos de limpieza
    }
  });

  const canonicalBase = path.join(parentDir, '.worktrees', 'pokedex');
  fs.mkdirSync(canonicalBase, { recursive: true });

  // 1. Simular un targetPath que es un symlink/junction apuntando hacia outsideDir
  const fakeTargetPath = path.join(canonicalBase, 'feat--toctou-attack');
  const symlinkType = process.platform === 'win32' ? 'junction' : 'dir';
  fs.symlinkSync(outsideDir, fakeTargetPath, symlinkType);

  // verifyWorktreePostCreation debe arrojar violación de seguridad TOCTOU
  assert.throws(
    () => verifyWorktreePostCreation(fakeTargetPath, canonicalBase, testRepoDir),
    /Violación de seguridad.*TOCTOU/,
  );

  // 2. Comprobar que verifyWorktreePostCreation falle si targetPath no existe
  assert.throws(
    () => verifyWorktreePostCreation(path.join(canonicalBase, 'non-existent'), canonicalBase, testRepoDir),
    /no fue creado físicamente/,
  );

  // 3. Crear un worktree legítimo y verificar que pase sin errores
  const created = createWorktree(
    { type: 'feat', slug: 'legit-post-check' },
    { cwd: testRepoDir, createNodeModulesJunction: false },
  );
  assert.ok(fs.existsSync(created.path));
  assert.doesNotThrow(() => verifyWorktreePostCreation(created.path, canonicalBase, testRepoDir));
});

test('🌲 Worktree Governance: checkUngovernedWorktreeCalls cubre la superficie de automatización completa (Makefile, Justfile, Taskfile, infra, CI)', (t) => {
  const tempRepo = fs.mkdtempSync(path.join(os.tmpdir(), 'pokedex-scanner-surface-'));

  const scriptsDir = path.join(tempRepo, 'scripts');
  const workflowsDir = path.join(tempRepo, '.github', 'workflows');
  const actionsDir = path.join(tempRepo, '.github', 'actions', 'custom-action');
  const infraDir = path.join(tempRepo, 'infra', 'ansible');
  const appsDir = path.join(tempRepo, 'apps', 'backend');

  fs.mkdirSync(scriptsDir, { recursive: true });
  fs.mkdirSync(workflowsDir, { recursive: true });
  fs.mkdirSync(actionsDir, { recursive: true });
  fs.mkdirSync(infraDir, { recursive: true });
  fs.mkdirSync(appsDir, { recursive: true });

  // 1. Script shell en scripts/
  fs.writeFileSync(path.join(scriptsDir, 'bad-script.sh'), '#!/bin/bash\ngit worktree add ../temp-wt feature/bad\n');

  // 2. Workflow en .github/workflows/
  fs.writeFileSync(
    path.join(workflowsDir, 'bad-pipeline.yaml'),
    'name: Bad\njobs:\n  run:\n    steps:\n      - run: git worktree add ../dir branch\n',
  );

  // 3. Composite action en .github/actions/
  fs.writeFileSync(
    path.join(actionsDir, 'action.yaml'),
    'name: Custom\nruns:\n  using: composite\n  steps:\n    - run: git worktree add ../dir branch\n      shell: bash\n',
  );

  // 4. Makefile en la raíz
  fs.writeFileSync(path.join(tempRepo, 'Makefile'), 'wt:\n\tgit worktree add ../custom feat\n');

  // 5. justfile en la raíz
  fs.writeFileSync(path.join(tempRepo, 'justfile'), 'wt:\n    git worktree add ../custom feat\n');

  // 6. Taskfile.dist.yaml en la raíz
  fs.writeFileSync(
    path.join(tempRepo, 'Taskfile.dist.yaml'),
    'version: "3"\ntasks:\n  wt:\n    cmds:\n      - git worktree add ../custom feat\n',
  );

  // 7. Configuración en infra/
  fs.writeFileSync(path.join(infraDir, 'deploy.sh'), '#!/bin/bash\ngit worktree add ../infra-wt main\n');

  // 8. package.json en apps/
  fs.writeFileSync(
    path.join(appsDir, 'package.json'),
    JSON.stringify({ scripts: { 'bad:wt': 'git worktree add ../dir feat' } }),
  );

  t.after(() => {
    try {
      fs.rmSync(tempRepo, { recursive: true, force: true });
    } catch {
      // Ignorar fallos de limpieza
    }
  });

  const findings = checkUngovernedWorktreeCalls(tempRepo);
  assert.equal(findings.length, 8, `Se esperaban 8 infracciones detectadas, encontradas: ${findings.length}`);
  const basenames = findings.map((f) => path.basename(f.worktreePath));
  assert.ok(basenames.includes('bad-script.sh'));
  assert.ok(basenames.includes('bad-pipeline.yaml'));
  assert.ok(basenames.includes('action.yaml'));
  assert.ok(basenames.includes('Makefile'));
  assert.ok(basenames.includes('justfile'));
  assert.ok(basenames.includes('Taskfile.dist.yaml'));
  assert.ok(basenames.includes('deploy.sh'));
  assert.ok(basenames.includes('package.json'));
});

test('🌲 Worktree Governance: auditAutomationSurface registra cobertura y distingue auditoría completa de parcial', (t) => {
  const tempRepo = fs.mkdtempSync(path.join(os.tmpdir(), 'pokedex-unreadable-test-'));
  const scriptsDir = path.join(tempRepo, 'scripts');
  fs.mkdirSync(scriptsDir, { recursive: true });

  // Archivo legítimo
  const scriptPath = path.join(scriptsDir, 'legit-script.sh');
  fs.writeFileSync(scriptPath, '#!/bin/bash\necho "ok"\n');

  t.after(() => {
    try {
      fs.rmSync(tempRepo, { recursive: true, force: true });
    } catch {
      // Ignorar fallos de limpieza
    }
  });

  const audit = auditAutomationSurface(tempRepo);
  assert.equal(audit.coverage.isComplete, true, 'La auditoría sobre archivos legibles debe ser completa');
  assert.equal(audit.coverage.unreadableFiles.length, 0);
  assert.ok(audit.coverage.scannedFilesCount >= 1);
});

test('🌲 Worktree Governance: auditAutomationSurface detecta y bloquea symlinks que apuntan fuera del repositorio', (t) => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pokedex-symlink-audit-'));
  const tempRepo = path.join(tempDir, 'repo');
  const outsideDir = path.join(tempDir, 'outside_target');

  fs.mkdirSync(tempRepo, { recursive: true });
  fs.mkdirSync(outsideDir, { recursive: true });

  // Archivo externo con instrucción no gobernada
  const outsideBadScript = path.join(outsideDir, 'external-bad.sh');
  fs.writeFileSync(outsideBadScript, '#!/bin/bash\ngit worktree add ../bad feat\n');

  t.after(() => {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      // Ignorar fallos de limpieza
    }
  });

  // Caso 1: Superficie de primer nivel (scripts) es un symlink apuntando fuera del repo
  const symlinkType = process.platform === 'win32' ? 'junction' : 'dir';
  fs.symlinkSync(outsideDir, path.join(tempRepo, 'scripts'), symlinkType);

  const audit1 = auditAutomationSurface(tempRepo);
  assert.equal(audit1.coverage.isComplete, false, 'La auditoría con symlink externo debe ser incompleta');
  assert.ok(
    audit1.findings.some((f) => f.code === 'WT-AUDIT-EXTERNAL-SYMLINK'),
    'Debe emitir hallazgo WT-AUDIT-EXTERNAL-SYMLINK',
  );

  // Limpiar el symlink de scripts para probar un symlink anidado
  if (process.platform === 'win32') {
    fs.rmdirSync(path.join(tempRepo, 'scripts'));
  } else {
    fs.unlinkSync(path.join(tempRepo, 'scripts'));
  }

  // Caso 2: Directorio legítimo pero con subdirectorio anidado como symlink externo
  fs.mkdirSync(path.join(tempRepo, 'scripts'), { recursive: true });
  fs.symlinkSync(outsideDir, path.join(tempRepo, 'scripts', 'external_nested'), symlinkType);

  const audit2 = auditAutomationSurface(tempRepo);
  assert.equal(audit2.coverage.isComplete, false);
  assert.ok(
    audit2.findings.some((f) => f.code === 'WT-AUDIT-EXTERNAL-SYMLINK'),
    'Debe detectar symlink externo anidado',
  );
});

test('🌲 Worktree Governance: auditAutomationSurface detecta cuando una superficie gobernada es un archivo en lugar de directorio', (t) => {
  const tempRepo = fs.mkdtempSync(path.join(os.tmpdir(), 'pokedex-surface-invalid-'));

  // Creamos un archivo regular en la ruta de scripts/ en lugar de un directorio
  const fakeScriptsFile = path.join(tempRepo, 'scripts');
  fs.writeFileSync(fakeScriptsFile, 'no soy un directorio');

  t.after(() => {
    try {
      fs.rmSync(tempRepo, { recursive: true, force: true });
    } catch {
      // Ignorar fallos de limpieza
    }
  });

  const audit = auditAutomationSurface(tempRepo);
  assert.equal(
    audit.coverage.isComplete,
    false,
    'La cobertura debe ser parcial al encontrar un archivo en lugar de directorio',
  );
  assert.ok(audit.findings.some((f) => f.code === 'WT-AUDIT-UNREADABLE-DIR'));
  assert.ok(audit.coverage.unreadableFiles.some((u) => u.path === fakeScriptsFile));
});

test('🌲 Worktree Governance: agy-hook.mjs bloquea llamadas no gobernadas y operaciones en .gemini/antigravity/worktrees/', async () => {
  // @ts-expect-error Módulo ESM sin archivo .d.ts dedicado
  const hookMod = await import('../../scripts/worktree/agy-hook.mjs');
  const { evaluatePreToolUse, evaluatePreInvocation } = hookMod;
  const fakeMainRoot = 'C:\\Users\\Dev\\Documents\\Git\\pokedex';

  // 1. Bloquear git worktree add directo en run_command
  const resDirectAdd = evaluatePreToolUse(
    {
      toolCall: {
        name: 'run_command',
        args: {
          CommandLine:
            'git -C C:/Users/Dev/Documents/Git/pokedex worktree add -f -B review_pr "C:/Users/Dev/.gemini/antigravity/worktrees/pokedex/review_pr" origin/main',
          Cwd: fakeMainRoot,
        },
      },
    },
    { mainRepoRoot: fakeMainRoot },
  );
  assert.equal(resDirectAdd.decision, 'deny');

  // 2. Permitir búsqueda de solo lectura (git grep)
  const resGrep = evaluatePreToolUse(
    {
      toolCall: {
        name: 'run_command',
        args: {
          CommandLine: 'git grep "git worktree add"',
          Cwd: fakeMainRoot,
        },
      },
    },
    { mainRepoRoot: fakeMainRoot },
  );
  assert.equal(resGrep.decision, 'allow');

  // 3. Bloquear edición de archivos dentro de .gemini/antigravity/worktrees/
  const resEditNonCanonical = evaluatePreToolUse(
    {
      toolCall: {
        name: 'replace_file_content',
        args: {
          TargetFile: 'C:\\Users\\Dev\\.gemini\\antigravity\\worktrees\\pokedex\\some_chat\\README.md',
        },
      },
    },
    { mainRepoRoot: fakeMainRoot },
  );
  assert.equal(resEditNonCanonical.decision, 'deny');

  // 4. Bloquear git checkout/commit dentro de .gemini/antigravity/worktrees/
  const resMutatingGit = evaluatePreToolUse(
    {
      toolCall: {
        name: 'run_command',
        args: {
          CommandLine: 'git checkout -B fix/test',
          Cwd: 'C:\\Users\\Dev\\.gemini\\antigravity\\worktrees\\pokedex\\some_chat',
        },
      },
    },
    { mainRepoRoot: fakeMainRoot },
  );
  assert.equal(resMutatingGit.decision, 'deny');

  // 4b. Permitir git commit/push cuando el comando apunta explícitamente a un worktree canónico (.worktrees/)
  const resMutatingCanonical = evaluatePreToolUse(
    {
      toolCall: {
        name: 'run_command',
        args: {
          CommandLine:
            'Set-Location C:\\Users\\Dev\\Documents\\Git\\.worktrees\\pokedex\\fix--test; git commit -m "fix: test"',
          Cwd: 'C:\\Users\\Dev\\.gemini\\antigravity\\worktrees\\pokedex\\some_chat',
        },
      },
    },
    { mainRepoRoot: fakeMainRoot },
  );
  assert.equal(resMutatingCanonical.decision, 'allow');
  assert.equal(resMutatingCanonical.overwrite?.Cwd, fakeMainRoot);

  // 5. Redirigir Cwd automáticamente hacia mainRepoRoot en comandos de lectura si Cwd apunta a .gemini/antigravity/worktrees/
  const resReadRedirect = evaluatePreToolUse(
    {
      toolCall: {
        name: 'run_command',
        args: {
          CommandLine: 'gh pr list',
          Cwd: 'C:\\Users\\Dev\\.gemini\\antigravity\\worktrees\\pokedex\\some_chat',
        },
      },
    },
    { mainRepoRoot: fakeMainRoot },
  );
  assert.equal(resReadRedirect.decision, 'allow');
  assert.equal(resReadRedirect.overwrite?.Cwd, fakeMainRoot);

  // 6. SessionStart / PreInvocation inyecta systemMessage si el workspace inicial está en .gemini/antigravity/worktrees/
  const preInv = evaluatePreInvocation(
    {
      workspacePaths: ['C:\\Users\\Dev\\.gemini\\antigravity\\worktrees\\pokedex\\some_chat'],
      invocationNum: 0,
    },
    { mainRepoRoot: fakeMainRoot },
  );
  assert.equal(Array.isArray(preInv.injectSteps), true);
  assert.equal(preInv.injectSteps.length, 1);
  assert.ok(preInv.injectSteps[0].systemMessage?.systemMessage?.includes('.worktrees'));

  // 7. Debounce: en rondas posteriores del mismo turno (invocationNum > 0) no reinyecta
  const preInvRepeat = evaluatePreInvocation(
    {
      hookEventName: 'PreInvocation',
      workspacePaths: ['C:\\Users\\Dev\\.gemini\\antigravity\\worktrees\\pokedex\\some_chat'],
      invocationNum: 1,
    },
    { mainRepoRoot: fakeMainRoot },
  );
  assert.deepEqual(preInvRepeat, {});

  // 8. Bloquear write_file y edit_file (Antigravity 2.0) usando args.Path
  const resWriteFileNonCanonical = evaluatePreToolUse(
    {
      toolCall: {
        name: 'write_file',
        args: {
          Path: 'C:\\Users\\Dev\\.gemini\\antigravity\\worktrees\\pokedex\\some_chat\\test.ts',
        },
      },
    },
    { mainRepoRoot: fakeMainRoot },
  );
  assert.equal(resWriteFileNonCanonical.decision, 'deny');

  const resEditFileNonCanonical = evaluatePreToolUse(
    {
      toolCall: {
        name: 'edit_file',
        args: {
          Path: 'C:\\Users\\Dev\\.gemini\\antigravity\\worktrees\\pokedex\\some_chat\\README.md',
        },
      },
    },
    { mainRepoRoot: fakeMainRoot },
  );
  assert.equal(resEditFileNonCanonical.decision, 'deny');

  // 9. Bloquear run_command mutante cuando la ruta no canónica llega en payload.cwd sin args.Cwd
  const resMutatingPayloadCwd = evaluatePreToolUse(
    {
      cwd: 'C:\\Users\\Dev\\.gemini\\antigravity\\worktrees\\pokedex\\some_chat',
      toolCall: {
        name: 'run_command',
        args: {
          CommandLine: 'git commit -m "fix: bad"',
        },
      },
    },
    { mainRepoRoot: fakeMainRoot },
  );
  assert.equal(resMutatingPayloadCwd.decision, 'deny');

  // 10. Permitir run_command de lectura con payload.cwd sin inyectar overwrite.Cwd si args no tenía Cwd
  const resReadPayloadCwd = evaluatePreToolUse(
    {
      cwd: 'C:\\Users\\Dev\\.gemini\\antigravity\\worktrees\\pokedex\\some_chat',
      toolCall: {
        name: 'run_command',
        args: {
          CommandLine: 'gh pr list',
        },
      },
    },
    { mainRepoRoot: fakeMainRoot },
  );
  assert.equal(resReadPayloadCwd.decision, 'allow');
  assert.equal(resReadPayloadCwd.overwrite, undefined);

  // 11. No confundir flags como `--branch` en comandos de lectura con el subcomando mutante `branch` (AUD-SCR-HOOK-002)
  const resGitStatusBranchFlag = evaluatePreToolUse(
    {
      cwd: 'C:\\Users\\Dev\\.gemini\\antigravity\\worktrees\\pokedex\\some_chat',
      toolCall: {
        name: 'run_command',
        args: {
          CommandLine: 'git status --short --branch',
        },
      },
    },
    { mainRepoRoot: fakeMainRoot },
  );
  assert.equal(resGitStatusBranchFlag.decision, 'allow');

  // 12. Seguir bloqueando los subcomandos mutantes reales `git branch -D` y `git checkout -b`
  const resGitBranchDelete = evaluatePreToolUse(
    {
      cwd: 'C:\\Users\\Dev\\.gemini\\antigravity\\worktrees\\pokedex\\some_chat',
      toolCall: {
        name: 'run_command',
        args: {
          CommandLine: 'git branch -D foo',
        },
      },
    },
    { mainRepoRoot: fakeMainRoot },
  );
  assert.equal(resGitBranchDelete.decision, 'deny');

  const resGitCheckoutNew = evaluatePreToolUse(
    {
      cwd: 'C:\\Users\\Dev\\.gemini\\antigravity\\worktrees\\pokedex\\some_chat',
      toolCall: {
        name: 'run_command',
        args: {
          CommandLine: 'git checkout -b bad',
        },
      },
    },
    { mainRepoRoot: fakeMainRoot },
  );
  assert.equal(resGitCheckoutNew.decision, 'deny');
});
