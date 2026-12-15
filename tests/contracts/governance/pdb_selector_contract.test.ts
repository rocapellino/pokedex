/**
 * Contrato Helm: PodDisruptionBudget y etiquetas de pods (AUD-INF-PDB-001).
 *
 * Verifica estáticamente que api-deployment.yaml y web-deployment.yaml emiten
 * pokedex.selectorLabels + app.kubernetes.io/component en spec.template.metadata.labels
 * para coincidir con pdb.yaml, y que proxmox-preprod desactiva PDB al operar con 1 réplica.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as yaml from 'js-yaml';
import { ROOT_DIR } from '../../helpers/repo.js';

function readTemplate(relPath: string): string {
  return fs.readFileSync(path.join(ROOT_DIR, relPath), 'utf8');
}

function getPodTemplateLabelsBlock(templateContent: string): string {
  const match = templateContent.match(
    /spec:\s*\r?\n[\s\S]*?template:\s*\r?\n\s*metadata:\s*\r?\n\s*labels:\r?\n([\s\S]*?)\r?\n\s*annotations:/,
  );
  assert.ok(match, 'Debe existir el bloque spec.template.metadata.labels antes de annotations');
  return match[1];
}

test('🛡️ Helm PDB: api-deployment y web-deployment incluyen pokedex.selectorLabels en el template de pod (AUD-INF-PDB-001)', () => {
  const pdbTemplate = readTemplate('infra/helm/pokedex/templates/pdb.yaml');
  assert.ok(
    pdbTemplate.includes('include "pokedex.selectorLabels"'),
    'pdb.yaml debe seleccionar por pokedex.selectorLabels',
  );

  for (const [component, file] of [
    ['api', 'infra/helm/pokedex/templates/api-deployment.yaml'],
    ['web', 'infra/helm/pokedex/templates/web-deployment.yaml'],
  ] as const) {
    const labelsBlock = getPodTemplateLabelsBlock(readTemplate(file));
    assert.ok(
      labelsBlock.includes('include "pokedex.selectorLabels"'),
      `${file} debe incluir pokedex.selectorLabels en spec.template.metadata.labels para que el PDB seleccione los pods`,
    );
    assert.ok(
      labelsBlock.includes(`app.kubernetes.io/component: ${component}`),
      `${file} debe incluir app.kubernetes.io/component: ${component} en spec.template.metadata.labels`,
    );
  }
});

test('🛡️ GitOps Proxmox Preprod: podDisruptionBudget desactivado con replicaCount=1 (AUD-INF-PDB-001)', () => {
  const preprodValues = yaml.load(readTemplate('gitops/environments/proxmox-preprod/values.yaml')) as {
    api?: { replicaCount?: number };
    web?: { replicaCount?: number };
    podDisruptionBudget?: { enabled?: boolean };
  };

  const singleReplica = preprodValues.api?.replicaCount === 1 || preprodValues.web?.replicaCount === 1;
  assert.ok(singleReplica, 'proxmox-preprod opera en LXC 800 con 1 réplica');
  assert.equal(
    preprodValues.podDisruptionBudget?.enabled,
    false,
    'proxmox-preprod debe fijar podDisruptionBudget.enabled: false cuando replicaCount es 1 para no bloquear drenados',
  );
});
