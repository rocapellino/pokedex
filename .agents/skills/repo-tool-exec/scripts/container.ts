import { compareSemver, parseSemver } from './semver.ts';
import type { ImagePruneResult, SystemDependencies, ToolCatalogEntry } from './types.ts';

interface LocalImageRow {
  repository: string;
  tag: string;
  digest: string;
  id: string;
  createdAt: string;
}

/**
 * Normaliza prefijos equivalentes de Docker Hub para comparar repositorios
 * de forma consistente entre docker, podman y nerdctl.
 */
export function normalizeImageRepository(repo: string): string {
  let normalized = repo.trim().toLowerCase();
  if (normalized.startsWith('docker.io/')) {
    normalized = normalized.slice('docker.io/'.length);
  }
  if (normalized.startsWith('library/')) {
    normalized = normalized.slice('library/'.length);
  }
  return normalized;
}

/**
 * Separa repositorio, tag y digest SHA-256 de una referencia de imagen OCI.
 */
export function parseImageReference(image: string): { repository: string; tag?: string; digest?: string } {
  const trimmed = image.trim();
  const atIdx = trimmed.indexOf('@');
  const withoutDigest = atIdx === -1 ? trimmed : trimmed.slice(0, atIdx);
  const digest = atIdx === -1 ? undefined : trimmed.slice(atIdx + 1);

  const lastColon = withoutDigest.lastIndexOf(':');
  const lastSlash = withoutDigest.lastIndexOf('/');
  if (lastColon > lastSlash) {
    return {
      repository: withoutDigest.slice(0, lastColon),
      tag: withoutDigest.slice(lastColon + 1),
      digest,
    };
  }
  return {
    repository: withoutDigest,
    digest,
  };
}

function inspectImageMetadata(
  runtimeBin: string,
  imageId: string,
  deps: SystemDependencies,
): { createdMs?: number; version?: string } {
  const res = deps.execSyncFn(
    runtimeBin,
    ['image', 'inspect', '--format', '{{.Created}}|{{json .Config.Labels}}', imageId],
    { timeout: 5000 },
  );
  if (res.status !== 0 || !res.stdout) return {};
  const line = res.stdout.split(/\r?\n/)[0]?.trim() || '';
  const sepIdx = line.indexOf('|');
  const createdRaw = sepIdx === -1 ? line : line.slice(0, sepIdx);
  const labelsRaw = sepIdx === -1 ? '' : line.slice(sepIdx + 1);

  const parsedMs = Date.parse(createdRaw);
  const createdMs = Number.isNaN(parsedMs) ? undefined : parsedMs;

  let version: string | undefined;
  if (labelsRaw && labelsRaw !== 'null') {
    try {
      const labels = JSON.parse(labelsRaw) as Record<string, unknown>;
      const rawVersion = labels['org.opencontainers.image.version'] ?? labels.version;
      if (typeof rawVersion === 'string' && rawVersion.trim()) {
        version = rawVersion.trim();
      }
    } catch {
      // Labels ausentes o no parseables; se mantiene solo createdMs.
    }
  }
  return { createdMs, version };
}

/**
 * Paso 2.b: inspecciona las imágenes locales del mismo repositorio y depura
 * únicamente versiones estrictamente menores a la requerida (o digests `<none>`
 * anteriores). Nunca usa `-f/--force` y jamás toca otros repositorios.
 */
export function pruneObsoleteImages(
  runtimeBin: string,
  targetImage: string,
  deps: SystemDependencies,
  options: { dryRun?: boolean } = {},
): ImagePruneResult {
  const parsed = parseImageReference(targetImage);
  const normalizedTargetRepo = normalizeImageRepository(parsed.repository);
  const targetSemver = parsed.tag ? parseSemver(parsed.tag) : null;

  const result: ImagePruneResult = {
    repository: parsed.repository,
    target_image: targetImage,
    inspected: 0,
    removed: [],
    kept: [],
    skipped: [],
  };

  const listRes = deps.execSyncFn(
    runtimeBin,
    ['images', '--digests', '--no-trunc', '--format', '{{.Repository}}|{{.Tag}}|{{.Digest}}|{{.ID}}|{{.CreatedAt}}'],
    { timeout: 10000 },
  );
  if (listRes.status !== 0 || !listRes.stdout.trim()) {
    return result;
  }

  const rows: LocalImageRow[] = [];
  for (const rawLine of listRes.stdout.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const parts = line.split('|');
    if (parts.length < 4) continue;
    const [repository, tag, digest, id, createdAt = ''] = parts;
    if (normalizeImageRepository(repository) !== normalizedTargetRepo) continue;
    rows.push({ repository, tag, digest, id, createdAt });
  }

  result.inspected = rows.length;
  if (rows.length === 0) return result;

  let targetCreatedMsLoaded = false;
  let targetCreatedMs: number | undefined;
  const resolveTargetCreatedMs = (): number | undefined => {
    if (targetCreatedMsLoaded) return targetCreatedMs;
    targetCreatedMsLoaded = true;
    const targetRow = rows.find((r) =>
      parsed.digest ? r.digest === parsed.digest : Boolean(parsed.tag && r.tag === parsed.tag),
    );
    if (!targetRow) return undefined;
    targetCreatedMs = inspectImageMetadata(runtimeBin, targetRow.id, deps).createdMs;
    return targetCreatedMs;
  };

  const seenRemoved = new Set<string>();
  const seenKept = new Set<string>();
  const recordKept = (label: string) => {
    if (!seenKept.has(label)) {
      seenKept.add(label);
      result.kept.push(label);
    }
  };
  const attemptRemove = (rmiTarget: string, displayLabel: string) => {
    if (seenRemoved.has(rmiTarget)) return;
    seenRemoved.add(rmiTarget);
    if (options.dryRun) {
      result.removed.push(displayLabel);
      return;
    }
    const rmiRes = deps.execSyncFn(runtimeBin, ['rmi', rmiTarget], { timeout: 15000 });
    if (rmiRes.status === 0) {
      result.removed.push(displayLabel);
    } else {
      const reason = (rmiRes.stderr || rmiRes.stdout || 'error al ejecutar rmi').trim();
      result.skipped.push({ image: displayLabel, reason });
    }
  };

  for (const row of rows) {
    const label =
      row.tag !== '<none>' && row.tag !== ''
        ? `${row.repository}:${row.tag}`
        : `${row.repository}@${row.digest || row.id}`;

    // Alias mutable :latest sobre el mismo digest objetivo: destagear solo el tag mutable.
    if (parsed.digest && row.digest === parsed.digest && row.tag === 'latest' && parsed.tag !== 'latest') {
      attemptRemove(`${row.repository}:latest`, label);
      continue;
    }

    // Protección estricta de la imagen objetivo.
    if ((parsed.digest && row.digest === parsed.digest) || (!parsed.digest && parsed.tag && row.tag === parsed.tag)) {
      recordKept(label);
      continue;
    }

    // 1. Tag semver explícito.
    const rowSemver = row.tag !== '<none>' && row.tag !== '' ? parseSemver(row.tag) : null;
    if (rowSemver && targetSemver) {
      const cmp = compareSemver(rowSemver, targetSemver);
      if (cmp < 0) {
        attemptRemove(`${row.repository}:${row.tag}`, label);
      } else if (cmp > 0) {
        recordKept(label);
      } else if (parsed.digest && row.digest.startsWith('sha256:') && row.digest !== parsed.digest) {
        attemptRemove(`${row.repository}:${row.tag}`, label);
      } else {
        recordKept(label);
      }
      continue;
    }

    // 2. Imagen `<none>` (bajada por digest) o alias `:latest` con digest distinto.
    if (row.tag === '<none>' || row.tag === '' || row.tag === 'latest') {
      const rmiTarget = row.tag === 'latest' ? `${row.repository}:latest` : row.id;
      const meta = inspectImageMetadata(runtimeBin, row.id, deps);
      const labelSemver = meta.version ? parseSemver(meta.version) : null;

      if (labelSemver && targetSemver) {
        if (compareSemver(labelSemver, targetSemver) < 0) {
          attemptRemove(rmiTarget, label);
        } else {
          recordKept(label);
        }
        continue;
      }

      const refCreatedMs = resolveTargetCreatedMs();
      if (meta.createdMs !== undefined && refCreatedMs !== undefined) {
        if (meta.createdMs < refCreatedMs) {
          attemptRemove(rmiTarget, label);
        } else {
          recordKept(label);
        }
        continue;
      }

      result.skipped.push({ image: label, reason: 'versión/fecha indeterminada' });
      recordKept(label);
      continue;
    }

    // 3. Otros tags no semver (ej. sha-*): conservar de forma segura.
    recordKept(label);
  }

  return result;
}

/**
 * Detecta y valida un runtime de contenedores (docker, podman, nerdctl)
 */
export function detectContainerRuntime(
  deps: SystemDependencies,
): { runtime: 'docker' | 'podman' | 'nerdctl'; binary: string } | null {
  const candidates: Array<'docker' | 'podman' | 'nerdctl'> = ['docker', 'podman', 'nerdctl'];

  for (const c of candidates) {
    const bin = deps.lookPathFn(c);
    if (!bin) continue;

    // Verificar si el daemon/runtime está operativo
    const testRes = deps.execSyncFn(bin, ['info'], { timeout: 15000 });
    if (testRes.status === 0) {
      return { runtime: c, binary: bin };
    }
  }

  return null;
}

/**
 * Construye el comando de ejecución seguro para contenedor
 */
export function buildContainerCommand(
  runtimeBin: string,
  toolKey: string,
  catalogEntry: ToolCatalogEntry,
  repoRoot: string,
  userArgs: string[] = [],
): { command: string; args: string[]; env: Record<string, string> } {
  const container = catalogEntry.container;
  if (!container || !container.image) {
    throw new Error(`Herramienta '${toolKey}' no define configuración de contenedor autorizada.`);
  }

  // Comprobar política de imagen: prohibido 'latest'
  if (container.image.endsWith(':latest') || container.image === 'latest') {
    throw new Error(
      `Política de supply chain: la imagen '${container.image}' para '${toolKey}' no puede usar la etiqueta 'latest'.`,
    );
  }

  // Prevenir flags peligrosos en los argumentos del usuario
  for (const arg of userArgs) {
    if (arg === '--privileged') {
      throw new Error(`Violación de seguridad: '--privileged' está estrictamente prohibido.`);
    }
    if (arg.includes('/var/run/docker.sock') || arg.includes('docker.sock')) {
      throw new Error(`Violación de seguridad: montar el socket de Docker está estrictamente prohibido.`);
    }
  }

  const mountMode = container.mount_mode || 'ro';
  const workdir = container.workdir || '/repo';

  // Windows volume handling: MSYS_NO_PATHCONV=1
  const env: Record<string, string> = {
    MSYS_NO_PATHCONV: '1',
    ...(container.env || {}),
  };

  const args: string[] = [
    'run',
    '--rm',
    '-v',
    `${repoRoot}:${workdir}:${mountMode}`,
    '-w',
    workdir,
    '--network',
    container.network || 'none',
    '--security-opt',
    'no-new-privileges',
  ];

  // Con montaje ro la herramienta no necesita capabilities; con rw se conservan las
  // por defecto para no perder DAC_OVERRIDE sobre los archivos del montaje.
  if (mountMode === 'ro') {
    args.push('--cap-drop', 'ALL');
  }

  if (container.entrypoint) {
    args.push('--entrypoint', container.entrypoint);
  }

  if (container.user) {
    args.push('--user', container.user);
  } else if (mountMode === 'rw' && typeof process.getuid === 'function' && typeof process.getgid === 'function') {
    // Evita archivos propiedad de root en el repositorio al escribir desde el contenedor.
    args.push('--user', `${process.getuid()}:${process.getgid()}`);
  }

  for (const [k, v] of Object.entries(container.env || {})) {
    args.push('-e', `${k}=${v}`);
  }

  args.push(container.image);

  if (container.default_args && container.default_args.length > 0) {
    args.push(...container.default_args);
  }

  args.push(...userArgs);

  return {
    command: runtimeBin,
    args,
    env,
  };
}
