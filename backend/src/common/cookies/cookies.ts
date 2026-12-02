import type { CookieOptions, Response } from 'express';
import {
  ACCESS_TTL_SECONDS,
  REFRESH_TTL_SECONDS,
  getAccessCookie,
  getRefreshCookie,
  type AuthClient,
} from '../../app/auth/auth.constants';

const baseOptions = (): CookieOptions => ({
  httpOnly: true, // JavaScript in the browser can NOT read this cookie (protects against XSS theft)
  secure: process.env.NODE_ENV === 'production', // HTTPS only in production
  sameSite: 'lax', // not sent on cross-site POSTs (basic CSRF protection)
});

const refreshCookiePath = process.env.REFRESH_COOKIE_PATH ?? '/auth';

export function setAuthCookies(
  res: Response,
  tokens: { accessToken: string; refreshToken: string },
  client: AuthClient,
) {
  res.cookie(getAccessCookie(client), tokens.accessToken, {
    ...baseOptions(),
    path: '/', // sent with every request
    maxAge: ACCESS_TTL_SECONDS * 1000,
  });

  res.cookie(getRefreshCookie(client), tokens.refreshToken, {
    ...baseOptions(),
    path: refreshCookiePath, // only sent to /auth/* endpoints, so it travels as little as possible
    maxAge: REFRESH_TTL_SECONDS * 1000,
  });
}

export function clearAuthCookies(res: Response, client: AuthClient) {
  // The options (especially path) must match the ones used when setting the cookie
  res.clearCookie(getAccessCookie(client), { ...baseOptions(), path: '/' });
  res.clearCookie(getRefreshCookie(client), { ...baseOptions(), path: refreshCookiePath });
}
