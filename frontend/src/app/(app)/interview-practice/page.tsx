'use client';
import { FormEvent, Fragment, useEffect, useRef, useState } from 'react';
import { Bot, MessageSquarePlus, Send } from 'lucide-react';
import { api, errMsg } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import type { ChatMsg, MatchJob, Session, SessionSummary } from '@/lib/types';
import { Button, Card, Empty, ErrorNote, Field, PageHeader, Spinner } from '@/components/ui';

/** Renders **bold** segments and keeps line breaks. */
function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split('\n').map((line, i) => (
        <p key={i} className={line ? 'mb-1.5 last:mb-0' : 'h-2'}>
          {line.split(/(\*\*[^*]+\*\*)/g).map((part, k) =>
            part.startsWith('**') && part.endsWith('**') ? <strong key={k}>{part.slice(2, -2)}</strong> : <Fragment key={k}>{part}</Fragment>)}
        </p>
      ))}
    </>
  );
}

export default function InterviewPage() {
  const [matches, setMatches] = useState<MatchJob[]>([]);
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [session, setSession] = useState<Session | null>(null);
  const [jobId, setJobId] = useState('');
  const [role, setRole] = useState('');
  const [input, setInput] = useState('');
  const [starting, setStarting] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const loadSessions = () => api<SessionSummary[]>('/interview/sessions').then(setSessions).catch(() => {});
  useEffect(() => {
    api<MatchJob[]>('/jobs/matches?status=all').then(setMatches).catch(() => {});
    loadSessions();
  }, []);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [session?.messages.length, sending]);

  async function start(e: FormEvent) {
    e.preventDefault();
    setStarting(true); setError(null);
    try {
      setSession(await api<Session>('/interview/sessions', { body: jobId ? { userJobId: jobId } : { roleTitle: role } }));
      loadSessions();
    } catch (err) { setError(errMsg(err)); }
    setStarting(false);
  }

  async function send(e: FormEvent) {
    e.preventDefault();
    if (!session || !input.trim() || sending) return;
    const message = input.trim();
    setInput(''); setSending(true); setError(null);
    setSession({ ...session, messages: [...session.messages, { role: 'user', content: message }] });
    try {
      const { reply } = await api<{ reply: string }>(`/interview/sessions/${session.id}/message`, { body: { message } });
      setSession((s) => s && { ...s, messages: [...s.messages, { role: 'assistant', content: reply } as ChatMsg] });
    } catch (err) { setError(errMsg(err)); }
    setSending(false);
  }

  async function open(id: string) {
    setError(null);
    try { setSession(await api<Session>(`/interview/sessions/${id}`)); } catch (err) { setError(errMsg(err)); }
  }

  return (
    <>
      <PageHeader title="AI interview practice" subtitle="Answer one question at a time and get feedback, a score and a tip after each answer." />
      <ErrorNote message={error} />
      <div className="mt-2 grid gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
        <div className="space-y-4">
          <Card tone="lav">
            <h2 className="mb-3 flex items-center gap-2 text-base font-extrabold"><MessageSquarePlus className="h-4 w-4" /> New practice session</h2>
            <form onSubmit={start} className="space-y-3">
              <Field label="Practice for a matched job">
                <select className="clay-inset w-full" value={jobId} onChange={(e) => setJobId(e.target.value)}>
                  <option value="">Choose a job…</option>
                  {matches.map((m) => <option key={m.id} value={m.id}>{m.title} · {m.company}</option>)}
                </select>
              </Field>
              {!jobId && (
                <Field label="Or enter any role"><input className="clay-inset w-full" placeholder="e.g. Frontend Developer" value={role} onChange={(e) => setRole(e.target.value)} /></Field>
              )}
              <Button type="submit" loading={starting} disabled={!jobId && !role.trim()} className="w-full">Start interview</Button>
            </form>
          </Card>

          <Card tone="soft">
            <h2 className="mb-3 text-base font-extrabold">Past sessions</h2>
            {sessions.length === 0 ? <p className="text-sm font-semibold text-ink-soft">No sessions yet.</p> : (
              <ul className="space-y-2">
                {sessions.map((s) => (
                  <li key={s.id}>
                    <button onClick={() => open(s.id)} className={`clay clay-sm clay-white block w-full !rounded-2xl px-3 py-2.5 text-left ${session?.id === s.id ? 'ring-2 ring-coral-400' : ''}`}>
                      <p className="truncate text-sm font-extrabold">{s.roleTitle}</p>
                      <p className="text-xs font-semibold text-ink-mute">{Math.ceil(s.messageCount / 2)} questions · {timeAgo(s.createdAt)}</p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        {!session ? (
          <Empty title="Ready when you are">Pick one of your matched jobs, or type a role, then start. Your resume and the job description shape the questions.</Empty>
        ) : (
          <Card tone="soft" className="flex h-[70vh] min-h-[420px] flex-col !p-4">
            <div className="mb-3 flex items-center gap-3 px-1">
              <div className="clay clay-sm clay-mint flex h-10 w-10 items-center justify-center !rounded-full"><Bot className="h-5 w-5" /></div>
              <div><p className="text-sm font-extrabold">{session.roleTitle}</p><p className="text-xs font-semibold text-ink-mute">Mock interview</p></div>
            </div>
            <div className="scroll-clay flex-1 space-y-3 overflow-y-auto px-1 pb-2" aria-live="polite">
              {session.messages.map((m, i) => (
                <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`clay clay-sm max-w-[88%] !rounded-3xl px-4 py-3 text-sm font-medium leading-relaxed ${m.role === 'user' ? 'clay-mint' : 'clay-white'}`}>
                    <Rich text={m.content} />
                  </div>
                </div>
              ))}
              {sending && <div className="flex"><div className="clay clay-sm clay-white !rounded-3xl px-4"><Spinner label="Thinking" /></div></div>}
              <div ref={endRef} />
            </div>
            <form onSubmit={send} className="mt-2 flex items-end gap-2">
              <textarea className="clay-inset max-h-40 min-h-[48px] flex-1 resize-none" rows={2} placeholder="Type your answer…" value={input} aria-label="Your answer"
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(e as unknown as FormEvent); } }} />
              <Button type="submit" disabled={!input.trim() || sending} aria-label="Send answer" className="!h-12 !px-4"><Send className="h-4 w-4" /></Button>
            </form>
          </Card>
        )}
      </div>
    </>
  );
}
