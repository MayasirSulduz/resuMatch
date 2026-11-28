import crypto from 'crypto';
import dns from 'dns/promises';
import net from 'net';
import { config } from '../config';
import { geminiSearchComplete } from './ai';
import type { RawJob } from './adzuna';
import { stripHtml } from './text';

type Query = { what?: string; where?: string; page?: number };

let calls = { day: '', n: 0 };
function withinDailyCap() {
  const day = new Date().toISOString().slice(0, 10);
  if (calls.day !== day) calls = { day, n: 0 };
  if (calls.n >= config.aiSearchMaxPerDay) { console.warn(`[ai-search] daily cap (${config.aiSearchMaxPerDay}) reached`); return false; }
  calls.n++;
  return true;
}

// ---- Safety: only fetch public web pages (the URLs come from an AI model) ----------
function isPrivateIp(ip: string): boolean {
  if (ip.startsWith('::ffff:')) return isPrivateIp(ip.slice(7));
  if (net.isIPv6(ip)) return ip === '::1' || ip === '::' || /^f[cd]/i.test(ip) || /^fe80/i.test(ip);
  const [a, b] = ip.split('.').map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31) || (a === 100 && b >= 64 && b <= 127);
}
async function isPublicHost(host: string): Promise<boolean> {
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) return false;
  if (net.isIP(host)) return !isPrivateIp(host);
  try { return (await dns.lookup(host, { all: true })).every((a) => !isPrivateIp(a.address)); } catch { return false; }
}

async function fetchPublic(url: string): Promise<{ status: number; body: string; finalUrl: string } | null> {
  let current = url;
  for (let hop = 0; hop < 6; hop++) {
    let u: URL;
    try { u = new URL(current); } catch { return null; }
    if (!/^https?:$/.test(u.protocol) || !(await isPublicHost(u.hostname))) return null;
    const res = await fetch(current, {
      redirect: 'manual', signal: AbortSignal.timeout(8000),
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; ResumatchBot/1.0)', Accept: 'text/html,application/xhtml+xml' },
    }).catch(() => null);
    if (!res) return null;
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc) return null;
      current = new URL(loc, current).toString();
      continue;
    }
    const body = res.ok ? (await res.text().catch(() => '')).slice(0, 400_000) : '';
    return { status: res.status, body, finalUrl: current };
  }
  return null;
}

/** Keeps a listing only if its link opens a real page that mentions the job title. */
async function verify(j: { title: string; company: string; location: string; url: string; summary: string }): Promise<RawJob | null> {
  const page = await fetchPublic(j.url);
  if (!page || page.status !== 200 || !page.body) return null;
  const text = stripHtml(page.body);
  const tokens = j.title.toLowerCase().split(/[^a-z0-9+#.]+/).filter((t) => t.length > 2);
  const lower = text.toLowerCase();
  if (!tokens.length || tokens.filter((t) => lower.includes(t)).length / tokens.length < 0.6) return null;
  return {
    source: 'ai',
    externalId: crypto.createHash('sha1').update(page.finalUrl).digest('hex').slice(0, 20),
    title: j.title.slice(0, 200), company: j.company || 'Unknown company', location: j.location || '',
    description: (j.summary ? `${j.summary}\n\n` : '') + text.slice(0, 3000),
    url: page.finalUrl, salaryMin: null, salaryMax: null, contractTime: null, category: null, postedAt: null,
  };
}

const SYSTEM = `You are a job-search assistant with access to Google Search.
Find REAL job postings that are currently open. Rules:
- Only include a job if you found its posting page via search. Never invent companies, titles or links.
- "url" must be the direct link to that single posting (not a search page or a company homepage).
- Return at most 8 jobs.
Reply with ONLY a JSON array, no other text: [{"title":"","company":"","location":"","url":"","summary":"one sentence"}]
If you find none, reply [].`;

export async function aiWebSearch(q: Query): Promise<{ jobs: RawJob[]; total: number }> {
  if ((q.page ?? 1) > 1 || !q.what) return { jobs: [], total: 0 };
  if (!withinDailyCap()) return { jobs: [], total: 0 };

  const text = await geminiSearchComplete(SYSTEM, `Find current job openings for "${q.what}"${q.where ? ` in ${q.where}` : ''}.`);
  const start = text.indexOf('['), end = text.lastIndexOf(']');
  let items: any[] = [];
  try { items = JSON.parse(text.slice(start, end + 1)); } catch { return { jobs: [], total: 0 }; }
  if (!Array.isArray(items)) return { jobs: [], total: 0 };

  const candidates = items
    .filter((i) => i && typeof i.title === 'string' && typeof i.url === 'string')
    .slice(0, 8)
    .map((i) => ({ title: String(i.title), company: String(i.company ?? ''), location: String(i.location ?? ''), url: String(i.url), summary: String(i.summary ?? '') }));

  const jobs: RawJob[] = [];
  for (let k = 0; k < candidates.length; k += 4) {
    const checked = await Promise.all(candidates.slice(k, k + 4).map((c) => verify(c).catch(() => null)));
    checked.forEach((j) => j && jobs.push(j));
  }
  console.log(`[ai-search] "${q.what}": ${candidates.length} suggested, ${jobs.length} verified`);
  return { jobs, total: jobs.length };
}
