import { config } from '../config';
import { HttpError } from '../middleware/errors';

export type ChatMsg = { role: 'user' | 'assistant'; content: string };
type Provider = 'gemini' | 'groq' | 'mistral';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Free tiers are rate-limited: run AI calls one at a time with a small gap between them.
let queue: Promise<unknown> = Promise.resolve();
export function throttled<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn);
  queue = run.then(() => sleep(config.aiMinIntervalMs), () => sleep(config.aiMinIntervalMs));
  return run;
}

async function callGemini(system: string, messages: ChatMsg[], maxTokens: number): Promise<string> {
  if (!config.geminiKey) throw new HttpError(503, 'AI is not configured. Add GEMINI_API_KEY to backend/.env.');
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${config.geminiModel}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': config.geminiKey },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
      // Gemini 2.5 models count internal "thinking" tokens toward this limit, so leave headroom.
      generationConfig: { maxOutputTokens: maxTokens + 2048, temperature: 0.6 },
    }),
  });
  if (!res.ok) throw new HttpError(res.status === 429 ? 429 : 502, `Gemini error ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data: any = await res.json();
  const text = (data.candidates?.[0]?.content?.parts ?? []).map((p: any) => p.text ?? '').join('').trim();
  if (!text) throw new HttpError(502, 'Gemini returned an empty answer');
  return text;
}

async function callMistral(system: string, messages: ChatMsg[], maxTokens: number): Promise<string> {
  if (!config.mistralKey) throw new HttpError(503, 'AI is not configured. Add MISTRAL_API_KEY to backend/.env.');
  const res = await fetch('https://api.mistral.ai/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.mistralKey}` },
    body: JSON.stringify({
      model: config.mistralModel, max_tokens: maxTokens, temperature: 0.6,
      messages: [{ role: 'system', content: system }, ...messages],
    }),
  });
  if (!res.ok) throw new HttpError(res.status === 429 ? 429 : 502, `Mistral error ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data: any = await res.json();
  const text = String(data.choices?.[0]?.message?.content ?? '').trim();
  if (!text) throw new HttpError(502, 'Mistral returned an empty answer');
  return text;
}

async function callGroq(system: string, messages: ChatMsg[], maxTokens: number): Promise<string> {
  if (!config.groqKey) throw new HttpError(503, 'AI is not configured. Add GROQ_API_KEY to backend/.env.');
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.groqKey}` },
    body: JSON.stringify({
      model: config.groqModel, max_tokens: maxTokens, temperature: 0.6,
      messages: [{ role: 'system', content: system }, ...messages],
    }),
  });
  if (!res.ok) throw new HttpError(res.status === 429 ? 429 : 502, `Groq error ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data: any = await res.json();
  const text = String(data.choices?.[0]?.message?.content ?? '').trim();
  if (!text) throw new HttpError(502, 'Groq returned an empty answer');
  return text;
}

function configuredProviders(): Provider[] {
  const hasKey = (provider: Provider) => {
    if (provider === 'gemini') return Boolean(config.geminiKey);
    if (provider === 'groq') return Boolean(config.groqKey);
    return Boolean(config.mistralKey);
  };
  return (['gemini', 'groq', 'mistral'] as Provider[]).filter(hasKey);
}

function callProvider(provider: Provider, system: string, messages: ChatMsg[], maxTokens: number) {
  if (provider === 'gemini') return callGemini(system, messages, maxTokens);
  if (provider === 'groq') return callGroq(system, messages, maxTokens);
  return callMistral(system, messages, maxTokens);
}

async function callWithRetries(provider: Provider, system: string, messages: ChatMsg[], maxTokens: number, retries: number) {
  for (let attempt = 0; ; attempt++) {
    try { return await callProvider(provider, system, messages, maxTokens); }
    catch (e: any) {
      // When no backup is available, give a rate-limited provider a few chances to recover.
      if (e?.status === 429 && attempt < retries) { await sleep(8000 * (attempt + 1)); continue; }
      throw e;
    }
  }
}

/** Gemini with Google Search grounding turned on (the model can look things up on the web). */
export async function geminiSearchComplete(system: string, user: string, maxTokens = 2000): Promise<string> {
  if (!config.geminiKey) throw new HttpError(503, 'AI web search needs GEMINI_API_KEY in backend/.env.');
  return throttled(async () => {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${config.geminiSearchModel}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': config.geminiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: user }] }],
        tools: [{ google_search: {} }],
        generationConfig: { maxOutputTokens: maxTokens + 2048, temperature: 0.2 },
      }),
    });
    if (!res.ok) {
      throw new HttpError(res.status === 429 ? 429 : 502,
        `AI web search failed (${res.status}). Google Search may not be available on your Gemini plan or model. Try GEMINI_SEARCH_MODEL=gemini-3.8-flash. ${(await res.text()).slice(0, 150)}`);
    }
    const data: any = await res.json();
    return (data.candidates?.[0]?.content?.parts ?? []).map((p: any) => p.text ?? '').join('').trim();
  });
}

async function complete(system: string, messages: ChatMsg[], maxTokens = 1500): Promise<string> {
  return throttled(async () => {
    const providers = configuredProviders();
    if (!providers.length) throw new HttpError(503, 'AI is not configured. Add GEMINI_API_KEY, GROQ_API_KEY, or MISTRAL_API_KEY to backend/.env.');

    let lastError: unknown;
    for (let index = 0; index < providers.length; index++) {
      const provider = providers[index];
      try {
        // Switch immediately when a second configured provider is available.
        return await callWithRetries(provider, system, messages, maxTokens, providers.length === 1 ? 3 : 0);
      } catch (e: any) {
        lastError = e;
        if (index + 1 < providers.length) {
          console.warn(`[ai] ${provider} failed (${e?.status ?? 'unknown'}); trying ${providers[index + 1]}`);
          continue;
        }
      }
    }
    throw lastError;
  });
}

const clip = (s: string | null | undefined, n: number) => (s ?? '').slice(0, n);

export type JobForAI = { title: string; company: string; location: string; description: string };
export type CriteriaForAI = {
  titles: string[]; locations: string[]; workMode: string; jobType: string;
  experienceLevel: string; salaryMin: number | null; includeKeywords: string[]; excludeKeywords: string[];
};

export async function scoreMatch(resume: string, criteria: CriteriaForAI, job: JobForAI) {
  const system = `You are a strict, realistic technical recruiter. Score how well a candidate fits a job.
Consider the resume, the job description, and the candidate's stated preferences.
Reply with ONLY a JSON object: {"score": <integer 0-100>, "reason": "<max 2 short sentences>"}.
Be honest: 90+ means an excellent fit, 70-89 a good fit, below 50 a poor fit.`;
  const user = `CANDIDATE PREFERENCES:
${JSON.stringify(criteria)}

RESUME:
${clip(resume, 10000)}

JOB: ${job.title} at ${job.company} (${job.location})
${clip(job.description, 4000)}`;
  const text = await complete(system, [{ role: 'user', content: user }], 300);
  const match = text.match(/\{[\s\S]*\}/);
  try {
    const parsed = JSON.parse(match?.[0] ?? '');
    return { score: Math.max(0, Math.min(100, Math.round(Number(parsed.score)))), reason: String(parsed.reason ?? '') };
  } catch {
    return { score: 0, reason: 'Could not score this job.' };
  }
}

export async function tailorResume(resume: string, job: JobForAI) {
  const system = `You tailor resumes to specific job postings.
STRICT RULES:
- Use ONLY facts that exist in the candidate's original resume. Never invent employers, titles, dates, degrees, skills, metrics or certifications.
- Read the complete job description and compare its responsibilities and requirements against the complete original resume.
- Produce a visibly job-specific resume, not a lightly reformatted copy. Rewrite the summary for this role, prioritize relevant skills, and reorder/rewrite relevant bullets while preserving their factual meaning.
- Use important job-description terminology only where it accurately describes the candidate's existing experience. Do not claim missing qualifications; leave unsupported requirements out.
- Preserve the candidate's name, contact details, employers, role titles, dates, education, projects, and every stated metric accurately.
- Keep it to one or two pages of content, ATS-friendly, no tables.
OUTPUT FORMAT (plain Markdown, nothing else, no commentary):
## Full Name
Contact line (email | phone | location | links)
## Summary
## Skills
## Experience
(### Role — Company | dates, then "- " bullets)
## Projects
## Education
Omit a section if the original resume has no content for it.`;
  const user = `ORIGINAL RESUME (use all of it):\n${resume}\n\nCOMPLETE TARGET JOB DESCRIPTION:\nTitle: ${job.title}\nCompany: ${job.company}\nLocation: ${job.location}\n${job.description}`;
  const tailored = await complete(system, [{ role: 'user', content: user }], 2500);
  const words = (value: string) => new Set(value.toLowerCase().match(/[a-z0-9+#.]+/g) ?? []);
  const overlapWithOriginal = (value: string) => {
    const originalWords = words(resume);
    const candidateWords = words(value);
    return [...candidateWords].filter((word) => originalWords.has(word)).length / Math.max(1, candidateWords.size);
  };
  const overlap = overlapWithOriginal(tailored);
  if (overlap < 0.94) return tailored;

  const retrySystem = `${system}\n\nThe previous draft was too close to the original. Make the role-specific changes explicit in the summary, skill ordering, and relevant bullet wording. Keep every claim supported by the original resume.`;
  const revised = await complete(retrySystem, [{ role: 'user', content: `${user}\n\nPREVIOUS DRAFT THAT MUST BE IMPROVED:\n${tailored}` }], 2500);
  if (overlapWithOriginal(revised) >= 0.94) {
    throw new HttpError(502, 'The AI could not produce a resume that is meaningfully tailored to this job. Please try generating it again.');
  }
  return revised;
}

export async function interviewTurn(opts: { roleTitle: string; company?: string; jobDescription?: string; resume?: string; history: ChatMsg[] }) {
  const system = `You are a friendly but rigorous interviewer running a mock interview for the role "${opts.roleTitle}"${opts.company ? ` at ${opts.company}` : ''}.
${opts.jobDescription ? `JOB DESCRIPTION:\n${clip(opts.jobDescription, 3000)}\n` : ''}${opts.resume ? `CANDIDATE RESUME:\n${clip(opts.resume, 5000)}\n` : ''}
RULES:
- Ask exactly ONE question at a time. Mix behavioural, role-specific technical, and situational questions. Draw on the candidate's resume when you can.
- When the candidate answers, reply in this format:
**Feedback:** 2-3 sentences on what was strong and what was missing.
**Score:** X/10
**Better answer tip:** one concrete suggestion.
**Next question:** the next question.
- For the very first message, greet the candidate in one sentence and ask the first question (no feedback).
- Keep replies under 180 words.`;
  const messages: ChatMsg[] = [{ role: 'user', content: 'Please begin the interview.' }, ...opts.history];
  return complete(system, messages, 700);
}
