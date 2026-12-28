import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findRepoRoot, loadCatalog, parseCatalogYaml } from './catalog.ts';
import { buildContainerCommand } from './container.ts';
import { defaultSystemDeps, detectContainerRuntime, detectLocalTool, executeTool } from './runner.ts';
import { parseSemver, satisfiesVersion } from './semver.ts';

export type {
  ExecutionOptions,
  ExecutionStatus,
  MountMode,
  SystemDependencies,
  ToolCatalog,
  ToolCatalogEntry,
  ToolContainerConfig,
  ToolExecutionResult,
  ToolLocalConfig,
} from './types.ts';
export {
  buildContainerCommand,
  defaultSystemDeps,
  detectContainerRuntime,
  detectLocalTool,
  executeTool,
  findRepoRoot,
  loadCatalog,
  parseCatalogYaml,
  parseSemver,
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
  tool-exec.ts catalog [--json]

Ejemplos:
  tool-exec.ts run actionlint .
  tool-exec.ts run shellcheck scripts/dr_verify_restore.sh
  tool-exec.ts check actionlint --version-req ">=1.7.7"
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

    const local = detectLocalTool(toolName, entry, versionReq);
    const runtime = detectContainerRuntime();

    const report = {
      tool: toolName,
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
      can_execute: local.satisfies || (!!runtime && !!entry.container?.image),
    };

    if (jsonOutput) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      console.log(`Estado de disponibilidad para '${toolName}':`);
      console.log(
        `  Local:     ${local.available ? 'Sí' : 'No'} (versión: ${local.version || 'desconocida'}, cumple: ${local.satisfies ? 'Sí' : 'No'})`,
      );
      console.log(
        `  Container: ${runtime ? `Sí (${runtime.runtime})` : 'No'} (imagen: ${entry.container?.image || 'sin definir'})`,
      );
      console.log(`  Resolución final: ${report.can_execute ? 'DISPONIBLE' : 'UNAVAILABLE'}`);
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
      console.log(
        `\n[repo-tool-exec] ${result.status} | Mode: ${result.execution.mode} | Exit Code: ${result.exit_code}`,
      );
    }

    process.exitCode = result.exit_code;
    return;
  }

  console.error(`Subcomando desconocido: ${subCommand}`);
  process.exitCode = 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  runCli();
}
