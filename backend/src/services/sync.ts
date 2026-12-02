import { query, CRITERIA_COLS } from '../db';
import { config } from '../config';
import { RawJob } from './adzuna';
import { searchJobs } from './jobSources';
import { scoreMatch, tailorResume, CriteriaForAI } from './ai';
import { scoreAtsMatch } from './ats';

const running = new Set<string>();
export const isSyncing = (userId: string) => running.has(userId);

export async function logActivity(userId: string, kind: string, message: string) {
  await query('INSERT INTO activity(user_id, kind, message) VALUES($1,$2,$3)', [userId, kind, message]);
}

export async function upsertJob(j: RawJob): Promise<string> {
  const { rows } = await query<{ id: string }>(
    `INSERT INTO jobs(source,external_id,title,company,location,description,url,salary_min,salary_max,contract_time,category,posted_at)
     VALUES($12,$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
    ON CONFLICT (source, external_id) DO UPDATE SET title = EXCLUDED.title, description = EXCLUDED.description RETURNING id`,
    [j.externalId, j.title, j.company, j.location, j.description, j.url, j.salaryMin, j.salaryMax, j.contractTime, j.category, j.postedAt, j.source],
  );
  return rows[0].id;
}

/** Generates and stores a tailored resume for one user_job row. */
export async function tailorForUserJob(userJobId: string) {
  const { rows } = await query(
    `SELECT uj.id, uj.user_id, p.resume_text, j.title, j.company, j.location, j.description
     FROM user_jobs uj JOIN jobs j ON j.id = uj.job_id JOIN profiles p ON p.user_id = uj.user_id WHERE uj.id = $1`,
    [userJobId],
  );
  const r = rows[0];
  if (!r?.resume_text) throw new Error('Upload your resume first.');
  const text = await tailorResume(r.resume_text, r);
  const atsMatch = scoreAtsMatch(text, r.title, r.description ?? '');
  await query(
    `UPDATE user_jobs SET tailored_resume=$2, tailored_at=now(),
       status = CASE WHEN status='applied' THEN status ELSE 'ready' END WHERE id=$1`,
    [userJobId, text],
  );
  await logActivity(r.user_id, 'tailored', `Tailored resume for ${r.title} at ${r.company}`);
  return { tailoredResume: text, atsMatch };
}

export async function syncForUser(userId: string) {
  if (running.has(userId)) return;
  running.add(userId);
  try {
    const { rows: prof } = await query('SELECT resume_text FROM profiles WHERE user_id=$1', [userId]);
    const { rows: crit } = await query(`SELECT ${CRITERIA_COLS} FROM criteria WHERE user_id=$1`, [userId]);
    const resume: string | null = prof[0]?.resume_text;
    const c = crit[0];
    if (!resume || !c || c.titles.length === 0) return;

    // 1) Fetch from your enabled job sources. Free sources have call limits, so each run only
    //    searches a few title x location combinations and rotates through them by hour.
    const locations: string[] = c.locations.length ? c.locations.slice(0, 3) : [''];
    const combos = c.titles.slice(0, 3).flatMap((title: string) => locations.map((where) => ({ title, where })));
    const offset = new Date().getHours() % combos.length;
    const picked = Array.from({ length: Math.min(config.searchesPerRun, combos.length) }, (_, i) => combos[(offset + i) % combos.length]);
    const fetched = new Map<string, RawJob>();
    for (const { title, where } of picked) {
      try {
        const what = c.workMode === 'remote' ? `${title} remote` : title;
        const { jobs } = await searchJobs({
          what, where, perPage: 20, salaryMin: c.salaryMin, jobType: c.jobType, exclude: c.excludeKeywords,
        }, { feeds: c.useFeeds, ai: c.useAiSearch });
        jobs.forEach((j) => fetched.set(j.externalId, j));
      } catch (e: any) {
        console.error(`[sync:${userId}] search failed for "${title}" in "${where}":`, e.message);
      }
    }

    // 2) Store jobs, then find the ones this user hasn't seen
    const ids: string[] = [];
    for (const j of fetched.values()) ids.push(await upsertJob(j));
    const { rows: fresh } = ids.length
      ? await query(
          `SELECT j.id, j.title, j.company, j.location, j.description FROM jobs j
           WHERE j.id = ANY($1::uuid[]) AND NOT EXISTS (SELECT 1 FROM user_jobs uj WHERE uj.job_id=j.id AND uj.user_id=$2)`,
          [ids, userId],
        )
      : { rows: [] as any[] };

    // 3) Cheap pre-filter + rank by keyword hits, then score the best N with AI
    const include: string[] = c.includeKeywords.map((k: string) => k.toLowerCase());
    const exclude: string[] = c.excludeKeywords.map((k: string) => k.toLowerCase());
    const ranked = fresh
      .map((j: any) => {
        const hay = `${j.title} ${j.description}`.toLowerCase();
        return { j, hits: include.filter((k) => hay.includes(k)).length, bad: exclude.some((k) => hay.includes(k)) };
      })
      .filter((x) => !x.bad)
      .sort((a, b) => b.hits - a.hits)
      .slice(0, config.maxScorePerRun)
      .map((x) => x.j);

    const criteria: CriteriaForAI = c;
    for (const job of ranked) {
      try {
        const { score, reason } = await scoreMatch(resume, criteria, job);
        await query(
          `INSERT INTO user_jobs(user_id, job_id, match_score, match_reason) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING`,
          [userId, job.id, score, reason],
        );
      } catch (e: any) {
        console.error(`[sync:${userId}] scoring failed:`, e.message);
        break; // likely an API/config problem - stop spending calls
      }
    }

    // 4) Tailor resumes for the best matches that don't have one yet
    const { rows: toTailor } = await query(
      `SELECT id FROM user_jobs WHERE user_id=$1 AND tailored_resume IS NULL AND status='new' AND match_score >= $2
       ORDER BY match_score DESC LIMIT $3`,
      [userId, c.minMatchScore, config.maxTailorPerRun],
    );
    for (const row of toTailor) {
      try { await tailorForUserJob(row.id); } catch (e: any) { console.error(`[sync:${userId}] tailor failed:`, e.message); }
    }

    const { rows: matched } = await query(
      'SELECT count(*)::int AS n FROM user_jobs WHERE user_id=$1 AND match_score >= $2 AND created_at > now() - interval \'5 minutes\'',
      [userId, c.minMatchScore],
    );
    await query('INSERT INTO search_runs(user_id, fetched, new_jobs, matched) VALUES($1,$2,$3,$4)', [userId, fetched.size, fresh.length, matched[0].n]);
    await query('UPDATE criteria SET last_search_at = now() WHERE user_id=$1', [userId]);
    await logActivity(userId, 'search', `Hourly search found ${fresh.length} new jobs, ${matched[0].n} matches`);
  } finally {
    running.delete(userId);
  }
}

export async function syncAllUsers() {
  const { rows } = await query(
    `SELECT c.user_id FROM criteria c JOIN profiles p ON p.user_id=c.user_id
     WHERE c.search_enabled AND p.resume_text IS NOT NULL AND array_length(c.titles,1) > 0`,
  );
  console.log(`[cron] hourly search for ${rows.length} user(s)`);
  for (const r of rows) {
    try { await syncForUser(r.user_id); } catch (e: any) { console.error('[cron] user failed:', e.message); }
  }
}
