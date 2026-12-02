import { getEnvNumber, getRequiredEnv } from '../../common/env/env.service';

export const ACCESS_TTL_SECONDS = getEnvNumber('ACCESS_TTL_SECONDS', 900);
export const REFRESH_TTL_SECONDS = getEnvNumber('REFRESH_TTL_SECONDS', 60 * 60 * 24 * 7);

export type AuthClient = 'user' | 'admin';

export function getAccessCookie(client: AuthClient): string {
  return client === 'admin' ? 'admin_access_token' : 'access_token';
}

export function getRefreshCookie(client: AuthClient): string {
  return client === 'admin' ? 'admin_refresh_token' : 'refresh_token';
}

export function getAuthClient(value: string | undefined): AuthClient {
  return value === 'admin' ? 'admin' : 'user';
}

/** Read a required secret, and fail loudly if it is missing. */
export function getSecret(name: 'JWT_ACCESS_SECRET' | 'JWT_REFRESH_SECRET'): string {
  return getRequiredEnv(name);
}

export interface JwtPayload {
  sub: string; // user id
  email?: string;
}
