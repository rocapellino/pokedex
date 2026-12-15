/**
 * Contrato Docker Compose ↔ Nginx backoffice allowlist (AUD-ARCH-ROUTE-002).
 *
 * Regresión: services.web heredaba BACKOFFICE_ALLOWED_IP_1=10.42.0.1/32 del Dockerfile,
 * devolviendo 403 Forbidden al acceder desde el host por la red bridge frontend-net (172.28.0.0/16).
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as yaml from 'js-yaml';
import { ROOT_DIR } from '../helpers/repo.js';

type ComposeDoc = {
  services: {
    web?: {
      environment?: Record<string, string>;
    };
  };
  networks?: {
    'frontend-net'?: {
      ipam?: {
        config?: Array<{ subnet?: string }>;
      };
    };
  };
};

function resolveDefault(value: string | undefined): string {
  if (!value) return '';
  return value.replace(/\$\{[A-Z0-9_]+:-([^{}]*)\}/g, '$1');
}

test('🌐 Compose: services.web autoriza la subred frontend-net en BACKOFFICE_ALLOWED_IP_1 (AUD-ARCH-ROUTE-002)', () => {
  const compose = yaml.load(fs.readFileSync(path.join(ROOT_DIR, 'docker-compose.yaml'), 'utf8')) as ComposeDoc;
  const expectedSubnet = compose.networks?.['frontend-net']?.ipam?.config?.[0]?.subnet;
  assert.ok(expectedSubnet, 'frontend-net debe declarar una subred IPAM en docker-compose.yaml');

  const webEnv = compose.services.web?.environment ?? {};
  const allowedIp1 = resolveDefault(webEnv.BACKOFFICE_ALLOWED_IP_1);

  assert.equal(
    allowedIp1,
    expectedSubnet,
    `BACKOFFICE_ALLOWED_IP_1 en services.web debe resolver a ${expectedSubnet} (actual: "${allowedIp1}")`,
  );
});
