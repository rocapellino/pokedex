/**
 * Contrato Docker Compose ↔ pool PostgreSQL: decisión de TLS coherente.
 *
 * Regresión: docker-compose.yaml fija NODE_ENV=production en el API pero no pasaba
 * DB_SSL. shouldUsePgSsl() activaba TLS contra un PostgreSQL local sin SSL, la
 * conexión fallaba y el backend caía en silencio al almacén en memoria.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as yaml from 'js-yaml';
import { shouldUsePgSsl } from '../../apps/backend/src/services/postgres.js';
import { ROOT_DIR } from '../helpers/repo.js';

type Service = { environment?: Record<string, string>; command?: string };

/** Resuelve `${VAR:-default}` y `${VAR:?msg}` (incluyendo anidados) como lo haría Compose sin .env. */
function resolveDefaults(value: string): string {
  let prev: string;
  let current = value;
  do {
    prev = current;
    current = current.replace(/\$\{[A-Z0-9_]+:-([^{}]*)\}/g, '$1').replace(/\$\{[A-Z0-9_]+(?::\?[^{}]*)?\}/g, 'x');
  } while (current !== prev);
  return current;
}

test('🐘 Compose: el API y migrate no exigen TLS a un PostgreSQL local que no lo ofrece (AUD-INF-COMPOSE-001)', () => {
  const compose = yaml.load(fs.readFileSync(path.join(ROOT_DIR, 'docker-compose.yaml'), 'utf8')) as {
    services: Record<string, Service>;
  };
  const postgresOffersTls = /\bssl=on\b/.test(compose.services.postgres.command ?? '');

  for (const [serviceName, urlKey] of [
    ['api', 'DATABASE_URL'],
    ['migrate', 'DIRECT_DATABASE_URL'],
  ] as const) {
    const rawEnv = compose.services[serviceName]?.environment ?? {};
    const env = Object.fromEntries(Object.entries(rawEnv).map(([key, value]) => [key, resolveDefaults(String(value))]));
    const usesTls = shouldUsePgSsl(env[urlKey] ?? '', env);

    assert.equal(
      usesTls,
      postgresOffersTls,
      `El servicio ${serviceName} ${usesTls ? 'exige' : 'no usa'} TLS pero el PostgreSQL de Compose ${postgresOffersTls ? 'lo ofrece' : 'no lo ofrece'}`,
    );
  }
});
