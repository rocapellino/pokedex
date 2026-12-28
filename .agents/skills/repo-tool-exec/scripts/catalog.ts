import fs from 'node:fs';
import path from 'node:path';
import type { MountMode, ToolCatalog } from './types.ts';

/**
 * Resuelve la raíz del repositorio buscando package.json o .git
 */
export function findRepoRoot(startDir = process.cwd()): string {
  let curr = path.resolve(startDir);
  while (curr !== path.dirname(curr)) {
    if (fs.existsSync(path.join(curr, '.git')) || fs.existsSync(path.join(curr, 'package.json'))) {
      return curr;
    }
    curr = path.dirname(curr);
  }
  throw new Error(`No se encontró la raíz del repositorio (.git o package.json) desde ${startDir}`);
}

/**
 * Parseador YAML liviano y tolerante para tool-catalog.yaml
 */
export function parseCatalogYaml(content: string): ToolCatalog {
  const catalog: ToolCatalog = { version: '1.0.0', tools: {} };
  const lines = content.split(/\r?\n/);
  let currentTool = '';
  let currentSection: 'local' | 'container' | '' = '';
  let inEnv = false;

  for (const rawLine of lines) {
    const line = rawLine.replace(/#.*$/, '').trimEnd();
    if (!line.trim()) continue;

    const versionMatch = line.match(/^version:\s*["']?([^"'\s]+)["']?/);
    if (versionMatch) {
      catalog.version = versionMatch[1];
      continue;
    }

    const toolMatch = line.match(/^\s{2}([a-zA-Z0-9_-]+):\s*$/);
    if (toolMatch) {
      currentTool = toolMatch[1];
      catalog.tools[currentTool] = {};
      currentSection = '';
      inEnv = false;
      continue;
    }

    if (!currentTool) continue;
    const entry = catalog.tools[currentTool];

    const descMatch = line.match(/^\s{4}description:\s*["']?([^"']+)["']?/);
    if (descMatch) {
      entry.description = descMatch[1].trim();
      continue;
    }

    if (/^\s{4}local:\s*$/.test(line)) {
      currentSection = 'local';
      entry.local = { executable: currentTool };
      inEnv = false;
      continue;
    }

    if (/^\s{4}container:\s*$/.test(line)) {
      currentSection = 'container';
      entry.container = { image: '' };
      inEnv = false;
      continue;
    }

    if (currentSection === 'local' && entry.local) {
      const execMatch = line.match(/^\s{6}executable:\s*["']?([^"'\s]+)["']?/);
      if (execMatch) entry.local.executable = execMatch[1];

      const regexMatch = line.match(/^\s{6}version_regex:\s*['"]?([^'"]+)['"]?/);
      if (regexMatch) entry.local.version_regex = regexMatch[1];

      const vargsMatch = line.match(/^\s{6}version_args:\s*\[(.*)\]/);
      if (vargsMatch) {
        entry.local.version_args = vargsMatch[1]
          .split(',')
          .map((s) => s.trim().replace(/^["']|["']$/g, ''))
          .filter(Boolean);
      }
    } else if (currentSection === 'container' && entry.container) {
      const imgMatch = line.match(/^\s{6}image:\s*["']?([^"'\s]+)["']?/);
      if (imgMatch) entry.container.image = imgMatch[1];

      const mountMatch = line.match(/^\s{6}mount_mode:\s*["']?(ro|rw)["']?/);
      if (mountMatch) entry.container.mount_mode = mountMatch[1] as MountMode;

      const networkMatch = line.match(/^\s{6}network:\s*["']?(none|bridge)["']?/);
      if (networkMatch) entry.container.network = networkMatch[1] as 'none' | 'bridge';

      const workdirMatch = line.match(/^\s{6}workdir:\s*["']?([^"'\s]+)["']?/);
      if (workdirMatch) entry.container.workdir = workdirMatch[1];

      const entrypointMatch = line.match(/^\s{6}entrypoint:\s*["']?([^"'\s]+)["']?/);
      if (entrypointMatch) entry.container.entrypoint = entrypointMatch[1];

      const userMatch = line.match(/^\s{6}user:\s*["']?([^"'\s]+)["']?/);
      if (userMatch) entry.container.user = userMatch[1];

      const defaultArgsMatch = line.match(/^\s{6}default_args:\s*\[(.*)\]/);
      if (defaultArgsMatch) {
        entry.container.default_args = defaultArgsMatch[1]
          .split(',')
          .map((s) => s.trim().replace(/^["']|["']$/g, ''))
          .filter(Boolean);
      }

      if (/^\s{6}env:\s*$/.test(line)) {
        inEnv = true;
        entry.container.env = {};
        continue;
      }

      if (inEnv) {
        const envMatch = line.match(/^\s{8}([a-zA-Z0-9_]+):\s*["']?([^"']*)["']?/);
        if (envMatch) {
          entry.container.env = entry.container.env || {};
          entry.container.env[envMatch[1]] = envMatch[2];
        } else if (!/^\s{8}/.test(line)) {
          inEnv = false;
        }
      }
    }
  }

  return catalog;
}

/**
 * Carga el catálogo de herramientas desde el archivo oficial
 */
export function loadCatalog(
  repoRoot: string,
  fsRead: (p: string) => string = (p) => fs.readFileSync(p, 'utf8'),
): ToolCatalog {
  const catalogPath = path.join(repoRoot, '.agents', 'skills', 'repo-tool-exec', 'references', 'tool-catalog.yaml');
  if (!fs.existsSync(catalogPath)) {
    throw new Error(`Catálogo no encontrado en ${catalogPath}`);
  }
  const content = fsRead(catalogPath);
  return parseCatalogYaml(content);
}
