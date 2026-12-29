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
let prunedObsoleteHelm = false;

function normalizeHelmRepo(repo: string): string {
  const lower = repo.trim().toLowerCase();
  return lower.startsWith('docker.io/') ? lower.slice('docker.io/'.length) : lower;
}

function inspectImageCreatedMs(imageId: string): number | undefined {
  try {
    const raw = execFileSync('docker', ['image', 'inspect', '--format', '{{.Created}}', imageId], {
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    const parsed = Date.parse(raw);
    return Number.isNaN(parsed) ? undefined : parsed;
  } catch {
    return undefined;
  }
}

/** Paso 2.b best-effort: depura imágenes `alpine/helm` locales anteriores a `HELM_IMAGE` sin `-f`. */
function pruneObsoleteHelmImages(targetImage: string): void {
  if (prunedObsoleteHelm || process.env.CI === 'true') return;
  prunedObsoleteHelm = true;
  try {
    const atIdx = targetImage.indexOf('@');
    const targetDigest = atIdx === -1 ? undefined : targetImage.slice(atIdx + 1);
    const targetTag = targetImage.match(/:([a-zA-Z0-9._-]+)(?:@|$)/)?.[1];
    const targetSemver = targetTag ? parseSemver(targetTag) : null;
    if (!targetSemver) return;

    const listOut = execFileSync(
      'docker',
      ['images', '--digests', '--no-trunc', '--format', '{{.Repository}}|{{.Tag}}|{{.Digest}}|{{.ID}}'],
      { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] },
    );

    const rows = listOut
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => line.split('|'))
      .filter((parts) => parts.length >= 4 && normalizeHelmRepo(parts[0]) === 'alpine/helm');

    const targetRow = rows.find(([, tag, digest]) =>
      targetDigest ? digest === targetDigest : Boolean(targetTag && tag === targetTag),
    );
    const targetCreatedMs = targetRow ? inspectImageCreatedMs(targetRow[3]) : undefined;

    for (const [repo, tag, digest, id] of rows) {
      if ((targetDigest && digest === targetDigest) || (!targetDigest && targetTag && tag === targetTag)) continue;

      if (tag !== '<none>' && tag !== '') {
        const localSemver = parseSemver(tag);
        if (localSemver && !isVersionAtLeast(tag, targetTag ?? '')) {
          try {
            execFileSync('docker', ['rmi', `${repo}:${tag}`], { stdio: 'ignore' });
          } catch {
            // Imagen en uso o protegida: ignorar sin fallar.
          }
        }
        continue;
      }

      if (targetCreatedMs !== undefined) {
        const localCreatedMs = inspectImageCreatedMs(id);
        if (localCreatedMs !== undefined && localCreatedMs < targetCreatedMs) {
          try {
            execFileSync('docker', ['rmi', id], { stdio: 'ignore' });
          } catch {
            // Imagen en uso o protegida: ignorar sin fallar.
          }
        }
      }
    }
  } catch {
    // Best-effort: nunca interrumpir la ejecución de Helm.
  }
}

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
  const image = helmImage();
  const output = execFileSync(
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
      image,
      ...mapped,
    ],
    {
      encoding: 'utf-8',
      maxBuffer: MAX_BUFFER,
      env: { ...process.env, MSYS_NO_PATHCONV: '1' },
    },
  );
  pruneObsoleteHelmImages(image);
  return output;
}
