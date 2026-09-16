import { ConfigService } from '@nestjs/config';
import { CookieOptions, Response } from 'express';

export function cookieBase(config: ConfigService): CookieOptions {
  const sameSite = config.get<'lax' | 'strict' | 'none'>('COOKIE_SAMESITE', 'lax');
  const domain = config.get<string>('COOKIE_DOMAIN') || undefined;
  return {
    httpOnly: true,
    secure: config.get<boolean>('COOKIE_SECURE') === true || sameSite === 'none',
    sameSite,
    domain: domain || undefined,
    path: '/',
  };
}

export function setAuthCookies(
  res: Response,
  config: ConfigService,
  tokens: { access: string; refresh: string; csrf: string },
): void {
  const base = cookieBase(config);
  const accessName = config.get<string>('COOKIE_ACCESS', 'nc_access');
  const refreshName = config.get<string>('COOKIE_REFRESH', 'nc_refresh');
  const csrfName = config.get<string>('COOKIE_CSRF', 'nc_csrf');

  res.cookie(accessName, tokens.access, { ...base, maxAge: 15 * 60 * 1000 });
  res.cookie(refreshName, tokens.refresh, { ...base, maxAge: 7 * 24 * 60 * 60 * 1000 });
  // Readable by the SPA so it can echo X-CSRF-Token on mutating requests.
  res.cookie(csrfName, tokens.csrf, { ...base, httpOnly: false, maxAge: 7 * 24 * 60 * 60 * 1000 });
  // Also expose via header so the SPA can cache CSRF when document.cookie
  // cannot read a Domain=.nairacloud.xyz cookie (e.g. localhost → prod API).
  res.setHeader('X-CSRF-Token', tokens.csrf);
}

export function clearAuthCookies(res: Response, config: ConfigService): void {
  const base = cookieBase(config);
  for (const name of [
    config.get<string>('COOKIE_ACCESS', 'nc_access'),
    config.get<string>('COOKIE_REFRESH', 'nc_refresh'),
    config.get<string>('COOKIE_CSRF', 'nc_csrf'),
  ]) {
    res.clearCookie(name, { ...base, maxAge: 0 });
  }
}
