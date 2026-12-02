'use client';
import { useCallback, useEffect, useState } from 'react';
import { Building2, Download, ExternalLink, MapPin, RefreshCw, Save, X } from 'lucide-react';
import { api, downloadResumePdf, errMsg } from '@/lib/api';
import { salary, sourceLabel, timeAgo } from '@/lib/format';
import type { AtsMatch, MatchDetail, MatchJob } from '@/lib/types';
import { Badge, Button, Card, Empty, ErrorNote, LinkButton, PageHeader, ScoreRing, Spinner, StatusBadge } from '@/components/ui';

const TABS = [
  { id: 'all', label: 'All matches' }, { id: 'ready', label: 'Resume ready' },
  { id: 'applied', label: 'Applied' }, { id: 'dismissed', label: 'Dismissed' },
] as const;

export default function MatchingJobsPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('all');
  const [jobs, setJobs] = useState<MatchJob[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { setJobs(await api<MatchJob[]>(`/jobs/matches?status=${tab}`)); setError(null); } catch (e) { setError(errMsg(e)); }
  }, [tab]);

  useEffect(() => { setJobs(null); load(); }, [load]);
  useEffect(() => { const id = new URLSearchParams(window.location.search).get('open'); if (id) setSelected(id); }, []);

  return (
    <>
      <PageHeader title="Matching jobs" subtitle="Jobs scored against your resume and criteria, each with a tailored resume ready to download." />
      <div className="mb-5 flex flex-wrap gap-2" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
            className={`clay clay-sm clay-btn !py-2 ${tab === t.id ? 'clay-coral' : 'clay-soft text-ink'}`}>{t.label}</button>
        ))}
      </div>
      <ErrorNote message={error} />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div className="space-y-3">
          {!jobs ? <Spinner label="Loading matches" /> : jobs.length === 0 ? (
            <Empty title="No matches here yet">New matches appear after the next hourly search. You can also run a search from the Dashboard.</Empty>
          ) : jobs.map((j) => {
            const sal = salary(j.salaryMin, j.salaryMax);
            return (
              <button key={j.id} onClick={() => setSelected(j.id)} aria-pressed={selected === j.id}
                className={`clay clay-white block w-full p-4 text-left transition hover:-translate-y-0.5 ${selected === j.id ? 'ring-2 ring-coral-400' : ''}`}>
                <div className="flex items-start gap-4">
                  <ScoreRing score={j.matchScore} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-base font-extrabold">{j.title}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-ink-soft">
                      <span className="flex items-center gap-1"><Building2 className="h-3.5 w-3.5" />{j.company}</span>
                      {j.location && <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{j.location}</span>}
                      {sal && <span>{sal}</span>}
                    </p>
                    {j.matchReason && <p className="mt-2 line-clamp-2 text-sm font-medium text-ink-soft">{j.matchReason}</p>}
                    <div className="mt-3 flex items-center gap-2"><StatusBadge status={j.status} /><Badge>{sourceLabel(j.source)}</Badge><span className="text-xs font-semibold text-ink-mute">{timeAgo(j.createdAt)}</span></div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <div className="xl:sticky xl:top-0 xl:self-start">
          {selected ? <Detail id={selected} onClose={() => setSelected(null)} onChanged={load} />
            : <Card tone="soft" className="hidden text-center text-sm font-semibold text-ink-soft xl:block">Select a job to review the tailored resume and apply.</Card>}
        </div>
      </div>
    </>
  );
}

function Detail({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const [job, setJob] = useState<MatchDetail | null>(null);
  const [draft, setDraft] = useState('');
  const [tab, setTab] = useState<'resume' | 'description'>('resume');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setJob(null); setError(null);
    api<MatchDetail>(`/jobs/matches/${id}`).then((j) => { setJob(j); setDraft(j.tailoredResume ?? ''); }).catch((e) => setError(errMsg(e)));
  }, [id]);

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key); setError(null);
    try { await fn(); onChanged(); } catch (e) { setError(errMsg(e)); }
    setBusy(null);
  };

  if (error && !job) return <ErrorNote message={error} />;
  if (!job) return <Card><Spinner label="Loading job" /></Card>;
  const dirty = draft !== (job.tailoredResume ?? '');

  return (
    <Card className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-xl font-extrabold leading-snug">{job.title}</h2>
          <p className="text-sm font-semibold text-ink-soft">{job.company}{job.location ? ` · ${job.location}` : ''}</p>
        </div>
        <button onClick={onClose} aria-label="Close details" className="rounded-xl p-2 text-ink-soft hover:bg-lav-100"><X className="h-5 w-5" /></button>
      </div>

      {job.matchReason && <div className="clay clay-sm clay-mint !rounded-2xl p-3 text-sm font-semibold"><span className="font-extrabold">Why it matches: </span>{job.matchReason}</div>}
      <ErrorNote message={error} />

      <div className="flex flex-wrap gap-2">
        <LinkButton href={job.url} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-4 w-4" /> Open job &amp; apply</LinkButton>
        <Button tone="mint" disabled={!job.hasResume} loading={busy === 'pdf'}
          onClick={() => run('pdf', () => downloadResumePdf(id, `Resume_${job.company.replace(/\W+/g, '_')}.pdf`))}><Download className="h-4 w-4" /> Download PDF</Button>
        {job.status !== 'applied'
          ? <Button tone="lav" loading={busy === 'applied'} onClick={() => run('applied', async () => { await api(`/jobs/matches/${id}`, { method: 'PATCH', body: { status: 'applied' } }); setJob({ ...job, status: 'applied' }); })}>Mark as applied</Button>
          : <Button tone="soft" loading={busy === 'undo'} onClick={() => run('undo', async () => { await api(`/jobs/matches/${id}`, { method: 'PATCH', body: { status: 'ready' } }); setJob({ ...job, status: 'ready' }); })}>Undo applied</Button>}
        {job.status !== 'dismissed'
          ? <Button tone="peach" loading={busy === 'dismiss'} onClick={() => run('dismiss', async () => { await api(`/jobs/matches/${id}`, { method: 'PATCH', body: { status: 'dismissed' } }); onClose(); })}>Dismiss</Button>
          : <Button tone="peach" loading={busy === 'restore'} onClick={() => run('restore', async () => { await api(`/jobs/matches/${id}`, { method: 'PATCH', body: { status: job.hasResume ? 'ready' : 'new' } }); onClose(); })}>Restore</Button>}
      </div>

      <div className="clay clay-soft grid grid-cols-2 gap-1 !rounded-2xl p-1.5" role="tablist">
        {(['resume', 'description'] as const).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
            className={`rounded-xl py-2 text-sm font-bold transition ${tab === t ? 'clay-coral clay-sm' : 'text-ink-soft'}`}>{t === 'resume' ? 'Tailored resume' : 'Job description'}</button>
        ))}
      </div>

      {tab === 'description' ? (
        <p className="max-h-96 overflow-y-auto whitespace-pre-wrap text-sm font-medium leading-relaxed text-ink-soft scroll-clay">
          {job.description}{'\n\n'}<span className="text-xs text-ink-mute">The job source shares a preview of the description. Open the job for the full posting.</span>
        </p>
      ) : (
        <div className="space-y-3">
          {!job.hasResume && !draft ? (
            <Empty title="No tailored resume yet">Generate one from your base resume for this job.</Empty>
          ) : (
            <textarea value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Tailored resume" spellCheck={false}
              className="clay-inset scroll-clay h-96 w-full resize-y font-mono !text-[13px] leading-relaxed" />
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Button tone="sky" loading={busy === 'tailor'} onClick={() => run('tailor', async () => {
              const r = await api<{ tailoredResume: string; status: MatchDetail['status']; atsMatch: AtsMatch }>(`/jobs/matches/${id}/tailor`, { method: 'POST' });
              setJob({ ...job, hasResume: true, tailoredResume: r.tailoredResume, status: r.status, atsMatch: r.atsMatch }); setDraft(r.tailoredResume);
            })}><RefreshCw className="h-4 w-4" /> {job.hasResume ? 'Regenerate' : 'Generate resume'}</Button>
            {dirty && (
              <Button tone="mint" loading={busy === 'save'} onClick={() => run('save', async () => {
                const r = await api<{ atsMatch: AtsMatch }>(`/jobs/matches/${id}`, { method: 'PATCH', body: { tailoredResume: draft } });
                setJob({ ...job, tailoredResume: draft, atsMatch: r.atsMatch });
              })}><Save className="h-4 w-4" /> Save edits</Button>
            )}
            <span className="text-xs font-semibold text-ink-mute">Review before you send. The AI only uses facts from your resume.</span>
          </div>
          {job.atsMatch && (
            <section aria-label="Estimated ATS keyword match" className="clay clay-sm clay-white space-y-2 !rounded-xl p-3">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-sm font-extrabold">Estimated ATS keyword match</h3>
                <p className="text-sm font-extrabold text-ink">{job.atsMatch.score}%</p>
              </div>
              <p className="text-xs font-medium text-ink-mute">An estimate of keyword overlap with this job description, not a score from an employer's ATS.</p>
              {job.atsMatch.matchedKeywords.length > 0 && <p className="text-xs"><span className="font-bold">Matched: </span>{job.atsMatch.matchedKeywords.join(', ')}</p>}
              {job.atsMatch.missingKeywords.length > 0 && <p className="text-xs"><span className="font-bold">Not found: </span>{job.atsMatch.missingKeywords.join(', ')}</p>}
            </section>
          )}
        </div>
      )}
    </Card>
  );
}
