/**
 * ==============================================================================
 * @pokedex/contracts - Contratos de Autenticación y Sesión
 * ==============================================================================
 */

export interface SessionInfo {
  authenticated?: boolean;
  expiresIn?: number;
  expires_in?: number;
  expiresAt?: number;
  role?: string;
}
