import { config } from '../config';
import { HttpError } from '../middleware/errors';
import { AdzunaQuery, RawJob, searchAdzuna } from './adzuna';
import { stripHtml } from './text';
import { aiWebSearch } from './aiSearch';

export type SearchQuery = AdzunaQuery;
type Result = { jobs: RawJob[]; total: number };
const EMPTY: Result = { jobs: [], total: 0 };

// ---- Politeness helpers: cache feeds and cap calls per source per day -------------
const cache = new Map<string, { at: number; data: RawJob[] }>();
async function cached(key: string, ttlMs: number, load: () => Promise<RawJob[]>) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.data;
  const data = await load();
  cache.set(key, { at: Date.now(), data });
  return data;
}

const used = new Map<string, number>();
function withinBudget(source: string, cap: number) {
  const key = `${source}:${new Date().toISOString().slice(0, 10)}`;
  const n = used.get(key) ?? 0;
  if (n >= cap) { console.warn(`[jobs:${source}] daily call cap (${cap}) reached; skipping`); return false; }
  used.set(key, n + 1);
  return true;
}

/** Arbeitnow and Remotive can't filter server-side, so filter their feeds here. */
function matchesQuery(j: RawJob, q: SearchQuery, extra = '') {
  const tokens = (q.what ?? '').toLowerCase().split(/\s+/).filter((t) => t && t !== 'remote');
  const hay = `${j.title} ${j.description} ${extra}`.toLowerCase();
  if (!tokens.every((t) => hay.includes(t))) return false;
  const where = (q.where ?? '').toLowerCase().trim();
  if (where) {
    const loc = j.location.toLowerCase();
    if (!loc.includes(where) && loc && !/remote|worldwide|anywhere/.test(loc)) return false;
  }
  return true;
}

// ---- Arbeitnow (free, no key; mostly Europe + remote) -------------------------------
async function arbeitnow(q: SearchQuery): Promise<Result> {
  if ((q.page ?? 1) > 1) return EMPTY;
  const all = await cached('arbeitnow', 30 * 60 * 1000, async () => {
    const out: RawJob[] = [];
    for (const page of [1, 2]) {
      const res = await fetch(`https://www.arbeitnow.com/api/job-board-api?page=${page}`, { headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error(`Arbeitnow returned ${res.status}`);
      const data: any = await res.json();
      for (const r of data.data ?? []) {
        out.push({
          source: 'arbeitnow', externalId: String(r.slug), title: stripHtml(r.title ?? ''), company: r.company_name ?? 'Unknown company',
          location: `${r.location ?? ''}${r.remote ? ' (Remote)' : ''}`.trim(), description: stripHtml(r.description ?? '').slice(0, 4000),
          url: r.url ?? '', salaryMin: null, salaryMax: null, contractTime: (r.job_types ?? [])[0] ?? null, category: (r.tags ?? [])[0] ?? null,
          postedAt: r.created_at ? new Date(r.created_at * 1000).toISOString() : null,
        });
      }
    }
    return out;
  });
  const jobs = all.filter((j) => matchesQuery(j, q)).slice(0, 15);
  return { jobs, total: jobs.length };
}

// ---- Remotive (free, no key; remote only; asks for <= 4 fetches/day + attribution) ---
async function remotive(q: SearchQuery): Promise<Result> {
  if ((q.page ?? 1) > 1) return EMPTY;
  const all = await cached('remotive', 6 * 60 * 60 * 1000, async () => {
    const res = await fetch('https://remotive.com/api/remote-jobs', { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`Remotive returned ${res.status}`);
    const data: any = await res.json();
    return (data.jobs ?? []).map((r: any): RawJob => ({
      source: 'remotive', externalId: String(r.id), title: stripHtml(r.title ?? ''), company: r.company_name ?? 'Unknown company',
      location: r.candidate_required_location || 'Remote', description: stripHtml(r.description ?? '').slice(0, 4000), url: r.url ?? '',
      salaryMin: null, salaryMax: null, contractTime: r.job_type ?? null, category: r.category ?? null, postedAt: r.publication_date ?? null,
    }));
  });
  const jobs = all.filter((j) => matchesQuery(j, q, j.category ?? '')).slice(0, 15);
  return { jobs, total: jobs.length };
}

// ---- Jooble (free key by request; best coverage for India) ---------------------------
async function jooble(q: SearchQuery): Promise<Result> {
  if (!config.joobleKey) return EMPTY;
  if (!withinBudget('jooble', config.joobleMaxPerDay)) return EMPTY;
  const res = await fetch(`https://${config.joobleHost}/api/${config.joobleKey}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ keywords: q.what ?? '', location: q.where ?? '', page: String(q.page ?? 1), ...(q.salaryMin ? { salary: String(q.salaryMin) } : {}) }),
  });
  if (!res.ok) throw new Error(`Jooble returned ${res.status}`);
  const data: any = await res.json();
  const jobs: RawJob[] = (data.jobs ?? []).map((r: any) => ({
    source: 'jooble', externalId: String(r.id ?? r.link), title: stripHtml(r.title ?? 'Untitled'), company: r.company || 'Unknown company',
    location: r.location ?? '', description: stripHtml(r.snippet ?? ''), url: r.link ?? '', salaryMin: null, salaryMax: null,
    contractTime: r.type || null, category: null, postedAt: r.updated ?? null,
  }));
  return { jobs, total: data.totalCount ?? jobs.length };
}

async function adzuna(q: SearchQuery): Promise<Result> {
  if (!config.adzunaId || !config.adzunaKey) return EMPTY;
  if (!withinBudget('adzuna', config.adzunaMaxPerDay)) return EMPTY;
  return searchAdzuna(q);
}

const SOURCES: Record<string, (q: SearchQuery) => Promise<Result>> = { adzuna, jooble, arbeitnow, remotive, ai: aiWebSearch };

export function enabledSources(): string[] {
  if (process.env.JOB_SOURCES) return process.env.JOB_SOURCES.split(',').map((s) => s.trim().toLowerCase()).filter((s) => SOURCES[s] && s !== 'ai');
  const list = ['arbeitnow', 'remotive'];
  if (config.joobleKey) list.unshift('jooble');
  if (config.adzunaId && config.adzunaKey) list.unshift('adzuna');
  return list;
}

/** Searches every enabled source in parallel and merges the results. One source failing doesn't break the rest. */
export type SearchMethods = { feeds: boolean; ai: boolean };

export async function searchJobs(q: SearchQuery, methods: SearchMethods = { feeds: true, ai: false }): Promise<Result> {
  if (!methods.feeds && !methods.ai) throw new HttpError(400, 'Turn on at least one search method: Job feeds or AI web search.');
  const sources = [...(methods.feeds ? enabledSources() : []), ...(methods.ai ? ['ai'] : [])];
  const results = await Promise.allSettled(sources.map((s) => SOURCES[s](q)));
  const seen = new Set<string>();
  const jobs: RawJob[] = [];
  let total = 0, failures = 0, firstError = '';
  results.forEach((r, i) => {
    if (r.status === 'rejected') { failures++; firstError ||= r.reason?.message ?? 'unknown error'; console.error(`[jobs:${sources[i]}]`, r.reason?.message); return; }
    total += r.value.total;
    for (const j of r.value.jobs) {
      const key = `${j.title}|${j.company}`.toLowerCase();
      if (!seen.has(key)) { seen.add(key); jobs.push(j); }
    }
  });
  if (sources.length && failures === sources.length) throw new HttpError(502, `Job search failed: ${firstError}`);
  jobs.sort((a, b) => (Date.parse(b.postedAt ?? '') || 0) - (Date.parse(a.postedAt ?? '') || 0));
  return { jobs, total };
}
