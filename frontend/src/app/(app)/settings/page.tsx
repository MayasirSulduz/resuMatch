'use client';
import { ChangeEvent, useEffect, useState } from 'react';
import { CheckCircle2, FileUp, LogOut, Save, Trash2 } from 'lucide-react';
import { api, errMsg } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { timeAgo } from '@/lib/format';
import type { Criteria } from '@/lib/types';
import { Button, Card, ErrorNote, Field, PageHeader, Spinner, TagInput, Toggle } from '@/components/ui';

type Profile = { resumeText: string | null; resumeFilename: string | null; resumeUpdatedAt: string | null; criteria: Criteria };

export default function SettingsPage() {
  const { user, refresh, logout } = useAuth();
  const [p, setP] = useState<Profile | null>(null);
  const [c, setC] = useState<Criteria | null>(null);
  const [name, setName] = useState(user.name);
  const [paste, setPaste] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const deleteAccount = async () => {
    if (!window.confirm('Delete your account and all of its resumes, saved jobs, applications, and interview sessions? This cannot be undone.')) return;
    await api('/profile/account', { method: 'DELETE', body: { confirm: 'DELETE' } });
    window.location.assign('/login');
  };

  const load = async () => { const d = await api<Profile>('/profile'); setP(d); setC(d.criteria); };
  useEffect(() => { load().catch((e) => setError(errMsg(e))); }, []);

  const run = async (key: string, msg: string, fn: () => Promise<void>) => {
    setBusy(key); setError(null); setOk(null);
    try { await fn(); setOk(msg); await refresh(); } catch (e) { setError(errMsg(e)); }
    setBusy(null);
  };

  const onFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return;
    run('file', 'Resume uploaded', async () => {
      const form = new FormData(); form.append('file', file);
      await api('/profile/resume/file', { form }); await load();
    });
    e.target.value = '';
  };

  if (!p || !c) return error ? <ErrorNote message={error} /> : <Spinner label="Loading settings" />;
  const set = <K extends keyof Criteria>(k: K, v: Criteria[K]) => setC({ ...c, [k]: v });

  return (
    <>
      <PageHeader title="Settings" subtitle="Your base resume and the criteria Resumatch uses every hour." />
      <div className="space-y-5">
        {ok && <p role="status" className="flex items-center gap-2 rounded-2xl bg-mint-200 px-4 py-3 text-sm font-bold text-mint-700"><CheckCircle2 className="h-4 w-4" /> {ok}</p>}
        <ErrorNote message={error} />

        <Card tone="lav">
          <h2 className="text-lg font-extrabold">Base resume</h2>
          <p className="mb-4 text-sm font-medium text-ink-soft">
            {p.resumeFilename ? <>Current: <strong>{p.resumeFilename}</strong> · updated {timeAgo(p.resumeUpdatedAt)}</> : 'Upload your standard resume. Every tailored version starts from this.'}
          </p>
          <label className="clay clay-sm clay-coral clay-btn cursor-pointer">
            <FileUp className="h-4 w-4" /> {busy === 'file' ? 'Uploading…' : 'Upload PDF, DOCX or TXT'}
            <input type="file" accept=".pdf,.docx,.txt,.md" className="sr-only" onChange={onFile} disabled={busy === 'file'} />
          </label>
          <details className="mt-4">
            <summary className="cursor-pointer text-sm font-bold text-ink-soft">Or paste your resume text</summary>
            <textarea className="clay-inset mt-3 h-48 w-full" value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="Paste your full resume here" aria-label="Resume text" />
            <Button tone="mint" className="mt-3" loading={busy === 'paste'} disabled={paste.trim().length < 100}
              onClick={() => run('paste', 'Resume saved', async () => { await api('/profile/resume/text', { body: { text: paste } }); setPaste(''); await load(); })}>Save pasted resume</Button>
          </details>
        </Card>

        <Card tone="peach">
          <h2 className="text-lg font-extrabold">Job criteria</h2>
          <p className="mb-5 text-sm font-medium text-ink-soft">Type a value and press Enter to add it.</p>
          <div className="grid gap-5 md:grid-cols-2">
            <Field label="Job titles" hint="Up to 3 are searched each hour"><TagInput value={c.titles} onChange={(v) => set('titles', v)} placeholder="e.g. React Developer" /></Field>
            <Field label="Locations" hint="Leave empty to search everywhere"><TagInput value={c.locations} onChange={(v) => set('locations', v)} placeholder="e.g. Bengaluru" /></Field>
            <Field label="Work mode">
              <select className="clay-inset w-full" value={c.workMode} onChange={(e) => set('workMode', e.target.value as Criteria['workMode'])}>
                <option value="any">Any</option><option value="remote">Remote</option><option value="hybrid">Hybrid</option><option value="onsite">On-site</option>
              </select>
            </Field>
            <Field label="Job type">
              <select className="clay-inset w-full" value={c.jobType} onChange={(e) => set('jobType', e.target.value as Criteria['jobType'])}>
                <option value="any">Any</option><option value="full_time">Full-time</option><option value="part_time">Part-time</option><option value="contract">Contract</option>
              </select>
            </Field>
            <Field label="Experience level">
              <select className="clay-inset w-full" value={c.experienceLevel} onChange={(e) => set('experienceLevel', e.target.value as Criteria['experienceLevel'])}>
                <option value="any">Any</option><option value="entry">Entry</option><option value="mid">Mid</option><option value="senior">Senior</option><option value="lead">Lead</option>
              </select>
            </Field>
            <Field label="Minimum yearly salary" hint="In your local currency. Leave empty for no minimum">
              <input type="number" min={0} className="clay-inset w-full" value={c.salaryMin ?? ''} onChange={(e) => set('salaryMin', e.target.value ? Number(e.target.value) : null)} placeholder="e.g. 1200000" />
            </Field>
            <Field label="Keywords to prefer"><TagInput value={c.includeKeywords} onChange={(v) => set('includeKeywords', v)} placeholder="e.g. TypeScript" /></Field>
            <Field label="Keywords to avoid"><TagInput value={c.excludeKeywords} onChange={(v) => set('excludeKeywords', v)} placeholder="e.g. unpaid" /></Field>
          </div>
          <div className="mt-6 grid gap-5 md:grid-cols-2">
            <div className="clay clay-sm clay-white !rounded-2xl p-4">
              <div className="flex items-center justify-between gap-4">
                <div><p className="text-sm font-extrabold">Hourly job search</p><p className="text-xs font-medium text-ink-soft">Last run {timeAgo(c.lastSearchAt)}</p></div>
                <Toggle checked={c.searchEnabled} onChange={(v) => set('searchEnabled', v)} label="Hourly job search" />
              </div>
            </div>
            <div className="clay clay-sm clay-white !rounded-2xl p-4">
              <label htmlFor="min" className="flex items-center justify-between text-sm font-extrabold">Minimum match score <span className="badge bg-lav-200 text-lav-700">{c.minMatchScore}%</span></label>
              <input id="min" type="range" min={30} max={95} step={5} value={c.minMatchScore} onChange={(e) => set('minMatchScore', Number(e.target.value))} className="mt-3 w-full accent-coral-500" />
              <p className="mt-1 text-xs font-medium text-ink-soft">Only jobs at or above this score get a tailored resume.</p>
            </div>
          </div>
          <h3 className="mb-3 mt-8 text-base font-extrabold">Where to search</h3>
          <div className="grid gap-5 md:grid-cols-2">
            <div className="clay clay-sm clay-white !rounded-2xl p-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-extrabold">Job feeds</p>
                  <p className="text-xs font-medium text-ink-soft">Arbeitnow and Remotive, plus Jooble or Adzuna if you added keys. Real postings with working links.</p>
                </div>
                <Toggle checked={c.useFeeds} onChange={(v) => set('useFeeds', v)} label="Search job feeds" />
              </div>
            </div>
            <div className="clay clay-sm clay-white !rounded-2xl p-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-extrabold">AI web search <span className="badge ml-1 bg-peach-200 text-peach-600">Experimental</span></p>
                  <p className="text-xs font-medium text-ink-soft">Gemini searches Google for openings. Every result must open a real page that mentions the job, so you may get fewer results. Uses your Gemini limit.</p>
                </div>
                <Toggle checked={c.useAiSearch} onChange={(v) => set('useAiSearch', v)} label="AI web search" />
              </div>
            </div>
          </div>
          {!c.useFeeds && !c.useAiSearch && <p className="mt-3 text-sm font-semibold text-coral-600">Turn on at least one option or searches will not run.</p>}

          <Button className="mt-6" loading={busy === 'criteria'} onClick={() => run('criteria', 'Criteria saved', async () => { const { lastSearchAt: _l, ...body } = c; await api('/profile/criteria', { method: 'PUT', body }); })}>
            <Save className="h-4 w-4" /> Save criteria
          </Button>
        </Card>

        <Card tone="sky">
          <h2 className="mb-4 text-lg font-extrabold">Account</h2>
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[220px] flex-1"><Field label="Name"><input className="clay-inset w-full" value={name} onChange={(e) => setName(e.target.value)} /></Field></div>
            <Button tone="mint" loading={busy === 'name'} disabled={!name.trim() || name === user.name} onClick={() => run('name', 'Name updated', async () => { await api('/profile/account', { method: 'PUT', body: { name } }); })}>Save name</Button>
            <Button tone="soft" onClick={logout}><LogOut className="h-4 w-4" /> Sign out</Button>
          </div>
          <p className="mt-3 text-sm font-medium text-ink-soft">{user.email}</p>
          <div className="mt-6 border-t border-sky-200 pt-5">
            <h3 className="text-base font-extrabold text-coral-700">Delete account</h3>
            <p className="mt-1 text-sm font-medium text-ink-soft">Permanently deletes your resume, criteria, tracked jobs, activity, and interview sessions.</p>
            <Button tone="peach" className="mt-3" loading={busy === 'delete'} onClick={() => run('delete', '', deleteAccount)}><Trash2 className="h-4 w-4" /> Delete account</Button>
          </div>
        </Card>
      </div>
    </>
  );
}
