/**
 * ==============================================================================
 * tests/contracts/delivery/tag_retention_remote.test.ts
 *
 * Pruebas de contrato core para la API remota de retención de tags:
 *   - Desreferenciación y borrado seguro de tags anotados vs tags ligeros.
 *   - Verificación estricta de precondiciones SHA y rechazo de hashes inválidos.
 *
 * Suites hermanas:
 *   - tag_retention_remote_mutations.test.ts (dry-run y mutaciones concurrentes)
 *   - tag_retention_remote_enrich.test.ts (enrichTagsWithRemoteRefs y paginación)
 *   - tag_retention_remote_revalidation.test.ts (HTTP, frontera, revalidación y validación)
 * ==============================================================================
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deleteRemoteTag, fetchRemoteTagRef } from '../../../scripts/tag-retention.js';
import {
  SHA_COMMIT_LIGHTWEIGHT_3,
  SHA_COMMIT_MUTATED_9,
  SHA_COMMIT_TARGET_2,
  SHA_COMMIT_TARGET_5,
  SHA_TAG_ANNOTATED_1,
  SHA_TAG_ANNOTATED_4,
  SHA_TAG_MUTATED_7,
} from '../../helpers/tag-retention-fixtures.js';

test('🏷️ Remoto [P1]: fetchRemoteTagRef desreferencia tags anotados a su commit destino', async () => {
  const mockFetch: typeof fetch = async (input: RequestInfo | URL) => {
    const url = input.toString();

    // 1. Consulta de la referencia refs/tags/v3.0.0 (tag anotado)
    if (url.includes('/git/ref/tags/v3.0.0')) {
      return new Response(
        JSON.stringify({
          ref: 'refs/tags/v3.0.0',
          object: {
            sha: SHA_TAG_ANNOTATED_1,
            type: 'tag',
            url: `https://api.github.com/repos/rocapellino/pokedex/git/tags/${SHA_TAG_ANNOTATED_1}`,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    // 2. Consulta del objeto tag para resolver el commit SHA
    if (url.includes(`/git/tags/${SHA_TAG_ANNOTATED_1}`)) {
      return new Response(
        JSON.stringify({
          sha: SHA_TAG_ANNOTATED_1,
          object: {
            sha: SHA_COMMIT_TARGET_2,
            type: 'commit',
          },
          tag: 'v3.0.0',
          message: 'Release v3.0.0\n',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    return new Response('Not Found', { status: 404 });
  };

  const refDetail = await fetchRemoteTagRef('mock-token', 'rocapellino', 'pokedex', 'v3.0.0', mockFetch);

  assert.ok(refDetail, 'Debe devolver el detalle de la referencia');
  assert.equal(refDetail.isAnnotated, true, 'Debe identificar el tag como anotado');
  assert.equal(refDetail.refSha, SHA_TAG_ANNOTATED_1);
  assert.equal(refDetail.targetCommitSha, SHA_COMMIT_TARGET_2);
});

test('🏷️ Remoto [P1]: fetchRemoteTagRef procesa tags ligeros sin llamadas secundarias innecesarias', async () => {
  let callCount = 0;
  const mockFetch: typeof fetch = async (input: RequestInfo | URL) => {
    callCount++;
    const url = input.toString();

    if (url.includes('/git/ref/tags/v2.1.0')) {
      return new Response(
        JSON.stringify({
          ref: 'refs/tags/v2.1.0',
          object: {
            sha: SHA_COMMIT_LIGHTWEIGHT_3,
            type: 'commit',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    return new Response('Not Found', { status: 404 });
  };

  const refDetail = await fetchRemoteTagRef('mock-token', 'rocapellino', 'pokedex', 'v2.1.0', mockFetch);

  assert.ok(refDetail);
  assert.equal(refDetail.isAnnotated, false, 'Tag ligero no es anotado');
  assert.equal(refDetail.refSha, SHA_COMMIT_LIGHTWEIGHT_3);
  assert.equal(refDetail.targetCommitSha, SHA_COMMIT_LIGHTWEIGHT_3);
  assert.equal(callCount, 1, 'Solo debe realizar una única consulta HTTP');
});

test('🏷️ Remoto [P1]: deleteRemoteTag permite borrar tags anotados cuando coinciden commitSha y refSha exactos', async () => {
  let deletedMethod: string | null = null;
  let deletedUrl: string | null = null;

  const mockFetch: typeof fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = input.toString();

    if (init?.method === 'DELETE') {
      deletedMethod = 'DELETE';
      deletedUrl = url;
      return new Response(null, { status: 204 });
    }

    if (url.includes('/git/ref/tags/v1.0.0')) {
      return new Response(
        JSON.stringify({
          ref: 'refs/tags/v1.0.0',
          object: {
            sha: SHA_TAG_ANNOTATED_4,
            type: 'tag',
          },
        }),
        { status: 200 },
      );
    }

    if (url.includes(`/git/tags/${SHA_TAG_ANNOTATED_4}`)) {
      return new Response(
        JSON.stringify({
          sha: SHA_TAG_ANNOTATED_4,
          object: {
            sha: SHA_COMMIT_TARGET_5,
            type: 'commit',
          },
        }),
        { status: 200 },
      );
    }

    return new Response('Not Found', { status: 404 });
  };

  const result = await deleteRemoteTag(
    'mock-token',
    'rocapellino',
    'pokedex',
    'v1.0.0',
    {
      commitSha: SHA_COMMIT_TARGET_5,
      refSha: SHA_TAG_ANNOTATED_4,
    },
    mockFetch,
  );

  assert.equal(result, true);
  assert.equal(deletedMethod, 'DELETE');
  const finalDeletedUrl = deletedUrl as unknown as string;
  assert.ok(typeof finalDeletedUrl === 'string' && finalDeletedUrl.includes('/git/refs/tags/v1.0.0'));
});

test('🏷️ Remoto [P1]: deleteRemoteTag detecta cuando un tag anotado muta de objeto tag aunque apunte al mismo commit', async () => {
  const mockFetch: typeof fetch = async (input: RequestInfo | URL) => {
    const url = input.toString();

    // La referencia ahora apunta a otro objeto tag
    if (url.includes('/git/ref/tags/v1.0.0')) {
      return new Response(
        JSON.stringify({
          ref: 'refs/tags/v1.0.0',
          object: {
            sha: SHA_TAG_MUTATED_7,
            type: 'tag',
          },
        }),
        { status: 200 },
      );
    }

    // Pero el commit destino sigue siendo el mismo commit original
    if (url.includes(`/git/tags/${SHA_TAG_MUTATED_7}`)) {
      return new Response(
        JSON.stringify({
          sha: SHA_TAG_MUTATED_7,
          object: {
            sha: SHA_COMMIT_TARGET_5,
            type: 'commit',
          },
        }),
        { status: 200 },
      );
    }

    return new Response('Not Found', { status: 404 });
  };

  // Se intenta borrar con el refSha original
  await assert.rejects(
    async () => {
      await deleteRemoteTag(
        'mock-token',
        'rocapellino',
        'pokedex',
        'v1.0.0',
        {
          commitSha: SHA_COMMIT_TARGET_5,
          refSha: SHA_TAG_ANNOTATED_4,
        },
        mockFetch,
      );
    },
    {
      name: 'Error',
      message: /Conflicto concurrente en tag v1.0.0: el SHA de la referencia .* difiere del esperado/,
    },
  );
});

test('🏷️ Remoto [P1]: deleteRemoteTag aborta si para un tag anotado no se suministra el refSha esperado', async () => {
  const mockFetch: typeof fetch = async (input: RequestInfo | URL) => {
    const url = input.toString();

    if (url.includes('/git/ref/tags/v1.0.0')) {
      return new Response(
        JSON.stringify({
          ref: 'refs/tags/v1.0.0',
          object: {
            sha: SHA_TAG_ANNOTATED_4,
            type: 'tag',
          },
        }),
        { status: 200 },
      );
    }

    if (url.includes(`/git/tags/${SHA_TAG_ANNOTATED_4}`)) {
      return new Response(
        JSON.stringify({
          sha: SHA_TAG_ANNOTATED_4,
          object: {
            sha: SHA_COMMIT_TARGET_5,
            type: 'commit',
          },
        }),
        { status: 200 },
      );
    }

    return new Response('Not Found', { status: 404 });
  };

  // Solo se pasa commitSha sin refSha para un tag que en el remoto es anotado
  await assert.rejects(
    async () => {
      await deleteRemoteTag(
        'mock-token',
        'rocapellino',
        'pokedex',
        'v1.0.0',
        {
          commitSha: SHA_COMMIT_TARGET_5,
        },
        mockFetch,
      );
    },
    {
      name: 'Error',
      message: /Precondición no fiable para tag anotado v1.0.0: se requiere el SHA de referencia/,
    },
  );
});

test('🏷️ Remoto [P2]: fetchRemoteTagRef falla con error explícito si el endpoint del objeto tag devuelve error', async () => {
  const mockFetch: typeof fetch = async (input: RequestInfo | URL) => {
    const url = input.toString();

    if (url.includes('/git/ref/tags/v1.0.0')) {
      return new Response(
        JSON.stringify({
          ref: 'refs/tags/v1.0.0',
          object: {
            sha: SHA_TAG_ANNOTATED_4,
            type: 'tag',
          },
        }),
        { status: 200 },
      );
    }

    // Falla la resolución del objeto tag con 500
    if (url.includes('/git/tags/')) {
      return new Response('Internal Server Error', { status: 500 });
    }

    return new Response('Not Found', { status: 404 });
  };

  await assert.rejects(
    async () => {
      await fetchRemoteTagRef('mock-token', 'rocapellino', 'pokedex', 'v1.0.0', mockFetch);
    },
    {
      name: 'Error',
      message: /Error 500 al resolver objeto tag anotado/,
    },
  );
});

test('🏷️ Remoto [P1]: deleteRemoteTag detecta mutaciones de SHA y aborta por seguridad (FAIL-CLOSED)', async () => {
  const mockFetch: typeof fetch = async (input: RequestInfo | URL) => {
    const url = input.toString();

    if (url.includes('/git/ref/tags/v1.0.0')) {
      return new Response(
        JSON.stringify({
          ref: 'refs/tags/v1.0.0',
          object: {
            sha: SHA_COMMIT_MUTATED_9,
            type: 'commit',
          },
        }),
        { status: 200 },
      );
    }

    return new Response('Not Found', { status: 404 });
  };

  await assert.rejects(
    async () => {
      await deleteRemoteTag(
        'mock-token',
        'rocapellino',
        'pokedex',
        'v1.0.0',
        {
          commitSha: SHA_COMMIT_TARGET_5,
        },
        mockFetch,
      );
    },
    {
      name: 'Error',
      message: /Conflicto concurrente en tag v1.0.0:/,
    },
  );
});

test('🏷️ Remoto [P1]: deleteRemoteTag rechaza prefijos y cadenas vacías o incompletas de SHA sin ejecutar DELETE', async () => {
  let deleteCalled = false;
  const mockFetch: typeof fetch = async (_input: RequestInfo | URL, init?: RequestInit) => {
    if (init?.method === 'DELETE') {
      deleteCalled = true;
      return new Response(null, { status: 204 });
    }
    return new Response(
      JSON.stringify({
        ref: 'refs/tags/v1.0.0',
        object: { sha: SHA_COMMIT_TARGET_5, type: 'commit' },
      }),
      { status: 200 },
    );
  };

  // 1. commitSha vacío
  await assert.rejects(
    async () => {
      await deleteRemoteTag('token', 'owner', 'repo', 'v1.0.0', { commitSha: '' }, mockFetch);
    },
    { name: 'Error', message: /commitSha \(''\) no es un hash de Git de 40 hex válido/ },
  );

  // 2. commitSha con prefijo corto (no 40 caracteres)
  await assert.rejects(
    async () => {
      await deleteRemoteTag('token', 'owner', 'repo', 'v1.0.0', { commitSha: '55555555' }, mockFetch);
    },
    { name: 'Error', message: /commitSha \('55555555'\) no es un hash de Git de 40 hex válido/ },
  );

  // 3. refSha con prefijo corto
  await assert.rejects(
    async () => {
      await deleteRemoteTag(
        'token',
        'owner',
        'repo',
        'v1.0.0',
        { commitSha: SHA_COMMIT_TARGET_5, refSha: '4444' },
        mockFetch,
      );
    },
    { name: 'Error', message: /refSha \('4444'\) no es un hash de Git de 40 hex válido/ },
  );

  assert.equal(deleteCalled, false, 'DELETE nunca debe ejecutarse ante SHAs incompletos o prefijos');
});

test('🏷️ Remoto [P2]: deleteRemoteTag exige precondición estructurada obligatoria y no ejecuta DELETE', async () => {
  let deleteCalled = false;
  const mockFetch: typeof fetch = async (_input: RequestInfo | URL, init?: RequestInit) => {
    if (init?.method === 'DELETE') {
      deleteCalled = true;
      return new Response(null, { status: 204 });
    }
    return new Response(
      JSON.stringify({
        ref: 'refs/tags/v1.0.0',
        object: { sha: SHA_COMMIT_TARGET_5, type: 'commit' },
      }),
      { status: 200 },
    );
  };

  await assert.rejects(
    async () => {
      // @ts-expect-error falta de parámetro intencional
      await deleteRemoteTag('token', 'owner', 'repo', 'v1.0.0', undefined, mockFetch);
    },
    {
      name: 'Error',
      message: /Precondición obligatoria ausente para tag v1.0.0/,
    },
  );

  assert.equal(deleteCalled, false, 'DELETE nunca debe ser llamado si falta la precondición');
});

test('🏷️ Remoto [P1]: fetchRemoteTagRef aborta si la API devuelve un SHA inválido o ausente', async () => {
  const mockFetchEmptySha: typeof fetch = async () => {
    return new Response(
      JSON.stringify({
        ref: 'refs/tags/v1.0.0',
        object: { sha: '', type: 'commit' },
      }),
      { status: 200 },
    );
  };

  await assert.rejects(
    async () => {
      await fetchRemoteTagRef('token', 'owner', 'repo', 'v1.0.0', mockFetchEmptySha);
    },
    {
      name: 'Error',
      message:
        /Estructura inválida o SHA malformado para refs\/tags\/v1.0.0: object.sha .* no es un hash de Git válido/,
    },
  );
});
