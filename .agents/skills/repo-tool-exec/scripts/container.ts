import type { SystemDependencies, ToolCatalogEntry } from './types.ts';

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
    const testRes = deps.execSyncFn(bin, ['info'], { timeout: 5000 });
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
