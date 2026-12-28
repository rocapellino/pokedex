import { dom } from './mega_env.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html, setHtml, trustedHtml, type SafeHtml } from '../../apps/frontend/src/shared/html.js';
import { NATIVE_SANITIZER_CONFIG } from '../../apps/frontend/src/sanitizer.js';
import { IMG, SCRIPT } from './html_assertions.js';

void dom;

const holder = (): HTMLElement => document.createElement('div');

test('🧱 setHtml inserta un fragmento legítimo conservando su estructura', () => {
  const el = holder();
  setHtml(el, html`<ul>${['a', 'b'].map((t) => html`<li class="x">${t}</li>`)}</ul>`);
  assert.equal(el.querySelectorAll('li.x').length, 2);
});

test('🛡️ setHtml sanea aunque el fragmento se marque como confiable por error', () => {
  const el = holder();
  setHtml(el, trustedHtml(`<p>ok</p>${SCRIPT}${IMG}<a href="javascript:alert(1)" onclick="x()">l</a>`));
  assert.equal(el.querySelector('script'), null);
  assert.equal(el.querySelector('img')?.getAttribute('onerror') ?? null, null);
  assert.equal(el.querySelector('a')?.getAttribute('onclick') ?? null, null);
  assert.equal(el.querySelector('a')?.getAttribute('href') ?? null, null);
  assert.ok(el.querySelector('p'), 'el contenido seguro se conserva');
});

test('🛡️ setHtml escapa los datos interpolados y los deja como texto', () => {
  const el = holder();
  setHtml(el, html`<p>${IMG}</p>`);
  assert.equal(el.querySelector('img'), null);
  assert.equal(el.textContent, IMG);
});

test('🛡️ setHtml reemplaza el contenido anterior', () => {
  const el = holder();
  el.innerHTML = '<span>viejo</span>';
  setHtml(el, html`<b>nuevo</b>`);
  assert.equal(el.querySelector('span'), null);
  assert.equal(el.textContent, 'nuevo');
});

test('🧱 setHtml no acepta una cadena sin marcar (comprobado por el compilador)', () => {
  const el = holder();
  // @ts-expect-error una `string` no es `SafeHtml`: el tipo obliga a pasar por `html` o `trustedHtml`
  const attempt = (): void => setHtml(el, '<b>sin marcar</b>');
  assert.equal(typeof attempt, 'function');
});

test('🛡️ setHtml rechaza en ejecución lo que no sea SafeHtml (llamadas sin tipos)', () => {
  const el = holder();
  assert.throws(() => setHtml(el, '<b>x</b>' as unknown as SafeHtml), TypeError);
  assert.equal(el.innerHTML, '', 'no se inserta nada');
});

test('🛡️ setHtml usa Element.prototype.setHTML con NATIVE_SANITIZER_CONFIG cuando está disponible', () => {
  const el = holder();
  const calls: Array<{ raw: string; options: unknown }> = [];
  const original = (dom.window.Element.prototype as unknown as { setHTML?: unknown }).setHTML;
  Object.defineProperty(dom.window.Element.prototype, 'setHTML', {
    configurable: true,
    value(this: Element, raw: string, options?: unknown) {
      calls.push({ raw, options });
    },
  });

  try {
    setHtml(el, html`<p>ok</p>`);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].raw, '<p>ok</p>');
    assert.deepEqual(calls[0].options, { sanitizer: NATIVE_SANITIZER_CONFIG });
    assert.equal(el.innerHTML, '', 'no debe recurrir a innerHTML cuando existe setHTML nativo');
  } finally {
    if (original === undefined) {
      delete (dom.window.Element.prototype as unknown as { setHTML?: unknown }).setHTML;
    } else {
      Object.defineProperty(dom.window.Element.prototype, 'setHTML', { configurable: true, value: original });
    }
  }

  assert.ok(
    NATIVE_SANITIZER_CONFIG.elements.some(
      (entry) => typeof entry === 'object' && entry.name === 'svg' && entry.namespace === 'http://www.w3.org/2000/svg',
    ),
    'NATIVE_SANITIZER_CONFIG debe declarar elementos SVG con su namespace',
  );
  for (const attr of ['data-mega-index', 'data-edit-id', 'data-delete-id', 'aria-labelledby', 'aria-invalid']) {
    assert.ok(NATIVE_SANITIZER_CONFIG.attributes.includes(attr), `falta atributo ${attr} en NATIVE_SANITIZER_CONFIG`);
  }
});
