'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowUp, CheckCircle2, FileText, Search, Send, Sparkles } from 'lucide-react';
import { api, errMsg } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import { AreaChart, Donut } from '@/components/Charts';
import { Badge, Button, Card, ErrorNote, PageHeader, Spinner } from '@/components/ui';

type Dash = {
  stats: { found: number; foundToday: number; matches: number; matchesToday: number; tailored: number; tailoredToday: number; applied: number };
  series: { label: string; count: number }[];
  breakdown: { status: string; count: number }[];
  activity: { id: string; kind: string; message: string; createdAt: string }[];
  setup: { hasResume: boolean; hasCriteria: boolean; searchEnabled: boolean; lastSearchAt: string | null; running: boolean };
};

const AVATAR: Record<string, string> = { tailored: 'bg-mint-400', search: 'bg-lav-500', applied: 'bg-coral-400', resume: 'bg-sky-400' };

export default function DashboardPage() {
  const [d, setD] = useState<Dash | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  const load = useCallback(async () => {
    try { setD(await api<Dash>('/dashboard')); setError(null); } catch (e) { setError(errMsg(e)); }
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (!d?.setup.running) return;
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [d?.setup.running, load]);

  async function runSearch() {
    setStarting(true);
    try { await api('/jobs/search-now', { method: 'POST' }); await load(); } catch (e) { setError(errMsg(e)); }
    setStarting(false);
  }

  if (!d) return error ? <ErrorNote message={error} /> : <Spinner label="Loading your dashboard" />;
  const { stats: s, setup } = d;
  const ready = setup.hasResume && setup.hasCriteria;
  const count = (st: string) => d.breakdown.find((b) => b.status === st)?.count ?? 0;

  const cards = [
    { tone: 'lav', label: 'Jobs found', value: s.found, delta: s.foundToday, suffix: 'today', icon: Search },
    { tone: 'mint', label: 'Matching jobs', value: s.matches, delta: s.matchesToday, suffix: 'today', icon: Sparkles },
    { tone: 'peach', label: 'Resumes tailored', value: s.tailored, delta: s.tailoredToday, suffix: 'today', icon: FileText },
    { tone: 'sky', label: 'Applications', value: s.applied, delta: null, suffix: '', icon: Send },
  ] as const;

  return (
    <>
      <PageHeader title="Dashboard"
        subtitle={setup.lastSearchAt ? `Last search ${timeAgo(setup.lastSearchAt)}` : 'No search has run yet'}
        actions={<>
          <Badge tone={setup.searchEnabled ? 'mint' : 'peach'}>{setup.searchEnabled ? 'Hourly search on' : 'Hourly search off'}</Badge>
          <Button onClick={runSearch} loading={starting || setup.running} disabled={!ready}>
            <Search className="h-4 w-4" /> {setup.running ? 'Searching…' : 'Search now'}
          </Button>
        </>} />

      <ErrorNote message={error} />

      {!ready && (
        <Card tone="peach" className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-lg font-extrabold">Finish setup to start matching</p>
            <ul className="mt-2 space-y-1 text-sm font-semibold text-ink-soft">
              <li className="flex items-center gap-2"><CheckCircle2 className={`h-4 w-4 ${setup.hasResume ? 'text-mint-600' : 'text-ink-mute'}`} /> Upload your base resume</li>
              <li className="flex items-center gap-2"><CheckCircle2 className={`h-4 w-4 ${setup.hasCriteria ? 'text-mint-600' : 'text-ink-mute'}`} /> Set the job titles and locations you want</li>
            </ul>
          </div>
          <Link href="/settings" className="clay clay-sm clay-coral clay-btn">Open settings</Link>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => (
          <Card key={c.label} tone={c.tone} className="!p-5">
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold">{c.label}</p><c.icon className="h-4 w-4 text-ink-soft" strokeWidth={2.4} />
            </div>
            <p className="mt-2 text-4xl font-extrabold tracking-tight">{c.value}</p>
            {c.delta !== null && (
              <span className="badge mt-3 bg-white/60 text-mint-700"><ArrowUp className="h-3 w-3" /> +{c.delta} {c.suffix}</span>
            )}
          </Card>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-5">
        <Card tone="lav" className="xl:col-span-3">
          <h2 className="mb-2 text-base font-extrabold">Jobs found over time</h2>
          <AreaChart data={d.series} />
        </Card>
        <Card tone="mint" className="xl:col-span-2">
          <h2 className="mb-4 text-base font-extrabold">Jobs by status</h2>
          <Donut slices={[
            { label: 'Resume ready', value: count('ready'), color: '#34C38A' },
            { label: 'Applied', value: count('applied'), color: '#8B6CEF' },
            { label: 'Needs resume', value: count('new'), color: '#FF7B6B' },
            { label: 'Dismissed', value: count('dismissed'), color: '#7DB8F2' },
          ]} />
        </Card>
      </div>

      <Card tone="peach" className="mt-4">
        <h2 className="mb-3 text-base font-extrabold">Recent activity</h2>
        {d.activity.length === 0 ? (
          <p className="text-sm font-semibold text-ink-soft">Nothing yet. Activity shows up here after your first search.</p>
        ) : (
          <ul className="space-y-2.5">
            {d.activity.map((a) => (
              <li key={a.id} className="clay clay-sm clay-peach flex items-center gap-3 !rounded-2xl !bg-peach-100 px-3 py-2.5">
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-white ${AVATAR[a.kind] ?? 'bg-lav-500'}`}>
                  {a.message.slice(0, 1).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">{a.message}</span>
                <span className="badge shrink-0 bg-peach-200 text-ink-soft">{timeAgo(a.createdAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
