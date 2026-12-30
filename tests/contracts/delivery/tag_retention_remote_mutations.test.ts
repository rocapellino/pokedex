/**
 * Pruebas de contrato para applyTagRetention frente a dry-run y mutaciones
 * concurrentes de commitSha/refSha en tags retenidos o anotados.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyTagRetention } from '../../../scripts/tag-retention.js';
import {
  SHA_COMMIT_LIGHTWEIGHT_3,
  SHA_COMMIT_MUTATED_9,
  SHA_COMMIT_TARGET_2,
  SHA_COMMIT_TARGET_5,
  SHA_TAG_ANNOTATED_1,
  SHA_TAG_MUTATED_7,
  SHA_VALID_FALLBACK_A,
  SHA_VALID_FALLBACK_B,
} from '../../helpers/tag-retention-fixtures.js';

test('🏷️ Remoto [P1]: applyTagRetention aborta si un tag a purgar muta su commit respecto al inventario evaluado', async () => {
  let deleteCalled = false;
  const mockFetch: typeof fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    if (init?.method === 'DELETE') {
      deleteCalled = true;
      return new Response(null, { status: 204 });
    }
    const url = input.toString();

    // 1. matching-refs para enriquecimiento del inventario inicial
    if (url.includes('/git/matching-refs/tags')) {
      return new Response(
        JSON.stringify([
          { ref: 'refs/tags/v3.2.1', object: { sha: SHA_COMMIT_LIGHTWEIGHT_3, type: 'commit' } },
          { ref: 'refs/tags/v3.2.0', object: { sha: SHA_COMMIT_TARGET_2, type: 'commit' } },
        ]),
        { status: 200 },
      );
    }

    // 2. Inventario: v3.2.1 (retiene), v3.2.0 (purga con commit TARGET_2)
    if (url.includes('/tags?')) {
      return new Response(
        JSON.stringify([
          { name: 'v3.2.1', commit: { sha: SHA_COMMIT_LIGHTWEIGHT_3 } },
          { name: 'v3.2.0', commit: { sha: SHA_COMMIT_TARGET_2 } },
        ]),
        { status: 200 },
      );
    }

    // 2. Chequeo de integridad del retenido v3.2.1
    if (url.includes('/git/ref/tags/v3.2.1')) {
      return new Response(
        JSON.stringify({
          ref: 'refs/tags/v3.2.1',
          object: { sha: SHA_COMMIT_LIGHTWEIGHT_3, type: 'commit' },
        }),
        { status: 200 },
      );
    }

    // 3. Captura previa de precondición para v3.2.0: ahora apunta a un commit DISTINTO (MUTATED_9)
    if (url.includes('/git/ref/tags/v3.2.0')) {
      return new Response(
        JSON.stringify({
          ref: 'refs/tags/v3.2.0',
          object: { sha: SHA_COMMIT_MUTATED_9, type: 'commit' },
        }),
        { status: 200 },
      );
    }

    return new Response('Not Found', { status: 404 });
  };

  await assert.rejects(
    async () => {
      await applyTagRetention({
        token: 'token',
        owner: 'rocapellino',
        repo: 'pokedex',
        dryRun: false,
        fetchFn: mockFetch,
        protectedTags: new Map(),
      });
    },
    {
      name: 'Error',
      message:
        /Conflicto concurrente en tag v3.2.0: el commit destino remoto .* difiere del SHA evaluado en el inventario/,
    },
  );

  assert.equal(deleteCalled, false, 'El método DELETE nunca debe llamarse ante mutación de commit');
});

test('🏷️ Remoto [P2]: applyTagRetention con dryRun=true garantiza que NUNCA invoca el método DELETE', async () => {
  const httpMethodsUsed: string[] = [];

  const mockFetch: typeof fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const method = init?.method || 'GET';
    httpMethodsUsed.push(method);
    const url = input.toString();

    // Responder al inventario con tags históricos a purgar
    if (url.includes('/tags?')) {
      return new Response(
        JSON.stringify([
          { name: 'v3.2.0', commit: { sha: SHA_VALID_FALLBACK_A } },
          { name: 'v3.2.1', commit: { sha: SHA_VALID_FALLBACK_B } }, // se retiene
          { name: 'v1.0.0', commit: { sha: SHA_COMMIT_TARGET_5 } }, // candidato a purga por Major
        ]),
        { status: 200 },
      );
    }

    return new Response('Not Found', { status: 404 });
  };

  const result = await applyTagRetention({
    token: 'valid-test-token',
    owner: 'rocapellino',
    repo: 'pokedex',
    dryRun: true,
    fetchFn: mockFetch,
    protectedTags: new Map(),
  });

  assert.equal(result.dryRun, true);
  assert.ok(result.pruned.length > 0, 'Debe identificar candidatos a purga');
  assert.ok(!httpMethodsUsed.includes('DELETE'), 'El método DELETE NUNCA debe ser invocado en modo dryRun=true');
});

test('🏷️ Remoto [P2]: applyTagRetention con dryRun=false aborta si un tag retenido falta en el remoto', async () => {
  const mockFetch: typeof fetch = async (input: RequestInfo | URL) => {
    const url = input.toString();

    if (url.includes('/git/matching-refs/tags')) {
      return new Response(
        JSON.stringify([
          { ref: 'refs/tags/v3.2.1', object: { sha: SHA_VALID_FALLBACK_A, type: 'commit' } },
          { ref: 'refs/tags/v3.2.0', object: { sha: SHA_VALID_FALLBACK_B, type: 'commit' } },
          { ref: 'refs/tags/v1.0.0', object: { sha: SHA_COMMIT_TARGET_5, type: 'commit' } },
        ]),
        { status: 200 },
      );
    }

    if (url.includes('/tags?')) {
      return new Response(
        JSON.stringify([
          { name: 'v3.2.1', commit: { sha: SHA_VALID_FALLBACK_A } }, // Retenido (último patch)
          { name: 'v3.2.0', commit: { sha: SHA_VALID_FALLBACK_B } }, // Candidato a purga (superado por v3.2.1)
          { name: 'v1.0.0', commit: { sha: SHA_COMMIT_TARGET_5 } }, // Retenido
        ]),
        { status: 200 },
      );
    }

    // La comprobación previa de integridad de v3.2.1 devuelve 404 (inconsistencia)
    if (url.includes('/git/ref/tags/v3.2.1')) {
      return new Response('Not Found', { status: 404 });
    }

    return new Response('Not Found', { status: 404 });
  };

  await assert.rejects(
    async () => {
      await applyTagRetention({
        token: 'valid-test-token',
        owner: 'rocapellino',
        repo: 'pokedex',
        dryRun: false,
        fetchFn: mockFetch,
        protectedTags: new Map(),
      });
    },
    {
      name: 'Error',
      message:
        /Inconsistencia crítica: El tag retenido v3.2.1 no se encontró en el remoto. Abortando purga por seguridad./,
    },
  );
});

test('🏷️ Remoto [P1]: applyTagRetention aborta si un tag anotado a purgar muta su refSha aunque preserve el commit', async () => {
  let deleteCalled = false;
  const mockFetch: typeof fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    if (init?.method === 'DELETE') {
      deleteCalled = true;
      return new Response(null, { status: 204 });
    }
    const url = input.toString();

    // 1. matching-refs enriquece el inventario inicial con refSha original
    if (url.includes('/git/matching-refs/tags')) {
      return new Response(
        JSON.stringify([
          { ref: 'refs/tags/v3.2.1', object: { sha: SHA_COMMIT_LIGHTWEIGHT_3, type: 'commit' } },
          { ref: 'refs/tags/v3.2.0', object: { sha: SHA_TAG_ANNOTATED_1, type: 'tag' } },
        ]),
        { status: 200 },
      );
    }

    // 2. Inventario: v3.2.1 (retiene), v3.2.0 (purga)
    if (url.includes('/tags?')) {
      return new Response(
        JSON.stringify([
          { name: 'v3.2.1', commit: { sha: SHA_COMMIT_LIGHTWEIGHT_3 } },
          { name: 'v3.2.0', commit: { sha: SHA_COMMIT_TARGET_2 } },
        ]),
        { status: 200 },
      );
    }

    // 3. Verificación de integridad de v3.2.1
    if (url.includes('/git/ref/tags/v3.2.1')) {
      return new Response(
        JSON.stringify({
          ref: 'refs/tags/v3.2.1',
          object: { sha: SHA_COMMIT_LIGHTWEIGHT_3, type: 'commit' },
        }),
        { status: 200 },
      );
    }

    // 4. Verificación previa de v3.2.0: el commit sigue siendo SHA_COMMIT_TARGET_2,
    // pero el refSha mutó a SHA_TAG_MUTATED_7
    if (url.includes('/git/ref/tags/v3.2.0')) {
      return new Response(
        JSON.stringify({
          ref: 'refs/tags/v3.2.0',
          object: { sha: SHA_TAG_MUTATED_7, type: 'tag' },
        }),
        { status: 200 },
      );
    }

    if (url.includes(`/git/tags/${SHA_TAG_MUTATED_7}`)) {
      return new Response(
        JSON.stringify({
          sha: SHA_TAG_MUTATED_7,
          object: { sha: SHA_COMMIT_TARGET_2, type: 'commit' },
        }),
        { status: 200 },
      );
    }

    return new Response('Not Found', { status: 404 });
  };

  await assert.rejects(
    async () => {
      await applyTagRetention({
        token: 'valid-test-token',
        owner: 'rocapellino',
        repo: 'pokedex',
        dryRun: false,
        fetchFn: mockFetch,
        protectedTags: new Map(),
      });
    },
    {
      name: 'Error',
      message:
        /Conflicto concurrente en tag v3.2.0: el SHA de la referencia remota .* difiere del objeto evaluado en el inventario inicial/,
    },
  );

  assert.equal(deleteCalled, false, 'DELETE nunca debe ejecutarse ante mutación del objeto tag anotado');
});

test('🏷️ Remoto [P2]: applyTagRetention con dryRun=false aborta si un tag retenido muta de commit en el remoto', async () => {
  const mockFetch: typeof fetch = async (input: RequestInfo | URL) => {
    const url = input.toString();

    if (url.includes('/git/matching-refs/tags')) {
      return new Response(
        JSON.stringify([
          { ref: 'refs/tags/v3.2.1', object: { sha: SHA_VALID_FALLBACK_A, type: 'commit' } },
          { ref: 'refs/tags/v3.2.0', object: { sha: SHA_VALID_FALLBACK_B, type: 'commit' } },
        ]),
        { status: 200 },
      );
    }

    if (url.includes('/tags?')) {
      return new Response(
        JSON.stringify([
          { name: 'v3.2.1', commit: { sha: SHA_VALID_FALLBACK_A } }, // Retenido
          { name: 'v3.2.0', commit: { sha: SHA_VALID_FALLBACK_B } }, // A purgar
        ]),
        { status: 200 },
      );
    }

    // El tag retenido v3.2.1 ahora apunta a un commit distinto
    if (url.includes('/git/ref/tags/v3.2.1')) {
      return new Response(
        JSON.stringify({
          ref: 'refs/tags/v3.2.1',
          object: { sha: SHA_COMMIT_MUTATED_9, type: 'commit' },
        }),
        { status: 200 },
      );
    }

    return new Response('Not Found', { status: 404 });
  };

  await assert.rejects(
    async () => {
      await applyTagRetention({
        token: 'valid-test-token',
        owner: 'rocapellino',
        repo: 'pokedex',
        dryRun: false,
        fetchFn: mockFetch,
        protectedTags: new Map(),
      });
    },
    {
      name: 'Error',
      message: /Inconsistencia crítica: El tag retenido v3.2.1 mutó de commit en el remoto/,
    },
  );
});

test('🏷️ Remoto [P2]: applyTagRetention con dryRun=false aborta si un tag retenido muta de objeto de referencia', async () => {
  const mockFetch: typeof fetch = async (input: RequestInfo | URL) => {
    const url = input.toString();

    // Inventario inicial: v3.2.1 tiene objeto SHA_TAG_ANNOTATED_1
    if (url.includes('/git/matching-refs/tags')) {
      return new Response(
        JSON.stringify([
          { ref: 'refs/tags/v3.2.1', object: { sha: SHA_TAG_ANNOTATED_1, type: 'tag' } },
          { ref: 'refs/tags/v3.2.0', object: { sha: SHA_VALID_FALLBACK_B, type: 'commit' } },
        ]),
        { status: 200 },
      );
    }

    if (url.includes('/tags?')) {
      return new Response(
        JSON.stringify([
          { name: 'v3.2.1', commit: { sha: SHA_COMMIT_TARGET_2 } },
          { name: 'v3.2.0', commit: { sha: SHA_VALID_FALLBACK_B } },
        ]),
        { status: 200 },
      );
    }

    // Al verificar integridad: el tag retenido v3.2.1 ahora tiene refSha MUTATED_7
    if (url.includes('/git/ref/tags/v3.2.1')) {
      return new Response(
        JSON.stringify({
          ref: 'refs/tags/v3.2.1',
          object: { sha: SHA_TAG_MUTATED_7, type: 'tag' },
        }),
        { status: 200 },
      );
    }

    if (url.includes(`/git/tags/${SHA_TAG_MUTATED_7}`)) {
      return new Response(
        JSON.stringify({
          sha: SHA_TAG_MUTATED_7,
          object: { sha: SHA_COMMIT_TARGET_2, type: 'commit' },
        }),
        { status: 200 },
      );
    }

    return new Response('Not Found', { status: 404 });
  };

  await assert.rejects(
    async () => {
      await applyTagRetention({
        token: 'valid-test-token',
        owner: 'rocapellino',
        repo: 'pokedex',
        dryRun: false,
        fetchFn: mockFetch,
        protectedTags: new Map(),
      });
    },
    {
      name: 'Error',
      message: /Inconsistencia crítica: El tag retenido v3.2.1 mutó de objeto de referencia en el remoto/,
    },
  );
});
