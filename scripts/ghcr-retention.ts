/**
 * ==============================================================================
 * scripts/ghcr-retention.ts
 *
 * Script de gobernanza y retención para GitHub Container Registry (GHCR).
 * Conforme a las políticas de suministro seguro y control de cuotas:
 *   - Mantiene activas las últimas N imágenes de release (por defecto N=3).
 *   - Nunca purga digests fijados en GitOps ni artefactos de Cosign o versiones
 *     sin tag (firmas, SBOM, atestaciones y referrers de imágenes vigentes).
 *   - Proporciona soporte para simulación (--simulate) y ejecución en seco (--dry-run).
 *
 * Uso:
 *   node scripts/ghcr-retention.ts [--keep=3] [--dry-run] [--simulate]
 * ==============================================================================
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export interface PackageVersion {
  id: number;
  name: string; // digest o hash
  url: string;
  created_at: string;
  updated_at: string;
  metadata?: {
    package_type?: string;
    container?: {
      tags: string[];
    };
  };
}

export interface RetentionResult {
  packageName: string;
  totalVersions: number;
  keepCount: number;
  kept: PackageVersion[];
  pruned: PackageVersion[];
  deletedIds: number[];
  /** Errores de consulta o de eliminación. Cualquier error implica una retención incompleta (fail-closed). */
  errors: string[];
  dryRun: boolean;
  simulated: boolean;
}

/** Código de salida del proceso: distinto de cero si algún paquete no pudo evaluarse o purgarse por completo. */
export function retentionExitCode(results: RetentionResult[]): number {
  return results.some((r) => r.errors.length > 0) ? 1 : 0;
}

export interface GhcrRetentionOptions {
  token?: string;
  owner?: string;
  packages?: string[];
  keepCount?: number;
  dryRun?: boolean;
  simulate?: boolean;
  mockVersions?: Record<string, PackageVersion[]>;
  /** Digests que nunca se purgan. Por defecto, los fijados en GitOps (collectPinnedDigests). */
  protectedDigests?: Set<string>;
  /** Raíz del repositorio desde la que se leen los values de GitOps y los tags de release. Por defecto, el cwd. */
  repoRoot?: string;
  /** Espera base en ms para backoff exponencial ante fallos transitorios de red o HTTP 429/5xx. */
  retryDelayMs?: number;
}

const DEFAULT_FETCH_ATTEMPTS = 3;
const DEFAULT_RETRY_DELAY_MS = 250;
const RETRYABLE_STATUS_CODES = new Set([429, 500, 502, 503, 504]);

async function fetchWithRetry(
  url: string,
  init: RequestInit,
  retryDelayMs: number = DEFAULT_RETRY_DELAY_MS,
  maxAttempts: number = DEFAULT_FETCH_ATTEMPTS,
): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const response = await fetch(url, init);
      if (response.ok || !RETRYABLE_STATUS_CODES.has(response.status) || attempt === maxAttempts) {
        return response;
      }
      await response.body?.cancel().catch(() => undefined);
    } catch (error: unknown) {
      lastError = error;
      if (attempt === maxAttempts) {
        throw error;
      }
    }
    const waitMs = Math.max(0, retryDelayMs) * 2 ** (attempt - 1);
    if (waitMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

const GITHUB_API_ORIGIN = 'https://api.github.com';

/** Tope de páginas de 100 versiones al consultar un paquete (10.000 versiones). Superarlo es un error, no un truncamiento. */
export const MAX_VERSION_PAGES = 100;

export const DEFAULT_PACKAGES = ['pokedex', 'pokedex-api', 'pokedex-web'];
export const DEFAULT_KEEP_COUNT = 3;
export const DEFAULT_OWNER = 'rocapellino';

/** Values de GitOps y Helm de producción cuyos digests fijados nunca se purgan. */
export const PINNED_VALUES_FILES = [
  'gitops/environments/proxmox-preprod/values.yaml',
  'gitops/environments/cloud/values.yaml',
  'infra/helm/pokedex/values.prod.yaml',
];

// Tags que Cosign publica junto a la imagen: firma (.sig), SBOM (.sbom) y atestación (.att).
const COSIGN_ARTIFACT_TAG = /^sha256-[a-f0-9]{64}(\.[a-z]+)?$/;

/**
 * Una versión es una imagen de release si tiene al menos un tag que no es un
 * artefacto de Cosign. Las versiones sin tag (referrers OCI, manifiestos de
 * plataforma) y los artefactos de Cosign no compiten por el cupo ni se purgan.
 */
export function isReleaseImage(version: PackageVersion): boolean {
  const tags = version.metadata?.container?.tags ?? [];
  return tags.some((tag) => !COSIGN_ARTIFACT_TAG.test(tag));
}

/** Recolecta los digests sha256 fijados en los values de GitOps y Helm de producción. */
export function collectPinnedDigests(root: string = process.cwd()): Set<string> {
  const pinned = new Set<string>();
  for (const file of PINNED_VALUES_FILES) {
    const fullPath = path.join(root, file);
    if (!fs.existsSync(fullPath)) continue;
    for (const digest of fs.readFileSync(fullPath, 'utf8').match(/sha256:[a-f0-9]{64}/g) ?? []) {
      pinned.add(digest);
    }
  }
  return pinned;
}

export interface ReleaseProtection {
  /** Tags de release considerados (más reciente primero). */
  tags: string[];
  digests: Set<string>;
  /** Tags de los que no se pudo leer ningún digest. */
  unreadable: string[];
}

const STABLE_RELEASE_TAG = /^v(\d+)\.(\d+)\.(\d+)$/;

function compareReleaseTagsDesc(a: string, b: string): number {
  const pa = STABLE_RELEASE_TAG.exec(a)?.slice(1).map(Number) ?? [];
  const pb = STABLE_RELEASE_TAG.exec(b)?.slice(1).map(Number) ?? [];
  return pb[0] - pa[0] || pb[1] - pa[1] || pb[2] - pa[2];
}

function gitOutput(root: string, args: string[]): string | null {
  try {
    return execFileSync('git', args, { cwd: root, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return null;
  }
}

/**
 * Digests fijados por los `count` últimos releases estables (tags `vX.Y.Z`; N, N-1, N-2...).
 *
 * La política de GHCR garantiza rollback inmediato a esas versiones, y cada release fija las imágenes
 * que despliega en los values de GitOps/Helm de SU commit. Proteger solo los values del `main` actual
 * deja que las imágenes de los releases anteriores se purguen en cuanto salen del top de builds.
 */
export function collectReleasePinnedDigests(
  root: string = process.cwd(),
  count: number = DEFAULT_KEEP_COUNT,
): ReleaseProtection {
  const listed = gitOutput(root, ['tag', '--list', 'v*']) ?? '';
  const tags = listed
    .split('\n')
    .map((t) => t.trim())
    .filter((t) => STABLE_RELEASE_TAG.test(t))
    .sort(compareReleaseTagsDesc)
    .slice(0, Math.max(0, count));

  const digests = new Set<string>();
  const unreadable: string[] = [];
  for (const tag of tags) {
    let found = 0;
    for (const file of PINNED_VALUES_FILES) {
      for (const digest of gitOutput(root, ['show', `${tag}:${file}`])?.match(/sha256:[a-f0-9]{64}/g) ?? []) {
        digests.add(digest);
        found += 1;
      }
    }
    if (found === 0) unreadable.push(tag);
  }
  return { tags, digests, unreadable };
}

/**
 * Sin la lista de releases no se puede garantizar el rollback: una purga real se rechaza (fail-closed);
 * en dry-run o simulación solo se advierte.
 */
function assertReleaseProtection(protection: ReleaseProtection, destructive: boolean): void {
  let problem: string | null = null;
  if (protection.tags.length === 0) {
    problem =
      'No se encontraron tags de release (vX.Y.Z) en el repositorio local; en CI el checkout debe traer los tags (fetch-tags: true)';
  } else if (protection.unreadable.length > 0) {
    problem = `No se pudieron leer los digests fijados en los tags de release: ${protection.unreadable.join(', ')}`;
  }
  if (!problem) return;
  if (destructive) {
    throw new Error(`${problem}. Se rechaza la purga para no eliminar imágenes de rollback (N, N-1, N-2).`);
  }
  console.warn(`⚠️  Sin protección de releases: ${problem}.`);
}

/**
 * Digests que nunca se purgan: los fijados en GitOps/Helm del checkout actual más los de los últimos
 * `keepCount` releases. Si el llamador los aporta (`options.protectedDigests`) se usan tal cual.
 */
function resolveProtectedDigests(options: GhcrRetentionOptions, keepCount: number, destructive: boolean): Set<string> {
  if (options.protectedDigests) return options.protectedDigests;

  const repoRoot = options.repoRoot ?? process.cwd();
  const releases = collectReleasePinnedDigests(repoRoot, keepCount);
  assertReleaseProtection(releases, destructive);
  console.log(`• Releases protegidos (rollback): ${releases.tags.join(', ') || '(ninguno)'}`);
  return new Set([...collectPinnedDigests(repoRoot), ...releases.digests]);
}

/**
 * Calcula las versiones que deben conservarse y las que deben purgarse.
 *
 * Solo las imágenes de release compiten por el cupo `keepCount` (más recientes
 * primero). Los digests protegidos se conservan siempre, y las versiones que no
 * son imágenes de release (artefactos de Cosign, versiones sin tag) se ignoran.
 */
export function calculateVersionsToPrune(
  versions: PackageVersion[],
  keepCount: number = DEFAULT_KEEP_COUNT,
  protectedDigests: Set<string> = new Set(),
): { keep: PackageVersion[]; prune: PackageVersion[] } {
  if (!Array.isArray(versions) || versions.length === 0) {
    return { keep: [], prune: [] };
  }

  // Ordenar por fecha más reciente (updated_at o created_at) descendente
  const sorted = versions.filter(isReleaseImage).sort((a, b) => {
    const timeA = new Date(a.updated_at || a.created_at).getTime();
    const timeB = new Date(b.updated_at || b.created_at).getTime();
    return timeB - timeA;
  });

  const newest = sorted.slice(0, Math.max(0, keepCount));
  const older = sorted.slice(Math.max(0, keepCount));
  const keep = [...newest, ...older.filter((v) => protectedDigests.has(v.name))];
  const prune = older.filter((v) => !protectedDigests.has(v.name));

  return { keep, prune };
}

/**
 * Genera un conjunto de versiones simuladas para pruebas o ejecución offline.
 */
export function generateMockPackageVersions(packageName: string, count: number = 6): PackageVersion[] {
  const versions: PackageVersion[] = [];
  const now = Date.now();

  for (let i = 0; i < count; i++) {
    const timeOffset = i * 24 * 60 * 60 * 1000; // 1 día de diferencia por versión
    const date = new Date(now - timeOffset).toISOString();
    const tag = i === 0 ? 'latest' : `v1.${count - i}.0`;

    versions.push({
      id: 100000 + i,
      name: `sha256:${i.toString().repeat(64)}`.slice(0, 71),
      url: `https://api.github.com/user/packages/container/${packageName}/versions/${100000 + i}`,
      created_at: date,
      updated_at: date,
      metadata: {
        package_type: 'container',
        container: {
          tags: i === 3 ? [] : [tag], // una versión sin tag como caso borde
        },
      },
    });
  }

  return versions;
}

/**
 * Consulta la lista de versiones de un paquete en GHCR vía GitHub REST API.
 */
export async function fetchPackageVersions(
  token: string,
  owner: string,
  packageName: string,
  retryDelayMs: number = DEFAULT_RETRY_DELAY_MS,
): Promise<PackageVersion[]> {
  let url: string | null =
    `${GITHUB_API_ORIGIN}/users/${encodeURIComponent(owner)}/packages/container/${encodeURIComponent(packageName)}/versions?per_page=100`;
  const versions: PackageVersion[] = [];
  let page = 0;

  // Las páginas son secuenciales por naturaleza: la URL de cada una sale del encabezado Link de la anterior.
  while (url) {
    page += 1;
    if (page > MAX_VERSION_PAGES) {
      // Podar con una lista truncada daría un resultado incorrecto: se falla en lugar de continuar.
      throw new Error(
        `Se superó el tope de ${MAX_VERSION_PAGES} páginas al consultar versiones de ${packageName}: la lista sería incompleta`,
      );
    }

    const result = await fetchVersionsPage(url, token, packageName, page, retryDelayMs);
    if (result === null) return []; // el paquete aún no existe en la cuenta
    versions.push(...result.versions);
    url = result.next;
  }

  return versions;
}

/** Consulta una página. Devuelve `null` solo si la primera página responde 404 (paquete inexistente). */
async function fetchVersionsPage(
  url: string,
  token: string,
  packageName: string,
  page: number,
  retryDelayMs: number,
): Promise<{ versions: PackageVersion[]; next: string | null } | null> {
  const response = await fetchWithRetry(
    url,
    {
      method: 'GET',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'pokedex-ghcr-retention-script',
      },
    },
    retryDelayMs,
  );

  if (!response.ok) {
    if (response.status === 404 && page === 1) return null;
    const errorText = await response.text();
    throw new Error(`Error ${response.status} al consultar versiones de ${packageName} (página ${page}): ${errorText}`);
  }

  return {
    versions: (await response.json()) as PackageVersion[],
    next: nextPageUrl(response.headers.get('link'), packageName),
  };
}

/**
 * Extrae la URL `rel="next"` del encabezado `Link`. Solo se admite el origen de la API de GitHub:
 * seguir un enlace a otro host enviaría el token a un tercero.
 */
function nextPageUrl(linkHeader: string | null, packageName: string): string | null {
  const next = /<([^>]+)>;\s*rel="next"/.exec(linkHeader ?? '')?.[1];
  if (!next) return null;
  if (!next.startsWith(`${GITHUB_API_ORIGIN}/`)) {
    throw new Error(`El enlace de paginación de ${packageName} apunta a otro host (origen no permitido): ${next}`);
  }
  return next;
}

/**
 * Elimina una versión específica de un contenedor en GHCR vía GitHub REST API.
 */
export async function deletePackageVersion(
  token: string,
  packageName: string,
  versionId: number,
  retryDelayMs: number = DEFAULT_RETRY_DELAY_MS,
): Promise<boolean> {
  const url = `https://api.github.com/user/packages/container/${encodeURIComponent(packageName)}/versions/${versionId}`;

  const response = await fetchWithRetry(
    url,
    {
      method: 'DELETE',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'pokedex-ghcr-retention-script',
      },
    },
    retryDelayMs,
  );

  if (!response.ok && response.status !== 204 && response.status !== 404) {
    const errorText = await response.text();
    throw new Error(`Error ${response.status} al eliminar versión ${versionId} de ${packageName}: ${errorText}`);
  }

  return true;
}

/**
 * Aplica la política de retención para los paquetes especificados.
 */
export async function applyGhcrRetention(options: GhcrRetentionOptions = {}): Promise<RetentionResult[]> {
  const keepCount = options.keepCount ?? DEFAULT_KEEP_COUNT;
  const dryRun = options.dryRun ?? false;
  const simulate = options.simulate ?? false;
  const owner = options.owner || process.env.GITHUB_REPOSITORY_OWNER || DEFAULT_OWNER;
  const packages = options.packages && options.packages.length > 0 ? options.packages : DEFAULT_PACKAGES;
  const token = options.token || process.env.GITHUB_TOKEN || '';

  const results: RetentionResult[] = [];

  console.log(`================================================================`);
  console.log(`📦 POLÍTICA DE RETENCIÓN DE GHCR (MÁXIMO ${keepCount} VERSIONES ACTIVAS)`);
  console.log(`================================================================`);
  console.log(`• Organización / Propietario : ${owner}`);
  console.log(`• Paquetes gestionados       : ${packages.join(', ')}`);
  console.log(`• Modo Dry-Run (Solo lectura): ${dryRun ? 'SÍ (No se eliminará nada)' : 'NO (Eliminación real)'}`);
  const effectiveSimulate = simulate || !token;
  const autoSimulated = effectiveSimulate && !simulate;
  console.log(
    `• Modo Simulado              : ${
      autoSimulated
        ? 'SÍ (automático por falta de GITHUB_TOKEN; datos sintéticos)'
        : effectiveSimulate
          ? 'SÍ (Datos de prueba locales)'
          : 'NO'
    }`,
  );
  console.log(`----------------------------------------------------------------`);

  if (autoSimulated) {
    console.warn(`⚠️  ADVERTENCIA: GITHUB_TOKEN no configurado.`);
    console.warn(`   Para ejecutar en clúster real de GitHub Packages, proporcione GITHUB_TOKEN.`);
    console.warn(`   Activando modo simulación automático (--simulate) para diagnóstico local.`);
  }

  const protectedDigests = resolveProtectedDigests(options, keepCount, !dryRun && !effectiveSimulate);
  console.log(`• Digests protegidos (GitOps y releases): ${protectedDigests.size}`);

  for (const pkg of packages) {
    console.log(`\n🔍 Evaluando paquete: ${owner}/${pkg}`);
    let versions: PackageVersion[] = [];

    if (effectiveSimulate) {
      versions = options.mockVersions?.[pkg] || generateMockPackageVersions(pkg, 6);
      console.log(`   [Simulación] Se generaron ${versions.length} versiones sintéticas para evaluación.`);
    } else {
      try {
        versions = await fetchPackageVersions(token, owner, pkg, options.retryDelayMs);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error(`   ❌ Error al consultar paquete ${pkg}: ${msg}`);
        results.push({
          packageName: pkg,
          totalVersions: 0,
          keepCount,
          kept: [],
          pruned: [],
          deletedIds: [],
          errors: [`Consulta de ${pkg}: ${msg}`],
          dryRun,
          simulated: effectiveSimulate,
        });
        continue;
      }
    }

    if (versions.length === 0) {
      console.log(`   ℹ️  No se encontraron versiones registradas para ${pkg}. Nada que purgar.`);
      results.push({
        packageName: pkg,
        totalVersions: 0,
        keepCount,
        kept: [],
        pruned: [],
        deletedIds: [],
        errors: [],
        dryRun,
        simulated: effectiveSimulate,
      });
      continue;
    }

    const { keep, prune } = calculateVersionsToPrune(versions, keepCount, protectedDigests);

    console.log(`   • Total de versiones encontradas : ${versions.length}`);
    console.log(`   • Versiones que se conservan (${keep.length}/${keepCount}):`);
    keep.forEach((v, idx) => {
      const tags = v.metadata?.container?.tags?.length ? v.metadata.container.tags.join(', ') : '(sin tag)';
      console.log(`     [ACTIVA #${idx + 1}] ID: ${v.id} | Tags: [${tags}] | Fecha: ${v.created_at}`);
    });

    console.log(`   • Versiones a purgar (${prune.length}):`);
    const deletedIds: number[] = [];
    const errors: string[] = [];

    for (const v of prune) {
      const tags = v.metadata?.container?.tags?.length ? v.metadata.container.tags.join(', ') : '(sin tag)';
      if (dryRun || effectiveSimulate) {
        console.log(
          `     [PURGA - DRY RUN] ID: ${v.id} | Tags: [${tags}] | Fecha: ${v.created_at} -> Se mantendría seguro`,
        );
        deletedIds.push(v.id);
      } else {
        try {
          await deletePackageVersion(token, pkg, v.id, options.retryDelayMs);
          console.log(`     [ELIMINADA] ID: ${v.id} | Tags: [${tags}] purgada exitosamente de GHCR.`);
          deletedIds.push(v.id);
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : String(err);
          console.error(`     ❌ Fallo al purgar versión ID ${v.id}: ${msg}`);
          errors.push(`Eliminación de la versión ${v.id} de ${pkg}: ${msg}`);
        }
      }
    }

    results.push({
      packageName: pkg,
      totalVersions: versions.length,
      keepCount,
      kept: keep,
      pruned: prune,
      deletedIds,
      errors,
      dryRun,
      simulated: effectiveSimulate,
    });
  }

  const allErrors = results.flatMap((r) => r.errors);
  if (allErrors.length > 0) {
    console.error(`\n================================================================`);
    console.error(`❌ RETENCIÓN INCOMPLETA: ${allErrors.length} error(es); la política NO se aplicó por completo.`);
    for (const e of allErrors) console.error(`   - ${e}`);
    console.error(`================================================================`);
  } else {
    console.log(`\n================================================================`);
    console.log(
      `✔ Política de retención aplicada con éxito: Solo los últimos ${keepCount} releases permanecen activos.`,
    );
    console.log(`================================================================`);
  }
  if (effectiveSimulate) {
    console.warn(`⚠️  RESULTADO SIMULADO: evalúa versiones sintéticas y NO refleja los paquetes reales de GHCR.`);
    console.warn(`   Para verificar el registro, ejecute con GITHUB_TOKEN configurado.`);
  }

  return results;
}

// Ejecución CLI directa
if (process.argv[1]?.endsWith('ghcr-retention.ts')) {
  const args = process.argv.slice(2);
  const isDryRun = args.includes('--dry-run');
  const isSimulate = args.includes('--simulate');

  let keepCount = DEFAULT_KEEP_COUNT;
  const keepArg = args.find((a) => a.startsWith('--keep='));
  if (keepArg) {
    const parsed = parseInt(keepArg.split('=')[1], 10);
    if (!Number.isNaN(parsed) && parsed > 0) {
      keepCount = parsed;
    }
  }

  applyGhcrRetention({
    dryRun: isDryRun,
    simulate: isSimulate,
    keepCount,
  })
    .then((results) => {
      process.exitCode = retentionExitCode(results);
    })
    .catch((err) => {
      console.error('❌ Error fatal en retención de GHCR:', err);
      process.exit(1);
    });
}
