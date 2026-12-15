/**
 * Contrato ExternalSecrets ↔ Capacidades activas por entorno (AUD-INF-ESO-001).
 *
 * Verifica sobre la cadena efectiva de Helm values (sin requerir binario helm) que
 * todo entorno con ESO activado sincronice gdriveToken cuando backup.gdrive.enabled=true
 * y metricsToken cuando monitoring.serviceMonitor.enabled=true.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as yaml from 'js-yaml';
import { ROOT_DIR } from '../../helpers/repo.js';

type PlainObject = Record<string, unknown>;

function isPlainObject(value: unknown): value is PlainObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function deepMerge(target: PlainObject, source: PlainObject): PlainObject {
  const result: PlainObject = { ...target };
  for (const [key, value] of Object.entries(source)) {
    if (value === undefined) continue;
    if (isPlainObject(value) && isPlainObject(result[key])) {
      result[key] = deepMerge(result[key], value);
    } else {
      result[key] = value;
    }
  }
  return result;
}

function loadValuesChain(files: string[]): Record<string, unknown> {
  return files.reduce<PlainObject>((acc, rel) => {
    const parsed = yaml.load(fs.readFileSync(path.join(ROOT_DIR, rel), 'utf8'));
    return isPlainObject(parsed) ? deepMerge(acc, parsed) : acc;
  }, {});
}

const ENVIRONMENTS: Array<{ name: string; files: string[] }> = [
  {
    name: 'proxmox-preprod',
    files: ['infra/helm/pokedex/values.yaml', 'gitops/environments/proxmox-preprod/values.yaml'],
  },
  {
    name: 'cloud',
    files: [
      'infra/helm/pokedex/values.yaml',
      'infra/helm/pokedex/values.prod.yaml',
      'gitops/environments/cloud/values.yaml',
    ],
  },
];

test('🔐 ESO Feature Parity: gdriveToken y metricsToken habilitados cuando sus consumidores están activos (AUD-INF-ESO-001)', () => {
  for (const env of ENVIRONMENTS) {
    const effective = loadValuesChain(env.files) as {
      externalSecrets?: { enabled?: boolean; gdriveToken?: boolean; metricsToken?: boolean };
      backup?: { enabled?: boolean; gdrive?: { enabled?: boolean } };
      monitoring?: { serviceMonitor?: { enabled?: boolean } };
    };

    if (!effective.externalSecrets?.enabled) continue;

    if (effective.backup?.enabled && effective.backup.gdrive?.enabled) {
      assert.equal(
        effective.externalSecrets.gdriveToken,
        true,
        `[${env.name}] externalSecrets.gdriveToken debe ser true cuando backup.gdrive.enabled=true`,
      );
    }

    if (effective.monitoring?.serviceMonitor?.enabled) {
      assert.equal(
        effective.externalSecrets.metricsToken,
        true,
        `[${env.name}] externalSecrets.metricsToken debe ser true cuando monitoring.serviceMonitor.enabled=true`,
      );
    }
  }
});
