/**
 * Pruebas de contrato para errores HTTP, límites/fronteras de paginación,
 * revalidación global pre-borrado (revalidateGlobalRemoteInventory) y
 * validación estricta de enteros positivos (parseStrictPositiveInt).
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  applyTagRetention,
  deleteRemoteTag,
  enrichTagsWithRemoteRefs,
  fetchRemoteTagRef,
  fetchRemoteTags,
  parseStrictPositiveInt,
  revalidateGlobalRemoteInventory,
  type GitTagRef,
} from '../../../scripts/tag-retention.js';
import {
  SHA_COMMIT_TARGET_2,
  SHA_COMMIT_TARGET_5,
  SHA_VALID_FALLBACK_A,
  SHA_VALID_FALLBACK_B,
} from '../../helpers/tag-retention-fixtures.js';

test('🏷️ Remoto [P1]: fetchRemoteTags aborta de forma FAIL-CLOSED si se supera el límite de seguridad de páginas', async () => {
  const mockFetch: typeof fetch = async (input: RequestInfo | URL) => {
    const url = input.toString();
    const pageMatch = url.match(/page=(\d+)/);
    const page = pageMatch ? parseInt(pageMatch[1], 10) : 1;

    // Simular un lote de 2 items por página con link rel="next" y SHAs válidos
    return new Response(
      JSON.stringify([
        { name: `v1.${page}.0`, commit: { sha: SHA_VALID_FALLBACK_A } },
        { name: `v1.${page}.1`, commit: { sha: SHA_VALID_FALLBACK_B } },
      ]),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          Link: `<https://api.github.com/repos/rocapellino/pokedex/tags?page=${page + 1}>; rel="next"`,
        },
      },
    );
  };

  // Configurar límite en 2 páginas máximo
  await assert.rejects(
    async () => {
      await fetchRemoteTags('mock-token', 'rocapellino', 'pokedex', {
        maxPages: 2,
        perPage: 2,
        fetchFn: mockFetch,
      });
    },
    {
      name: 'Error',
      message:
        /Límite de seguridad superado: el repositorio contiene más de 4 tags \(2 páginas\)\. Detención de seguridad FAIL-CLOSED/,
    },
  );
});

test('🏷️ Remoto [P2]: fetchRemoteTags maneja errores HTTP 401/403 con mensajes claros', async () => {
  const mockFetch: typeof fetch = async () => {
    return new Response('Bad credentials', { status: 401 });
  };

  await assert.rejects(
    async () => {
      await fetchRemoteTags('bad-token', 'rocapellino', 'pokedex', { fetchFn: mockFetch });
    },
    {
      name: 'Error',
      message: /Error 401 al consultar tags de rocapellino\/pokedex: Bad credentials/,
    },
  );
});

test('🏷️ Remoto [P2]: fetchRemoteTagRef devuelve null de forma segura ante 404 (tag no existente)', async () => {
  const mockFetch: typeof fetch = async () => {
    return new Response('Not Found', { status: 404 });
  };

  const result = await fetchRemoteTagRef('mock-token', 'rocapellino', 'pokedex', 'v9.9.9', mockFetch);
  assert.equal(result, null);
});

test('🏷️ Remoto [P2]: deleteRemoteTag devuelve false si el tag ya no existe en el remoto', async () => {
  const mockFetch: typeof fetch = async () => {
    return new Response('Not Found', { status: 404 });
  };

  const result = await deleteRemoteTag(
    'mock-token',
    'rocapellino',
    'pokedex',
    'v9.9.9',
    {
      commitSha: SHA_COMMIT_TARGET_5,
    },
    mockFetch,
  );
  assert.equal(result, false);
});

test('🏷️ Remoto [P2]: deleteRemoteTag maneja fallos HTTP 500 del endpoint DELETE', async () => {
  const mockFetch: typeof fetch = async (_input: RequestInfo | URL, init?: RequestInit) => {
    if (init?.method === 'DELETE') {
      return new Response('Internal Server Error', { status: 500 });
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
      message: /Error 500 al eliminar refs\/tags\/v1.0.0: Internal Server Error/,
    },
  );
});

test('🏷️ Remoto [P1]: fetchRemoteTags y enrichTagsWithRemoteRefs completan con éxito cuando el inventario es exactamente igual al límite de páginas sin más resultados (prueba de frontera)', async () => {
  // Simular exactamente 2 páginas completas de 2 elementos = 4 tags en total, y la página 2 NO tiene rel="next"
  const mockBoundaryFetch: typeof fetch = async (input: RequestInfo | URL) => {
    const url = input.toString();
    const pageMatch = url.match(/[?&]page=(\d+)/);
    const page = pageMatch ? parseInt(pageMatch[1], 10) : 1;

    if (url.includes('/git/matching-refs/tags')) {
      if (page === 1) {
        return new Response(
          JSON.stringify([
            { ref: 'refs/tags/v1.0.0', object: { sha: SHA_COMMIT_TARGET_2, type: 'commit' } },
            { ref: 'refs/tags/v1.1.0', object: { sha: SHA_COMMIT_TARGET_2, type: 'commit' } },
          ]),
          {
            status: 200,
            headers: {
              Link: '<https://api.github.com/repos/rocapellino/pokedex/git/matching-refs/tags?page=2>; rel="next"',
            },
          },
        );
      }
      if (page === 2) {
        return new Response(
          JSON.stringify([
            { ref: 'refs/tags/v2.0.0', object: { sha: SHA_COMMIT_TARGET_2, type: 'commit' } },
            { ref: 'refs/tags/v2.1.0', object: { sha: SHA_COMMIT_TARGET_2, type: 'commit' } },
          ]),
          {
            status: 200,
            headers: {
              Link: '<https://api.github.com/repos/rocapellino/pokedex/git/matching-refs/tags?page=1>; rel="prev"',
            },
          },
        );
      }
      return new Response(JSON.stringify([]), { status: 200 });
    }

    // fetchRemoteTags
    if (page === 1) {
      return new Response(
        JSON.stringify([
          { name: 'v1.0.0', commit: { sha: SHA_COMMIT_TARGET_2 } },
          { name: 'v1.1.0', commit: { sha: SHA_COMMIT_TARGET_2 } },
        ]),
        {
          status: 200,
          headers: {
            Link: '<https://api.github.com/repos/rocapellino/pokedex/tags?page=2>; rel="next"',
          },
        },
      );
    }
    if (page === 2) {
      return new Response(
        JSON.stringify([
          { name: 'v2.0.0', commit: { sha: SHA_COMMIT_TARGET_2 } },
          { name: 'v2.1.0', commit: { sha: SHA_COMMIT_TARGET_2 } },
        ]),
        {
          status: 200,
          headers: {
            Link: '<https://api.github.com/repos/rocapellino/pokedex/tags?page=1>; rel="prev"',
          },
        },
      );
    }

    return new Response(JSON.stringify([]), { status: 200 });
  };

  const remoteTags = await fetchRemoteTags('token', 'rocapellino', 'pokedex', {
    fetchFn: mockBoundaryFetch,
    maxPages: 2,
    perPage: 2,
  });

  assert.equal(remoteTags.length, 4, 'Debe procesar exactamente 4 tags en el límite de frontera sin fallar');

  await enrichTagsWithRemoteRefs('token', 'rocapellino', 'pokedex', remoteTags, {
    fetchFn: mockBoundaryFetch,
    maxPages: 2,
    perPage: 2,
    strict: true,
  });

  assert.equal(
    remoteTags.every((t) => t.refSha === SHA_COMMIT_TARGET_2),
    true,
  );
});

test('🏷️ Remoto [P1]: revalidateGlobalRemoteInventory detecta alteraciones concurrentes del inventario global y aborta de forma FAIL-CLOSED', async () => {
  // Simular que en la revalidación el remoto devuelve un tag extra que no existía
  const mockFetchConcurrentChange: typeof fetch = async (input: RequestInfo | URL) => {
    const url = input.toString();

    if (url.includes('/git/matching-refs/tags')) {
      return new Response(
        JSON.stringify([
          { ref: 'refs/tags/v1.0.0', object: { sha: SHA_COMMIT_TARGET_2, type: 'commit' } },
          { ref: 'refs/tags/v2.0.0', object: { sha: SHA_COMMIT_TARGET_2, type: 'commit' } },
          // Tag nuevo publicado concurrentemente
          { ref: 'refs/tags/v3.0.0', object: { sha: SHA_COMMIT_TARGET_2, type: 'commit' } },
        ]),
        { status: 200 },
      );
    }

    if (url.includes('/tags?')) {
      return new Response(
        JSON.stringify([
          { name: 'v1.0.0', commit: { sha: SHA_COMMIT_TARGET_2 } },
          { name: 'v2.0.0', commit: { sha: SHA_COMMIT_TARGET_2 } },
          { name: 'v3.0.0', commit: { sha: SHA_COMMIT_TARGET_2 } },
        ]),
        { status: 200 },
      );
    }

    return new Response('Not Found', { status: 404 });
  };

  const expectedTags: GitTagRef[] = [
    { name: 'v1.0.0', sha: SHA_COMMIT_TARGET_2, refSha: SHA_COMMIT_TARGET_2 },
    { name: 'v2.0.0', sha: SHA_COMMIT_TARGET_2, refSha: SHA_COMMIT_TARGET_2 },
  ];

  await assert.rejects(
    async () => {
      await revalidateGlobalRemoteInventory('token', 'rocapellino', 'pokedex', expectedTags, {
        fetchFn: mockFetchConcurrentChange,
      });
    },
    {
      name: 'Error',
      message: /Inconsistencia concurrente en revalidación global: el número de tags remotos cambió de 2 a 3/,
    },
  );
});

test('🏷️ Remoto [P1]: applyTagRetention con dryRun=false ejecuta la revalidación global antes del primer borrado y aborta si el inventario mutó concurrentemente', async () => {
  let deleteCalled = false;
  let tagsCallsCount = 0;

  const mockFetch: typeof fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    if (init?.method === 'DELETE') {
      deleteCalled = true;
      return new Response(null, { status: 204 });
    }
    const url = input.toString();

    if (url.includes('/git/matching-refs/tags')) {
      if (tagsCallsCount === 1) {
        return new Response(
          JSON.stringify([
            { ref: 'refs/tags/v3.2.1', object: { sha: SHA_VALID_FALLBACK_A, type: 'commit' } },
            { ref: 'refs/tags/v3.2.0', object: { sha: SHA_VALID_FALLBACK_B, type: 'commit' } },
          ]),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify([
          { ref: 'refs/tags/v3.2.1', object: { sha: SHA_VALID_FALLBACK_A, type: 'commit' } },
          { ref: 'refs/tags/v3.2.0', object: { sha: SHA_VALID_FALLBACK_B, type: 'commit' } },
          { ref: 'refs/tags/v3.3.0', object: { sha: SHA_COMMIT_TARGET_2, type: 'commit' } },
        ]),
        { status: 200 },
      );
    }

    // Contador de llamadas a /tags? (inventario)
    if (url.includes('/tags?') && !url.includes('/git/')) {
      tagsCallsCount++;
      if (tagsCallsCount === 1) {
        // Primera consulta: inventario inicial (v3.2.1 retenido, v3.2.0 candidato a purga)
        return new Response(
          JSON.stringify([
            { name: 'v3.2.1', commit: { sha: SHA_VALID_FALLBACK_A } },
            { name: 'v3.2.0', commit: { sha: SHA_VALID_FALLBACK_B } },
          ]),
          { status: 200 },
        );
      }
      // Segunda consulta (revalidación global pre-borrado): apareció un nuevo tag v3.3.0 concurrentemente
      return new Response(
        JSON.stringify([
          { name: 'v3.2.1', commit: { sha: SHA_VALID_FALLBACK_A } },
          { name: 'v3.2.0', commit: { sha: SHA_VALID_FALLBACK_B } },
          { name: 'v3.3.0', commit: { sha: SHA_COMMIT_TARGET_2 } },
        ]),
        { status: 200 },
      );
    }

    // Precondiciones individuales para v3.2.1 y v3.2.0
    if (url.includes('/git/ref/tags/v3.2.1')) {
      return new Response(
        JSON.stringify({
          ref: 'refs/tags/v3.2.1',
          object: { sha: SHA_VALID_FALLBACK_A, type: 'commit' },
        }),
        { status: 200 },
      );
    }

    if (url.includes('/git/ref/tags/v3.2.0')) {
      return new Response(
        JSON.stringify({
          ref: 'refs/tags/v3.2.0',
          object: { sha: SHA_VALID_FALLBACK_B, type: 'commit' },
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
        /Inconsistencia concurrente en revalidación global: el número de tags remotos cambió de 2 a 3 inmediatamente antes de iniciar la purga/,
    },
  );

  assert.equal(
    deleteCalled,
    false,
    'DELETE nunca debe ejecutarse si la revalidación global detecta cambio concurrente',
  );
});

test('🏷️ Validación [P1]: parseStrictPositiveInt valida enteros positivos estrictos y rechaza valores malformados', () => {
  // Valores válidos
  assert.equal(parseStrictPositiveInt('1', '--major'), 1);
  assert.equal(parseStrictPositiveInt('30', '--max-pages'), 30);
  assert.equal(parseStrictPositiveInt(42, 'customParam'), 42);

  // Valores malformados con sufijos alfanuméricos (caso del hallazgo: '3abc')
  assert.throws(
    () => parseStrictPositiveInt('3abc', '--max-pages'),
    /Valor malformado para '--max-pages': '3abc' no es un entero positivo válido/,
  );

  // Decimales, negativos, cero y caracteres extraños
  assert.throws(() => parseStrictPositiveInt('3.14', '--minor'), /Valor malformado para '--minor'/);
  assert.throws(() => parseStrictPositiveInt('0', '--patch'), /Valor malformado para '--patch'/);
  assert.throws(() => parseStrictPositiveInt('-5', '--major'), /Valor malformado para '--major'/);
  assert.throws(() => parseStrictPositiveInt('', '--max-pages'), /Valor malformado para '--max-pages'/);
  assert.throws(() => parseStrictPositiveInt('abc', '--max-pages'), /Valor malformado para '--max-pages'/);
  assert.throws(() => parseStrictPositiveInt(null, '--max-pages'), /Valor inválido para '--max-pages'/);
});

test('🏷️ Validación [P1]: applyTagRetention rechaza valores no numéricos o malformados en maxPages y configuración jerárquica', async () => {
  await assert.rejects(
    async () => {
      await applyTagRetention({
        maxPages: '3abc' as unknown as number,
      });
    },
    {
      name: 'Error',
      message: /Valor malformado para 'options.maxPages': '3abc' no es un entero positivo válido/,
    },
  );

  await assert.rejects(
    async () => {
      await applyTagRetention({
        config: {
          keepMajorCount: 'invalid' as unknown as number,
        },
      });
    },
    {
      name: 'Error',
      message: /Valor malformado para 'config.keepMajorCount': 'invalid' no es un entero positivo válido/,
    },
  );
});
