import { Pool, QueryResultRow } from 'pg';
import { config } from './config';

export const pool = new Pool({ connectionString: config.databaseUrl, max: 10 });
// Neon closes idle connections; don't crash the process when that happens.
pool.on('error', (err) => console.error('[db] idle client error:', err.message));

export const query = <T extends QueryResultRow = any>(text: string, params: any[] = []) =>
  pool.query<T>(text, params);

export const CRITERIA_COLS = `titles, locations, work_mode AS "workMode", job_type AS "jobType",
  experience_level AS "experienceLevel", salary_min AS "salaryMin", include_keywords AS "includeKeywords",
  exclude_keywords AS "excludeKeywords", search_enabled AS "searchEnabled",
  min_match_score AS "minMatchScore", last_search_at AS "lastSearchAt",
  use_feeds AS "useFeeds", use_ai_search AS "useAiSearch"`;
