import { Router } from 'express';
import { query } from '../db';
import { requireAuth } from '../middleware/auth';
import { asyncHandler } from '../middleware/errors';
import { isSyncing } from '../services/sync';

export const dashboardRouter = Router();
dashboardRouter.use(requireAuth);

dashboardRouter.get('/', asyncHandler(async (req, res) => {
  const uid = req.userId;
  const [stats, series, breakdown, activity, setup] = await Promise.all([
    query(
      `WITH c AS (SELECT min_match_score AS m FROM criteria WHERE user_id=$1)
       SELECT
        count(*)::int AS "found", count(*) FILTER (WHERE uj.created_at::date = current_date)::int AS "foundToday",
        count(*) FILTER (WHERE uj.match_score >= (SELECT m FROM c) AND uj.status <> 'dismissed')::int AS "matches",
        count(*) FILTER (WHERE uj.match_score >= (SELECT m FROM c) AND uj.status <> 'dismissed' AND uj.created_at::date = current_date)::int AS "matchesToday",
        count(*) FILTER (WHERE uj.tailored_resume IS NOT NULL)::int AS "tailored",
        count(*) FILTER (WHERE uj.tailored_at::date = current_date)::int AS "tailoredToday",
        count(*) FILTER (WHERE uj.status = 'applied')::int AS "applied"
       FROM user_jobs uj WHERE uj.user_id=$1`, [uid]),
    query(
      `SELECT to_char(d::date,'Mon DD') AS label, COALESCE(c.n,0)::int AS count
       FROM generate_series(current_date - 13, current_date, interval '1 day') d
       LEFT JOIN (SELECT created_at::date AS day, count(*) AS n FROM user_jobs WHERE user_id=$1 GROUP BY 1) c ON c.day = d::date
       ORDER BY d`, [uid]),
    query(`SELECT status, count(*)::int AS count FROM user_jobs WHERE user_id=$1 GROUP BY status`, [uid]),
    query(`SELECT id, kind, message, created_at AS "createdAt" FROM activity WHERE user_id=$1 ORDER BY created_at DESC LIMIT 6`, [uid]),
    query(
      `SELECT (p.resume_text IS NOT NULL) AS "hasResume", (COALESCE(array_length(c.titles,1),0) > 0) AS "hasCriteria",
              c.search_enabled AS "searchEnabled", c.last_search_at AS "lastSearchAt"
       FROM profiles p JOIN criteria c ON c.user_id = p.user_id WHERE p.user_id=$1`, [uid]),
  ]);
  res.json({
    stats: stats.rows[0],
    series: series.rows,
    breakdown: breakdown.rows,
    activity: activity.rows,
    setup: { ...setup.rows[0], running: isSyncing(uid!) },
  });
}));
