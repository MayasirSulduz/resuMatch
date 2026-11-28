'use client';
import { KeyboardEvent, ReactNode, useState } from 'react';
import { Loader2, X } from 'lucide-react';

const cx = (...c: (string | false | undefined | null)[]) => c.filter(Boolean).join(' ');

export function Card({ tone = 'white', className, children }: { tone?: 'white' | 'lav' | 'mint' | 'peach' | 'sky' | 'soft'; className?: string; children: ReactNode }) {
  return <div className={cx('clay', `clay-${tone}`, 'p-5 sm:p-6', className)}>{children}</div>;
}

type BtnTone = 'coral' | 'lav' | 'mint' | 'peach' | 'sky' | 'soft';
export function Button({ tone = 'coral', loading, className, children, ...rest }:
  { tone?: BtnTone; loading?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button {...rest} disabled={rest.disabled || loading} className={cx('clay clay-sm clay-btn', `clay-${tone}`, tone !== 'coral' && 'text-ink', className)}>
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

export function LinkButton({ tone = 'coral', className, children, ...rest }:
  { tone?: BtnTone } & React.AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a {...rest} className={cx('clay clay-sm clay-btn', `clay-${tone}`, tone !== 'coral' && 'text-ink', className)}>{children}</a>;
}

export function Badge({ tone = 'soft', children }: { tone?: 'mint' | 'peach' | 'sky' | 'lav' | 'coral' | 'soft'; children: ReactNode }) {
  const map = {
    mint: 'bg-mint-200 text-mint-700', peach: 'bg-peach-200 text-peach-600', sky: 'bg-sky-200 text-sky-600',
    lav: 'bg-lav-300 text-lav-700', coral: 'bg-coral-300/60 text-coral-600', soft: 'bg-lav-100 text-ink-soft',
  };
  return <span className={cx('badge', map[tone])}>{children}</span>;
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-10 text-ink-soft" role="status">
      <Loader2 className="h-5 w-5 animate-spin" /> {label && <span className="text-sm font-semibold">{label}</span>}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="clay clay-soft flex flex-col items-center gap-2 px-6 py-10 text-center">
      <p className="text-base font-extrabold">{title}</p>
      {children && <div className="max-w-md text-sm font-medium text-ink-soft">{children}</div>}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm font-medium text-ink-soft">{subtitle}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-3">{actions}</div>
    </div>
  );
}

export function ErrorNote({ message }: { message: string | null }) {
  if (!message) return null;
  return <p role="alert" className="rounded-2xl bg-coral-300/40 px-4 py-3 text-sm font-semibold text-coral-600">{message}</p>;
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-bold">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs font-medium text-ink-mute">{hint}</span>}
    </label>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}
      className={cx('relative h-8 w-14 shrink-0 rounded-full transition-colors', checked ? 'bg-mint-400' : 'bg-lav-300')}
      style={{ boxShadow: 'inset 3px 3px 6px rgba(0,0,0,0.18), inset -2px -2px 5px rgba(255,255,255,0.5)' }}>
      <span className={cx('absolute top-1 h-6 w-6 rounded-full bg-white transition-all', checked ? 'left-7' : 'left-1')}
        style={{ boxShadow: '2px 2px 5px rgba(0,0,0,0.25), inset -1px -1px 3px rgba(0,0,0,0.08)' }} />
    </button>
  );
}

export function TagInput({ value, onChange, placeholder }: { value: string[]; onChange: (v: string[]) => void; placeholder?: string }) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const t = draft.trim().replace(/,$/, '');
    if (t && !value.some((v) => v.toLowerCase() === t.toLowerCase())) onChange([...value, t]);
    setDraft('');
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(); }
    else if (e.key === 'Backspace' && !draft && value.length) onChange(value.slice(0, -1));
  };
  return (
    <div className="clay-inset flex flex-wrap items-center gap-2 !py-2">
      {value.map((t) => (
        <span key={t} className="clay clay-sm clay-lav inline-flex items-center gap-1 !rounded-xl px-2.5 py-1 text-xs font-bold">
          {t}
          <button type="button" aria-label={`Remove ${t}`} onClick={() => onChange(value.filter((v) => v !== t))}><X className="h-3 w-3" /></button>
        </span>
      ))}
      <input value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={onKey} onBlur={add}
        placeholder={value.length ? '' : placeholder} className="min-w-[8rem] flex-1 bg-transparent py-1 text-sm font-medium outline-none placeholder:text-ink-mute/70" />
    </div>
  );
}

export function ScoreRing({ score, size = 56 }: { score: number | null; size?: number }) {
  const s = score ?? 0;
  const r = 20, c = 2 * Math.PI * r;
  const color = s >= 85 ? '#34C38A' : s >= 70 ? '#8B6CEF' : s >= 50 ? '#FFB38A' : '#FF7B6B';
  return (
    <div className="clay clay-sm clay-white relative shrink-0 !rounded-full" style={{ width: size, height: size }} aria-label={`Match score ${s} percent`}>
      <svg viewBox="0 0 48 48" className="h-full w-full -rotate-90 p-1">
        <circle cx="24" cy="24" r={r} fill="none" stroke="#E7E0FB" strokeWidth="5" />
        <circle cx="24" cy="24" r={r} fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" strokeDasharray={`${(s / 100) * c} ${c}`} />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-[13px] font-extrabold">{score ?? '–'}</span>
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, ['mint' | 'lav' | 'soft' | 'coral', string]> = {
    ready: ['mint', 'Resume ready'], applied: ['lav', 'Applied'], new: ['soft', 'Needs resume'], dismissed: ['coral', 'Dismissed'],
  };
  const [tone, label] = map[status] ?? ['soft', status];
  return <Badge tone={tone}>{label}</Badge>;
}
