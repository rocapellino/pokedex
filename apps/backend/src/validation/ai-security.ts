import { z } from 'zod';
import { logger } from '../utils/logger.js';

export const AIDiagramResponseSchema = z.object({
  mermaid_code: z.string().min(1).max(32768, 'El diagrama Mermaid supera el límite permitido'),
  diagram_type: z.string().max(64).optional(),
  explanation: z.string().max(1000).optional(),
});

export const AIMockupResponseSchema = z.object({
  html_code: z.string().max(65536, 'El código HTML generado supera el límite permitido de 64KB'),
  framework: z.string().max(50).optional(),
  explanation: z.string().max(1000).optional(),
});

export const AI_DIAGRAM_RESPONSE_JSON_SCHEMA = z.toJSONSchema(AIDiagramResponseSchema);
export const AI_MOCKUP_RESPONSE_JSON_SCHEMA = z.toJSONSchema(AIMockupResponseSchema);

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

/** Sanitiza fragmentos HTML de IA rechazando scripts, embeds, pseudo-protocolos y eventos inline. */
export function sanitizeAIHtml(rawHtml: string): string {
  if (!rawHtml || typeof rawHtml !== 'string') return '';
  const trimmed = rawHtml.slice(0, 65536).trim();
  if (/<script\b|<\/script/i.test(trimmed)) {
    logger.warn('[AI Security] Salida de IA rechazada: contiene etiquetas <script>.');
    return '';
  }
  if (/<(?:iframe|object|embed|frame|frameset|applet|base|link|meta|style)\b/i.test(trimmed)) {
    logger.warn('[AI Security] Salida de IA rechazada: contiene elementos incrustados no permitidos.');
    return '';
  }
  // AUD-SCR-TESTS-001: neutraliza pseudo-protocolos también codificados con entidades HTML
  const decodedAttr = Array.from(decodeHtmlEntitiesForAttr(trimmed), (ch) =>
    ch.charCodeAt(0) > 0x1f && ch !== '\x7f' ? ch : '',
  ).join('');
  const pseudoProtoPattern =
    /(?:href|src|action|formaction|xlink:href)\s*=\s*(?:["'`]\s*)?(?:javascript|vbscript|data\s*:\s*(?:text\/html|image\/svg\+xml))/i;
  if (pseudoProtoPattern.test(trimmed) || pseudoProtoPattern.test(decodedAttr)) {
    logger.warn('[AI Security] Salida de IA rechazada: contiene pseudo-protocolos peligrosos.');
    return '';
  }
  // AUD-SEC-INPUT-001: detecta eventos inline precedidos por espacio, tab, barra o comilla
  if (/(?:[\s/'"`]|[\t\n\r])on[a-z0-9_-]+\s*=/i.test(trimmed)) {
    logger.warn('[AI Security] Salida de IA rechazada: contiene manejadores de eventos inline.');
    return '';
  }
  return trimmed;
}

/** Escapa texto para contenido HTML o valores de atributos entre comillas. */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Sanitiza vectores de Prompt Injection y suplantación de roles LLM. */
export function sanitizePrompt(rawPrompt: string, maxLength = 500): string {
  if (!rawPrompt || typeof rawPrompt !== 'string') return '';
  let cleaned = rawPrompt.slice(0, maxLength);
  cleaned = cleaned.replace(/```/g, "'''");
  cleaned = cleaned.replace(/\b(system|assistant|human|user)\s*:/gi, '[role_removed]:');
  cleaned = cleaned.replace(
    /\b(ignore|forget|disregard)\s+(all\s+)?(previous|prior|above)\s+(instructions|prompts|rules)/gi,
    '[instruccion_neutralizada]',
  );
  return cleaned.trim();
}
