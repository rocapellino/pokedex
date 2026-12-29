/**
 * ==============================================================================
 * Contrato del token de /metrics en pre-prod (AUD-SEC-OBS-001)
 * ==============================================================================
 * La API exige `METRICS_BEARER_TOKEN` en /metrics cuando la variable existe. En pre-prod el valor
 * llega por ESO desde Vault (`pokedex/preprod`); sin la entrada en el ExternalSecret el Pod no lo
 * recibe y /metrics queda abierto. El Alloy ya lo envía desde su propio Secret en `monitoring`.
 * ==============================================================================
 */

import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PROFILES, renderChart } from '../helpers/helm-render.js';
import { ROOT_DIR } from '../helpers/repo.js';

interface ExternalSecretDoc {
  kind: string;
  spec: { data?: Array<{ secretKey: string; remoteRef: { key: string; property: string } }> };
}

function renderPreprod(): ExternalSecretDoc[] {
  return renderChart(PROFILES.preprod) as unknown as ExternalSecretDoc[];
}

test('🔐 AUD-SEC-OBS-001: pre-prod sincroniza METRICS_BEARER_TOKEN desde Vault al Secret de la API', () => {
  const externalSecret = renderPreprod().find((d) => d.kind === 'ExternalSecret');
  assert.ok(externalSecret, 'pre-prod debe renderizar el ExternalSecret');

  const entry = externalSecret.spec.data?.find((d) => d.secretKey === 'METRICS_BEARER_TOKEN');
  assert.ok(entry, 'Sin METRICS_BEARER_TOKEN en el ExternalSecret la API no exige el token en /metrics');
  assert.equal(entry.remoteRef.key, 'pokedex/preprod', 'Debe leer la misma ruta de Vault que el resto de secretos');
  assert.equal(entry.remoteRef.property, 'METRICS_BEARER_TOKEN');
});

test('🔐 AUD-OBS-DEV-001: Docker Compose Dev inyecta METRICS_BEARER_TOKEN a Alloy y config.alloy lo envía como Bearer', () => {
  const composeDev = fs.readFileSync(path.join(ROOT_DIR, 'docker-compose.dev.yaml'), 'utf-8');
  const alloyConfig = fs.readFileSync(path.join(ROOT_DIR, 'infra/monitoring/alloy/config.alloy'), 'utf-8');

  assert.match(
    composeDev,
    /alloy:[\s\S]*?METRICS_BEARER_TOKEN:/,
    'docker-compose.dev.yaml debe pasar METRICS_BEARER_TOKEN al servicio alloy',
  );
  assert.match(
    alloyConfig,
    /prometheus\.scrape\s+"pokedex_api"[\s\S]*?authorization\s*\{[\s\S]*?type\s*=\s*"Bearer"[\s\S]*?sys\.env\("METRICS_BEARER_TOKEN"\)/,
    'config.alloy debe autenticar el scrape de pokedex_api con Bearer sys.env("METRICS_BEARER_TOKEN")',
  );
});
