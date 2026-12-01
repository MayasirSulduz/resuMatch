import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db';
import { requireAuth } from '../middleware/auth';
import { asyncHandler, HttpError } from '../middleware/errors';
import { ChatMsg, interviewTurn } from '../services/ai';
import { interviewLimit } from '../middleware/limits';

export const interviewRouter = Router();
interviewRouter.use(requireAuth);

interviewRouter.get('/sessions', asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT id, role_title AS "roleTitle", created_at AS "createdAt", jsonb_array_length(messages) AS "messageCount"
     FROM interview_sessions WHERE user_id=$1 ORDER BY created_at DESC LIMIT 20`, [req.userId]);
  res.json(rows);
}));

interviewRouter.get('/sessions/:id', asyncHandler(async (req, res) => {
  const { rows } = await query('SELECT id, role_title AS "roleTitle", messages FROM interview_sessions WHERE id=$1 AND user_id=$2', [req.params.id, req.userId]);
  if (!rows[0]) throw new HttpError(404, 'Session not found');
  res.json(rows[0]);
}));

async function context(userId: string, userJobId: string | null) {
  const resume = (await query('SELECT resume_text FROM profiles WHERE user_id=$1', [userId])).rows[0]?.resume_text as string | undefined;
  if (!userJobId) return { resume, company: undefined, jobDescription: undefined };
  const j = (await query('SELECT j.company, j.description FROM user_jobs uj JOIN jobs j ON j.id=uj.job_id WHERE uj.id=$1 AND uj.user_id=$2', [userJobId, userId])).rows[0];
  return { resume, company: j?.company as string | undefined, jobDescription: j?.description as string | undefined };
}

interviewRouter.post('/sessions', interviewLimit, asyncHandler(async (req, res) => {
  const body = z.object({ userJobId: z.string().uuid().nullable().optional(), roleTitle: z.string().trim().max(100).optional() }).parse(req.body);
  let roleTitle = body.roleTitle;
  if (body.userJobId) {
    const r = await query('SELECT j.title FROM user_jobs uj JOIN jobs j ON j.id=uj.job_id WHERE uj.id=$1 AND uj.user_id=$2', [body.userJobId, req.userId]);
    if (!r.rows[0]) throw new HttpError(404, 'Job not found');
    roleTitle = r.rows[0].title;
  }
  if (!roleTitle) throw new HttpError(400, 'Choose a job or enter a role to practice for');
  const ctx = await context(req.userId!, body.userJobId ?? null);
  const first = await interviewTurn({ roleTitle, ...ctx, history: [] });
  const messages: ChatMsg[] = [{ role: 'assistant', content: first }];
  const { rows } = await query(
    'INSERT INTO interview_sessions(user_id, user_job_id, role_title, messages) VALUES($1,$2,$3,$4) RETURNING id, role_title AS "roleTitle", messages',
    [req.userId, body.userJobId ?? null, roleTitle, JSON.stringify(messages)]);
  res.status(201).json(rows[0]);
}));

interviewRouter.post('/sessions/:id/message', interviewLimit, asyncHandler(async (req, res) => {
  const { message } = z.object({ message: z.string().trim().min(1).max(4000) }).parse(req.body);
  const { rows } = await query('SELECT role_title, user_job_id, messages FROM interview_sessions WHERE id=$1 AND user_id=$2', [req.params.id, req.userId]);
  const s = rows[0];
  if (!s) throw new HttpError(404, 'Session not found');
  const history: ChatMsg[] = [...s.messages, { role: 'user', content: message }];
  const ctx = await context(req.userId!, s.user_job_id);
  const reply = await interviewTurn({ roleTitle: s.role_title, ...ctx, history });
  history.push({ role: 'assistant', content: reply });
  await query('UPDATE interview_sessions SET messages=$2 WHERE id=$1', [req.params.id, JSON.stringify(history)]);
  res.json({ reply });
}));
