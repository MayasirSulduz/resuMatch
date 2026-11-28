'use client';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Building2, ChevronLeft, ChevronRight, ExternalLink, Globe, MapPin, Search, Sparkles, Wand2 } from 'lucide-react';
import { api, errMsg } from '@/lib/api';
import { salary, sourceLabel, timeAgo } from '@/lib/format';
import type { Criteria, MarketJob } from '@/lib/types';
import { Badge, Button, Card, Empty, ErrorNote, LinkButton, PageHeader, Spinner } from '@/components/ui';

type Result = { total: number; page: number; jobs: MarketJob[] };

function Chip({ on, onClick, icon: Icon, children }: { on: boolean; onClick: () => void; icon: typeof Globe; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick}
      className={`clay clay-sm clay-btn !py-2 ${on ? 'clay-mint' : 'clay-soft text-ink-mute'}`}>
      <Icon className="h-4 w-4" /> {children}
    </button>
  );
}

export default function JobsMarketPage() {
  const [q, setQ] = useState('');
  const [where, setWhere] = useState('');
  const [feeds, setFeeds] = useState(true);
  const [ai, setAi] = useState(false);
  const [res, setRes] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);
  const [tailoring, setTailoring] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const search = useCallback(async (query: string, loc: string, f: boolean, a: boolean, page = 1) => {
    setLoading(true); setError(null);
    try {
      setRes(await api<Result>(`/jobs/market?q=${encodeURIComponent(query)}&where=${encodeURIComponent(loc)}&page=${page}&feeds=${f ? 1 : 0}&ai=${a ? 1 : 0}`));
    } catch (e) { setError(errMsg(e)); }
    setLoading(false);
  }, []);

  // Start from the user's saved criteria and search methods so the page is useful immediately.
  useEffect(() => {
    api<{ criteria: Criteria }>('/profile').then((p) => {
      const t = p.criteria?.titles?.[0] ?? ''; const l = p.criteria?.locations?.[0] ?? '';
      const f = p.criteria?.useFeeds ?? true; const a = p.criteria?.useAiSearch ?? false;
      setQ(t); setWhere(l); setFeeds(f); setAi(a);
      if (t && (f || a)) search(t, l, f, a);
    }).catch(() => {});
  }, [search]);

  const onSubmit = (e: FormEvent) => { e.preventDefault(); search(q, where, feeds, ai); };

  async function tailor(job: MarketJob) {
    setTailoring(job.externalId); setError(null);
    try {
      const { trackedId: _t, ...payload } = job;
      const { id } = await api<{ id: string }>('/jobs/market/track', { body: payload });
      setRes((r) => r && { ...r, jobs: r.jobs.map((j) => (j.externalId === job.externalId && j.source === job.source ? { ...j, trackedId: id } : j)) });
    } catch (e) { setError(errMsg(e)); }
    setTailoring(null);
  }

  const pages = res ? Math.ceil(res.total / 12) : 0;
  const none = !feeds && !ai;

  return (
    <>
      <PageHeader title="Jobs in market" subtitle="Browse live openings. Pick any job and Resumatch scores it and tailors your resume." />
      <form onSubmit={onSubmit} className="clay clay-soft mb-3 grid gap-3 !rounded-3xl p-4 sm:grid-cols-[1.4fr_1fr_auto]">
        <input className="clay-inset" placeholder="Job title or keywords" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Job title or keywords" />
        <input className="clay-inset" placeholder="City or region" value={where} onChange={(e) => setWhere(e.target.value)} aria-label="Location" />
        <Button type="submit" loading={loading} disabled={none || !q.trim()}><Search className="h-4 w-4" /> Search</Button>
      </form>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <span className="text-sm font-bold text-ink-soft">Search with:</span>
        <Chip on={feeds} onClick={() => setFeeds(!feeds)} icon={Globe}>Job feeds</Chip>
        <Chip on={ai} onClick={() => setAi(!ai)} icon={Sparkles}>AI web search</Chip>
        {none && <span className="text-sm font-semibold text-coral-600">Turn on at least one.</span>}
        {ai && <span className="text-xs font-semibold text-ink-mute">AI search is slower (up to about 30 seconds) and experimental.</span>}
      </div>
      <ErrorNote message={error} />

      {loading && !res ? <Spinner label="Searching jobs" /> : !res ? (
        <Empty title="Search the market">Enter a job title to see what is hiring right now.</Empty>
      ) : res.jobs.length === 0 ? (
        <Empty title="No jobs found">Try a broader title, remove the location, or turn on another search method.</Empty>
      ) : (
        <>
          {loading && <Spinner label="Searching jobs" />}
          <p className="mb-3 text-sm font-semibold text-ink-soft">{res.total.toLocaleString()} jobs found</p>
          <div className="grid gap-4 lg:grid-cols-2">
            {res.jobs.map((j, i) => {
              const sal = salary(j.salaryMin, j.salaryMax);
              const tone = (['lav', 'mint', 'peach', 'sky'] as const)[i % 4];
              return (
                <Card key={`${j.source}:${j.externalId}`} tone={tone} className="flex flex-col !p-5">
                  <p className="text-base font-extrabold leading-snug">{j.title}</p>
                  <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold text-ink-soft">
                    <span className="flex items-center gap-1"><Building2 className="h-3.5 w-3.5" />{j.company}</span>
                    {j.location && <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{j.location}</span>}
                  </p>
                  <p className="mt-3 line-clamp-3 flex-1 text-sm font-medium text-ink-soft">{j.description}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Badge tone="soft">{sourceLabel(j.source)}</Badge>
                    {sal && <Badge tone="soft">{sal}</Badge>}
                    {j.contractTime && <Badge tone="soft">{j.contractTime.replace('_', ' ')}</Badge>}
                    {j.postedAt && <span className="text-xs font-semibold text-ink-soft">{timeAgo(j.postedAt)}</span>}
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {j.trackedId ? (
                      <Link href={`/matching-jobs?open=${j.trackedId}`} className="clay clay-sm clay-coral clay-btn !py-2.5">View tailored resume</Link>
                    ) : (
                      <Button loading={tailoring === j.externalId} onClick={() => tailor(j)} className="!py-2.5"><Wand2 className="h-4 w-4" /> Tailor my resume</Button>
                    )}
                    <LinkButton tone="soft" href={j.url} target="_blank" rel="noopener noreferrer" className="!py-2.5"><ExternalLink className="h-4 w-4" /> View job</LinkButton>
                  </div>
                </Card>
              );
            })}
          </div>
          {pages > 1 && (
            <div className="mt-6 flex items-center justify-center gap-3">
              <Button tone="soft" disabled={res.page <= 1 || loading} onClick={() => search(q, where, feeds, ai, res.page - 1)} aria-label="Previous page"><ChevronLeft className="h-4 w-4" /></Button>
              <span className="text-sm font-bold">Page {res.page}</span>
              <Button tone="soft" disabled={res.page >= pages || loading} onClick={() => search(q, where, feeds, ai, res.page + 1)} aria-label="Next page"><ChevronRight className="h-4 w-4" /></Button>
            </div>
          )}
        </>
      )}
    </>
  );
}
