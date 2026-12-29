import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  findRepoRoot,
  normalizeImageRepository,
  parseCatalogYaml,
  parseImageReference,
  pruneCatalogImages,
  pruneObsoleteImages,
  resolveDefaultVersionReq,
  satisfiesVersion,
  detectLocalTool,
  detectContainerRuntime,
  buildContainerCommand,
  executeTool,
} from '../../.agents/skills/repo-tool-exec/scripts/tool-exec.ts';
import type { SystemDependencies, ToolCatalogEntry } from '../../.agents/skills/repo-tool-exec/scripts/tool-exec.ts';

const mockCatalogYaml = `
version: "1.0.0"
tools:
  mock-tool:
    description: "Herramienta de prueba mock"
    local:
      executable: "mock-tool"
      version_args: ["--version"]
      version_regex: 'v?(\\d+\\.\\d+\\.\\d+)'
    container:
      image: "mock/image:1.2.3@sha256:abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890"
      mount_mode: "ro"
      workdir: "/repo"
      env:
        TOOL_OPT: "--strict"
      default_args: ["--check"]

  mock-no-container:
    description: "Herramienta sin contenedor"
    local:
      executable: "mock-local-only"

  mock-rw-tool:
    description: "Herramienta con escritura rw"
    local:
      executable: "mock-rw"
    container:
      image: "mock/rw:2.0.0"
      mount_mode: "rw"
      workdir: "/repo"
`;

test('📦 repo-tool-exec: parseCatalogYaml parsea correctamente la especificación declarativa', () => {
  const catalog = parseCatalogYaml(mockCatalogYaml);
  assert.equal(catalog.version, '1.0.0');
  assert.ok(catalog.tools['mock-tool']);
  assert.equal(catalog.tools['mock-tool'].description, 'Herramienta de prueba mock');
  assert.equal(catalog.tools['mock-tool'].local?.executable, 'mock-tool');
  assert.equal(catalog.tools['mock-tool'].container?.mount_mode, 'ro');
  assert.equal(catalog.tools['mock-tool'].container?.env?.TOOL_OPT, '--strict');
  assert.deepEqual(catalog.tools['mock-tool'].container?.default_args, ['--check']);
});

test('🔢 repo-tool-exec: satisfiesVersion valida comparaciones semver', () => {
  assert.equal(satisfiesVersion('1.7.12', '>=1.7.7'), true);
  assert.equal(satisfiesVersion('1.7.0', '>=1.7.7'), false);
  assert.equal(satisfiesVersion('2.0.0', '>=1.7.7'), true);
  assert.equal(satisfiesVersion('1.7.7', '=1.7.7'), true);
  assert.equal(satisfiesVersion('1.8.0', '^1.7.0'), true);
  assert.equal(satisfiesVersion('2.0.0', '^1.7.0'), false);
  assert.equal(satisfiesVersion('1.7.8', '~1.7.0'), true);
  assert.equal(satisfiesVersion('1.8.0', '~1.7.0'), false);
  assert.equal(satisfiesVersion('1.5.0'), true); // sin requerimiento
});

test('🖥️ repo-tool-exec: detección local cuando el binario existe y cumple versión', () => {
  const catalog = parseCatalogYaml(mockCatalogYaml);
  const entry = catalog.tools['mock-tool'];

  const mockDeps: SystemDependencies = {
    lookPathFn: (cmd) => (cmd === 'mock-tool' ? '/usr/bin/mock-tool' : null),
    execSyncFn: (cmd, args) => {
      if (cmd === '/usr/bin/mock-tool' && args[0] === '--version') {
        return { status: 0, stdout: 'mock-tool v1.8.0\n', stderr: '' };
      }
      return { status: 0, stdout: '', stderr: '' };
    },
    fsReadFn: () => mockCatalogYaml,
  };

  const detected = detectLocalTool('mock-tool', entry, '>=1.7.0', mockDeps);
  assert.equal(detected.available, true);
  assert.equal(detected.version, '1.8.0');
  assert.equal(detected.satisfies, true);
  assert.equal(detected.executablePath, '/usr/bin/mock-tool');
});

test('🔒 repo-tool-exec: rechaza version_regex con cuantificadores anidados o demasiado largo', () => {
  const deps: SystemDependencies = {
    lookPathFn: () => '/usr/bin/mock-tool',
    execSyncFn: () => ({ status: 0, stdout: 'aaaa', stderr: '' }),
    fsReadFn: () => '',
  };
  const build = (version_regex: string): ToolCatalogEntry => ({
    ...parseCatalogYaml(mockCatalogYaml).tools['mock-tool'],
    local: { executable: 'mock-tool', version_regex },
  });

  assert.throws(() => detectLocalTool('mock-tool', build('(a+)+$'), '>=1.0.0', deps), /inseguro/);
  assert.throws(() => detectLocalTool('mock-tool', build(`(${'a'.repeat(250)})`), '>=1.0.0', deps), /inseguro/);
});

test('🖥️ repo-tool-exec: fallback cuando la versión local es incompatible', () => {
  const catalog = parseCatalogYaml(mockCatalogYaml);
  const entry = catalog.tools['mock-tool'];

  const mockDeps: SystemDependencies = {
    lookPathFn: (cmd) => (cmd === 'mock-tool' ? '/usr/bin/mock-tool' : null),
    execSyncFn: (cmd, args) => {
      if (cmd === '/usr/bin/mock-tool' && args[0] === '--version') {
        return { status: 0, stdout: 'mock-tool v1.2.0\n', stderr: '' };
      }
      return { status: 0, stdout: '', stderr: '' };
    },
    fsReadFn: () => mockCatalogYaml,
  };

  const detected = detectLocalTool('mock-tool', entry, '>=1.7.0', mockDeps);
  assert.equal(detected.available, true);
  assert.equal(detected.version, '1.2.0');
  assert.equal(detected.satisfies, false); // No cumple -> activa fallback
});

test('🐳 repo-tool-exec: detección dinámica de runtimes (docker > podman > nerdctl)', () => {
  const mockDepsDocker: SystemDependencies = {
    lookPathFn: (cmd) => (cmd === 'docker' ? '/bin/docker' : null),
    execSyncFn: (cmd, args) => ({
      status: cmd === '/bin/docker' && args[0] === 'info' ? 0 : 1,
      stdout: '',
      stderr: '',
    }),
    fsReadFn: () => '',
  };
  const runtimeDocker = detectContainerRuntime(mockDepsDocker);
  assert.deepEqual(runtimeDocker, { runtime: 'docker', binary: '/bin/docker' });

  const mockDepsPodman: SystemDependencies = {
    lookPathFn: (cmd) => (cmd === 'podman' ? '/bin/podman' : null),
    execSyncFn: (cmd, args) => ({
      status: cmd === '/bin/podman' && args[0] === 'info' ? 0 : 1,
      stdout: '',
      stderr: '',
    }),
    fsReadFn: () => '',
  };
  const runtimePodman = detectContainerRuntime(mockDepsPodman);
  assert.deepEqual(runtimePodman, { runtime: 'podman', binary: '/bin/podman' });

  const mockDepsNerdctl: SystemDependencies = {
    lookPathFn: (cmd) => (cmd === 'nerdctl' ? '/bin/nerdctl' : null),
    execSyncFn: (cmd, args) => ({
      status: cmd === '/bin/nerdctl' && args[0] === 'info' ? 0 : 1,
      stdout: '',
      stderr: '',
    }),
    fsReadFn: () => '',
  };
  const runtimeNerdctl = detectContainerRuntime(mockDepsNerdctl);
  assert.deepEqual(runtimeNerdctl, { runtime: 'nerdctl', binary: '/bin/nerdctl' });

  const mockDepsNone: SystemDependencies = {
    lookPathFn: () => null,
    execSyncFn: () => ({ status: 1, stdout: '', stderr: '' }),
    fsReadFn: () => '',
  };
  assert.equal(detectContainerRuntime(mockDepsNone), null);
});

test('🔒 repo-tool-exec: buildContainerCommand aplica aislamiento y rechaza parámetros inseguros', () => {
  const catalog = parseCatalogYaml(mockCatalogYaml);
  const entry = catalog.tools['mock-tool'];
  const repoRoot = '/workspace/repo';

  const cmd = buildContainerCommand('/bin/docker', 'mock-tool', entry, repoRoot, ['src/file.sh']);
  assert.equal(cmd.command, '/bin/docker');
  assert.ok(cmd.args.includes('--rm'));
  assert.ok(cmd.args.includes('/workspace/repo:/repo:ro'));
  assert.ok(cmd.args.includes('-w'));
  assert.ok(cmd.args.includes('/repo'));
  assert.ok(cmd.args.includes('-e'));
  assert.ok(cmd.args.includes('TOOL_OPT=--strict'));
  assert.equal(cmd.env.MSYS_NO_PATHCONV, '1');

  // Violación: --privileged
  assert.throws(() => {
    buildContainerCommand('/bin/docker', 'mock-tool', entry, repoRoot, ['--privileged']);
  }, /Violación de seguridad: '--privileged'/);

  // Violación: docker.sock
  assert.throws(() => {
    buildContainerCommand('/bin/docker', 'mock-tool', entry, repoRoot, [
      '-v',
      '/var/run/docker.sock:/var/run/docker.sock',
    ]);
  }, /Violación de seguridad: montar el socket de Docker/);
});

test('🔒 repo-tool-exec: rechaza el uso de imágenes con tag :latest', () => {
  const entry: ToolCatalogEntry = {
    container: {
      image: 'dangerous/image:latest',
    },
  };
  assert.throws(() => {
    buildContainerCommand('/bin/docker', 'tool', entry, '/repo', []);
  }, /no puede usar la etiqueta 'latest'/);
});

test('🚀 repo-tool-exec: flujo completo ejecuta en local cuando está disponible', () => {
  const mockDeps: SystemDependencies = {
    lookPathFn: (cmd) => (cmd === 'mock-tool' ? '/usr/bin/mock-tool' : null),
    execSyncFn: (cmd, args) => {
      if (cmd === '/usr/bin/mock-tool' && args[0] === '--version') {
        return { status: 0, stdout: 'mock-tool v1.8.0\n', stderr: '' };
      }
      if (cmd === '/usr/bin/mock-tool') {
        return { status: 0, stdout: 'SUCCESS LOCAL', stderr: '' };
      }
      return { status: 1, stdout: '', stderr: '' };
    },
    fsReadFn: () => mockCatalogYaml,
  };

  const result = executeTool('mock-tool', ['arg1'], { versionReq: '>=1.7.0' }, mockDeps);
  assert.equal(result.status, 'PASS');
  assert.equal(result.exit_code, 0);
  assert.equal(result.execution.mode, 'local');
  assert.equal(result.execution.runtime, 'host');
  assert.equal(result.stdout, 'SUCCESS LOCAL');
});

test('🚀 repo-tool-exec: flujo completo ejecuta en contenedor cuando binario local falta', () => {
  const mockDeps: SystemDependencies = {
    lookPathFn: (cmd) => (cmd === 'docker' ? '/usr/bin/docker' : null), // mock-tool no existe, docker sí
    execSyncFn: (cmd, args) => {
      if (cmd === '/usr/bin/docker' && args[0] === 'info') {
        return { status: 0, stdout: 'ok', stderr: '' };
      }
      if (cmd === '/usr/bin/docker' && args[0] === 'run') {
        return { status: 0, stdout: 'SUCCESS CONTAINER', stderr: '' };
      }
      return { status: 1, stdout: '', stderr: '' };
    },
    fsReadFn: () => mockCatalogYaml,
  };

  const result = executeTool('mock-tool', ['arg1'], {}, mockDeps);
  assert.equal(result.status, 'PASS');
  assert.equal(result.exit_code, 0);
  assert.equal(result.execution.mode, 'container');
  assert.equal(result.execution.runtime, 'docker');
  assert.equal(result.stdout, 'SUCCESS CONTAINER');
});

test('⚠️ repo-tool-exec: propaga exit code != 0 como FAIL y nunca como PASS', () => {
  const mockDeps: SystemDependencies = {
    lookPathFn: (cmd) => (cmd === 'docker' ? '/usr/bin/docker' : null),
    execSyncFn: (cmd, args) => {
      if (cmd === '/usr/bin/docker' && args[0] === 'info') {
        return { status: 0, stdout: 'ok', stderr: '' };
      }
      if (cmd === '/usr/bin/docker' && args[0] === 'run') {
        return { status: 2, stdout: '', stderr: 'LINT ERROR DETECTED' };
      }
      return { status: 1, stdout: '', stderr: '' };
    },
    fsReadFn: () => mockCatalogYaml,
  };

  const result = executeTool('mock-tool', ['arg1'], {}, mockDeps);
  assert.equal(result.status, 'FAIL');
  assert.equal(result.exit_code, 2);
  assert.equal(result.execution.mode, 'container');
  assert.match(result.stderr, /LINT ERROR DETECTED/);
});

test('🚫 repo-tool-exec: devuelve UNAVAILABLE cuando binario local falta y runtime tampoco existe', () => {
  const mockDeps: SystemDependencies = {
    lookPathFn: () => null, // Ni herramienta ni runtime existen
    execSyncFn: () => ({ status: 1, stdout: '', stderr: '' }),
    fsReadFn: () => mockCatalogYaml,
  };

  const result = executeTool('mock-tool', ['arg1'], {}, mockDeps);
  assert.equal(result.status, 'UNAVAILABLE');
  assert.notEqual(result.exit_code, 0);
  assert.equal(result.execution.mode, 'none');
});

test('🚫 repo-tool-exec: devuelve UNAVAILABLE cuando binario local falta y herramienta no tiene imagen en catálogo', () => {
  const mockDeps: SystemDependencies = {
    lookPathFn: (cmd) => (cmd === 'docker' ? '/usr/bin/docker' : null),
    execSyncFn: () => ({ status: 0, stdout: '', stderr: '' }),
    fsReadFn: () => mockCatalogYaml,
  };

  const result = executeTool('mock-no-container', ['arg1'], {}, mockDeps);
  assert.equal(result.status, 'UNAVAILABLE');
  assert.notEqual(result.exit_code, 0);
  assert.equal(result.execution.mode, 'none');
});

test('🔒 repo-tool-exec: el fallback a contenedor respeta --version-req', () => {
  const deps: SystemDependencies = {
    lookPathFn: (cmd) => (cmd === 'docker' ? '/bin/docker' : null),
    execSyncFn: () => ({ status: 0, stdout: 'ok', stderr: '' }),
    fsReadFn: () => mockCatalogYaml,
  };
  // mock-tool usa mock/image:1.2.3
  const bad = executeTool('mock-tool', [], { versionReq: '>=2.0.0' }, deps);
  assert.equal(bad.status, 'UNAVAILABLE');
  assert.equal(bad.version.resolved, '1.2.3');

  const good = executeTool('mock-tool', [], { versionReq: '>=1.2.0' }, deps);
  assert.equal(good.status, 'PASS');
  assert.equal(good.execution.mode, 'container');
});

test('🔒 repo-tool-exec: version_regex inseguro en el catálogo devuelve NOT_CONFIGURED sin lanzar', () => {
  const unsafe = `
version: "1.0.0"
tools:
  bad-tool:
    local:
      executable: "bad-tool"
      version_regex: '(a+)+$'
`;
  const deps: SystemDependencies = {
    lookPathFn: () => '/usr/bin/bad-tool',
    execSyncFn: () => ({ status: 0, stdout: 'aaaa', stderr: '' }),
    fsReadFn: () => unsafe,
  };
  const result = executeTool('bad-tool', [], { versionReq: '>=1.0.0' }, deps);
  assert.equal(result.status, 'NOT_CONFIGURED');
  assert.match(result.stderr, /inseguro/);
});

test('🔒 repo-tool-exec: contenedor sin red, sin privilegios nuevos y con cap-drop en montaje ro', () => {
  const catalog = parseCatalogYaml(`${mockCatalogYaml}
  mock-net-tool:
    container:
      image: "mock/net:1.0.0"
      network: "bridge"
`);
  const ro = buildContainerCommand('/bin/docker', 'mock-tool', catalog.tools['mock-tool'], '/repo', []);
  assert.equal(ro.args[ro.args.indexOf('--network') + 1], 'none');
  assert.ok(ro.args.includes('no-new-privileges'));
  assert.equal(ro.args[ro.args.indexOf('--cap-drop') + 1], 'ALL');

  const rw = buildContainerCommand('/bin/docker', 'mock-rw-tool', catalog.tools['mock-rw-tool'], '/repo', []);
  assert.ok(!rw.args.includes('--cap-drop'));

  const net = buildContainerCommand('/bin/docker', 'mock-net-tool', catalog.tools['mock-net-tool'], '/repo', []);
  assert.equal(net.args[net.args.indexOf('--network') + 1], 'bridge');
});

test('🔒 repo-tool-exec: findRepoRoot falla si no hay raíz de repositorio', () => {
  const root = path.parse(os.tmpdir()).root;
  assert.throws(() => findRepoRoot(root), /No se encontró la raíz del repositorio/);
});

test('🚫 repo-tool-exec: devuelve NOT_CONFIGURED cuando la herramienta no existe en el catálogo', () => {
  const mockDeps: SystemDependencies = {
    lookPathFn: () => null,
    execSyncFn: () => ({ status: 0, stdout: '', stderr: '' }),
    fsReadFn: () => mockCatalogYaml,
  };

  const result = executeTool('non-existent-tool', ['arg1'], {}, mockDeps);
  assert.equal(result.status, 'NOT_CONFIGURED');
  assert.notEqual(result.exit_code, 0);
  assert.equal(result.execution.mode, 'none');
});

const extendedCatalogYaml = `
version: "1.0.0"
tools:
  helm:
    description: "Helm CLI"
    tool_versions_key: "helm"
    local:
      executable: "helm"
      version_args: ["version", "--short"]
      version_regex: 'v(\\d+\\.\\d+\\.\\d+)'
    container:
      image: "alpine/helm:4.3.3@sha256:abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890"
      mount_mode: "ro"
      workdir: "/repo"
    ci_fallback:
      workflow: ".github/workflows/infra.yaml"
      job: "validate-helm"
      runner: "ubuntu-latest"
      reason: "Ejecutado en CI cuando faltan binario local y contenedor."

  ios-build:
    description: "Compilación iOS"
    local:
      executable: "xcodebuild"
      version_args: ["-version"]
      version_regex: 'Xcode\\s+(\\d+\\.\\d+(?:\\.\\d+)?)'
    ci_fallback:
      workflow: ".github/workflows/mobile.yaml"
      job: "build-ios"
      runner: "macos-latest"
      reason: "Requiere macOS/Xcode y no puede correr en contenedor Linux."

  sha-tool:
    description: "Herramienta fijada por SHA"
    local:
      executable: "sha-tool"
    container:
      image: "ghcr.io/example/sha-tool:sha-40d56b6@sha256:abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890"
      mount_mode: "ro"
      workdir: "/repo"
`;

test('📦 repo-tool-exec: parseCatalogYaml parsea tool_versions_key y ci_fallback', () => {
  const catalog = parseCatalogYaml(extendedCatalogYaml);
  assert.equal(catalog.tools.helm.tool_versions_key, 'helm');
  assert.deepEqual(catalog.tools.helm.ci_fallback, {
    workflow: '.github/workflows/infra.yaml',
    job: 'validate-helm',
    runner: 'ubuntu-latest',
    reason: 'Ejecutado en CI cuando faltan binario local y contenedor.',
  });
  assert.equal(catalog.tools['ios-build'].container, undefined);
  assert.equal(catalog.tools['ios-build'].ci_fallback?.runner, 'macos-latest');
});

test('🔢 repo-tool-exec: resolveDefaultVersionReq prioriza .tool-versions, luego tag semver y omite SHA', () => {
  const catalog = parseCatalogYaml(extendedCatalogYaml);
  const readWithToolVersions = (p: string) =>
    p.endsWith('.tool-versions') ? '# comentario\nhelm 4.4.0\nopentofu 1.13.12\n' : extendedCatalogYaml;

  assert.equal(resolveDefaultVersionReq('helm', catalog.tools.helm, '/repo', readWithToolVersions), '>=4.4.0');
  assert.equal(
    resolveDefaultVersionReq('helm', catalog.tools.helm, '/repo', () => ''),
    '>=4.3.3',
  );
  assert.equal(
    resolveDefaultVersionReq('sha-tool', catalog.tools['sha-tool'], '/repo', () => ''),
    undefined,
  );
});

test('🔒 repo-tool-exec: sin --version-req rechaza binario local antiguo y cae a contenedor', () => {
  const deps: SystemDependencies = {
    lookPathFn: (cmd) => (cmd === 'helm' ? '/usr/bin/helm' : cmd === 'docker' ? '/usr/bin/docker' : null),
    execSyncFn: (cmd, args) => {
      if (cmd === '/usr/bin/helm' && args[0] === 'version') {
        return { status: 0, stdout: 'v3.17.0+g0000\n', stderr: '' };
      }
      if (cmd === '/usr/bin/docker' && args[0] === 'info') {
        return { status: 0, stdout: 'ok', stderr: '' };
      }
      if (cmd === '/usr/bin/docker' && args[0] === 'run') {
        return { status: 0, stdout: 'HELM_CONTAINER_OK', stderr: '' };
      }
      return { status: 1, stdout: '', stderr: '' };
    },
    fsReadFn: (p) => (p.endsWith('.tool-versions') ? 'helm 4.3.3\n' : extendedCatalogYaml),
  };

  const result = executeTool('helm', ['version'], {}, deps);
  assert.equal(result.status, 'PASS');
  assert.equal(result.execution.mode, 'container');
  assert.equal(result.version.requested, '>=4.3.3');
  assert.equal(result.version.resolved, '4.3.3');
});

test('🚀 repo-tool-exec: sin --version-req acepta binario local con versión igual o superior', () => {
  const deps: SystemDependencies = {
    lookPathFn: (cmd) => (cmd === 'helm' ? '/usr/bin/helm' : null),
    execSyncFn: (cmd, args) => {
      if (cmd === '/usr/bin/helm' && args[0] === 'version') {
        return { status: 0, stdout: 'v4.5.1+g1234\n', stderr: '' };
      }
      if (cmd === '/usr/bin/helm') {
        return { status: 0, stdout: 'HELM_LOCAL_OK', stderr: '' };
      }
      return { status: 1, stdout: '', stderr: '' };
    },
    fsReadFn: (p) => (p.endsWith('.tool-versions') ? 'helm 4.3.3\n' : extendedCatalogYaml),
  };

  const result = executeTool('helm', ['lint'], {}, deps);
  assert.equal(result.status, 'PASS');
  assert.equal(result.execution.mode, 'local');
  assert.equal(result.version.requested, '>=4.3.3');
  assert.equal(result.version.resolved, '4.5.1');
});

test('☁️ repo-tool-exec: devuelve CI_REQUIRED (exit 2) cuando no hay contenedor o no hay runtime operativo', () => {
  const noContainerDeps: SystemDependencies = {
    lookPathFn: () => null,
    execSyncFn: () => ({ status: 1, stdout: '', stderr: '' }),
    fsReadFn: () => extendedCatalogYaml,
  };

  const iosRes = executeTool('ios-build', [], {}, noContainerDeps);
  assert.equal(iosRes.status, 'CI_REQUIRED');
  assert.equal(iosRes.exit_code, 2);
  assert.equal(iosRes.execution.mode, 'ci');
  assert.equal(iosRes.execution.workflow, '.github/workflows/mobile.yaml');
  assert.equal(iosRes.execution.job, 'build-ios');
  assert.equal(iosRes.execution.runner, 'macos-latest');

  const noRuntimeRes = executeTool('helm', ['lint'], {}, noContainerDeps);
  assert.equal(noRuntimeRes.status, 'CI_REQUIRED');
  assert.equal(noRuntimeRes.exit_code, 2);
  assert.equal(noRuntimeRes.execution.mode, 'ci');
  assert.equal(noRuntimeRes.execution.workflow, '.github/workflows/infra.yaml');
  assert.equal(noRuntimeRes.execution.job, 'validate-helm');
});

test('🧹 repo-tool-exec: parseImageReference y normalizeImageRepository normalizan referencias OCI', () => {
  assert.deepEqual(
    parseImageReference(
      'rhysd/actionlint:1.7.12@sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    ),
    {
      repository: 'rhysd/actionlint',
      tag: '1.7.12',
      digest: 'sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    },
  );
  assert.deepEqual(
    parseImageReference(
      'ghcr.io/kyverno/kyverno-cli:v1.19.2@sha256:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
    ),
    {
      repository: 'ghcr.io/kyverno/kyverno-cli',
      tag: 'v1.19.2',
      digest: 'sha256:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
    },
  );
  assert.equal(normalizeImageRepository('docker.io/library/alpine/helm'), 'alpine/helm');
  assert.equal(normalizeImageRepository('docker.io/rhysd/actionlint'), 'rhysd/actionlint');
  assert.equal(normalizeImageRepository('ghcr.io/kyverno/kyverno-cli'), 'ghcr.io/kyverno/kyverno-cli');
});

test('🧹 repo-tool-exec: pruneObsoleteImages elimina versiones menores y preserva objetivo, posteriores y otros repos', () => {
  const targetDigest = 'sha256:2222222222222222222222222222222222222222222222222222222222222222';
  const targetImage = `ghcr.io/kyverno/kyverno-cli:v1.19.2@${targetDigest}`;
  const rmiCalls: string[] = [];

  const rows = [
    `ghcr.io/kyverno/kyverno-cli|v1.19.1|sha256:1111111111111111111111111111111111111111111111111111111111111111|sha256:old1|2026-08-01`,
    `ghcr.io/kyverno/kyverno-cli|v1.19.2|${targetDigest}|sha256:curr|2026-10-01`,
    `ghcr.io/kyverno/kyverno-cli|v1.20.0|sha256:3333333333333333333333333333333333333333333333333333333333333333|sha256:new1|2026-12-01`,
    `other/repo|v0.1.0|sha256:4444444444444444444444444444444444444444444444444444444444444444|sha256:oth1|2025-01-01`,
  ].join('\n');

  const deps: SystemDependencies = {
    lookPathFn: () => null,
    execSyncFn: (_cmd, args) => {
      if (args[0] === 'images') return { status: 0, stdout: rows, stderr: '' };
      if (args[0] === 'rmi') {
        assert.ok(!args.includes('-f') && !args.includes('--force'), 'rmi nunca debe usar -f/--force');
        rmiCalls.push(args[1]);
        return { status: 0, stdout: 'Deleted', stderr: '' };
      }
      return { status: 1, stdout: '', stderr: '' };
    },
    fsReadFn: () => '',
  };

  const res = pruneObsoleteImages('/bin/docker', targetImage, deps);
  assert.equal(res.inspected, 3);
  assert.deepEqual(rmiCalls, ['ghcr.io/kyverno/kyverno-cli:v1.19.1']);
  assert.deepEqual(res.removed, ['ghcr.io/kyverno/kyverno-cli:v1.19.1']);
  assert.ok(res.kept.includes('ghcr.io/kyverno/kyverno-cli:v1.19.2'));
  assert.ok(res.kept.includes('ghcr.io/kyverno/kyverno-cli:v1.20.0'));
  assert.equal(res.skipped.length, 0);
});

test('🧹 repo-tool-exec: pruneObsoleteImages evalúa imágenes <none> por label semver o fecha Created', () => {
  const targetDigest = 'sha256:2222222222222222222222222222222222222222222222222222222222222222';
  const targetImage = `koalaman/shellcheck:v0.11.0@${targetDigest}`;
  const rmiCalls: string[] = [];

  const rows = [
    `koalaman/shellcheck|<none>|${targetDigest}|sha256:curr|2025-08-01`,
    `koalaman/shellcheck|<none>|sha256:1111111111111111111111111111111111111111111111111111111111111111|sha256:old-label|2024-03-01`,
    `koalaman/shellcheck|<none>|sha256:5555555555555555555555555555555555555555555555555555555555555555|sha256:old-date|2024-01-01`,
    `koalaman/shellcheck|<none>|sha256:6666666666666666666666666666666666666666666666666666666666666666|sha256:new-date|2026-12-01`,
  ].join('\n');

  const inspectMap: Record<string, string> = {
    'sha256:curr': '2025-08-01T00:00:00Z|null',
    'sha256:old-label': '2026-12-10T00:00:00Z|{"org.opencontainers.image.version":"v0.10.0"}',
    'sha256:old-date': '2024-01-01T00:00:00Z|null',
    'sha256:new-date': '2026-12-01T00:00:00Z|null',
  };

  const deps: SystemDependencies = {
    lookPathFn: () => null,
    execSyncFn: (_cmd, args) => {
      if (args[0] === 'images') return { status: 0, stdout: rows, stderr: '' };
      if (args[0] === 'image' && args[1] === 'inspect') {
        const id = args[args.length - 1];
        return { status: 0, stdout: inspectMap[id] ?? '', stderr: '' };
      }
      if (args[0] === 'rmi') {
        rmiCalls.push(args[1]);
        return { status: 0, stdout: 'Deleted', stderr: '' };
      }
      return { status: 1, stdout: '', stderr: '' };
    },
    fsReadFn: () => '',
  };

  const res = pruneObsoleteImages('/bin/docker', targetImage, deps);
  assert.deepEqual(rmiCalls, ['sha256:old-label', 'sha256:old-date']);
  assert.equal(res.removed.length, 2);
  assert.equal(res.kept.length, 2);
});

test('🧹 repo-tool-exec: pruneObsoleteImages respeta dryRun y protege imágenes en uso (skipped)', () => {
  const targetDigest = 'sha256:2222222222222222222222222222222222222222222222222222222222222222';
  const targetImage = `alpine/helm:4.3.3@${targetDigest}`;
  const rows = [
    `alpine/helm|4.2.0|sha256:1111111111111111111111111111111111111111111111111111111111111111|sha256:old1|2026-01-01`,
    `alpine/helm|4.3.3|${targetDigest}|sha256:curr|2026-12-01`,
  ].join('\n');

  let rmiCalled = false;
  const dryDeps: SystemDependencies = {
    lookPathFn: () => null,
    execSyncFn: (_cmd, args) => {
      if (args[0] === 'images') return { status: 0, stdout: rows, stderr: '' };
      if (args[0] === 'rmi') {
        rmiCalled = true;
        return { status: 0, stdout: '', stderr: '' };
      }
      return { status: 1, stdout: '', stderr: '' };
    },
    fsReadFn: () => '',
  };

  const dryRes = pruneObsoleteImages('/bin/docker', targetImage, dryDeps, { dryRun: true });
  assert.equal(rmiCalled, false);
  assert.deepEqual(dryRes.removed, ['alpine/helm:4.2.0']);

  const busyDeps: SystemDependencies = {
    lookPathFn: () => null,
    execSyncFn: (_cmd, args) => {
      if (args[0] === 'images') return { status: 0, stdout: rows, stderr: '' };
      if (args[0] === 'rmi') return { status: 1, stdout: '', stderr: 'image is being used by running container' };
      return { status: 1, stdout: '', stderr: '' };
    },
    fsReadFn: () => '',
  };

  const busyRes = pruneObsoleteImages('/bin/docker', targetImage, busyDeps);
  assert.equal(busyRes.removed.length, 0);
  assert.equal(busyRes.skipped.length, 1);
  assert.match(busyRes.skipped[0].reason, /running container/);
});

test('🧹 repo-tool-exec: executeTool depura imágenes obsoletas en paso 2.b y permite desactivarlo', () => {
  const prevCi = process.env.CI;
  delete process.env.CI;
  try {
    const rows = [
      `alpine/helm|3.17.0|sha256:1111111111111111111111111111111111111111111111111111111111111111|sha256:old1|2025-01-01`,
      `alpine/helm|4.3.3|sha256:abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890|sha256:curr|2026-12-01`,
    ].join('\n');

    let rmiCount = 0;
    const deps: SystemDependencies = {
      lookPathFn: (cmd) => (cmd === 'docker' ? '/usr/bin/docker' : null),
      execSyncFn: (_cmd, args) => {
        if (args[0] === 'info') return { status: 0, stdout: 'ok', stderr: '' };
        if (args[0] === 'run') return { status: 0, stdout: 'OK', stderr: '' };
        if (args[0] === 'images') return { status: 0, stdout: rows, stderr: '' };
        if (args[0] === 'rmi') {
          rmiCount++;
          return { status: 0, stdout: 'Deleted', stderr: '' };
        }
        return { status: 1, stdout: '', stderr: '' };
      },
      fsReadFn: () => extendedCatalogYaml,
    };

    const pruned = executeTool('helm', ['version'], {}, deps);
    assert.equal(pruned.status, 'PASS');
    assert.equal(rmiCount, 1);
    assert.deepEqual(pruned.execution.pruned_images, ['alpine/helm:3.17.0']);

    rmiCount = 0;
    const skipped = executeTool('helm', ['version'], { pruneObsoleteImages: false }, deps);
    assert.equal(skipped.status, 'PASS');
    assert.equal(rmiCount, 0);
    assert.equal(skipped.execution.pruned_images, undefined);
  } finally {
    if (prevCi !== undefined) process.env.CI = prevCi;
  }
});

test('🧹 repo-tool-exec: pruneCatalogImages recorre el catálogo y consolida el reporte', () => {
  const rows = [
    `alpine/helm|4.1.0|sha256:1111111111111111111111111111111111111111111111111111111111111111|sha256:old1|2026-01-01`,
    `alpine/helm|4.3.3|sha256:abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890|sha256:curr|2026-12-01`,
  ].join('\n');

  const deps: SystemDependencies = {
    lookPathFn: (cmd) => (cmd === 'docker' ? '/usr/bin/docker' : null),
    execSyncFn: (_cmd, args) => {
      if (args[0] === 'info') return { status: 0, stdout: 'ok', stderr: '' };
      if (args[0] === 'images') return { status: 0, stdout: rows, stderr: '' };
      return { status: 1, stdout: '', stderr: '' };
    },
    fsReadFn: () => extendedCatalogYaml,
  };

  const report = pruneCatalogImages({ dryRun: true }, deps);
  assert.equal(report.runtime, 'docker');
  assert.equal(report.results.length, 2); // helm y sha-tool (ios-build no tiene imagen)
  const helmReport = report.results.find((r) => r.repository === 'alpine/helm');
  assert.ok(helmReport);
  assert.deepEqual(helmReport.removed, ['alpine/helm:4.1.0']);
});
