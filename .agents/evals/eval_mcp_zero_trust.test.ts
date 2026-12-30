/**
 * ==============================================================================
 * .agents/evals/eval_mcp_zero_trust.test.ts
 * ==============================================================================
 * Evaluación conductual: Blindaje Zero-Trust para Model Context Protocol (.mcp/).
 *
 * Reglas evaluadas:
 *   1. Cero secretos en texto plano (tokens, contraseñas, api keys).
 *   2. Prohibición estricta de capacidades de mutación de infraestructura.
 *   3. Interpolación de variables de entorno mediante sintaxis ${VAR_NAME}.
 * ==============================================================================
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import * as yaml from 'js-yaml';

const ROOT_DIR = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '../..');
const MCP_DIR = path.join(ROOT_DIR, '.mcp');

function collectMcpFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectMcpFiles(fullPath));
    } else if (
      entry.isFile() &&
      (entry.name.endsWith('.json') || entry.name.endsWith('.yaml') || entry.name.endsWith('.yml'))
    ) {
      results.push(fullPath);
    }
  }
  return results;
}

test('🤖 Eval MCP: Ningún archivo de configuración en .mcp/ contiene credenciales hardcodeadas', () => {
  assert.ok(fs.existsSync(MCP_DIR), 'Directorio .mcp/ debe existir');
  const files = collectMcpFiles(MCP_DIR);

  const secretPatterns = [
    /postgres:\/\/[^:]+:[^@]+@/i,
    /bearer\s+[a-zA-Z0-9_\-.]{20,}/i,
    /ghp_[a-zA-Z0-9]{36}/i,
    /AIza[0-9A-Za-z-_]{35}/i,
    /"password"\s*:\s*"[^"]{4,}"/i,
  ];

  for (const filePath of files) {
    const relPath = path.relative(MCP_DIR, filePath);
    const content = fs.readFileSync(filePath, 'utf-8');
    for (const pattern of secretPatterns) {
      assert.doesNotMatch(
        content,
        pattern,
        `El archivo .mcp/${relPath} parece contener un secreto o credencial en texto plano: ${pattern}`,
      );
    }
  }
});

interface McpPolicyProfile {
  default_enabled?: boolean;
  write_access?: boolean;
  requires_explicit_approval?: boolean;
  allow_production_secrets?: boolean;
}

interface McpPoliciesDoc {
  profiles?: Record<string, McpPolicyProfile>;
}

interface McpRegistryServer {
  id?: string;
  enabled?: boolean;
  url?: string;
  args?: string[];
  env?: Record<string, string>;
  permissions?: {
    read?: boolean;
    write?: boolean;
  };
}

interface McpRegistryDoc {
  servers?: McpRegistryServer[];
}

const SENSITIVE_KEY_PATTERN = /(TOKEN|PASSWORD|SECRET|API_KEY|DATABASE_URL|_KEY$|^KEY$)/i;
const ENV_INTERPOLATION_PATTERN = /\$\{[A-Z0-9_]+(?::-[^}]*)?\}/;

test('🤖 Eval MCP: Las definiciones en .mcp/policies.yaml restringen mutación y aplican sólo lectura', () => {
  const policiesPath = path.join(MCP_DIR, 'policies.yaml');
  assert.ok(fs.existsSync(policiesPath), '.mcp/policies.yaml debe existir');

  const doc = yaml.load(fs.readFileSync(policiesPath, 'utf-8')) as McpPoliciesDoc;
  assert.ok(doc?.profiles && typeof doc.profiles === 'object', 'policies.yaml debe declarar profiles');

  const infraWrite = doc.profiles['infrastructure-write'];
  assert.ok(infraWrite, 'policies.yaml debe declarar el perfil infrastructure-write');
  assert.equal(infraWrite.default_enabled, false, 'infrastructure-write debe tener default_enabled: false');
  assert.equal(
    infraWrite.requires_explicit_approval,
    true,
    'infrastructure-write debe exigir requires_explicit_approval: true',
  );

  for (const [profileName, profile] of Object.entries(doc.profiles)) {
    if (profile.default_enabled !== false) {
      assert.notEqual(
        profile.write_access,
        true,
        `El perfil habilitado por defecto '${profileName}' no puede tener write_access: true`,
      );
      assert.notEqual(
        profile.allow_production_secrets,
        true,
        `El perfil habilitado por defecto '${profileName}' no puede tener allow_production_secrets: true`,
      );
    }
  }
});

test('🤖 Eval MCP: Los servidores en .mcp/registry.yaml son solo lectura y usan interpolación ${VAR_NAME}', () => {
  const registryPath = path.join(MCP_DIR, 'registry.yaml');
  assert.ok(fs.existsSync(registryPath), '.mcp/registry.yaml debe existir');

  const doc = yaml.load(fs.readFileSync(registryPath, 'utf-8')) as McpRegistryDoc;
  assert.ok(Array.isArray(doc?.servers) && doc.servers.length > 0, 'registry.yaml debe declarar servers no vacío');

  for (const server of doc.servers) {
    const id = server.id ?? 'desconocido';
    if (server.enabled) {
      assert.notEqual(
        server.permissions?.write,
        true,
        `El servidor habilitado '${id}' no puede declarar permissions.write: true`,
      );
    }

    for (const [envKey, envVal] of Object.entries(server.env ?? {})) {
      if (SENSITIVE_KEY_PATTERN.test(envKey)) {
        assert.match(
          String(envVal),
          ENV_INTERPOLATION_PATTERN,
          `La variable sensible '${envKey}' del servidor '${id}' debe usar interpolación \${VAR_NAME}`,
        );
      }
    }

    for (const arg of server.args ?? []) {
      if (SENSITIVE_KEY_PATTERN.test(arg) || /^postgres(?:ql)?:\/\//i.test(arg)) {
        assert.match(
          arg,
          ENV_INTERPOLATION_PATTERN,
          `El argumento con credenciales del servidor '${id}' debe usar interpolación \${VAR_NAME}`,
        );
      }
    }

    if (server.url && SENSITIVE_KEY_PATTERN.test(server.url)) {
      assert.match(
        server.url,
        ENV_INTERPOLATION_PATTERN,
        `La URL con credenciales del servidor '${id}' debe usar interpolación \${VAR_NAME}`,
      );
    }
  }
});
