import crypto from 'crypto';
import { NextFunction, Request, Response } from 'express';
import { config } from '../config';

const cookieName = 'csrf_token';
const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);

const cookieOptions = {
  httpOnly: false,
  sameSite: (config.isProd ? 'none' : 'lax') as 'none' | 'lax',
  secure: config.isProd,
  maxAge: 7 * 24 * 3600 * 1000,
};

function issueToken(res: Response) {
  const token = crypto.randomBytes(32).toString('base64url');
  res.cookie(cookieName, token, cookieOptions);
  return token;
}

export function csrfToken(_req: Request, res: Response) {
  res.json({ token: issueToken(res) });
}

/** Double-submit cookie protection for state-changing cookie-authenticated requests. */
export function csrfProtection(req: Request, res: Response, next: NextFunction) {
  if (safeMethods.has(req.method)) return next();
  const cookie = req.cookies?.[cookieName];
  const header = req.get('x-csrf-token');
  if (!cookie || !header || typeof cookie !== 'string' || !safeEqual(cookie, header)) {
    return res.status(403).json({ error: 'Invalid CSRF token. Refresh the page and try again.' });
  }
  next();
}

function safeEqual(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}
