import { z } from 'zod';

export const AIMockupResponseSchema = z.object({
  html_code: z.string().max(65536, 'El código HTML generado supera el límite permitido de 64KB'),
  framework: z.string().max(50).optional(),
  explanation: z.string().max(1000).optional(),
});

const NAMED_ENTITIES: Record<string, string> = { colon: ':', tab: '\t', newline: '\n', amp: '&' };

/** Decodifica entidades HTML en atributos en 2 pasadas (omite `&lt;`/`&gt;` por `escapeHtml()`). */
function decodeHtmlEntitiesForAttr(input: string): string {
  const pass = (s: string) =>
    s.replace(/&#(\d+);?|&#x([0-9a-f]+);?|&(colon|tab|newline|amp);/gi, (m, d, h, n) => {
      if (n) return NAMED_ENTITIES[n.toLowerCase()];
      const cp = Number.parseInt(d ?? h, d ? 10 : 16);
      return cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : m;
    });
  return pass(pass(input));
}

/**
 * Sanitiza y valida estructuralmente fragmentos HTML generados por modelos de IA.
 * Neutraliza vectores ejecutables (<script>, eventos inline on*, esquemas javascript/vbscript, iframes).
 */
export function sanitizeAIHtml(rawHtml: string): string {
  if (!rawHtml || typeof rawHtml !== 'string') return '';

  // 1. Limitar longitud máxima de salida (64KB)
  const trimmed = rawHtml.slice(0, 65536).trim();

  // 2. Rechazo explícito de etiquetas ejecutables y de incrustación
  if (/<script\b|<\/script/i.test(trimmed)) {
    console.warn('[AI Security] Salida de IA rechazada: contiene etiquetas <script>.');
    return '';
  }

  if (/<(?:iframe|object|embed|frame|frameset|applet|base|link|meta|style)\b/i.test(trimmed)) {
    console.warn('[AI Security] Salida de IA rechazada: contiene elementos incrustados no permitidos.');
    return '';
  }

  // 3. Rechazo explícito de pseudo-protocolos en atributos, incluyendo entidades HTML (AUD-SCR-TESTS-001)
  const decodedAttr = Array.from(decodeHtmlEntitiesForAttr(trimmed), (ch) =>
    ch.charCodeAt(0) > 0x1f && ch !== '\x7f' ? ch : '',
  ).join('');
  const pseudoProtoPattern =
    /(?:href|src|action|formaction|xlink:href)\s*=\s*(?:["']\s*)?(?:javascript|vbscript|data\s*:\s*(?:text\/html|image\/svg\+xml))/i;
  if (pseudoProtoPattern.test(trimmed) || pseudoProtoPattern.test(decodedAttr)) {
    console.warn('[AI Security] Salida de IA rechazada: contiene pseudo-protocolos peligrosos.');
    return '';
  }

  // 4. Rechazo explícito de manejadores de eventos en línea (onload, onerror, onclick, etc.)
  // Detecta eventos precedidos por espacios, tabulaciones, barras inclinadas (ej. <img/onload=) o comillas (AUD-SEC-INPUT-001)
  if (/(?:[\s/'"`]|[\t\n\r])on[a-z0-9_-]+\s*=/i.test(trimmed)) {
    console.warn('[AI Security] Salida de IA rechazada: contiene manejadores de eventos inline.');
    return '';
  }

  return trimmed;
}

/**
 * Escapa texto para insertarlo como contenido de un elemento HTML o como valor de atributo entre comillas.
 * El prompt del usuario es texto, no marcado: debe mostrarse tal cual y nunca abrir ni cerrar elementos.
 */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Sanitiza y neutraliza vectores comunes de Prompt Injection e intentos de manipulación de contexto.
 */
export function sanitizePrompt(rawPrompt: string, maxLength = 500): string {
  if (!rawPrompt || typeof rawPrompt !== 'string') return '';

  // 1. Limitar longitud máxima para prevenir DoS y agotamiento desmedido de tokens
  let cleaned = rawPrompt.slice(0, maxLength);

  // 2. Neutralizar bloques de código markdown que intenten cerrar delimitadores
  cleaned = cleaned.replace(/```/g, "'''");

  // 3. Neutralizar prefijos comunes de suplantación de roles LLM
  cleaned = cleaned.replace(/\b(system|assistant|human|user)\s*:/gi, '[role_removed]:');

  // 4. Neutralizar frases de jailbreak / desobediencia de instrucciones
  cleaned = cleaned.replace(
    /\b(ignore|forget|disregard)\s+(all\s+)?(previous|prior|above)\s+(instructions|prompts|rules)/gi,
    '[instruccion_neutralizada]',
  );

  return cleaned.trim();
}
