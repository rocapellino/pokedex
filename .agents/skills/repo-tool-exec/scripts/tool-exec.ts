import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findRepoRoot, loadCatalog, parseCatalogYaml, resolveDefaultVersionReq } from './catalog.ts';
import { buildContainerCommand, normalizeImageRepository, parseImageReference, pruneObsoleteImages } from './container.ts';
import { defaultSystemDeps, detectContainerRuntime, detectLocalTool, executeTool, pruneCatalogImages } from './runner.ts';
import { compareSemver, parseSemver, satisfiesVersion } from './semver.ts';

export type {
  ExecutionOptions,
  ExecutionStatus,
  ImagePruneResult,
  MountMode,
  SystemDependencies,
  ToolCatalog,
  ToolCatalogEntry,
  ToolCiFallbackConfig,
  ToolContainerConfig,
  ToolExecutionResult,
  ToolLocalConfig,
} from './types.ts';
export {
  buildContainerCommand,
  compareSemver,
  defaultSystemDeps,
  detectContainerRuntime,
  detectLocalTool,
  executeTool,
  findRepoRoot,
  loadCatalog,
  normalizeImageRepository,
  parseCatalogYaml,
  parseImageReference,
  parseSemver,
  pruneCatalogImages,
  pruneObsoleteImages,
  resolveDefaultVersionReq,
  satisfiesVersion,
};

/**
 * Punto de entrada CLI
 */
export function runCli(args = process.argv.slice(2)): void {
  const jsonOutput = args.includes('--json');
  const filteredArgs = args.filter((a) => a !== '--json');
  const subCommand = filteredArgs[0];

  if (!subCommand || subCommand === 'help' || subCommand === '--help') {
    console.log(`
Uso de repo-tool-exec:
  tool-exec.ts run <tool> [args...] [--version-req <v>] [--json]
  tool-exec.ts check <tool> [--version-req <v>] [--json]
  tool-exec.ts prune [tool] [--dry-run] [--json]
  tool-exec.ts catalog [--json]

Ejemplos:
  tool-exec.ts run actionlint .
  tool-exec.ts run shellcheck scripts/dr_verify_restore.sh
  tool-exec.ts check actionlint --version-req ">=1.7.7"
  tool-exec.ts prune --dry-run
  tool-exec.ts catalog
`);
    return;
  }

  let repoRoot: string;
  try {
    repoRoot = findRepoRoot();
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
    return;
  }

  if (subCommand === 'catalog') {
    const catalog = loadCatalog(repoRoot);
    if (jsonOutput) {
      console.log(JSON.stringify(catalog, null, 2));
    } else {
      console.log(`Catálogo Canónico de Herramientas (v${catalog.version}):`);
      for (const [key, tool] of Object.entries(catalog.tools)) {
        console.log(`  - ${key.padEnd(25)} ${tool.description || ''}`);
        if (tool.container) console.log(`      imagen: ${tool.container.image}`);
        if (tool.ci_fallback) {
          const jobPart = tool.ci_fallback.job ? ` (${tool.ci_fallback.job})` : '';
          console.log(`      ci_fallback: ${tool.ci_fallback.workflow}${jobPart}`);
        }
      }
    }
    return;
  }

  if (subCommand === 'check') {
    const toolName = filteredArgs[1];
    if (!toolName) {
      console.error('Error: debe especificar el nombre de la herramienta');
      process.exitCode = 1;
      return;
    }

    let versionReq: string | undefined;
    const vIdx = filteredArgs.indexOf('--version-req');
    if (vIdx !== -1 && filteredArgs[vIdx + 1]) {
      versionReq = filteredArgs[vIdx + 1];
    }

    const catalog = loadCatalog(repoRoot);
    const entry = catalog.tools[toolName];
    if (!entry) {
      console.error(`Herramienta '${toolName}' no encontrada en el catálogo.`);
      process.exitCode = 1;
      return;
    }

    const effectiveVersionReq = versionReq ?? resolveDefaultVersionReq(toolName, entry, repoRoot);
    const local = detectLocalTool(toolName, entry, effectiveVersionReq);
    const runtime = detectContainerRuntime();
    const resolution = local.satisfies
      ? 'LOCAL'
      : runtime && entry.container?.image
        ? 'CONTAINER'
        : entry.ci_fallback?.workflow
          ? 'CI_REQUIRED'
          : 'UNAVAILABLE';

    const report = {
      tool: toolName,
      version_req: effectiveVersionReq,
      local: {
        available: local.available,
        satisfies_version: local.satisfies,
        version: local.version,
        path: local.executablePath,
      },
      container: {
        runtime_available: !!runtime,
        runtime: runtime?.runtime,
        image: entry.container?.image,
      },
      ci_fallback: entry.ci_fallback,
      resolution,
      can_execute: local.satisfies || (!!runtime && !!entry.container?.image),
    };

    if (jsonOutput) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      console.log(`Estado de disponibilidad para '${toolName}':`);
      console.log(`  Versión requerida: ${effectiveVersionReq || 'sin restricción'}`);
      console.log(
        `  Local:     ${local.available ? 'Sí' : 'No'} (versión: ${local.version || 'desconocida'}, cumple: ${local.satisfies ? 'Sí' : 'No'})`,
      );
      console.log(
        `  Container: ${runtime ? `Sí (${runtime.runtime})` : 'No'} (imagen: ${entry.container?.image || 'sin definir'})`,
      );
      if (entry.ci_fallback) {
        const jobPart = entry.ci_fallback.job ? ` (${entry.ci_fallback.job})` : '';
        console.log(`  GitHub CI: ${entry.ci_fallback.workflow}${jobPart}`);
      }
      console.log(`  Resolución final: ${report.resolution}`);
    }
    return;
  }

  if (subCommand === 'run') {
    const toolName = filteredArgs[1];
    if (!toolName) {
      console.error('Error: debe especificar el nombre de la herramienta a ejecutar');
      process.exitCode = 1;
      return;
    }

    let versionReq: string | undefined;
    const vIdx = filteredArgs.indexOf('--version-req');
    let toolArgs: string[];

    if (vIdx !== -1) {
      versionReq = filteredArgs[vIdx + 1];
      toolArgs = filteredArgs.slice(2, vIdx).concat(filteredArgs.slice(vIdx + 2));
    } else {
      toolArgs = filteredArgs.slice(2);
    }

    const result = executeTool(toolName, toolArgs, { versionReq, repoRoot });

    if (jsonOutput) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      if (result.stdout) process.stdout.write(result.stdout);
      if (result.stderr) process.stderr.write(result.stderr);
      const prunedSuffix = result.execution.pruned_images?.length
        ? ` | Pruned: ${result.execution.pruned_images.length}`
        : '';
      process.stderr.write(
        `\n[repo-tool-exec] ${result.status} | Mode: ${result.execution.mode} | Exit Code: ${result.exit_code}${prunedSuffix}\n`,
      );
    }

    process.exitCode = result.exit_code;
    return;
  }

  if (subCommand === 'prune') {
    const dryRun = filteredArgs.includes('--dry-run');
    const rest = filteredArgs.slice(1).filter((a) => a !== '--dry-run');
    const toolName = rest[0];

    const catalog = loadCatalog(repoRoot);
    if (toolName && !catalog.tools[toolName]) {
      console.error(`Herramienta '${toolName}' no encontrada en el catálogo.`);
      process.exitCode = 1;
      return;
    }

    const report = pruneCatalogImages({ toolKey: toolName, repoRoot, dryRun });
    if (jsonOutput) {
      console.log(JSON.stringify({ dry_run: dryRun, ...report }, null, 2));
    } else if (!report.runtime) {
      console.log('Ningún runtime de contenedor operativo (docker, podman, nerdctl).');
    } else {
      const actionLabel = dryRun ? 'Se eliminarían' : 'Eliminadas';
      console.log(`Depuración de imágenes obsoletas (${report.runtime}${dryRun ? ', dry-run' : ''}):`);
      let totalRemoved = 0;
      let totalKept = 0;
      let totalSkipped = 0;
      for (const item of report.results) {
        totalRemoved += item.removed.length;
        totalKept += item.kept.length;
        totalSkipped += item.skipped.length;
        if (item.removed.length === 0 && item.skipped.length === 0) continue;
        console.log(`  - ${item.repository} (objetivo: ${item.target_image})`);
        for (const img of item.removed) console.log(`      ${actionLabel}: ${img}`);
        for (const sk of item.skipped) console.log(`      Omitida: ${sk.image} (${sk.reason})`);
      }
      console.log(`Resumen: ${actionLabel.toLowerCase()} ${totalRemoved}, conservadas ${totalKept}, omitidas ${totalSkipped}.`);
    }
    return;
  }

  console.error(`Subcomando desconocido: ${subCommand}`);
  process.exitCode = 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  runCli();
}
