/**
 * ==============================================================================
 * @pokedex/contracts - Contratos de API REST y Paginación
 * ==============================================================================
 */

export interface ApiErrorResponse {
  error?: string;
  detail?: string;
  code?: string;
  message?: string;
  statusCode?: number;
  details?: unknown;
}

/** Respuesta de `GET /api/v1/version`: metadatos de release y estado de los almacenes. */
export interface ServiceVersionResponse {
  app: string;
  version: string;
  git_sha: string;
  node_version: string;
  uptime_seconds: number;
  environment: string;
  database: {
    engine: string;
    postgres_connected: boolean;
    postgres_version: string;
    redis_connected: boolean;
    mode: 'normal' | 'degraded';
  };
}
