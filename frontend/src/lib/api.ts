const BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';

export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

type Opts = { method?: string; body?: unknown; form?: FormData };

const csrfPath = '/auth/csrf';
let csrfToken: string | null = null;

async function getCsrfToken() {
  if (csrfToken) return csrfToken;
  const res = await fetch(BASE + csrfPath, { credentials: 'include' });
  if (!res.ok) throw new ApiError('Could not start a secure request. Refresh the page and try again.', res.status);
  const data = await res.json();
  csrfToken = data.token;
  return csrfToken;
}

export async function api<T = any>(path: string, opts: Opts = {}): Promise<T> {
  const method = opts.method ?? (opts.body || opts.form ? 'POST' : 'GET');
  const mutating = !['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase());
  const headers: Record<string, string> = {};
  if (opts.body) headers['Content-Type'] = 'application/json';
  if (mutating) headers['X-CSRF-Token'] = await getCsrfToken();
  const res = await fetch(BASE + path, {
    method,
    credentials: 'include',
    headers,
    body: opts.form ?? (opts.body ? JSON.stringify(opts.body) : undefined),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new ApiError(data.error || `Request failed (${res.status})`, res.status);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

export async function downloadResumePdf(id: string, filename: string) {
  const res = await fetch(`${BASE}/jobs/matches/${id}/resume.pdf`, { credentials: 'include' });
  if (!res.ok) throw new ApiError('Could not download the resume', res.status);
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

export const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong');
