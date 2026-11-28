import { Response, Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { OAuth2Client } from 'google-auth-library';
import { query } from '../db';
import { config } from '../config';
import { requireAuth } from '../middleware/auth';
import { asyncHandler, HttpError } from '../middleware/errors';

export const authRouter = Router();

const cookieOpts = {
  httpOnly: true,
  sameSite: (config.isProd ? 'none' : 'lax') as 'none' | 'lax',
  secure: config.isProd,
  maxAge: 7 * 24 * 3600 * 1000,
};
const issue = (res: Response, userId: string) =>
  res.cookie('token', jwt.sign({ sub: userId }, config.jwtSecret, { expiresIn: '7d' }), cookieOpts);

async function bootstrap(userId: string) {
  await query('INSERT INTO profiles(user_id) VALUES($1) ON CONFLICT DO NOTHING', [userId]);
  await query('INSERT INTO criteria(user_id) VALUES($1) ON CONFLICT DO NOTHING', [userId]);
}

async function publicUser(userId: string) {
  const { rows } = await query(
    `SELECT u.id, u.name, u.email, (p.resume_text IS NOT NULL) AS "hasResume",
            (COALESCE(array_length(c.titles,1),0) > 0) AS "hasCriteria"
     FROM users u LEFT JOIN profiles p ON p.user_id=u.id LEFT JOIN criteria c ON c.user_id=u.id WHERE u.id=$1`,
    [userId],
  );
  return rows[0];
}

authRouter.post('/signup', asyncHandler(async (req, res) => {
  const body = z.object({
    name: z.string().trim().min(1).max(80),
    email: z.string().email().transform((s) => s.toLowerCase()),
    password: z.string().min(8, 'Password must be at least 8 characters').max(100),
  }).parse(req.body);
  const exists = await query('SELECT 1 FROM users WHERE email=$1', [body.email]);
  if (exists.rowCount) throw new HttpError(409, 'An account with this email already exists');
  const hash = await bcrypt.hash(body.password, 12);
  const { rows } = await query<{ id: string }>(
    'INSERT INTO users(name,email,password_hash) VALUES($1,$2,$3) RETURNING id', [body.name, body.email, hash]);
  await bootstrap(rows[0].id);
  issue(res, rows[0].id);
  res.status(201).json(await publicUser(rows[0].id));
}));

authRouter.post('/login', asyncHandler(async (req, res) => {
  const body = z.object({ email: z.string().email().transform((s) => s.toLowerCase()), password: z.string().min(1) }).parse(req.body);
  const { rows } = await query('SELECT id, password_hash FROM users WHERE email=$1', [body.email]);
  const u = rows[0];
  if (!u?.password_hash || !(await bcrypt.compare(body.password, u.password_hash)))
    throw new HttpError(401, 'Incorrect email or password');
  issue(res, u.id);
  res.json(await publicUser(u.id));
}));

authRouter.post('/google', asyncHandler(async (req, res) => {
  if (!config.googleClientId) throw new HttpError(503, 'Google sign-in is not configured');
  const { credential } = z.object({ credential: z.string() }).parse(req.body);
  const ticket = await new OAuth2Client(config.googleClientId).verifyIdToken({ idToken: credential, audience: config.googleClientId });
  const p = ticket.getPayload();
  if (!p?.email || !p.sub) throw new HttpError(400, 'Google did not return an email address');
  const email = p.email.toLowerCase();
  const found = await query<{ id: string }>('SELECT id FROM users WHERE google_id=$1 OR email=$2', [p.sub, email]);
  let id = found.rows[0]?.id;
  if (id) await query('UPDATE users SET google_id=$1 WHERE id=$2', [p.sub, id]);
  else {
    const ins = await query<{ id: string }>('INSERT INTO users(name,email,google_id) VALUES($1,$2,$3) RETURNING id', [p.name || email.split('@')[0], email, p.sub]);
    id = ins.rows[0].id;
  }
  await bootstrap(id);
  issue(res, id);
  res.json(await publicUser(id));
}));

authRouter.post('/logout', (_req, res) => {
  res.clearCookie('token', { ...cookieOpts, maxAge: undefined });
  res.json({ ok: true });
});

authRouter.get('/me', requireAuth, asyncHandler(async (req, res) => {
  const u = await publicUser(req.userId!);
  if (!u) throw new HttpError(401, 'Account not found');
  res.json(u);
}));
