import crypto from 'node:crypto';
import { BlockList, isIP } from 'node:net';
import type { Request, Response, NextFunction } from 'express';
import { verifySessionTokenDetailed } from '../services/auth.js';
import { isWritableStorageAvailable } from '../services/db.js';
import { logger } from '../utils/logger.js';

declare global {
  namespace Express {
    interface Request {
      authMechanism?: 'hmac_session_token' | 'master_api_key';
    }
  }
}

// Orígenes locales seguros permitidos por defecto en entorno de desarrollo
export const DEFAULT_DEV_CORS_ORIGINS = [
  'http://localhost:3000',
  'http://localhost:8080',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:8080',
];

export function getConfiguredCorsOrigins(): string[] | null {
  return process.env.CORS_ORIGINS
    ? process.env.CORS_ORIGINS.split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : null;
}

// ---------------------------------------------------------------------------
// Security: Verificación de Clave con Prevención de Timing Attacks
// ---------------------------------------------------------------------------
export function safeCompareKeys(provided: string, expected: string): boolean {
  if (!provided || !expected) return false;
  try {
    const bufProvided = Buffer.from(provided.trim(), 'utf8');
    const bufExpected = Buffer.from(expected.trim(), 'utf8');
    if (bufProvided.length !== bufExpected.length) {
      // Simular comparación de tiempo constante para prevenir timing attacks por discrepancia de longitud
      crypto.timingSafeEqual(bufExpected, bufExpected);
      return false;
    }
    return crypto.timingSafeEqual(bufProvided, bufExpected);
  } catch {
    return false;
  }
}

/**
 * Extrae exclusivamente tokens de sesión efímeros firmados con HMAC.
 */
export function extractSessionTokenFromRequest(req: Request): string {
  const authHeader = (req.headers.authorization || '') as string;
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }

  const cookieHeader = (req.headers.cookie || '') as string;
  if (cookieHeader) {
    const cookiePairs = cookieHeader.split(';').map((entry) => entry.trim());
    for (const pair of cookiePairs) {
      if (!pair) continue;
      const [name, ...rest] = pair.split('=');
      if (name === 'pokedex_admin_session') {
        const value = rest.join('=');
        try {
          return decodeURIComponent(value);
        } catch {
          return value;
        }
      }
    }
  }

  const sessionHeader = (req.headers['x-session-token'] || '') as string;
  if (sessionHeader) {
    return sessionHeader.trim();
  }
  return '';
}

export function buildSessionCookie(token: string, expiresInSeconds: number): string {
  const value = encodeURIComponent(token.trim());
  const secure = process.env.NODE_ENV === 'production' || process.env.SECURE_COOKIES === 'true';
  const maxAgeSeconds = Math.max(0, Math.floor(expiresInSeconds));
  const parts = [`pokedex_admin_session=${value}`, 'Path=/', `Max-Age=${maxAgeSeconds}`, 'HttpOnly', 'SameSite=Lax'];

  if (secure) {
    parts.push('Secure');
  }

  return parts.join('; ');
}

export function buildLogoutCookie(): string {
  return buildSessionCookie('', 0);
}

/**
 * Extrae exclusivamente claves de API maestras (X-API-Key o Basic/Custom auth).
 */
function extractApiKey(req: Request): string {
  const keyHeader = (req.headers['x-api-key'] || '') as string;
  if (keyHeader) {
    return keyHeader.trim();
  }
  const authHeader = (req.headers.authorization || '') as string;
  if (authHeader && !authHeader.startsWith('Bearer ')) {
    return authHeader.trim();
  }
  return '';
}

export function validateSessionCsrf(req: Request): { status: number; detail: string } | null {
  // Mitigación CSRF para mutaciones respaldadas por cookie de sesión (AUD-SEC-CSRF-001 / AUD-SEC-AUTHCSRF-001).
  // El token proviene de la cookie solo si no hay Bearer (extractSessionTokenFromRequest
  // prioriza la cabecera Authorization, que un sitio ajeno no puede fijar).
  const isMutative = ['POST', 'PUT', 'DELETE', 'PATCH'].includes(req.method);
  const hasBearer = String(req.headers.authorization || '').startsWith('Bearer ');
  const isCookieAuth = !hasBearer && Boolean(req.headers.cookie?.includes('pokedex_admin_session='));

  if (!isMutative || !isCookieAuth) {
    return null;
  }

  const originHeader = (req.headers.origin || req.headers.referer) as string | undefined;
  if (!originHeader) {
    logger.warn('Rechazo CSRF en operación administrativa: mutación por cookie sin Origin ni Referer', {
      path: req.path,
    });
    return {
      status: 403,
      detail: 'Cabecera Origin/Referer requerida para mutaciones administrativas mediante cookie (CSRF protection).',
    };
  }

  try {
    const originUrl = new URL(originHeader);
    const originHost = originUrl.origin;
    const isProduction = process.env.NODE_ENV === 'production';
    // En producción nunca caer en DEFAULT_DEV_CORS_ORIGINS si CORS_ORIGINS no está configurado (AUD-SEC-AUTHCSRF-001)
    const allowed = getConfiguredCorsOrigins() || (isProduction ? [] : DEFAULT_DEV_CORS_ORIGINS);
    // Igualdad exacta de host[:puerto] y esquema HTTPS obligatorio en producción
    // (AUD-SEC-APP-07): evita downgrades HTTP contra un mismo Host.
    const isSameHost =
      Boolean(req.headers.host) &&
      originUrl.host === req.headers.host &&
      (!isProduction || originUrl.protocol === 'https:');
    const isAllowed = allowed.includes(originHost) || isSameHost;
    if (!isAllowed) {
      logger.warn('Rechazo CSRF en operación administrativa: Origen no permitido', {
        origin: originHost,
        path: req.path,
      });
      return {
        status: 403,
        detail: 'Origen no autorizado para ejecutar mutaciones administrativas mediante cookie (CSRF protection).',
      };
    }
  } catch {
    return {
      status: 403,
      detail: 'Cabecera Origin/Referer inválida para operación administrativa.',
    };
  }

  return null;
}

async function tryAuthenticateSession(
  req: Request,
  res: Response,
  next: NextFunction,
  sessionToken: string,
): Promise<boolean> {
  const sessionCheck = await verifySessionTokenDetailed(sessionToken);
  if (sessionCheck.valid) {
    const csrfError = validateSessionCsrf(req);
    if (csrfError) {
      res.status(csrfError.status).json({ detail: csrfError.detail });
      return true;
    }
    req.authMechanism = 'hmac_session_token';
    next();
    return true;
  }

  // Fail-Closed: si el servicio distribuido de revocación está caído, rechazar con 503 por seguridad
  if (sessionCheck.reason === 'service_unavailable') {
    res.status(503).json({
      detail:
        'Servicio de autenticación distribuida temporalmente no disponible (Redis offline). Operación administrativa bloqueada por seguridad (Fail-Closed).',
    });
    return true;
  }

  return false;
}

export async function verifyAdmin(req: Request, res: Response, next: NextFunction) {
  const configuredKey = process.env.ADMIN_API_KEY;

  if (!configuredKey) {
    logger.warn('Intento de acceso a ruta protegida pero ADMIN_API_KEY no está configurada', { security: true });
    return res.status(503).json({
      detail: 'Servicio administrativo no disponible: ADMIN_API_KEY no configurada en el servidor.',
    });
  }

  const sessionToken = extractSessionTokenFromRequest(req);
  const apiKey = extractApiKey(req);

  if (!sessionToken && !apiKey) {
    return res.status(401).json({
      detail: 'Credencial de autenticación faltante en la cabecera X-API-Key / Authorization',
    });
  }

  // 1. Validar si se suministra un token de sesión firmado de corta duración
  if (sessionToken && (await tryAuthenticateSession(req, res, next, sessionToken))) {
    return;
  }

  // 2. Validar si es la API key maestra (retrocompatibilidad para scripts, pipelines de CI y curl)
  if (apiKey && safeCompareKeys(apiKey, configuredKey)) {
    req.authMechanism = 'master_api_key';
    if (process.env.NODE_ENV !== 'test') {
      const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
      logger.audit(`Acceso administrativo vía MASTER_API_KEY en ${req.method} ${req.path}`, {
        clientIp,
        method: req.method,
        path: req.path,
      });
    }
    return next();
  }

  return res.status(401).json({
    detail: 'Credencial de autenticación administrativa inválida o sesión expirada',
  });
}

export function requireWritableStorage(_req: Request, res: Response, next: NextFunction) {
  if (!isWritableStorageAvailable()) {
    return res.status(503).json({
      detail:
        'Almacenamiento persistente (PostgreSQL) no disponible. Operaciones de escritura suspendidas para prevenir pérdida de datos.',
    });
  }
  next();
}

export function verifyAIKey(req: Request, res: Response, next: NextFunction) {
  const expectedAiKey = process.env.AI_API_KEY;
  const configuredAdminKey = process.env.ADMIN_API_KEY;

  if (!expectedAiKey) {
    return res.status(503).json({
      detail: 'Servicio de IA no disponible: AI_API_KEY no configurada en el servidor.',
    });
  }

  const providedKey = extractApiKey(req);
  if (!providedKey) {
    return res.status(401).json({
      detail: 'Acceso no autorizado al servicio de IA: se requiere clave en X-API-Key / Authorization.',
    });
  }

  const isAiValid = safeCompareKeys(providedKey, expectedAiKey);
  const isAdminValid = configuredAdminKey ? safeCompareKeys(providedKey, configuredAdminKey) : false;

  if (isAiValid || isAdminValid) {
    return next();
  }

  return res.status(401).json({
    detail: 'Acceso no autorizado al servicio de IA: clave proporcionada inválida.',
  });
}

// ---------------------------------------------------------------------------
// Control de Acceso por IP para el Backoffice Administrativo
// ---------------------------------------------------------------------------
/**
 * Normaliza una IP: quita el prefijo IPv4-mapeado (`::ffff:10.0.0.1` → `10.0.0.1`)
 * que Node reporta en sockets de pila dual.
 */
function normalizeIp(ip: string): string {
  return ip.trim().replace(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i, '$1');
}

function registerAllowedIpEntry(blockList: BlockList, raw: string): void {
  const entry = normalizeIp(raw);
  const [address, prefix] = entry.split('/');
  const family = isIP(address);
  if (family === 0) {
    logger.warn('ADMIN_ALLOWED_IPS contiene una entrada inválida y se ignora', { entry: raw });
    return;
  }

  const type = family === 4 ? 'ipv4' : 'ipv6';
  if (prefix === undefined) {
    blockList.addAddress(address, type);
    return;
  }

  const bits = Number(prefix);
  const maxBits = family === 4 ? 32 : 128;
  if (!/^\d+$/.test(prefix) || bits > maxBits) {
    logger.warn('ADMIN_ALLOWED_IPS contiene un prefijo CIDR inválido y se ignora', { entry: raw });
    return;
  }

  blockList.addSubnet(address, bits, type);
}

/**
 * Indica si `clientIp` está autorizada por la lista de `ADMIN_ALLOWED_IPS`.
 * Cada entrada puede ser una IP exacta (`10.42.0.1`) o un rango CIDR (`10.42.0.0/16`,
 * `fd00::/8`). Las entradas inválidas se ignoran (fail-closed: nunca autorizan).
 * El loopback siempre está permitido.
 */
export function isAdminIpAllowed(clientIp: string, entries: string[]): boolean {
  const ip = normalizeIp(clientIp);
  if (!ip) return false;
  if (ip === '127.0.0.1' || ip === '::1') return true;

  const ipFamily = isIP(ip);
  if (ipFamily === 0) return false;

  const blockList = new BlockList();
  for (const raw of entries) {
    registerAllowedIpEntry(blockList, raw);
  }
  return blockList.check(ip, ipFamily === 4 ? 'ipv4' : 'ipv6');
}

export const adminIpRestricted = (req: Request, res: Response, next: NextFunction) => {
  const list = (process.env.ADMIN_ALLOWED_IPS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const isProduction = process.env.NODE_ENV === 'production';

  if (list.length > 0 || isProduction) {
    const clientIp = req.ip || req.socket.remoteAddress || '';
    if (!isAdminIpAllowed(clientIp, list)) {
      return res.status(403).json({ error: 'Acceso restringido: IP no autorizada para el panel de administración' });
    }
  }
  next();
};
