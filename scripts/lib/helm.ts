/**
 * Ejecución reproducible de Helm: binario local si existe; si no, contenedor
 * efímero con la misma imagen fijada por digest en `Taskfile.yaml` (`HELM_IMAGE`).
 *
 * Las rutas absolutas bajo la raíz del repo se traducen a `/repo` (montaje de solo lectura).
 * En CI (`CI=true`) no hay fallback silencioso: si no hay Helm, el error es explícito.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from './repo-root.ts';

const ROOT_DIR = REPO_ROOT;
const MAX_BUFFER = 32 * 1024 * 1024;

type HelmRuntime = 'local' | 'docker' | 'none';

function probe(command: string, args: string[]): boolean {
  try {
    execFileSync(command, args, { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

/** Imagen de Helm fijada por digest en el Taskfile (SSOT de la versión). */
export function helmImage(): string {
  const taskfile = fs.readFileSync(path.join(ROOT_DIR, 'Taskfile.yaml'), 'utf-8');
  const match = taskfile.match(/HELM_IMAGE:\s*'?"?([^\s'"]+)/);
  if (!match) throw new Error('Taskfile.yaml debe definir HELM_IMAGE');
  return match[1];
}

function parseSemver(value: string): [number, number, number] | null {
  const match = value.match(/(\d+)\.(\d+)(?:\.(\d+))?/);
  if (!match) return null;
  return [Number.parseInt(match[1], 10), Number.parseInt(match[2], 10), match[3] ? Number.parseInt(match[3], 10) : 0];
}

function isVersionAtLeast(actual: string, minimum: string): boolean {
  const a = parseSemver(actual);
  const m = parseSemver(minimum);
  if (!a || !m) return false;
  for (let i = 0; i < 3; i++) {
    if (a[i] !== m[i]) return a[i] > m[i];
  }
  return true;
}

function localHelmMatchesRepoVersion(): boolean {
  try {
    const localOut = execFileSync('helm', ['version', '--short'], {
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const expectedTag = helmImage().match(/:([a-zA-Z0-9._-]+)(?:@|$)/)?.[1];
    if (!expectedTag) return false;
    return isVersionAtLeast(localOut, expectedTag);
  } catch {
    return false;
  }
}

let cachedRuntime: HelmRuntime | undefined;

/** Runtime disponible: Helm local (si cumple versión del repo), Docker con la imagen fijada, o ninguno. */
export function helmRuntime(): HelmRuntime {
  if (cachedRuntime) return cachedRuntime;
  if (localHelmMatchesRepoVersion()) cachedRuntime = 'local';
  else if (process.env.CI !== 'true' && probe('docker', ['info'])) cachedRuntime = 'docker';
  else cachedRuntime = 'none';
  return cachedRuntime;
}

export function isHelmAvailable(): boolean {
  return helmRuntime() !== 'none';
}

function toContainerPath(arg: string): string {
  const forward = ROOT_DIR.split('\\').join('/');
  return arg.split(ROOT_DIR).join('/repo').split(forward).join('/repo').split('\\').join('/');
}

/** Ejecuta `helm <args>` y devuelve stdout. Lanza si no hay runtime disponible. */
export function runHelm(args: string[]): string {
  const runtime = helmRuntime();
  if (runtime === 'none') {
    throw new Error('helm no disponible: instalarlo o, fuera de CI, iniciar Docker (imagen HELM_IMAGE del Taskfile)');
  }
  if (runtime === 'local') {
    return execFileSync('helm', args, { encoding: 'utf-8', maxBuffer: MAX_BUFFER });
  }
  const mapped = args.map((arg) =>
    arg.includes(ROOT_DIR) || arg.includes(ROOT_DIR.split('\\').join('/')) ? toContainerPath(arg) : arg,
  );
  // Solo habilitar red cuando el comando solicita explícitamente un repositorio remoto (`--repo`).
  const needsNetwork = mapped.some(
    (arg) => arg === '--repo' || arg.startsWith('--repo=') || arg === 'repo' || arg === 'pull',
  );
  return execFileSync(
    'docker',
    [
      'run',
      '--rm',
      '--network',
      needsNetwork ? 'bridge' : 'none',
      '--security-opt',
      'no-new-privileges',
      '--cap-drop',
      'ALL',
      '-v',
      `${ROOT_DIR}:/repo:ro`,
      '-w',
      '/repo',
      helmImage(),
      ...mapped,
    ],
    {
      encoding: 'utf-8',
      maxBuffer: MAX_BUFFER,
      env: { ...process.env, MSYS_NO_PATHCONV: '1' },
    },
  );
}
