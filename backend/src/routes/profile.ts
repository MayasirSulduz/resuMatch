import { Router } from 'express';
import multer from 'multer';
import mammoth from 'mammoth';
import { z } from 'zod';
import { query, CRITERIA_COLS } from '../db';
import { requireAuth } from '../middleware/auth';
import { asyncHandler, HttpError } from '../middleware/errors';
import { logActivity } from '../services/sync';

// pdf-parse's index.js has a debug-mode quirk; import the library file directly.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const pdfParse = require('pdf-parse/lib/pdf-parse.js') as (b: Buffer) => Promise<{ text: string }>;

export const profileRouter = Router();
profileRouter.use(requireAuth);
const allowedMimeTypes = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'text/markdown',
]);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 5, parts: 6 },
  fileFilter: (_req, file, cb) => cb(null, allowedMimeTypes.has(file.mimetype)),
});

profileRouter.get('/', asyncHandler(async (req, res) => {
  const p = await query('SELECT resume_text AS "resumeText", resume_filename AS "resumeFilename", resume_updated_at AS "resumeUpdatedAt" FROM profiles WHERE user_id=$1', [req.userId]);
  const c = await query(`SELECT ${CRITERIA_COLS} FROM criteria WHERE user_id=$1`, [req.userId]);
  res.json({ ...p.rows[0], criteria: c.rows[0] });
}));

async function saveResume(userId: string, text: string, filename: string) {
  const clean = text.replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim();
  if (clean.length < 100) throw new HttpError(400, 'That resume looks too short or unreadable. Try a text-based PDF/DOCX or paste the text.');
  if (clean.length > 40_000) throw new HttpError(400, 'That resume is too long. Keep it under 40,000 characters.');
  const safeFilename = filename.replace(/[^a-z0-9._() -]/gi, '_').slice(0, 200) || 'resume';
  await query('UPDATE profiles SET resume_text=$2, resume_filename=$3, resume_updated_at=now() WHERE user_id=$1', [userId, clean, safeFilename]);
  await logActivity(userId, 'resume', `Updated base resume (${safeFilename})`);
}

profileRouter.post('/resume/file', upload.single('file'), asyncHandler(async (req, res) => {
  const f = req.file;
  if (!f) throw new HttpError(400, 'Choose a PDF, DOCX or TXT file');
  const name = f.originalname.toLowerCase();
  if (f.originalname.length > 200) throw new HttpError(400, 'The filename is too long.');
  let text = '';
  if (name.endsWith('.pdf') && f.buffer.subarray(0, 4).toString() === '%PDF') text = (await pdfParse(f.buffer)).text;
  else if (name.endsWith('.docx') && f.buffer.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]))) text = (await mammoth.extractRawText({ buffer: f.buffer })).value;
  else if ((name.endsWith('.txt') || name.endsWith('.md')) && !f.buffer.includes(0)) text = f.buffer.toString('utf8');
  else throw new HttpError(400, 'Unsupported file type. Use PDF, DOCX or TXT.');
  await saveResume(req.userId!, text, f.originalname);
  res.json({ ok: true });
}));

profileRouter.post('/resume/text', asyncHandler(async (req, res) => {
  const { text } = z.object({ text: z.string().max(40000) }).parse(req.body);
  await saveResume(req.userId!, text, 'Pasted text');
  res.json({ ok: true });
}));

const list = z.array(z.string().trim().min(1).max(60)).max(15);
const criteriaSchema = z.object({
  titles: list, locations: list,
  workMode: z.enum(['any', 'remote', 'hybrid', 'onsite']),
  jobType: z.enum(['any', 'full_time', 'part_time', 'contract']),
  experienceLevel: z.enum(['any', 'entry', 'mid', 'senior', 'lead']),
  salaryMin: z.number().int().nonnegative().nullable(),
  includeKeywords: list, excludeKeywords: list,
  searchEnabled: z.boolean(),
  useFeeds: z.boolean(),
  useAiSearch: z.boolean(),
  minMatchScore: z.number().int().min(30).max(95),
});

profileRouter.put('/criteria', asyncHandler(async (req, res) => {
  const c = criteriaSchema.parse(req.body);
  await query(
    `UPDATE criteria SET titles=$2, locations=$3, work_mode=$4, job_type=$5, experience_level=$6, salary_min=$7,
       include_keywords=$8, exclude_keywords=$9, search_enabled=$10, min_match_score=$11, use_feeds=$12, use_ai_search=$13 WHERE user_id=$1`,
    [req.userId, c.titles, c.locations, c.workMode, c.jobType, c.experienceLevel, c.salaryMin, c.includeKeywords, c.excludeKeywords, c.searchEnabled, c.minMatchScore, c.useFeeds, c.useAiSearch],
  );
  res.json({ ok: true });
}));

profileRouter.put('/account', asyncHandler(async (req, res) => {
  const { name } = z.object({ name: z.string().trim().min(1).max(80) }).parse(req.body);
  await query('UPDATE users SET name=$2 WHERE id=$1', [req.userId, name]);
  res.json({ ok: true });
}));

profileRouter.delete('/account', asyncHandler(async (req, res) => {
  const { confirm } = z.object({ confirm: z.literal('DELETE') }).parse(req.body);
  void confirm;
  await query('DELETE FROM password_otps WHERE email = (SELECT email FROM users WHERE id=$1)', [req.userId]);
  const deleted = await query('DELETE FROM users WHERE id=$1', [req.userId]);
  if (!deleted.rowCount) throw new HttpError(404, 'Account not found');
  res.clearCookie('token', { httpOnly: true, sameSite: (process.env.NODE_ENV === 'production' ? 'none' : 'lax') as 'none' | 'lax', secure: process.env.NODE_ENV === 'production' });
  res.clearCookie('csrf_token', { sameSite: (process.env.NODE_ENV === 'production' ? 'none' : 'lax') as 'none' | 'lax', secure: process.env.NODE_ENV === 'production' });
  res.status(204).end();
}));
