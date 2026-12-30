/**
 * Pruebas de contrato para enrichTagsWithRemoteRefs: paginación múltiple,
 * modo strict FAIL-CLOSED, inconsistencia bidireccional y referencias malformadas.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyTagRetention, enrichTagsWithRemoteRefs, type GitTagRef } from '../../../scripts/tag-retention.js';
import {
  SHA_COMMIT_LIGHTWEIGHT_3,
  SHA_COMMIT_TARGET_2,
  SHA_TAG_ANNOTATED_1,
  SHA_VALID_FALLBACK_A,
  SHA_VALID_FALLBACK_B,
} from '../../helpers/tag-retention-fixtures.js';

test('🏷️ Remoto [P1]: enrichTagsWithRemoteRefs captura refSha de matching-refs y se degrada de forma segura', async () => {
  const mockFetchSuccess: typeof fetch = async () => {
    return new Response(
      JSON.stringify([
        { ref: 'refs/tags/v1.0.0', object: { sha: SHA_TAG_ANNOTATED_1, type: 'tag' } },
        { ref: 'refs/tags/v2.0.0', object: { sha: SHA_COMMIT_TARGET_2, type: 'commit' } },
      ]),
      { status: 200 },
    );
  };

  const tags: GitTagRef[] = [
    { name: 'v1.0.0', sha: SHA_COMMIT_TARGET_2 },
    { name: 'v2.0.0', sha: SHA_COMMIT_TARGET_2 },
    { name: 'v3.0.0', sha: SHA_COMMIT_TARGET_2 },
  ];

  await enrichTagsWithRemoteRefs('token', 'rocapellino', 'pokedex', tags, mockFetchSuccess);

  assert.equal(tags[0].refSha, SHA_TAG_ANNOTATED_1);
  assert.equal(tags[0].isAnnotated, true);
  assert.equal(tags[1].refSha, SHA_COMMIT_TARGET_2);
  assert.equal(tags[1].isAnnotated, false);
  assert.equal(tags[2].refSha, undefined);

  // Degradación segura ante error HTTP en modo no estricto
  const mockFetchError: typeof fetch = async () => {
    return new Response('Internal Server Error', { status: 500 });
  };
  await assert.doesNotReject(async () => {
    await enrichTagsWithRemoteRefs('token', 'rocapellino', 'pokedex', tags, mockFetchError);
  });
});

test('🏷️ Remoto [P1]: enrichTagsWithRemoteRefs con strict=true aborta ante error HTTP y nunca ejecuta DELETE', async () => {
  let deleteCalled = false;
  const mockFetch: typeof fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    if (init?.method === 'DELETE') {
      deleteCalled = true;
      return new Response(null, { status: 204 });
    }
    const url = input.toString();

    // 1. matching-refs falla con 500
    if (url.includes('/git/matching-refs/tags')) {
      return new Response('Internal Server Error', { status: 500 });
    }

    // 2. tags devuelve inventario
    if (url.includes('/tags?')) {
      return new Response(
        JSON.stringify([
          { name: 'v3.2.1', commit: { sha: SHA_COMMIT_LIGHTWEIGHT_3 } },
          { name: 'v3.2.0', commit: { sha: SHA_COMMIT_TARGET_2 } },
        ]),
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
      message: /Fallo crítico en enriquecimiento de referencias remotas: Error 500 al consultar matching-refs/,
    },
  );

  assert.equal(deleteCalled, false, 'El método DELETE nunca debe ejecutarse ante fallo en matching-refs');
});

test('🏷️ Remoto [P1]: enrichTagsWithRemoteRefs con strict=true aborta si un tag del inventario falta en matching-refs y nunca ejecuta DELETE', async () => {
  let deleteCalled = false;
  const mockFetch: typeof fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    if (init?.method === 'DELETE') {
      deleteCalled = true;
      return new Response(null, { status: 204 });
    }
    const url = input.toString();

    // 1. matching-refs devuelve SOLO v3.2.1 (falta v3.2.0)
    if (url.includes('/git/matching-refs/tags')) {
      return new Response(
        JSON.stringify([{ ref: 'refs/tags/v3.2.1', object: { sha: SHA_COMMIT_LIGHTWEIGHT_3, type: 'commit' } }]),
        { status: 200 },
      );
    }

    // 2. tags devuelve v3.2.1 y v3.2.0
    if (url.includes('/tags?')) {
      return new Response(
        JSON.stringify([
          { name: 'v3.2.1', commit: { sha: SHA_COMMIT_LIGHTWEIGHT_3 } },
          { name: 'v3.2.0', commit: { sha: SHA_COMMIT_TARGET_2 } },
        ]),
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
      message: /Inventario incompleto: el tag v3.2.0 no se encontró en las referencias remotas de GitHub/,
    },
  );

  assert.equal(deleteCalled, false, 'El método DELETE nunca debe ejecutarse ante inventario incompleto');
});

test('🏷️ Remoto [P1]: enrichTagsWithRemoteRefs soporta paginación múltiple y acumula referencias de varias páginas', async () => {
  const mockFetchPaged: typeof fetch = async (input: RequestInfo | URL) => {
    const url = input.toString();
    const pageMatch = url.match(/[?&]page=(\d+)/);
    const page = pageMatch ? parseInt(pageMatch[1], 10) : 1;

    if (page === 1) {
      return new Response(
        JSON.stringify([{ ref: 'refs/tags/v1.0.0', object: { sha: SHA_TAG_ANNOTATED_1, type: 'tag' } }]),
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
        JSON.stringify([{ ref: 'refs/tags/v2.0.0', object: { sha: SHA_COMMIT_TARGET_2, type: 'commit' } }]),
        { status: 200 },
      );
    }

    return new Response(JSON.stringify([]), { status: 200 });
  };

  const tags: GitTagRef[] = [
    { name: 'v1.0.0', sha: SHA_COMMIT_TARGET_2 },
    { name: 'v2.0.0', sha: SHA_COMMIT_TARGET_2 },
  ];

  await enrichTagsWithRemoteRefs('token', 'rocapellino', 'pokedex', tags, {
    fetchFn: mockFetchPaged,
    strict: true,
  });

  assert.equal(tags[0].refSha, SHA_TAG_ANNOTATED_1);
  assert.equal(tags[0].isAnnotated, true);
  assert.equal(tags[1].refSha, SHA_COMMIT_TARGET_2);
  assert.equal(tags[1].isAnnotated, false);
});

test('🏷️ Remoto [P1]: enrichTagsWithRemoteRefs aborta de forma FAIL-CLOSED si se supera maxPages', async () => {
  const mockFetchInfinite: typeof fetch = async (input: RequestInfo | URL) => {
    const url = input.toString();
    const pageMatch = url.match(/[?&]page=(\d+)/);
    const page = pageMatch ? parseInt(pageMatch[1], 10) : 1;

    return new Response(
      JSON.stringify([{ ref: `refs/tags/v${page}.0.0`, object: { sha: SHA_COMMIT_TARGET_2, type: 'commit' } }]),
      {
        status: 200,
        headers: {
          Link: `<https://api.github.com/repos/rocapellino/pokedex/git/matching-refs/tags?page=${page + 1}>; rel="next"`,
        },
      },
    );
  };

  const tags: GitTagRef[] = [{ name: 'v1.0.0', sha: SHA_COMMIT_TARGET_2 }];

  await assert.rejects(
    async () => {
      await enrichTagsWithRemoteRefs('token', 'rocapellino', 'pokedex', tags, {
        fetchFn: mockFetchInfinite,
        maxPages: 2,
        perPage: 1,
        strict: true,
      });
    },
    {
      name: 'Error',
      message: /Límite de seguridad superado en matching-refs: el repositorio contiene más de 2 referencias/,
    },
  );
});

test('🏷️ Remoto [P1]: enrichTagsWithRemoteRefs aborta de forma FAIL-CLOSED si matching-refs contiene referencias no existentes en el inventario inicial (inconsistencia bidireccional)', async () => {
  const mockFetchExtraneous: typeof fetch = async () => {
    return new Response(
      JSON.stringify([
        { ref: 'refs/tags/v1.0.0', object: { sha: SHA_COMMIT_TARGET_2, type: 'commit' } },
        { ref: 'refs/tags/v1.1.0', object: { sha: SHA_COMMIT_TARGET_2, type: 'commit' } }, // Referencia extra no presente en tags
      ]),
      { status: 200 },
    );
  };

  const tags: GitTagRef[] = [{ name: 'v1.0.0', sha: SHA_COMMIT_TARGET_2 }];

  await assert.rejects(
    async () => {
      await enrichTagsWithRemoteRefs('token', 'rocapellino', 'pokedex', tags, {
        fetchFn: mockFetchExtraneous,
        strict: true,
      });
    },
    {
      name: 'Error',
      message:
        /Inconsistencia bidireccional de inventario: se detectaron 1 referencias remotas en matching-refs que no existían en el inventario inicial/,
    },
  );
});

test('🏷️ Remoto [P1]: enrichTagsWithRemoteRefs con strict=true aborta ante referencia malformada con object.sha ausente o inválido (FAIL-CLOSED)', async () => {
  const mockFetchMalformedSha: typeof fetch = async () => {
    return new Response(
      JSON.stringify([
        { ref: 'refs/tags/v1.0.0', object: { sha: SHA_COMMIT_TARGET_2, type: 'commit' } },
        { ref: 'refs/tags/v2.0.0', object: { sha: 'sha-invalido', type: 'commit' } },
      ]),
      { status: 200 },
    );
  };

  const tags: GitTagRef[] = [
    { name: 'v1.0.0', sha: SHA_COMMIT_TARGET_2 },
    { name: 'v2.0.0', sha: SHA_COMMIT_TARGET_2 },
  ];

  await assert.rejects(
    async () => {
      await enrichTagsWithRemoteRefs('token', 'rocapellino', 'pokedex', tags, {
        fetchFn: mockFetchMalformedSha,
        strict: true,
      });
    },
    {
      name: 'Error',
      message:
        /Fallo crítico en enriquecimiento de referencias remotas: Referencia remota inválida o malformada .* object.sha .* ausente o no es un hash de Git válido/,
    },
  );
});

test('🏷️ Remoto [P1]: enrichTagsWithRemoteRefs con strict=true aborta ante referencia con ref inválido o nombre vacío (FAIL-CLOSED)', async () => {
  const mockFetchMalformedRef: typeof fetch = async () => {
    return new Response(
      JSON.stringify([
        { ref: 'refs/tags/v1.0.0', object: { sha: SHA_COMMIT_TARGET_2, type: 'commit' } },
        { ref: 'refs/heads/feature', object: { sha: SHA_COMMIT_TARGET_2, type: 'commit' } },
      ]),
      { status: 200 },
    );
  };

  const tags: GitTagRef[] = [{ name: 'v1.0.0', sha: SHA_COMMIT_TARGET_2 }];

  await assert.rejects(
    async () => {
      await enrichTagsWithRemoteRefs('token', 'rocapellino', 'pokedex', tags, {
        fetchFn: mockFetchMalformedRef,
        strict: true,
      });
    },
    {
      name: 'Error',
      message:
        /Fallo crítico en enriquecimiento de referencias remotas: Referencia remota malformada .* 'ref' .* no tiene el formato esperado/,
    },
  );
});

test('🏷️ Remoto [P1]: applyTagRetention con dryRun=false nunca ejecuta DELETE si matching-refs contiene una referencia malformada', async () => {
  let deleteCalled = false;
  const mockFetch: typeof fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    if (init?.method === 'DELETE') {
      deleteCalled = true;
      return new Response(null, { status: 204 });
    }
    const url = input.toString();

    if (url.includes('/git/matching-refs/tags')) {
      return new Response(
        JSON.stringify([
          { ref: 'refs/tags/v3.2.1', object: { sha: SHA_VALID_FALLBACK_A, type: 'commit' } },
          { ref: 'refs/tags/v3.2.0', object: { sha: SHA_VALID_FALLBACK_B, type: 'commit' } },
          // Referencia adicional malformada sin SHA válido
          { ref: 'refs/tags/v9.9.9', object: { sha: 'corrupt-sha', type: 'commit' } },
        ]),
        { status: 200 },
      );
    }

    if (url.includes('/tags?')) {
      return new Response(
        JSON.stringify([
          { name: 'v3.2.1', commit: { sha: SHA_VALID_FALLBACK_A } },
          { name: 'v3.2.0', commit: { sha: SHA_VALID_FALLBACK_B } },
        ]),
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
      message: /Fallo crítico en enriquecimiento de referencias remotas: Referencia remota inválida o malformada/,
    },
  );

  assert.equal(deleteCalled, false, 'DELETE nunca debe ejecutarse ante respuestas malformadas en matching-refs');
});
