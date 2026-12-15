import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { api, nextClientIp, randomSecret, startApp, type RunningApp } from '../helpers/http-app.js';

const AI_KEY = randomSecret('ai');
const ADMIN_KEY = randomSecret('admin');
const ENDPOINTS = ['/api/v1/ai/diagram', '/api/v1/ai/mock', '/api/v1/ai/image'] as const;

let server: RunningApp;
const saved: Record<string, string | undefined> = {};
const ENV_KEYS = ['AI_API_KEY', 'ADMIN_API_KEY', 'GEMINI_API_KEY'] as const;

before(async () => {
  for (const key of ENV_KEYS) saved[key] = process.env[key];
  process.env.AI_API_KEY = AI_KEY;
  process.env.ADMIN_API_KEY = ADMIN_KEY;
  // Sin GEMINI_API_KEY el servicio no llama a la red y responde con su fallback determinista.
  delete process.env.GEMINI_API_KEY;
  server = await startApp();
});

after(async () => {
  for (const key of ENV_KEYS) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
  await server.close();
});

// El limitador de IA admite 10 peticiones por minuto y por IP: cada test usa la suya.
const post = (path: string, json: unknown, headers: Record<string, string> = { 'x-api-key': AI_KEY }) =>
  api(server.baseUrl, path, { method: 'POST', json, headers, clientIp: nextClientIp() });

// ------------------------------------------------------------------------------
// Autenticación
// ------------------------------------------------------------------------------
test('🤖 IA: sin clave en la petición responde 401 en los tres endpoints', async () => {
  for (const path of ENDPOINTS) {
    const res = await post(path, { prompt: 'hola' }, {});
    assert.equal(res.status, 401, path);
    assert.match(res.body.detail, /se requiere clave/);
  }
});

test('🤖 IA: una clave incorrecta responde 401', async () => {
  const res = await post('/api/v1/ai/diagram', { prompt: 'hola' }, { 'x-api-key': 'incorrecta' });
  assert.equal(res.status, 401);
  assert.match(res.body.detail, /inválida/);
});

test('🤖 IA: sin AI_API_KEY en el servidor responde 503 aunque GEMINI_API_KEY exista (AUD-SEC-AI-002)', async () => {
  delete process.env.AI_API_KEY;
  process.env.GEMINI_API_KEY = 'gemini-provider-secret-do-not-accept';
  try {
    const res = await post('/api/v1/ai/diagram', { prompt: 'hola' }, { 'x-api-key': process.env.GEMINI_API_KEY });
    assert.equal(res.status, 503);
    assert.match(res.body.detail, /AI_API_KEY/);
  } finally {
    delete process.env.GEMINI_API_KEY;
    process.env.AI_API_KEY = AI_KEY;
  }
});

test('🤖 IA: la clave de administración también autoriza el acceso', async () => {
  const res = await post('/api/v1/ai/diagram', { prompt: 'hola' }, { 'x-api-key': ADMIN_KEY });
  assert.equal(res.status, 200);
});

// ------------------------------------------------------------------------------
// Validación del cuerpo
// ------------------------------------------------------------------------------
test('🤖 IA: un prompt ausente, vacío o no textual responde 400', async () => {
  for (const path of ENDPOINTS) {
    for (const body of [{}, { prompt: '' }, { prompt: '   ' }, { prompt: 42 }]) {
      const res = await post(path, body);
      assert.equal(res.status, 400, `${path} ${JSON.stringify(body)}`);
      assert.match(res.body.error, /prompt es requerido/);
    }
  }
});

// ------------------------------------------------------------------------------
// Respuestas (fallback determinista, sin red)
// ------------------------------------------------------------------------------
test('🤖 POST /ai/diagram: devuelve un diagrama Mermaid y normaliza un tipo desconocido a flowchart', async () => {
  const res = await post('/api/v1/ai/diagram', { prompt: 'flujo de login', diagram_type: 'sequence' });
  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.diagram_type, 'sequence');
  assert.match(res.body.mermaid_code, /graph|sequenceDiagram|flowchart/);

  const unknown = await post('/api/v1/ai/diagram', { prompt: 'flujo', diagram_type: 'inventado' });
  assert.equal(unknown.body.diagram_type, 'flowchart');
});

test('🤖 POST /ai/mock: devuelve la plantilla local con el prompt y normaliza un framework desconocido', async () => {
  const res = await post('/api/v1/ai/mock', { prompt: 'Tarjeta de Pikachu', framework: 'inventado' });
  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.framework, 'html/css');
  assert.match(res.body.html_code, /Tarjeta de Pikachu/);
});

// AUD-SEC-AI-001: la rama de IA sanea la salida con sanitizeAIHtml, pero la plantilla local (fallback, usada sin clave de
// Gemini o con el circuit breaker abierto) interpolaba el prompt como HTML sin escapar. El prompt es texto, no marcado.
test('🤖 POST /ai/mock: el prompt se inserta como texto escapado en la plantilla local (AUD-SEC-AI-001)', async () => {
  const payloads = [
    'Tarjeta <script>alert(1)</script>',
    'Tarjeta <img src=x onerror=alert(1)>',
    'Tarjeta </h3><iframe src="https://example.com"></iframe>',
    `Tarjeta " onmouseover="alert(1)`,
  ];
  for (const prompt of payloads) {
    const res = await post('/api/v1/ai/mock', { prompt });
    assert.equal(res.status, 200, prompt);

    // Se inspecciona el DOM resultante: el prompt debe quedar como texto del <h3> y no crear elementos ni atributos.
    const fragment = new JSDOM(res.body.html_code).window.document;
    const dangerous = fragment.querySelectorAll('script, img, iframe, object, embed');
    assert.equal(dangerous.length, 0, `el prompt no debe inyectar elementos: ${prompt}`);
    const withHandlers = [...fragment.querySelectorAll('*')].filter((el) =>
      el.getAttributeNames().some((name) => name.startsWith('on')),
    );
    assert.equal(withHandlers.length, 0, `el prompt no debe inyectar manejadores de eventos: ${prompt}`);

    const title = fragment.querySelector('h3');
    assert.equal(title?.children.length, 0, 'el título solo contiene texto');
    assert.match(title?.textContent ?? '', /Tarjeta/, 'el texto legítimo del prompt se conserva');
  }
});

test('🤖 POST /ai/mock: la plantilla local conserva la estructura propia y escapa los caracteres especiales del prompt', async () => {
  const res = await post('/api/v1/ai/mock', { prompt: `Rock & <Roll> "x" 'y'` });
  const html: string = res.body.html_code;
  assert.ok(html.includes('Rock &amp; &lt;Roll&gt; &quot;x&quot; &#39;y&#39;'), `prompt escapado en el <h3>: ${html}`);
  assert.match(html, /^<div class="pokemon-card"/, 'la plantilla propia no se altera');
  assert.equal((html.match(/<h3/g) ?? []).length, 1, 'el prompt no puede abrir ni cerrar elementos');
});

test('🤖 POST /ai/image: devuelve la imagen de fallback con la proporción pedida y rechaza aspect_ratio inválido (AUD-SEC-AI-002)', async () => {
  const res = await post('/api/v1/ai/image', { prompt: 'Pikachu', aspect_ratio: '16:9' });
  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.aspect_ratio, '16:9');
  assert.match(res.body.image_url, /^https:\/\//);

  const defaultRatio = await post('/api/v1/ai/image', { prompt: 'Pikachu' });
  assert.equal(defaultRatio.status, 200);
  assert.equal(defaultRatio.body.aspect_ratio, '1:1');

  for (const invalidRatio of ['99:1', { bad: true }, 'x'.repeat(200)]) {
    const invalid = await post('/api/v1/ai/image', { prompt: 'Pikachu', aspect_ratio: invalidRatio });
    assert.equal(invalid.status, 400, `aspect_ratio inválido debe responder 400: ${JSON.stringify(invalidRatio)}`);
  }
});

test('🤖 IA: la longitud del prompt se acota (la ruta a 1000 y sanitizePrompt a 500 caracteres)', async () => {
  const res = await post('/api/v1/ai/mock', { prompt: `${'a'.repeat(600)}ZZZ-FIN` });
  assert.equal(res.status, 200);
  assert.ok(!res.body.html_code.includes('ZZZ-FIN'), 'lo que excede el límite no debe llegar a la plantilla');
  const run = res.body.html_code.match(/a{10,}/)?.[0] ?? '';
  assert.ok(
    run.length > 0 && run.length <= 500,
    `el prompt efectivo debe tener como máximo 500 caracteres (${run.length})`,
  );
});

test('🤖 IA: el limitador corta con 429 tras 10 peticiones por minuto desde la misma IP', async () => {
  const ip = nextClientIp();
  const statuses: number[] = [];
  for (let i = 0; i < 12; i++) {
    const res = await api(server.baseUrl, '/api/v1/ai/image', {
      method: 'POST',
      json: { prompt: `p${i}` },
      headers: { 'x-api-key': AI_KEY },
      clientIp: ip,
    });
    statuses.push(res.status);
  }
  assert.ok(
    statuses.slice(0, 10).every((s) => s === 200),
    `las 10 primeras deben pasar: ${statuses}`,
  );
  assert.ok(
    statuses.slice(10).every((s) => s === 429),
    `la 11 y la 12 deben recibir 429: ${statuses}`,
  );
});
