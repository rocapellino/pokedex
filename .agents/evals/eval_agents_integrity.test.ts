/**
 * ==============================================================================
 * .agents/evals/eval_agents_integrity.test.ts
 * ==============================================================================
 * Evaluación conductual y estructural: Integridad propia del catálogo .agents/.
 *
 * Reglas evaluadas:
 *   1. Todos los fragmentos #anchor internos en .agents/**\/*.md apuntan a
 *      archivos existentes y encabezados válidos.
 *   2. Todo comando `npm run <script>` citado en .agents/ existe en package.json.
 *   3. .agents/hooks.json es JSON válido, cubre run_command/write_file/edit_file
 *      en PreToolUse y referencia scripts existentes en disco.
 *   4. .agents/README.md indexa todos los archivos de _shared/ y todas las skills.
 * ==============================================================================
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '../..');
const AGENTS_DIR = path.join(ROOT_DIR, '.agents');

function walkFiles(dir: string, predicate: (filePath: string) => boolean): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(fullPath, predicate));
    } else if (predicate(fullPath)) {
      results.push(fullPath);
    }
  }
  return results;
}

function slugifyHeading(heading: string): string {
  return heading
    .toLowerCase()
    .replace(/`/g, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/\s+/g, '-');
}

function collectHeadings(filePath: string): Set<string> {
  const content = fs.readFileSync(filePath, 'utf-8');
  const headings = new Set<string>();
  for (const line of content.split(/\r?\n/)) {
    const match = line.match(/^#{1,6}\s+(.+)$/);
    if (match) headings.add(slugifyHeading(match[1]));
  }
  return headings;
}

test('🤖 Eval .agents: Todas las anclas #anchor internas en Markdown resuelven a encabezados existentes', () => {
  const mdFiles = walkFiles(AGENTS_DIR, (p) => p.endsWith('.md'));
  const headingsCache = new Map<string, Set<string>>();
  const broken: string[] = [];

  for (const file of mdFiles) {
    const content = fs.readFileSync(file, 'utf-8');
    const relSource = path.relative(ROOT_DIR, file).split(path.sep).join('/');
    const linkPattern = /\[[^\]]+\]\(([^)#\s]+)?#([^)\s]+)\)/g;

    for (const match of content.matchAll(linkPattern)) {
      const targetRel = match[1];
      const anchor = decodeURIComponent(match[2]).toLowerCase();
      if (targetRel && /^https?:\/\//i.test(targetRel)) continue;

      const targetFile = targetRel ? path.resolve(path.dirname(file), targetRel) : path.resolve(file);
      if (!fs.existsSync(targetFile)) {
        broken.push(`${relSource} -> archivo inexistente: ${match[0]}`);
        continue;
      }

      if (!headingsCache.has(targetFile)) {
        headingsCache.set(targetFile, collectHeadings(targetFile));
      }
      const headings = headingsCache.get(targetFile);
      if (!headings?.has(anchor)) {
        broken.push(`${relSource} -> ancla rota: ${match[0]}`);
      }
    }
  }

  assert.deepEqual(broken, [], `Se encontraron enlaces/anclas internos rotos en .agents/:\n${broken.join('\n')}`);
});

test('🤖 Eval .agents: Todos los comandos `npm run <script>` citados en .agents/ existen en package.json', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf-8')) as {
    scripts?: Record<string, string>;
  };
  const scripts = new Set(Object.keys(pkg.scripts ?? {}));
  const files = walkFiles(AGENTS_DIR, (p) => /\.(md|ya?ml|json|ts|mjs)$/i.test(p));
  const missing: string[] = [];

  for (const file of files) {
    if (file.endsWith('eval_agents_integrity.test.ts')) continue;
    const content = fs.readFileSync(file, 'utf-8');
    const relSource = path.relative(ROOT_DIR, file).split(path.sep).join('/');
    for (const match of content.matchAll(/\bnpm run ([a-zA-Z0-9:_-]+)/g)) {
      const scriptName = match[1];
      if (!scripts.has(scriptName)) {
        missing.push(`${relSource} -> npm run ${scriptName}`);
      }
    }
  }

  assert.deepEqual(missing, [], `Comandos npm inexistentes citados en .agents/:\n${missing.join('\n')}`);
});

test('🤖 Eval .agents: hooks.json cubre run_command, write_file y edit_file y apunta a scripts existentes', () => {
  const hooksPath = path.join(AGENTS_DIR, 'hooks.json');
  assert.ok(fs.existsSync(hooksPath), '.agents/hooks.json debe existir');

  const hooksConfig = JSON.parse(fs.readFileSync(hooksPath, 'utf-8')) as Record<
    string,
    {
      PreToolUse?: Array<{ matcher?: string; hooks?: Array<{ command?: string }> }>;
      SessionStart?: Array<{ command?: string }>;
      PreInvocation?: Array<{ command?: string }>;
    }
  >;

  const preToolMatchers: string[] = [];
  const referencedScripts: string[] = [];

  for (const hook of Object.values(hooksConfig)) {
    for (const group of hook.PreToolUse ?? []) {
      if (group.matcher) preToolMatchers.push(group.matcher);
      for (const h of group.hooks ?? []) {
        if (h.command) referencedScripts.push(h.command);
      }
    }
    for (const h of [...(hook.SessionStart ?? []), ...(hook.PreInvocation ?? [])]) {
      if (h.command) referencedScripts.push(h.command);
    }
  }

  const combinedMatcher = preToolMatchers.join('|');
  for (const requiredTool of ['run_command', 'write_file', 'edit_file']) {
    assert.ok(
      combinedMatcher.split('|').includes(requiredTool),
      `PreToolUse en .agents/hooks.json debe cubrir la herramienta '${requiredTool}'`,
    );
  }

  assert.ok(referencedScripts.length > 0, '.agents/hooks.json debe declarar al menos un comando de hook');
  for (const cmd of referencedScripts) {
    const scriptMatch = cmd.match(/\bnode\s+([^\s]+\.(?:mjs|js|ts))/);
    if (scriptMatch) {
      const resolved = path.resolve(AGENTS_DIR, scriptMatch[1]);
      assert.ok(fs.existsSync(resolved), `El script referenciado por hooks.json no existe: ${scriptMatch[1]}`);
    }
  }
});

test('🤖 Eval .agents: .agents/README.md indexa todos los archivos de _shared/ y todas las skills', () => {
  const readmeContent = fs.readFileSync(path.join(AGENTS_DIR, 'README.md'), 'utf-8');
  const sharedDir = path.join(AGENTS_DIR, 'skills', '_shared');
  const skillsDir = path.join(AGENTS_DIR, 'skills');

  const missingShared = fs
    .readdirSync(sharedDir)
    .filter((f) => f.endsWith('.md'))
    .filter((f) => !readmeContent.includes(f));

  const missingSkills = fs
    .readdirSync(skillsDir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && !e.name.startsWith('_'))
    .filter((e) => fs.existsSync(path.join(skillsDir, e.name, 'SKILL.md')))
    .map((e) => e.name)
    .filter((name) => !readmeContent.includes(`skills/${name}/SKILL.md`));

  assert.deepEqual(
    missingShared,
    [],
    `Archivos de _shared/ no indexados en .agents/README.md: ${missingShared.join(', ')}`,
  );
  assert.deepEqual(missingSkills, [], `Skills no indexadas en .agents/README.md: ${missingSkills.join(', ')}`);
});
