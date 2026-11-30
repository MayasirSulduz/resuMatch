import { Response, Router } from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { OAuth2Client } from 'google-auth-library';
import rateLimit from 'express-rate-limit';
import { query } from '../db';
import { config } from '../config';
import { readUserId, requireAuth } from '../middleware/auth';
import { asyncHandler, HttpError } from '../middleware/errors';
import { sendOtpEmail } from '../services/mail';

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

const emailBody = z.object({ email: z.string().email().transform((s) => s.toLowerCase()) });
const hashOtp = (email: string, otp: string) =>
  crypto.createHmac('sha256', config.jwtSecret).update(`${email}:${otp}`).digest('hex');
const sameHash = (a: string, b: string) => {
  const aa = Buffer.from(a);
  const bb = Buffer.from(b);
  return aa.length === bb.length && crypto.timingSafeEqual(aa, bb);
};

const otpLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: true, legacyHeaders: false });

authRouter.post('/forgot-password', otpLimit, asyncHandler(async (req, res) => {
  const { email } = emailBody.parse(req.body);
  const { rows } = await query<{ id: string }>('SELECT id FROM users WHERE email=$1', [email]);
  if (!rows[0]) {
    await bcrypt.hash('timing-guard', 8);
    return res.json({ ok: true });
  }
  const recent = await query<{ created_at: Date }>(
    'SELECT created_at FROM password_otps WHERE email=$1', [email]);
  if (recent.rows[0] && Date.now() - new Date(recent.rows[0].created_at).getTime() < 60_000)
    throw new HttpError(429, 'Please wait a minute before requesting another code');
  const otp = String(crypto.randomInt(100000, 1000000));
  await query(
    `INSERT INTO password_otps(email, otp_hash, expires_at, attempts, created_at)
     VALUES($1,$2, now() + interval '10 minutes', 0, now())
     ON CONFLICT (email) DO UPDATE SET otp_hash=$2, expires_at=now() + interval '10 minutes', attempts=0, created_at=now()`,
    [email, hashOtp(email, otp)],
  );
  try {
    await sendOtpEmail(email, otp);
  } catch (err) {
    await query('DELETE FROM password_otps WHERE email=$1', [email]);
    console.error('[mail]', err instanceof Error ? err.message : err);
    throw new HttpError(503, 'Could not send the reset code. Try again later.');
  }
  res.json({ ok: true });
}));

authRouter.post('/reset-password', otpLimit, asyncHandler(async (req, res) => {
  const body = z.object({
    email: z.string().email().transform((s) => s.toLowerCase()),
    otp: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code'),
    password: z.string().min(8, 'Password must be at least 8 characters').max(100),
  }).parse(req.body);
  const { rows } = await query<{ otp_hash: string; expires_at: Date; attempts: number }>(
    'SELECT otp_hash, expires_at, attempts FROM password_otps WHERE email=$1', [body.email]);
  const rec = rows[0];
  if (!rec || new Date(rec.expires_at) < new Date())
    throw new HttpError(400, 'That code is invalid or has expired');
  if (rec.attempts >= 5) throw new HttpError(429, 'Too many attempts. Request a new code.');
  if (!sameHash(rec.otp_hash, hashOtp(body.email, body.otp))) {
    await query('UPDATE password_otps SET attempts=attempts+1 WHERE email=$1', [body.email]);
    throw new HttpError(400, 'That code is invalid or has expired');
  }
  const user = await query<{ id: string }>('SELECT id FROM users WHERE email=$1', [body.email]);
  const id = user.rows[0]?.id;
  if (!id) throw new HttpError(400, 'That code is invalid or has expired');
  const hash = await bcrypt.hash(body.password, 12);
  await query('UPDATE users SET password_hash=$1 WHERE id=$2', [hash, id]);
  await query('DELETE FROM password_otps WHERE email=$1', [body.email]);
  issue(res, id);
  res.json(await publicUser(id));
}));

authRouter.post('/logout', (_req, res) => {
  res.clearCookie('token', { ...cookieOpts, maxAge: undefined });
  res.json({ ok: true });
});

authRouter.get('/session', asyncHandler(async (req, res) => {
  const id = readUserId(req);
  res.json({
    user: id ? (await publicUser(id) ?? null) : null,
    googleClientId: config.googleClientId || null,
  });
}));

authRouter.get('/me', requireAuth, asyncHandler(async (req, res) => {
  const u = await publicUser(req.userId!);
  if (!u) throw new HttpError(401, 'Account not found');
  res.json(u);
}));
