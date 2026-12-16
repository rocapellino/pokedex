import fs from 'node:fs';
import path from 'node:path';
import { ROOT_DIR } from './repo.js';

export const STYLES_DIR = path.join(ROOT_DIR, 'apps/frontend/src/styles');

/** Devuelve los nombres de los módulos numerados (`NN-*.css`) en orden de importación. */
export function styleModuleFiles(): string[] {
  return fs
    .readdirSync(STYLES_DIR)
    .filter((file) => /^\d{2}-.*\.css$/.test(file))
    .sort();
}

/** Concatena los módulos CSS fuente (`src/styles/NN-*.css`) para inspecciones estáticas de contrato. */
export function readFrontendStyles(): string {
  return styleModuleFiles()
    .map((file) => fs.readFileSync(path.join(STYLES_DIR, file), 'utf-8'))
    .join('\n');
}
