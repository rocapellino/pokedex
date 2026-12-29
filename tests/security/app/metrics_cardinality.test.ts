import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Request } from 'express';
import {
  escapePrometheusLabel,
  generatePrometheusMetrics,
  httpDurationBuckets,
  httpDurationCount,
  httpDurationSum,
  httpRequestsTotal,
  normalizeEndpoint,
} from '../../../apps/backend/src/middleware/metrics.js';

function fakeReq(path: string, routePath?: string, baseUrl = ''): Request {
  return {
    path,
    baseUrl,
    route: routePath ? { path: routePath } : undefined,
  } as unknown as Request;
}

test('🛡️ AUD-SEC-MET-001: normalizeEndpoint colapsa rutas arbitrarias y 404 a /unmatched', () => {
  assert.equal(normalizeEndpoint(fakeReq('/healthz')), '/healthz');
  assert.equal(normalizeEndpoint(fakeReq('/pokemons')), '/pokemons');
  assert.equal(normalizeEndpoint(fakeReq('/pokemons/25')), '/pokemons/:id');
  assert.equal(normalizeEndpoint(fakeReq('/api/v1/ai/diagram')), '/api/v1/ai/:service');
  assert.equal(normalizeEndpoint(fakeReq('/25', '/:id', '/pokemons')), '/pokemons/:id');

  // Rutas desconocidas, fuzzing e intentos de inyección deben colapsar
  assert.equal(normalizeEndpoint(fakeReq('/foo/bar-123')), '/unmatched');
  assert.equal(normalizeEndpoint(fakeReq('/pokemons/abc')), '/unmatched');
  assert.equal(normalizeEndpoint(fakeReq('/pokemons/25abc')), '/unmatched');
  assert.equal(normalizeEndpoint(fakeReq('/bad"quote\ninject')), '/unmatched');
  assert.equal(normalizeEndpoint(fakeReq('/wp-admin/install.php')), '/unmatched');
});

test('🛡️ AUD-SEC-MET-001: escapePrometheusLabel y generatePrometheusMetrics escapan comillas, barras y saltos de línea', () => {
  const malicious = 'x"y\\z\nfake_metric 999\r';
  assert.equal(escapePrometheusLabel(malicious), 'x\\"y\\\\z\\nfake_metric 999');

  const key = `${malicious}|404|GET`;
  httpRequestsTotal.set(key, 1);
  httpDurationSum.set(malicious, 0.123);
  httpDurationCount.set(malicious, 1);
  httpDurationBuckets.set(`${malicious}|0.5`, 1);

  try {
    const out = generatePrometheusMetrics();
    assert.ok(!out.includes('\nfake_metric 999'), 'no debe inyectarse una línea Prometheus nueva');
    assert.ok(out.includes('endpoint="x\\"y\\\\z\\nfake_metric 999"'), 'el label debe estar correctamente escapado');
  } finally {
    httpRequestsTotal.delete(key);
    httpDurationSum.delete(malicious);
    httpDurationCount.delete(malicious);
    httpDurationBuckets.delete(`${malicious}|0.5`);
  }
});
