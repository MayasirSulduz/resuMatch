import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db';
import { requireAuth } from '../middleware/auth';
import { asyncHandler, HttpError } from '../middleware/errors';
import { searchJobs } from '../services/jobSources';
import { scoreMatch } from '../services/ai';
import { scoreAtsMatch } from '../services/ats';
import { resumeToPdf } from '../services/pdf';
import { isSyncing, logActivity, syncForUser, tailorForUserJob, upsertJob } from '../services/sync';
import { marketSearchLimit, pdfLimit, scoreAndTailorLimit, searchNowLimit, tailorLimit } from '../middleware/limits';

export const jobsRouter = Router();
jobsRouter.use(requireAuth);

const LIST_COLS = `uj.id, uj.match_score AS "matchScore", uj.match_reason AS "matchReason", uj.status, uj.origin,
  (uj.tailored_resume IS NOT NULL) AS "hasResume", uj.tailored_at AS "tailoredAt", uj.created_at AS "createdAt",
  j.title, j.company, j.location, j.url, j.salary_min AS "salaryMin", j.salary_max AS "salaryMax",
  j.contract_time AS "contractTime", j.posted_at AS "postedAt", j.source AS "source"`;

// ---- Matching jobs --------------------------------------------------------
jobsRouter.get('/matches', asyncHandler(async (req, res) => {
  const status = z.enum(['all', 'ready', 'applied', 'dismissed', 'new']).default('all').parse(req.query.status ?? 'all');
  const { rows } = await query(
    `SELECT ${LIST_COLS} FROM user_jobs uj JOIN jobs j ON j.id = uj.job_id
     WHERE uj.user_id = $1
       AND (uj.origin = 'manual' OR uj.match_score >= (SELECT min_match_score FROM criteria WHERE user_id = $1))
       AND (CASE WHEN $2 = 'all' THEN uj.status <> 'dismissed' ELSE uj.status = $2 END)
     ORDER BY uj.match_score DESC NULLS LAST, uj.created_at DESC LIMIT 100`,
    [req.userId, status],
  );
  res.json(rows);
}));

jobsRouter.get('/matches/:id', asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT ${LIST_COLS}, j.description, uj.tailored_resume AS "tailoredResume"
     FROM user_jobs uj JOIN jobs j ON j.id = uj.job_id WHERE uj.id=$1 AND uj.user_id=$2`,
    [req.params.id, req.userId],
  );
  if (!rows[0]) throw new HttpError(404, 'Job not found');
  const atsMatch = rows[0].tailoredResume
    ? scoreAtsMatch(rows[0].tailoredResume, rows[0].title, rows[0].description ?? '')
    : null;
  res.json({ ...rows[0], atsMatch });
}));

jobsRouter.post('/matches/:id/tailor', tailorLimit, asyncHandler(async (req, res) => {
  const own = await query('SELECT 1 FROM user_jobs WHERE id=$1 AND user_id=$2', [req.params.id, req.userId]);
  if (!own.rowCount) throw new HttpError(404, 'Job not found');
  const tailored = await tailorForUserJob(req.params.id);
  const { rows } = await query('SELECT tailored_resume AS "tailoredResume", status FROM user_jobs WHERE id=$1', [req.params.id]);
  res.json({ ...rows[0], atsMatch: tailored.atsMatch });
}));

jobsRouter.patch('/matches/:id', asyncHandler(async (req, res) => {
  const body = z.object({
    status: z.enum(['new', 'ready', 'applied', 'dismissed']).optional(),
    tailoredResume: z.string().max(40000).optional(),
  }).parse(req.body);
  const { rows } = await query(
    `UPDATE user_jobs SET status = COALESCE($3, status), tailored_resume = COALESCE($4, tailored_resume)
     WHERE id=$1 AND user_id=$2 RETURNING id, status, (SELECT title FROM jobs WHERE id=job_id) AS title, (SELECT company FROM jobs WHERE id=job_id) AS company`,
    [req.params.id, req.userId, body.status ?? null, body.tailoredResume ?? null],
  );
  if (!rows[0]) throw new HttpError(404, 'Job not found');
  if (body.status === 'applied') await logActivity(req.userId!, 'applied', `Marked applied: ${rows[0].title} at ${rows[0].company}`);
  const description = body.tailoredResume !== undefined
    ? (await query('SELECT description FROM jobs WHERE id=(SELECT job_id FROM user_jobs WHERE id=$1)', [req.params.id])).rows[0]?.description ?? ''
    : '';
  const atsMatch = body.tailoredResume !== undefined
    ? scoreAtsMatch(body.tailoredResume, rows[0].title, description)
    : null;
  res.json({ ok: true, status: rows[0].status, atsMatch });
}));

jobsRouter.get('/matches/:id/resume.pdf', pdfLimit, asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT uj.tailored_resume, j.title, j.company FROM user_jobs uj JOIN jobs j ON j.id=uj.job_id WHERE uj.id=$1 AND uj.user_id=$2`,
    [req.params.id, req.userId],
  );
  if (!rows[0]?.tailored_resume) throw new HttpError(404, 'No tailored resume yet');
  const safe = `${rows[0].company}-${rows[0].title}`.replace(/[^a-z0-9]+/gi, '_').slice(0, 60);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="Resume_${safe}.pdf"`);
  resumeToPdf(rows[0].tailored_resume, res);
}));

// ---- Market ---------------------------------------------------------------
jobsRouter.get('/market', marketSearchLimit, asyncHandler(async (req, res) => {
  const q = z.object({
    q: z.string().max(100).default(''), where: z.string().max(100).default(''),
    page: z.coerce.number().int().min(1).max(50).default(1),
    feeds: z.enum(['0', '1']).default('1'), ai: z.enum(['0', '1']).default('0'),
  }).parse(req.query);
  const { jobs, total } = await searchJobs({ what: q.q, where: q.where, page: q.page, perPage: 12 }, { feeds: q.feeds === '1', ai: q.ai === '1' });
  const { rows } = jobs.length
    ? await query(
        `SELECT j.source, j.external_id, uj.id FROM jobs j JOIN user_jobs uj ON uj.job_id=j.id AND uj.user_id=$1 WHERE j.external_id = ANY($2)`,
        [req.userId, jobs.map((j) => j.externalId)])
    : { rows: [] as any[] };
  const tracked = new Map(rows.map((r: any) => [`${r.source}:${r.external_id}`, r.id]));
  res.json({ total, page: q.page, jobs: jobs.map((j) => ({ ...j, trackedId: tracked.get(`${j.source}:${j.externalId}`) ?? null })) });
}));

const rawJobSchema = z.object({
  source: z.string().default('adzuna'),
  externalId: z.string(), title: z.string(), company: z.string(), location: z.string(),
  description: z.string(), url: z.string(),
  salaryMin: z.number().nullable(), salaryMax: z.number().nullable(),
  contractTime: z.string().nullable(), category: z.string().nullable(), postedAt: z.string().nullable(),
});

jobsRouter.post('/market/track', scoreAndTailorLimit, asyncHandler(async (req, res) => {
  const job = rawJobSchema.parse(req.body);
  const jobId = await upsertJob(job);
  const existing = await query('SELECT id FROM user_jobs WHERE user_id=$1 AND job_id=$2', [req.userId, jobId]);
  if (existing.rows[0]) return res.json({ id: existing.rows[0].id });

  const [prof, crit] = await Promise.all([
    query('SELECT resume_text FROM profiles WHERE user_id=$1', [req.userId]),
    query('SELECT titles, locations, work_mode AS "workMode", job_type AS "jobType", experience_level AS "experienceLevel", salary_min AS "salaryMin", include_keywords AS "includeKeywords", exclude_keywords AS "excludeKeywords" FROM criteria WHERE user_id=$1', [req.userId]),
  ]);
  const resume = prof.rows[0]?.resume_text;
  if (!resume) throw new HttpError(400, 'Upload your resume in Settings first.');
  const { score, reason } = await scoreMatch(resume, crit.rows[0], job);
  const ins = await query<{ id: string }>(
    `INSERT INTO user_jobs(user_id, job_id, origin, match_score, match_reason) VALUES($1,$2,'manual',$3,$4) RETURNING id`,
    [req.userId, jobId, score, reason]);
  await tailorForUserJob(ins.rows[0].id);
  res.json({ id: ins.rows[0].id });
}));

// ---- Manual "search now" --------------------------------------------------
jobsRouter.post('/search-now', searchNowLimit, asyncHandler(async (req, res) => {
  if (isSyncing(req.userId!)) return res.json({ started: false, running: true });
  syncForUser(req.userId!).catch((e) => console.error('[search-now]', e.message));
  res.status(202).json({ started: true, running: true });
}));
