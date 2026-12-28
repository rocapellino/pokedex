import type { Config } from 'dompurify';

/**
 * Módulo de Sanitización DOM contra Ataques XSS.
 * Usa el Sanitizer API nativo (`Element.prototype.setHTML`) cuando está disponible
 * y carga `DOMPurify` de forma perezosa únicamente como fallback (Safari / jsdom).
 */

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

const HTML_ALLOWED_TAGS = [
  'article',
  'section',
  'header',
  'footer',
  'main',
  'nav',
  'aside',
  'div',
  'span',
  'p',
  'a',
  'b',
  'i',
  'strong',
  'em',
  'small',
  'code',
  'pre',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'ul',
  'ol',
  'li',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
  'button',
  'input',
  'select',
  'option',
  'label',
  'form',
  'img',
  'meter',
];

const SVG_ALLOWED_TAGS = ['svg', 'path', 'circle', 'line', 'polyline', 'rect'];

const ALLOWED_ATTR = [
  // NOTA DE SEGURIDAD: 'style' fue eliminado intencionalmente de esta lista.
  // La CSP activa (style-src 'self', sin unsafe-inline) bloquea estilos inline
  // a nivel de navegador. Mantener 'style' en DOMPurify crearía una dependencia
  // cruzada implícita: si la CSP se relaja en el futuro, el atributo quedaría
  // explotable como vector XSS (CSS injection). La defensa en profundidad requiere
  // que ambas capas sean independientemente seguras. (HAL-4, sept. 2026)
  'class',
  'id',
  'href',
  'target',
  'rel',
  'src',
  'alt',
  'title',
  'width',
  'height',
  'loading',
  'decoding',
  'fetchpriority',
  'min',
  'max',
  'low',
  'high',
  'optimum',
  'crossorigin',
  'data-id',
  'data-theme-val',
  'data-pokemon-id',
  'data-type',
  'data-evol-id',
  'data-mega-index',
  'data-edit-id',
  'data-delete-id',
  'data-close-modal',
  'data-close-auth',
  'data-close-crud',
  'data-close-delete',
  'type',
  'value',
  'placeholder',
  'disabled',
  'readonly',
  'checked',
  'viewBox',
  'fill',
  'stroke',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'd',
  'cx',
  'cy',
  'r',
  'x1',
  'y1',
  'x2',
  'y2',
  'xmlns',
  'role',
  'aria-label',
  'aria-labelledby',
  // Pestañas accesibles de megaevolución (atributos inertes: no ejecutan ni cargan nada)
  'aria-selected',
  'aria-controls',
  'aria-expanded',
  'aria-invalid',
  'aria-pressed',
  // Operabilidad con teclado: tarjetas, nodos de evolución y foco programático (atributos inertes)
  'aria-current',
  'aria-hidden',
  'tabindex',
  'hidden',
];

const SANITIZE_CONFIG: Config = {
  ALLOWED_TAGS: [...HTML_ALLOWED_TAGS, ...SVG_ALLOWED_TAGS],
  ALLOWED_ATTR,
  ALLOW_DATA_ATTR: true,
  FORCE_BODY: false,
};

export interface NativeSanitizerConfig {
  elements: Array<string | { name: string; namespace: string }>;
  attributes: string[];
}

export const NATIVE_SANITIZER_CONFIG: NativeSanitizerConfig = {
  elements: [...HTML_ALLOWED_TAGS, ...SVG_ALLOWED_TAGS.map((name) => ({ name, namespace: SVG_NAMESPACE }))],
  attributes: [...ALLOWED_ATTR],
};

export function supportsNativeSetHtml(): boolean {
  return typeof Element !== 'undefined' && 'setHTML' in Element.prototype;
}

let domPurifyInstance: typeof import('dompurify').default | null = null;
if (!supportsNativeSetHtml()) {
  const mod = await import('dompurify');
  domPurifyInstance = mod.default;
}

/**
 * Sanitiza una cadena HTML potencialmente maliciosa antes de insertarla en el DOM.
 */
export function sanitizeHtml(dirty: string): string {
  if (!dirty) return '';
  if (!domPurifyInstance) {
    throw new Error('DOMPurify no está cargado en un entorno con Sanitizer API nativo; use setHtml().');
  }
  const clean = domPurifyInstance.sanitize(dirty, SANITIZE_CONFIG);
  return typeof clean === 'string' ? clean : String(clean);
}

/**
 * Escapa texto plano para uso seguro en contextos donde no se permite HTML.
 */
export function escapeText(str: unknown): string {
  if (str == null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
    .replace(/`/g, '&#96;');
}
