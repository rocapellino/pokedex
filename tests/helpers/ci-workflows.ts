/**
 * Helpers compartidos para inspeccionar workflows de GitHub Actions y composite
 * actions parseados (triggers, jobs, pasos, scripts sin comentarios y acciones).
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { ROOT_DIR } from './repo.js';
import { readYaml } from './yaml.js';

export const WORKFLOWS = '.github/workflows';
export const ACTIONS_DIR = '.github/actions';

export const workflow = (file: string): any => readYaml(`${WORKFLOWS}/${file}`);
export const workflowText = (file: string) => fs.readFileSync(path.join(ROOT_DIR, WORKFLOWS, file), 'utf8');
export const workflowFiles = () =>
  fs.readdirSync(path.join(ROOT_DIR, WORKFLOWS)).filter((f) => f.endsWith('.yaml') || f.endsWith('.yml'));

export const compositeActionFiles = (): string[] => {
  const actionsRoot = path.join(ROOT_DIR, ACTIONS_DIR);
  if (!fs.existsSync(actionsRoot)) return [];
  return fs
    .readdirSync(actionsRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => `${ACTIONS_DIR}/${entry.name}/action.yaml`)
    .filter((relPath) => fs.existsSync(path.join(ROOT_DIR, relPath)));
};

/** Triggers de un workflow (`on`; YAML 1.1 puede interpretar la clave como el booleano `true`). */
export const triggersOf = (doc: any): Record<string, unknown> => (doc.on ?? doc.true ?? {}) as Record<string, unknown>;
export const jobsOf = (doc: any): Array<[string, any]> => Object.entries(doc.jobs ?? {});
export const stepsOf = (doc: any): any[] => jobsOf(doc).flatMap(([, job]) => job.steps ?? []);
export const usesAction = (step: any, action: string) => String(step.uses ?? '').startsWith(`${action}@`);

/** Scripts `run:` de un conjunto de pasos, sin las líneas de shell comentadas. */
export const scriptsOf = (steps: any[]): string[] =>
  steps
    .filter((s) => typeof s.run === 'string')
    .map((s) =>
      s.run
        .split('\n')
        .filter((line: string) => !line.trimStart().startsWith('#'))
        .join('\n'),
    );
