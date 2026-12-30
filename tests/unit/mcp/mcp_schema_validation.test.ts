import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as yaml from 'js-yaml';
import { validateMcpArchitecture } from '../../../scripts/mcp/validate.js';
import { ROOT_DIR } from '../../helpers/repo.js';

function withTempMcpFixture(servers: unknown[], fn: (tmpDir: string) => void): void {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pokedex-mcp-test-'));
  const mcpDir = path.join(tmpDir, '.mcp');
  try {
    fs.mkdirSync(mcpDir, { recursive: true });
    fs.copyFileSync(path.join(ROOT_DIR, '.mcp', 'schema.json'), path.join(mcpDir, 'schema.json'));
    fs.copyFileSync(path.join(ROOT_DIR, '.mcp', 'policies.yaml'), path.join(mcpDir, 'policies.yaml'));
    fs.copyFileSync(path.join(ROOT_DIR, '.mcp', 'clients.yaml'), path.join(mcpDir, 'clients.yaml'));
    fs.copyFileSync(path.join(ROOT_DIR, '.gitignore'), path.join(tmpDir, '.gitignore'));
    fs.writeFileSync(path.join(mcpDir, 'registry.yaml'), yaml.dump({ servers }), 'utf-8');
    fn(tmpDir);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

/**
 * ==============================================================================
 * tests/unit/mcp/mcp_schema_validation.test.ts
 * ==============================================================================
 * Pruebas unitarias de esquema y validación del núcleo MCP.
 * ==============================================================================
 */

test('🧪 MCP Unit: Catálogo canónico supera la validación determinista sin errores', () => {
  const report = validateMcpArchitecture();
  assert.strictEqual(report.valid, true, 'El catálogo canónico debe ser válido');
  assert.ok(report.totalServers >= 5, 'Debe haber al menos 5 servidores registrados');
  assert.ok(report.enabledServers >= 4, 'Debe haber al menos 4 servidores habilitados');
  assert.ok(report.totalProfiles >= 5, 'Debe haber al menos 5 perfiles definidos');
  assert.ok(report.totalClients >= 4, 'Debe haber al menos 4 clientes soportados');
});

test('🧪 MCP Unit: El esquema JSON existe y define las estructuras requeridas', () => {
  const schemaPath = path.join(ROOT_DIR, '.mcp', 'schema.json');
  assert.ok(fs.existsSync(schemaPath), 'schema.json debe existir');

  const schema = JSON.parse(fs.readFileSync(schemaPath, 'utf-8'));
  assert.ok(schema.definitions.server, 'El esquema debe definir server');
  assert.ok(schema.definitions.profile, 'El esquema debe definir profile');
  assert.ok(schema.definitions.client, 'El esquema debe definir client');
});

test('🧪 MCP Unit: Rechazo real de servidor sin id o con id inválido', () => {
  const invalidServer = {
    name: 'Invalid Server',
    description: 'Servidor sin identificador',
    transport: 'stdio',
    execution_mode: 'local',
    version: '1.0.0',
    license: 'MIT',
    profile: 'development',
    enabled: true,
  };

  withTempMcpFixture([invalidServer], (tmpDir) => {
    const report = validateMcpArchitecture(tmpDir);
    assert.strictEqual(report.valid, false, 'El validador debe rechazar servidor sin id');
    assert.ok(
      report.issues.some((i) => i.severity === 'error' && i.field === 'servers[0].id'),
      'Debe reportar error en servers[0].id',
    );
  });
});

test('🧪 MCP Unit: Rechazo real de versiones flotantes o etiquetas mutables como latest', () => {
  for (const ver of ['latest', '^1.0.0', '~2.1.0']) {
    withTempMcpFixture(
      [
        {
          id: 'floating-server',
          name: 'Floating Server',
          description: 'Servidor con versión mutable',
          transport: 'stdio',
          execution_mode: 'local',
          version: ver,
          license: 'MIT',
          profile: 'development',
          enabled: true,
        },
      ],
      (tmpDir) => {
        const report = validateMcpArchitecture(tmpDir);
        assert.strictEqual(report.valid, false, `El validador debe rechazar la versión ${ver}`);
        assert.ok(
          report.issues.some((i) => i.severity === 'error' && i.field === 'servers[floating-server].version'),
          `Debe reportar error de versión para ${ver}`,
        );
      },
    );
  }
});
