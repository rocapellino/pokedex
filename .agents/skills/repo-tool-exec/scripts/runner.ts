import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { findRepoRoot, loadCatalog, resolveDefaultVersionReq } from './catalog.ts';
import {
  buildContainerCommand,
  detectContainerRuntime as detectContainerRuntimeWithDeps,
  pruneObsoleteImages,
} from './container.ts';
import { parseSemver, satisfiesVersion } from './semver.ts';
import type {
  ExecutionOptions,
  ImagePruneResult,
  SystemDependencies,
  ToolCatalogEntry,
  ToolExecutionResult,
} from './types.ts';

/**
 * Dependencias de sistema por defecto para llamadas de proceso
 */
export const defaultSystemDeps: SystemDependencies = {
  lookPathFn: (command: string): string | null => {
    try {
      const isWin = process.platform === 'win32';
      const lookCmd = isWin ? 'where.exe' : 'which';
      const res = spawnSync(lookCmd, [command], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
      if (res.status === 0 && res.stdout) {
        const first = res.stdout.split(/\r?\n/)[0].trim();
        return first || null;
      }
      return null;
    } catch {
      return null;
    }
  },
  execSyncFn: (
    cmd: string,
    args: string[],
    options = {},
  ): { status: number | null; stdout: string; stderr: string; error?: Error } => {
    try {
      const res = spawnSync(cmd, args, {
        encoding: 'utf8',
        cwd: options.cwd,
        env: { ...process.env, ...options.env },
        timeout: options.timeout,
      });
      return {
        status: res.status,
        stdout: res.stdout || '',
        stderr: res.stderr || '',
        error: res.error,
      };
    } catch (err) {
      return {
        status: 1,
        stdout: '',
        stderr: err instanceof Error ? err.message : String(err),
        error: err instanceof Error ? err : undefined,
      };
    }
  },
  fsReadFn: (filePath: string): string => fs.readFileSync(filePath, 'utf8'),
};

/**
 * Detecta y valida un runtime de contenedores usando dependencias por defecto si no se proveen
 */
export function detectContainerRuntime(
  deps: SystemDependencies = defaultSystemDeps,
): { runtime: 'docker' | 'podman' | 'nerdctl'; binary: string } | null {
  return detectContainerRuntimeWithDeps(deps);
}

/**
 * Detecta disponibilidad y versión de una herramienta local
 */
export function detectLocalTool(
  toolKey: string,
  catalogEntry: ToolCatalogEntry,
  versionReq?: string,
  deps: SystemDependencies = defaultSystemDeps,
): { available: boolean; version?: string; satisfies: boolean; executablePath?: string } {
  const localConfig = catalogEntry.local;
  const exeName = localConfig?.executable || toolKey;
  const exePath = deps.lookPathFn(exeName);

  if (!exePath) {
    return { available: false, satisfies: false };
  }

  // Si no se requiere versión específica, es válido inmediatamente
  if (!versionReq) {
    return { available: true, satisfies: true, executablePath: exePath };
  }

  // Ejecutar comando para extraer versión
  const vArgs = localConfig?.version_args || ['--version'];
  const res = deps.execSyncFn(exePath, vArgs, { timeout: 5000 });
  const rawOutput = `${res.stdout || ''} ${res.stderr || ''}`;

  let detectedVersion: string | undefined;
  if (localConfig?.version_regex) {
    // El patrón proviene del catálogo versionado (no de entrada de usuario); aun así se acota
    // su tamaño y se rechazan cuantificadores anidados para evitar ReDoS por un catálogo alterado.
    if (localConfig.version_regex.length > 200 || /[)\]][+*{]/.test(localConfig.version_regex)) {
      throw new Error(`version_regex inseguro para '${toolKey}'`);
    }
    // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp
    const rx = new RegExp(localConfig.version_regex);
    const m = rawOutput.match(rx);
    if (m?.[1]) detectedVersion = m[1];
  } else {
    const sem = parseSemver(rawOutput);
    if (sem) detectedVersion = `${sem[0]}.${sem[1]}.${sem[2]}`;
  }

  if (!detectedVersion) {
    // Si no logramos extraer versión, asumimos que no satisface el requerimiento estricto
    return { available: true, satisfies: false, executablePath: exePath };
  }

  const satisfies = satisfiesVersion(detectedVersion, versionReq);
  return { available: true, version: detectedVersion, satisfies, executablePath: exePath };
}

/**
 * Orquesta la resolución y ejecución de una herramienta
 */
export function executeTool(
  toolKey: string,
  userArgs: string[] = [],
  options: ExecutionOptions = {},
  deps: SystemDependencies = defaultSystemDeps,
): ToolExecutionResult {
  const repoRoot = options.repoRoot || findRepoRoot();
  const catalog = loadCatalog(repoRoot, deps.fsReadFn);
  const entry = catalog.tools[toolKey];

  if (!entry) {
    return {
      tool: toolKey,
      command: `${toolKey} ${userArgs.join(' ')}`.trim(),
      status: 'NOT_CONFIGURED',
      exit_code: 1,
      stdout: '',
      stderr: `Herramienta '${toolKey}' no está registrada en el catálogo declarativo tool-catalog.yaml`,
      execution: { mode: 'none' },
      version: { requested: options.versionReq },
      message: `Herramienta '${toolKey}' no configurada en el catálogo.`,
    };
  }

  const effectiveVersionReq = options.versionReq ?? resolveDefaultVersionReq(toolKey, entry, repoRoot, deps.fsReadFn);
  let localVersion: string | undefined;

  // 1. Detección Local (salvo si se fuerza contenedor)
  if (!options.preferContainer) {
    let local: ReturnType<typeof detectLocalTool>;
    try {
      local = detectLocalTool(toolKey, entry, effectiveVersionReq, deps);
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      return {
        tool: toolKey,
        command: `${toolKey} ${userArgs.join(' ')}`.trim(),
        status: 'NOT_CONFIGURED',
        exit_code: 1,
        stdout: '',
        stderr: reason,
        execution: { mode: 'none' },
        version: { requested: effectiveVersionReq },
        message: `Configuración inválida en el catálogo para '${toolKey}': ${reason}`,
      };
    }
    localVersion = local.version;
    if (local.available && local.satisfies && local.executablePath) {
      const fullCmd = `${local.executablePath} ${userArgs.join(' ')}`.trim();
      const runRes = deps.execSyncFn(local.executablePath, userArgs, {
        cwd: repoRoot,
        timeout: options.timeoutMs,
      });

      const exitCode = runRes.status ?? (runRes.error ? 1 : 0);
      return {
        tool: toolKey,
        command: fullCmd,
        status: exitCode === 0 ? 'PASS' : 'FAIL',
        exit_code: exitCode,
        stdout: runRes.stdout,
        stderr: runRes.stderr + (runRes.error ? `\n${runRes.error.message}` : ''),
        execution: {
          mode: 'local',
          runtime: 'host',
          executable: local.executablePath,
        },
        version: {
          requested: effectiveVersionReq,
          resolved: local.version,
        },
      };
    }
  }

  const buildCiRequiredResult = (reasonPrefix: string): ToolExecutionResult | null => {
    if (!entry.ci_fallback?.workflow) return null;
    const target = entry.ci_fallback.job
      ? `${entry.ci_fallback.workflow} (job: ${entry.ci_fallback.job})`
      : entry.ci_fallback.workflow;
    const runnerInfo = entry.ci_fallback.runner ? ` en ${entry.ci_fallback.runner}` : '';
    const detail = entry.ci_fallback.reason ? ` ${entry.ci_fallback.reason}` : '';
    return {
      tool: toolKey,
      command: `${toolKey} ${userArgs.join(' ')}`.trim(),
      status: 'CI_REQUIRED',
      exit_code: 2,
      stdout: '',
      stderr: `${reasonPrefix} Delegar ejecución a GitHub Actions: ${target}${runnerInfo}.${detail}`,
      execution: {
        mode: 'ci',
        workflow: entry.ci_fallback.workflow,
        job: entry.ci_fallback.job,
        runner: entry.ci_fallback.runner,
      },
      version: { requested: effectiveVersionReq, resolved: localVersion },
      message: `Ejecución delegada a GitHub Actions (${target}). CI_REQUIRED nunca equivale a PASS.`,
    };
  };

  // 2. Fallback a Contenedor
  if (!entry.container || !entry.container.image) {
    const ciFallbackResult = buildCiRequiredResult(
      `Herramienta '${toolKey}' no disponible localmente con versión compatible y sin contenedor de fallback.`,
    );
    if (ciFallbackResult) return ciFallbackResult;

    return {
      tool: toolKey,
      command: `${toolKey} ${userArgs.join(' ')}`.trim(),
      status: 'UNAVAILABLE',
      exit_code: 1,
      stdout: '',
      stderr: `Herramienta local ausente y sin definición de contenedor de fallback para '${toolKey}'.`,
      execution: { mode: 'none' },
      version: { requested: effectiveVersionReq, resolved: localVersion },
      message: `Herramienta '${toolKey}' no disponible en host ni contenedor.`,
    };
  }

  // El fallback a contenedor también debe respetar el requisito de versión.
  const imageTag = entry.container.image.match(/:([a-zA-Z0-9._-]+)(?:@|$)/)?.[1];
  if (effectiveVersionReq && !(imageTag && satisfiesVersion(imageTag, effectiveVersionReq))) {
    return {
      tool: toolKey,
      command: `${toolKey} ${userArgs.join(' ')}`.trim(),
      status: 'UNAVAILABLE',
      exit_code: 1,
      stdout: '',
      stderr: `La imagen '${entry.container.image}' no satisface el requisito de versión '${effectiveVersionReq}' y la herramienta local no lo cumple.`,
      execution: { mode: 'none' },
      version: { requested: effectiveVersionReq, resolved: imageTag },
      message: `Ni el binario local ni la imagen del catálogo satisfacen '${effectiveVersionReq}'.`,
    };
  }

  const detectedRuntime = detectContainerRuntime(deps);
  if (!detectedRuntime) {
    const ciFallbackResult = buildCiRequiredResult(
      `Herramienta '${toolKey}' no disponible localmente y ningún runtime de contenedor operativo (docker, podman, nerdctl).`,
    );
    if (ciFallbackResult) return ciFallbackResult;

    return {
      tool: toolKey,
      command: `${toolKey} ${userArgs.join(' ')}`.trim(),
      status: 'UNAVAILABLE',
      exit_code: 1,
      stdout: '',
      stderr: 'Herramienta local ausente y ningún runtime de contenedor operativo (docker, podman, nerdctl).',
      execution: { mode: 'none' },
      version: { requested: effectiveVersionReq },
      message: 'Runtime de contenedores no disponible para fallback.',
    };
  }

  try {
    const containerPlan = buildContainerCommand(detectedRuntime.binary, toolKey, entry, repoRoot, userArgs);

    const runRes = deps.execSyncFn(containerPlan.command, containerPlan.args, {
      cwd: repoRoot,
      env: containerPlan.env,
      timeout: options.timeoutMs,
    });

    const exitCode = runRes.status ?? (runRes.error ? 1 : 0);
    const fullCmd = `${detectedRuntime.runtime} ${containerPlan.args.join(' ')}`;

    const imageVersionMatch = entry.container.image.match(/:([a-zA-Z0-9._-]+)(?:@|$)/);
    const resolvedVersion = imageVersionMatch ? imageVersionMatch[1] : undefined;

    let prunedImages: string[] | undefined;
    if (options.pruneObsoleteImages !== false && process.env.CI !== 'true') {
      try {
        const pruneRes = pruneObsoleteImages(detectedRuntime.binary, entry.container.image, deps);
        if (pruneRes.removed.length > 0) prunedImages = pruneRes.removed;
      } catch {
        // La depuración 2.b es best-effort y nunca altera el resultado de la herramienta.
      }
    }

    return {
      tool: toolKey,
      command: fullCmd,
      status: exitCode === 0 ? 'PASS' : 'FAIL',
      exit_code: exitCode,
      stdout: runRes.stdout,
      stderr: runRes.stderr + (runRes.error ? `\n${runRes.error.message}` : ''),
      execution: {
        mode: 'container',
        runtime: detectedRuntime.runtime,
        image: entry.container.image,
        ...(prunedImages ? { pruned_images: prunedImages } : {}),
      },
      version: {
        requested: effectiveVersionReq,
        resolved: resolvedVersion,
      },
    };
  } catch (err) {
    return {
      tool: toolKey,
      command: `${toolKey} ${userArgs.join(' ')}`.trim(),
      status: 'FAIL',
      exit_code: 1,
      stdout: '',
      stderr: err instanceof Error ? err.message : String(err),
      execution: {
        mode: 'container',
        runtime: detectedRuntime.runtime,
        image: entry.container.image,
      },
      version: { requested: effectiveVersionReq },
      message: `Error al construir o ejecutar el contenedor: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

/**
 * Paso 2.b bajo demanda: recorre una herramienta o todo el catálogo y depura
 * imágenes locales estrictamente anteriores a la versión fijada en el repo.
 */
export function pruneCatalogImages(
  options: { toolKey?: string; repoRoot?: string; dryRun?: boolean } = {},
  deps: SystemDependencies = defaultSystemDeps,
): { runtime: string | null; results: ImagePruneResult[] } {
  const repoRoot = options.repoRoot || findRepoRoot();
  const catalog = loadCatalog(repoRoot, deps.fsReadFn);
  const detectedRuntime = detectContainerRuntime(deps);
  if (!detectedRuntime) {
    return { runtime: null, results: [] };
  }

  const entries = options.toolKey
    ? catalog.tools[options.toolKey]
      ? [[options.toolKey, catalog.tools[options.toolKey]] as const]
      : []
    : Object.entries(catalog.tools);

  const results: ImagePruneResult[] = [];
  for (const [, entry] of entries) {
    if (!entry.container?.image) continue;
    results.push(
      pruneObsoleteImages(detectedRuntime.binary, entry.container.image, deps, { dryRun: options.dryRun }),
    );
  }

  return { runtime: detectedRuntime.runtime, results };
}
