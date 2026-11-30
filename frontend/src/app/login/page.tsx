'use client';
import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { GoogleLogin, GoogleOAuthProvider } from '@react-oauth/google';
import { Clock, FileText, MessagesSquare } from 'lucide-react';
import { api, errMsg } from '@/lib/api';
import { Button, ErrorNote, Field } from '@/components/ui';


export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<'login' | 'signup' | 'forgot'>('login');
  const [otpSent, setOtpSent] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [otp, setOtp] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [googleClientId, setGoogleClientId] = useState('');

  useEffect(() => {
    api<{ user: unknown; googleClientId: string | null }>('/auth/session')
      .then((s) => {
        if (s.user) router.replace('/dashboard');
        if (s.googleClientId) setGoogleClientId(s.googleClientId);
      })
      .catch(() => {});
  }, [router]);

  function switchMode(next: 'login' | 'signup' | 'forgot') {
    setMode(next);
    setError(null);
    setNotice(null);
    setOtpSent(false);
    setOtp('');
    setPassword('');
    setConfirm('');
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null); setNotice(null);
    try {
      if (mode === 'forgot') {
        if (!otpSent) {
          await api('/auth/forgot-password', { body: { email } });
          setOtpSent(true);
          setNotice('If that email is registered, we sent a 6-digit code. It expires in 10 minutes.');
        } else {
          if (password !== confirm) throw new Error('Passwords do not match');
          await api('/auth/reset-password', { body: { email, otp, password } });
          router.replace('/dashboard');
          return;
        }
      } else {
        await api(mode === 'login' ? '/auth/login' : '/auth/signup', {
          body: mode === 'login' ? { email, password } : { name, email, password },
        });
        router.replace('/dashboard');
        return;
      }
    } catch (err) { setError(errMsg(err)); }
    setBusy(false);
  }

  async function google(credential?: string) {
    if (!credential) return;
    try { await api('/auth/google', { body: { credential } }); router.replace('/dashboard'); }
    catch (err) { setError(errMsg(err)); }
  }

  const features = [
    { icon: Clock, tone: 'mint', text: 'Searches for new jobs every hour' },
    { icon: FileText, tone: 'peach', text: 'Tailors your resume to each job' },
    { icon: MessagesSquare, tone: 'sky', text: 'Practice the interview before you apply' },
  ] as const;

  const heading = mode === 'signup' ? 'Create your account' : mode === 'forgot' ? 'Reset your password' : 'Welcome back';
  const sub = mode === 'signup'
    ? 'It takes a minute to set up.'
    : mode === 'forgot'
      ? (otpSent ? 'Enter the code we emailed you, then choose a new password.' : 'Enter the email on your account. We will send a one-time code.')
      : 'Sign in with Google or your email.';

  return (
    <main className="flex min-h-screen items-center justify-center p-4 sm:p-8">
      <div className="clay clay-white grid w-full max-w-5xl overflow-hidden !rounded-[40px] lg:grid-cols-2">
        <section className="clay-lav flex flex-col justify-between gap-10 p-8 sm:p-12" style={{ boxShadow: 'inset -6px 0 14px rgba(124,92,230,0.15)' }}>
          <div className="flex items-center gap-3">
            <div className="clay clay-sm clay-mint flex h-12 w-12 items-center justify-center !rounded-2xl text-xl font-extrabold text-mint-700">R</div>
            <span className="text-2xl font-extrabold tracking-tight">Resumatch</span>
          </div>
          <div>
            <h1 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">Stop searching.<br />Start interviewing.</h1>
            <p className="mt-3 max-w-sm text-sm font-medium text-ink-soft">Set your criteria once. Resumatch finds the jobs and has a resume ready for each one.</p>
          </div>
          <ul className="space-y-3">
            {features.map(({ icon: Icon, tone, text }) => (
              <li key={text} className={`clay clay-sm clay-${tone} flex items-center gap-3 !rounded-2xl px-4 py-3 text-sm font-bold`}>
                <Icon className="h-5 w-5 shrink-0" strokeWidth={2.4} /> {text}
              </li>
            ))}
          </ul>
        </section>

        <section className="p-8 sm:p-12">
          {mode !== 'forgot' && (
            <div className="clay clay-soft mb-8 grid grid-cols-2 gap-1 !rounded-2xl p-1.5" role="tablist">
              {(['login', 'signup'] as const).map((m) => (
                <button key={m} role="tab" aria-selected={mode === m} onClick={() => switchMode(m)}
                  className={`rounded-xl py-2.5 text-sm font-bold transition ${mode === m ? 'clay-coral clay-sm' : 'text-ink-soft'}`}>
                  {m === 'login' ? 'Sign in' : 'Create account'}
                </button>
              ))}
            </div>
          )}

          <h2 className="mb-1 text-2xl font-extrabold">{heading}</h2>
          <p className="mb-6 text-sm font-medium text-ink-soft">{sub}</p>

          {mode !== 'forgot' && googleClientId && (
            <>
              <div className="mb-2 flex justify-center">
                <GoogleOAuthProvider clientId={googleClientId}>
                  <GoogleLogin onSuccess={(r) => google(r.credential)} onError={() => setError('Google sign-in failed')}
                    shape="pill" text="continue_with" width="320" />
                </GoogleOAuthProvider>
              </div>
              <div className="my-6 flex items-center gap-3 text-xs font-bold text-ink-mute"><span className="h-px flex-1 bg-lav-300" />or email<span className="h-px flex-1 bg-lav-300" /></div>
            </>
          )}

          <form onSubmit={submit} className="space-y-4">
            {mode === 'signup' && (
              <Field label="Full name"><input className="clay-inset w-full" value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" placeholder="Asha Rao" /></Field>
            )}
            <Field label="Email">
              <input type="email" className="clay-inset w-full" value={email} onChange={(e) => setEmail(e.target.value)}
                required autoComplete="email" placeholder="you@example.com" readOnly={mode === 'forgot' && otpSent} />
            </Field>
            {mode !== 'forgot' && (
              <Field label="Password" hint={mode === 'signup' ? 'At least 8 characters' : undefined}>
                <input type="password" className="clay-inset w-full" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={mode === 'signup' ? 8 : 1}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'} placeholder="••••••••" />
              </Field>
            )}
            {mode === 'login' && (
              <div className="-mt-2 text-right">
                <button type="button" onClick={() => switchMode('forgot')} className="text-sm font-bold text-lav-700 hover:underline">
                  Forgot password?
                </button>
              </div>
            )}
            {mode === 'forgot' && otpSent && (
              <>
                <Field label="Code from email">
                  <input className="clay-inset w-full tracking-[0.4em]" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    required inputMode="numeric" autoComplete="one-time-code" placeholder="000000" minLength={6} maxLength={6} />
                </Field>
                <Field label="New password" hint="At least 8 characters">
                  <input type="password" className="clay-inset w-full" value={password} onChange={(e) => setPassword(e.target.value)}
                    required minLength={8} autoComplete="new-password" placeholder="••••••••" />
                </Field>
                <Field label="Confirm password">
                  <input type="password" className="clay-inset w-full" value={confirm} onChange={(e) => setConfirm(e.target.value)}
                    required minLength={8} autoComplete="new-password" placeholder="••••••••" />
                </Field>
              </>
            )}
            {notice && <p className="rounded-2xl bg-mint-200/80 px-4 py-3 text-sm font-semibold text-mint-700">{notice}</p>}
            <ErrorNote message={error} />
            <Button type="submit" loading={busy} className="w-full !py-3.5 text-base">
              {mode === 'signup' ? 'Create account' : mode === 'forgot' ? (otpSent ? 'Reset password' : 'Send code') : 'Sign in'}
            </Button>
          </form>

          {mode === 'forgot' && (
            <div className="mt-5 flex flex-col items-center gap-2">
              {otpSent && (
                <button type="button" disabled={busy} onClick={async () => {
                  setBusy(true); setError(null); setNotice(null);
                  try {
                    await api('/auth/forgot-password', { body: { email } });
                    setNotice('If that email is registered, we sent a new code.');
                  } catch (err) { setError(errMsg(err)); }
                  setBusy(false);
                }} className="text-sm font-bold text-lav-700 hover:underline">
                  Resend code
                </button>
              )}
              <button type="button" onClick={() => switchMode('login')} className="text-sm font-bold text-ink-soft hover:underline">
                Back to sign in
              </button>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
