import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import * as yaml from 'js-yaml';
import { ROOT_DIR } from '../../helpers/repo.js';

// AUD-GOV-SKL-011: el despacho condicional de skills (AGENTS.md §3) depende de la
// `description` del frontmatter. Un `description:` sin comillas que contiene ": "
// es YAML inválido y los agentes con parser estricto pierden la descripción.

const SKILLS_DIR = path.join(ROOT_DIR, '.agents', 'skills');

const skillDirs = fs
  .readdirSync(SKILLS_DIR, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && !entry.name.startsWith('_'))
  .map((entry) => entry.name);

test('🧭 Skills: el catálogo contiene skills', () => {
  assert.ok(skillDirs.length > 0, 'No se encontraron skills en .agents/skills/');
});

for (const dir of skillDirs) {
  test(`🧭 Skills: ${dir}/SKILL.md tiene frontmatter YAML válido con name y description`, () => {
    const content = fs.readFileSync(path.join(SKILLS_DIR, dir, 'SKILL.md'), 'utf8');
    const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    assert.ok(match, `${dir}/SKILL.md no declara frontmatter`);

    let frontmatter: unknown;
    assert.doesNotThrow(() => {
      frontmatter = yaml.load(match[1]);
    }, `${dir}/SKILL.md tiene frontmatter YAML inválido (¿description con ": " sin comillas?)`);

    const { name, description } = frontmatter as { name?: unknown; description?: unknown };
    assert.equal(name, dir, `${dir}/SKILL.md debe declarar name igual al directorio`);
    assert.equal(typeof description, 'string', `${dir}/SKILL.md debe declarar description`);
    assert.ok((description as string).trim().length > 0, `${dir}/SKILL.md tiene description vacía`);
  });
}

test('🧭 SKILL-001: repo-lifecycle declara tantas etapas como enumera', () => {
  const skill = fs.readFileSync(path.join(ROOT_DIR, '.agents/skills/repo-lifecycle/SKILL.md'), 'utf-8');

  // Hay dos diagramas en la skill: uno de 6 fases (ciclo de vida) y otro de 16
  // (flujo canónico de full-audit). Este último es el que debe coincidir con las
  // menciones textuales, y se localiza por su última etapa.
  const marker = skill.indexOf('consolidated report');
  assert.ok(marker > -1, 'repo-lifecycle debe contener la etapa `consolidated report`');
  const start = skill.lastIndexOf('```', marker);
  const end = skill.indexOf('```', marker);
  assert.ok(start > -1 && end > start, 'La etapa final debe estar dentro de un bloque cercado');
  const flow = skill.slice(start, end);

  const numbered = [...flow.matchAll(/(?:^|\s)(\d+)\.\s+\S/gm)].map((m) => Number(m[1]));
  const max = Math.max(...numbered);
  assert.equal(
    max,
    numbered.length,
    `La enumeración debe ser contigua: declara ${max} pero enumera ${numbered.length}`,
  );

  // Todas las menciones textuales deben coincidir con la enumeración real.
  const declared = [...skill.matchAll(/(\d+)\s*etapas/g)].map((m) => Number(m[1]));
  for (const count of declared) {
    assert.equal(
      count,
      numbered.length,
      `repo-lifecycle declara "${count} etapas" pero el flujo enumera ${numbered.length}`,
    );
  }
  assert.ok(declared.length > 0, 'repo-lifecycle debe declarar el número de etapas');
});

test('📚 SKILL-001: las skills no citan workflows con la extensión .yml obsoleta', () => {
  const offenders: string[] = [];
  const walk = (dir: string): string[] => {
    const out: string[] = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) out.push(...walk(full));
      else if (entry.name.endsWith('.md')) out.push(full);
    }
    return out;
  };

  for (const file of walk(path.join(ROOT_DIR, '.agents'))) {
    const content = fs.readFileSync(file, 'utf-8');
    const match = content.match(/workflows\/\*\.yml|workflows\/[a-z0-9-]+\.yml/);
    if (match) offenders.push(`${path.relative(ROOT_DIR, file)} -> ${match[0]}`);
  }

  assert.deepEqual(offenders, [], `Skills con referencias .yml obsoletas: ${offenders.join('; ')}`);
});
