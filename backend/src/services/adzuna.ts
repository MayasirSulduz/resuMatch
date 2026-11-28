import { config } from '../config';
import { HttpError } from '../middleware/errors';

export type RawJob = {
  source: string;
  externalId: string;
  title: string;
  company: string;
  location: string;
  description: string;
  url: string;
  salaryMin: number | null;
  salaryMax: number | null;
  contractTime: string | null;
  category: string | null;
  postedAt: string | null;
};

export type AdzunaQuery = {
  what?: string;
  where?: string;
  page?: number;
  perPage?: number;
  salaryMin?: number | null;
  jobType?: string; // any | full_time | part_time | contract
  exclude?: string[];
};

export async function searchAdzuna(q: AdzunaQuery): Promise<{ jobs: RawJob[]; total: number }> {
  if (!config.adzunaId || !config.adzunaKey) {
    throw new HttpError(503, 'Job search is not configured. Add ADZUNA_APP_ID and ADZUNA_APP_KEY to backend/.env.');
  }
  const params = new URLSearchParams({
    app_id: config.adzunaId,
    app_key: config.adzunaKey,
    results_per_page: String(q.perPage ?? 20),
    sort_by: 'date',
  });
  if (q.what) params.set('what', q.what);
  if (q.where) params.set('where', q.where);
  if (q.salaryMin) params.set('salary_min', String(q.salaryMin));
  if (q.exclude?.length) params.set('what_exclude', q.exclude.join(' '));
  if (q.jobType === 'full_time') params.set('full_time', '1');
  if (q.jobType === 'part_time') params.set('part_time', '1');
  if (q.jobType === 'contract') params.set('contract', '1');

  const url = `https://api.adzuna.com/v1/api/jobs/${config.adzunaCountry}/search/${q.page ?? 1}?${params}`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new HttpError(502, `Job source returned ${res.status}`);
  const data: any = await res.json();

  const jobs: RawJob[] = (data.results ?? []).map((r: any) => ({
    source: 'adzuna',
    externalId: String(r.id),
    title: r.title?.replace(/<\/?[^>]+>/g, '') ?? 'Untitled',
    company: r.company?.display_name ?? 'Unknown company',
    location: r.location?.display_name ?? '',
    description: r.description?.replace(/<\/?[^>]+>/g, '') ?? '',
    url: r.redirect_url ?? '',
    salaryMin: r.salary_min ?? null,
    salaryMax: r.salary_max ?? null,
    contractTime: r.contract_time ?? null,
    category: r.category?.label ?? null,
    postedAt: r.created ?? null,
  }));
  return { jobs, total: data.count ?? jobs.length };
}
