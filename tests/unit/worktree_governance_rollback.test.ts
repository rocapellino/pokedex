import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { createWorktree, safeRollbackWorktree } from '../../scripts/worktree/creator.js';
import { runWorktreeDoctor } from '../../scripts/worktree/doctor.js';
import { cleanupNonCanonicalWorktrees, removeWorktreeSafely } from '../../scripts/worktree/manager.js';

test('🌲 Worktree Governance: safeRollbackWorktree valida identidad antes de eliminar, no borra symlinks recursivamente y preserva evidencia', (t) => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pokedex-rollback-test-'));
  const parentDir = path.join(tempDir, 'repo_parent');
  const testRepoDir = path.join(parentDir, 'pokedex');
  const outsideDir = path.join(tempDir, 'precious_outside_files');

  fs.mkdirSync(testRepoDir, { recursive: true });
  fs.mkdirSync(outsideDir, { recursive: true });

  execSync('git init -b main', { cwd: testRepoDir });
  execSync('git config user.email "test@pokedex.local"', { cwd: testRepoDir });
  execSync('git config user.name "Pokedex Tester"', { cwd: testRepoDir });
  fs.writeFileSync(path.join(testRepoDir, 'README.md'), '# Test\n');
  execSync('git add README.md && git commit -m "chore: init"', { cwd: testRepoDir });

  // Archivo valioso fuera de la base que NUNCA debe ser eliminado
  const preciousFile = path.join(outsideDir, 'important.txt');
  fs.writeFileSync(preciousFile, 'DATOS IMPORTANTES');

  t.after(() => {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      // Ignorar fallos de limpieza
    }
  });

  const canonicalBase = path.join(parentDir, '.worktrees', 'pokedex');
  fs.mkdirSync(canonicalBase, { recursive: true });

  // Caso A: targetPath es un symlink/junction apuntando a outsideDir
  const symlinkTargetPath = path.join(canonicalBase, 'feat--symlink-attack');
  const symlinkType = process.platform === 'win32' ? 'junction' : 'dir';
  fs.symlinkSync(outsideDir, symlinkTargetPath, symlinkType);

  const reportA = safeRollbackWorktree(symlinkTargetPath, canonicalBase, testRepoDir);
  assert.equal(reportA.residualCleaned, true, 'El symlink debe haber sido eliminado');
  assert.equal(fs.existsSync(symlinkTargetPath), false, 'La ruta del enlace ya no debe existir');
  assert.equal(
    fs.existsSync(preciousFile),
    true,
    'El archivo en outsideDir DEBE seguir existiendo (sin borrado recursivo)',
  );
  assert.equal(fs.readFileSync(preciousFile, 'utf-8'), 'DATOS IMPORTANTES');

  // Caso B: targetPath es un directorio legal dentro de canonicalBase
  const legitDir = path.join(canonicalBase, 'feat--legit-dir');
  fs.mkdirSync(legitDir, { recursive: true });
  fs.writeFileSync(path.join(legitDir, 'file.txt'), 'test');

  const reportB = safeRollbackWorktree(legitDir, canonicalBase, testRepoDir);
  assert.equal(reportB.residualCleaned, true);
  assert.equal(fs.existsSync(legitDir), false, 'El directorio legal dentro de canonicalBase debe ser eliminado');

  // Caso C: targetPath no reside dentro de canonicalBase (ej. fuera de la base canónica)
  // safeRollbackWorktree debe negarse a borrar recursivamente y preservar evidencia
  const outsideTarget = path.join(outsideDir, 'sub-danger');
  fs.mkdirSync(outsideTarget, { recursive: true });
  fs.writeFileSync(path.join(outsideTarget, 'evidence.log'), 'evidencia de ataque');

  const reportC = safeRollbackWorktree(outsideTarget, canonicalBase, testRepoDir);
  assert.equal(reportC.residualPreservedForEvidence, true, 'Debe preservar evidencia');
  assert.equal(reportC.residualCleaned, false, 'No debe reportar residuo limpio');
  assert.equal(
    fs.existsSync(outsideTarget),
    true,
    'El directorio externo no verificado NO debe ser borrado recursivamente',
  );
  assert.equal(fs.existsSync(path.join(outsideTarget, 'evidence.log')), true);
});

test('🌲 Worktree Governance: safeRollbackWorktree no declara éxito completo si falla git worktree remove', (t) => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pokedex-rollback-failgit-'));
  const parentDir = path.join(tempDir, 'repo_parent');
  const testRepoDir = path.join(parentDir, 'pokedex');

  fs.mkdirSync(testRepoDir, { recursive: true });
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

  // Pasamos una ruta que NO está registrada como worktree en Git
  const unregDir = path.join(canonicalBase, 'feat--unregistered');
  fs.mkdirSync(unregDir, { recursive: true });

  const report = safeRollbackWorktree(unregDir, canonicalBase, testRepoDir);
  // git worktree remove debe fallar porque unregDir no es un worktree registrado
  assert.equal(report.gitWorktreeRemoved, false, 'gitWorktreeRemoved debe ser false si git worktree remove falla');
  assert.equal(report.residualCleaned, true, 'El directorio físico dentro de canonicalBase sí se limpió');
  assert.equal(report.gitMetadataPruned, true, 'El prune siempre se ejecuta');
  assert.ok(report.errors.length > 0, 'Debe registrar el error de git worktree remove');
});

test('🌲 Worktree Governance: safeRollbackWorktree maneja fallos de lstat preservando evidencia sin abortar prune', (t) => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pokedex-rollback-lstat-err-'));
  const parentDir = path.join(tempDir, 'repo_parent');
  const testRepoDir = path.join(parentDir, 'pokedex');

  fs.mkdirSync(testRepoDir, { recursive: true });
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
  const targetPath = path.join(canonicalBase, 'feat--lstat-failure');
  fs.mkdirSync(targetPath, { recursive: true });

  // Simular fallo inyectado en lstatSync (ej. error EACCES de permisos)
  const report = safeRollbackWorktree(targetPath, canonicalBase, testRepoDir, {
    lstatSync: () => {
      throw new Error('EACCES: permission denied, lstat');
    },
  });

  assert.equal(report.residualPreservedForEvidence, true, 'Debe preservar evidencia ante fallo de inspección');
  assert.equal(report.residualCleaned, false, 'No debe declarar residuo limpio');
  assert.equal(report.gitMetadataPruned, true, 'El prune de metadatos de Git debe continuar ejecutándose');
  assert.ok(
    report.errors.some((e) => e.includes('EACCES: permission denied, lstat')),
    'El error de permisos debe quedar registrado',
  );
  assert.equal(fs.existsSync(targetPath), true, 'El directorio debe permanecer intacto para auditoría');
});

test('🌲 Worktree Governance: safeRollbackWorktree aborta borrado recursivo si la ruta muta a symlink/junction antes de eliminar (carrera TOCTOU)', (t) => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pokedex-rollback-toctou-sim-'));
  const parentDir = path.join(tempDir, 'repo_parent');
  const testRepoDir = path.join(parentDir, 'pokedex');
  const outsideDir = path.join(tempDir, 'outside_data');

  fs.mkdirSync(testRepoDir, { recursive: true });
  fs.mkdirSync(outsideDir, { recursive: true });
  const safeFile = path.join(outsideDir, 'do_not_delete.txt');
  fs.writeFileSync(safeFile, 'INTACTO');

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
  const targetPath = path.join(canonicalBase, 'feat--toctou-race');
  fs.mkdirSync(targetPath, { recursive: true });

  // Simular carrera TOCTOU:
  // Inicialmente aparece como directorio, pero en la pre-verificación inmediata `preLstat`
  // mutó a un enlace simbólico que apunta hacia outsideDir.
  let lstatCalls = 0;
  let rmCalled = false;
  const mockLstat = (_p: string, _opts?: { throwIfNoEntry?: boolean }) => {
    lstatCalls++;
    if (lstatCalls === 1) {
      // Primera llamada: parece un directorio legítimo
      return {
        isDirectory: () => true,
        isSymbolicLink: () => false,
        isFile: () => false,
      } as unknown as fs.Stats;
    }
    // Segunda llamada (preLstat): mutó a symlink
    return {
      isDirectory: () => false,
      isSymbolicLink: () => true,
      isFile: () => false,
    } as unknown as fs.Stats;
  };

  const report = safeRollbackWorktree(targetPath, canonicalBase, testRepoDir, {
    lstatSync: mockLstat,
    rmSync: () => {
      rmCalled = true;
      throw new Error('rmSync NO DEBIÓ SER INVOCADO sobre ruta mutada');
    },
  });

  assert.equal(rmCalled, false, 'rmSync recursivo NUNCA debe ejecutarse si la ruta mutó a symlink');
  assert.equal(report.residualPreservedForEvidence, true, 'Debe preservar evidencia intacta');
  assert.equal(report.residualCleaned, false);
  assert.equal(fs.existsSync(safeFile), true, 'El archivo externo no debe verse afectado');
});

test('🌲 Worktree Governance: createWorktree enlaza node_modules de workspaces en Windows', (t) => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pokedex-wt-workspaces-'));
  const testRepoDir = path.join(tempDir, 'pokedex');
  fs.mkdirSync(testRepoDir, { recursive: true });

  execSync('git init -b main', { cwd: testRepoDir });
  execSync('git config user.email "test@pokedex.local"', { cwd: testRepoDir });
  execSync('git config user.name "Pokedex Tester"', { cwd: testRepoDir });

  fs.writeFileSync(path.join(testRepoDir, 'README.md'), '# Test Repository\n');
  fs.mkdirSync(path.join(testRepoDir, 'apps', 'backend'), { recursive: true });
  fs.mkdirSync(path.join(testRepoDir, 'apps', 'frontend'), { recursive: true });
  fs.writeFileSync(path.join(testRepoDir, 'apps', 'backend', 'package.json'), '{}');
  fs.writeFileSync(path.join(testRepoDir, 'apps', 'frontend', 'package.json'), '{}');

  fs.mkdirSync(path.join(testRepoDir, 'node_modules'), { recursive: true });
  fs.mkdirSync(path.join(testRepoDir, 'apps', 'backend', 'node_modules'), { recursive: true });
  fs.mkdirSync(path.join(testRepoDir, 'apps', 'frontend', 'node_modules'), { recursive: true });

  execSync('git add . && git commit -m "chore: initial commit"', { cwd: testRepoDir });

  t.after(() => {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      // Ignorar fallos de limpieza
    }
  });

  const created = createWorktree(
    {
      type: 'feat',
      slug: 'workspace-modules-test',
    },
    { cwd: testRepoDir, createNodeModulesJunction: true },
  );

  if (process.platform === 'win32') {
    assert.ok(fs.existsSync(path.join(created.path, 'node_modules')), 'Debe enlazar node_modules raíz en Windows');
    assert.ok(
      fs.existsSync(path.join(created.path, 'apps', 'backend', 'node_modules')),
      'Debe enlazar apps/backend/node_modules en Windows',
    );
    assert.ok(
      fs.existsSync(path.join(created.path, 'apps', 'frontend', 'node_modules')),
      'Debe enlazar apps/frontend/node_modules en Windows',
    );
  }

  // Verificar que removeWorktreeSafely funciona sin requerir --force cuando existen junctions de node_modules
  // y que preserva intacto el contenido de node_modules del repositorio principal
  const markerFile = path.join(testRepoDir, 'node_modules', 'keep.txt');
  fs.writeFileSync(markerFile, 'safe');

  const rmRes = removeWorktreeSafely(created.path, { cwd: testRepoDir, force: false });
  assert.equal(rmRes.success, true);
  assert.equal(fs.existsSync(created.path), false, 'El worktree debe eliminarse completamente');
  assert.equal(fs.existsSync(markerFile), true, 'El contenido de node_modules en main debe permanecer intacto');
});

test('🌲 Worktree Governance: cleanupNonCanonicalWorktrees elimina worktrees fuera de la base canónica y preserva los canónicos', (t) => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pokedex-wt-noncanonical-cleanup-'));
  const testRepoDir = path.join(tempDir, 'pokedex');
  const externalIdeDir = path.join(tempDir, 'external-ide-worktrees', 'non_canonical_chat');
  fs.mkdirSync(testRepoDir, { recursive: true });
  fs.mkdirSync(path.dirname(externalIdeDir), { recursive: true });

  execSync('git init -b main', { cwd: testRepoDir });
  execSync('git config user.email "test@pokedex.local"', { cwd: testRepoDir });
  execSync('git config user.name "Pokedex Tester"', { cwd: testRepoDir });

  fs.writeFileSync(path.join(testRepoDir, 'README.md'), '# Test Repository\n');
  execSync('git add . && git commit -m "chore: initial commit"', { cwd: testRepoDir });

  t.after(() => {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      // Ignorar fallos de limpieza
    }
  });

  // 1. Crear un worktree canónico gobernado
  const canonicalWt = createWorktree(
    { type: 'fix', slug: 'canonical-task' },
    { cwd: testRepoDir, createNodeModulesJunction: false },
  );

  // 2. Simular un worktree no canónico creado por un IDE externo (fuera de ../.worktrees/pokedex)
  execSync(`git worktree add -b non_canonical_chat "${externalIdeDir}" main`, { cwd: testRepoDir });

  const docBefore = runWorktreeDoctor(testRepoDir);
  assert.equal(docBefore.compliantWorktrees, 1);
  assert.equal(docBefore.nonCompliantWorktrees, 1);

  // 3. Limpiar únicamente los worktrees fuera de regla
  const cleanupRes = cleanupNonCanonicalWorktrees({ cwd: testRepoDir });
  assert.equal(cleanupRes.removed.length, 1);
  assert.equal(cleanupRes.skipped.length, 0);
  assert.equal(path.resolve(cleanupRes.removed[0]).toLowerCase(), path.resolve(externalIdeDir).toLowerCase());

  // 4. Verificar que el worktree canónico sigue intacto y doctor pasa al 100%
  const docAfter = runWorktreeDoctor(testRepoDir);
  assert.equal(docAfter.compliantWorktrees, 1);
  assert.equal(docAfter.nonCompliantWorktrees, 0);
  assert.equal(fs.existsSync(canonicalWt.path), true);
});
