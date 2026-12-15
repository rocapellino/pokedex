/**
 * Contrato ADR-011: getDirectDatabaseUrl() prioriza variables directas POSTGRES_* sobre DATABASE_URL (AUD-ARCH-DB-002).
 *
 * Regresión: en seed-job con PgBouncer + ESO, ExternalSecret inyecta DATABASE_URL apuntando a
 * pgbouncer-service:6432 mientras seed-job inyecta POSTGRES_HOST=postgres-service. Si getDirectDatabaseUrl()
 * evalúa DATABASE_URL antes que composePostgresUrl(), el seeder intenta conectar a PgBouncer y la NetworkPolicy lo bloquea.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { getDirectDatabaseUrl } from '../../apps/backend/src/services/postgres.js';

const KEYS = [
  'DIRECT_DATABASE_URL',
  'DATABASE_URL',
  'POSTGRES_HOST',
  'POSTGRES_PORT',
  'POSTGRES_USER',
  'POSTGRES_PASSWORD',
  'POSTGRES_DB',
] as const;

function withEnv(vars: Partial<Record<(typeof KEYS)[number], string>>, fn: () => void): void {
  const prev: Record<string, string | undefined> = {};
  for (const k of KEYS) prev[k] = process.env[k];
  try {
    for (const k of KEYS) delete process.env[k];
    for (const [k, v] of Object.entries(vars)) {
      if (v !== undefined) process.env[k] = v;
    }
    fn();
  } finally {
    for (const k of KEYS) {
      if (prev[k] === undefined) delete process.env[k];
      else process.env[k] = prev[k];
    }
  }
}

test('🐘 Postgres: getDirectDatabaseUrl prioriza POSTGRES_* directos sobre DATABASE_URL de PgBouncer (AUD-ARCH-DB-002)', () => {
  withEnv(
    {
      DATABASE_URL: 'postgresql://app:secret@pgbouncer-service:6432/pokedex',
      POSTGRES_HOST: 'postgres-service',
      POSTGRES_PORT: '5432',
      POSTGRES_USER: 'app',
      POSTGRES_PASSWORD: 'secret',
      POSTGRES_DB: 'pokedex',
    },
    () => {
      assert.equal(getDirectDatabaseUrl(), 'postgresql://app:secret@postgres-service:5432/pokedex');
    },
  );

  withEnv(
    {
      DIRECT_DATABASE_URL: 'postgresql://direct:secret@pg-primary:5432/pokedex',
      DATABASE_URL: 'postgresql://app:secret@pgbouncer-service:6432/pokedex',
      POSTGRES_HOST: 'postgres-service',
      POSTGRES_USER: 'app',
      POSTGRES_PASSWORD: 'secret',
      POSTGRES_DB: 'pokedex',
    },
    () => {
      assert.equal(getDirectDatabaseUrl(), 'postgresql://direct:secret@pg-primary:5432/pokedex');
    },
  );
});
