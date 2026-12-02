# Resumatch

AI job search that finds jobs matching your resume every hour, scores them, and tailors your resume for each one.
You review and apply yourself.

**Stack:** Next.js 14 (App Router) · React · Tailwind CSS · Node.js + Express · PostgreSQL (Neon) · Gemini or Mistral API (free tiers) · Jooble / Arbeitnow / Remotive / Adzuna job sources · TypeScript

```
resumatch/
├── frontend/   Next.js app (Claymorphic UI)   → http://localhost:3000
└── backend/    Express API + hourly cron      → http://localhost:4000
```

## 1. Get your keys
| What | Where | Needed for |
|---|---|---|
| Neon connection string | https://neon.tech → create project → copy connection string | Database |
| Gemini API key (free) | https://aistudio.google.com/apikey | Match scoring, resume tailoring, interview practice |
| *or* Mistral API key (free) | https://console.mistral.ai → Experiment plan | Same as above (use one or the other) |
| Jooble API key *(recommended for India)* | https://in.jooble.org/api/about → fill the form; key arrives by email | Job search |
| *(none)* | Arbeitnow and Remotive need no key | Job search (Europe + remote jobs) |
| Adzuna *(optional)* | https://developer.adzuna.com | Job search. The free key is only a 25-call test; full access needs a card and a paid plan |
| Google OAuth client ID *(optional)* | Google Cloud Console → Credentials → OAuth client (Web). Add `http://localhost:3000` as an authorised JavaScript origin | "Continue with Google". Set `GOOGLE_CLIENT_ID` in `backend/.env` and restart the API |
| SMTP *(optional, for password reset)* | Gmail app password, Resend, or any SMTP host | Forgot-password OTP emails. Set `SMTP_HOST`, `SMTP_PORT` (587 or 465), `SMTP_USER`, `SMTP_PASS`, and optional `SMTP_FROM`. In local development without SMTP, the code is printed in the backend terminal |

## 2. Run the backend
```bash
cd backend
cp .env.example .env        # fill in DATABASE_URL, JWT_SECRET, at least one AI provider key, and JOOBLE_API_KEY if you have one
npm install
npm run migrate             # creates the tables in Neon
npm run dev                 # API on :4000
```

## 3. Run the frontend
```bash
cd frontend
cp .env.local.example .env.local
npm install
npm run dev                 # app on :3000
```

Open http://localhost:3000, create an account, then **Settings**: upload your resume and set your job titles/locations. Press **Search now** on the Dashboard to test without waiting for the hour.

## How it works
1. **Hourly cron** (`node-cron`, minute 0) runs for every user who has a resume, at least one job title and the toggle on.
2. It searches Adzuna for up to 3 titles x 3 locations, stores jobs, and skips ones you have already seen or that contain your "avoid" keywords.
3. The AI scores the best new jobs (default 5 per run) against your resume and criteria.
4. Jobs at or above your minimum score get a **tailored resume** (default 2 per run). The AI may only reorder and reword what is already in your resume; it is told never to invent experience.
5. Review the resume in **Matching jobs**, edit it, download the PDF, click **Open job & apply**, then **Mark as applied**.

Free-tier limits: free AI plans cap requests per minute and per day. The app spaces out its AI calls (`AI_MIN_INTERVAL_MS`) and retries on 429 errors. If you hit daily limits, lower `MAX_SCORE_PER_RUN` / `MAX_TAILOR_PER_RUN`. Check your current limits in Google AI Studio or the Mistral console.
Privacy: free tiers may use your prompts to improve the provider's models, and your resume is sent in those prompts. Read each provider's current data terms, or use a paid plan if that matters to you.

### AI provider fallback
Set `GEMINI_API_KEY`, `GROQ_API_KEY`, and `MISTRAL_API_KEY` to enable automatic fallback for match scoring, tailored resumes, and interview practice. Resumatch tries providers in this order: **Gemini → Groq → Mistral**. It skips a provider without a key and switches when a provider is unavailable, rate-limited, or returns an upstream error. AI web search remains Gemini-only because it requires Google Search grounding.

## Security
- Keep credentials only in ignored environment files. Never commit `backend/.env`, `frontend/.env.local`, or Google OAuth client-secret downloads.
- The API uses a CSRF token for every state-changing request, including sign-in and account changes. The frontend handles this automatically.
- AI-heavy actions have per-user rate limits. Their responses include standard `RateLimit-*` headers when a limit applies.
- Resume uploads accept one PDF, DOCX, TXT, or Markdown file up to 5 MB. File type, file signature, filename length, and extracted text length are validated.
- **Account deletion:** Settings → Account → Delete account permanently deletes the user's profile, resume, criteria, tracked jobs, activity, interview sessions, search history, and password-reset codes. Shared job records may remain when referenced by other users.

## Pages
- **Login**: email + password, Google, sign up, forgot password (email OTP)
- **Dashboard**: stats, jobs-over-time chart, status donut, recent activity, "Search now"
- **Matching jobs**: scored jobs, editable tailored resume, PDF download, apply/dismiss
- **Jobs in market**: live search; "Tailor my resume" for any job
- **AI interview practice**: text mock interview for a matched job or any role, with feedback and a score per answer
- **Settings**: resume upload/paste, job criteria, hourly toggle, account

## Search methods (toggles)
Two independent switches, in **Settings → Job criteria → Where to search** (used by the hourly search) and as chips on **Jobs in market** (used for that search only):
- **Job feeds**: the sources in the table below. Real postings with working links.
- **AI web search** *(experimental)*: Gemini searches Google. Every result must open a real public page that mentions the job title, otherwise it is dropped, so expect fewer but more trustworthy results. It needs `GEMINI_API_KEY`, uses your Gemini limit, and is capped by `AI_SEARCH_MAX_PER_DAY` (default 10). Google Search is not available on every Gemini plan or model; the free tier's access is unclear, so test it. If you see an error, try `GEMINI_SEARCH_MODEL=gemini-3.8-flash` or turn the switch off. Pages that need a login or heavy JavaScript (LinkedIn, Naukri) will usually fail the check.

If you already ran `npm run migrate` before, run it again to add the two new settings.

## Job sources
All enabled sources are searched together and merged (duplicates removed); each job shows where it came from.

| Source | Key | Coverage | Limits to know |
|---|---|---|---|
| Jooble | Free, by request form | 60+ countries incl. India | Key arrives after review. Descriptions are snippets. One third-party report says a key has a lifetime cap of about 500 requests, which I could not confirm, so the app limits itself to `JOOBLE_MAX_CALLS_PER_DAY` (default 10) |
| Arbeitnow | None | Mostly Europe + remote | Feed is cached 30 minutes; no salary data |
| Remotive | None | Remote only | Free feed is a small sample, delayed 24h. They ask for at most 4 fetches a day and a link back (the app caches 6h and labels the source). Do not resubmit their jobs to other job sites |
| Adzuna | Free key is a 25-call test; full access needs a card + plan | Many countries incl. India | Optional |

Set `JOB_SOURCES=jooble,arbeitnow` (for example) to choose sources, or leave it empty to use everything available. `SEARCHES_PER_RUN` (default 2) controls how many title x location searches each run makes; `CRON_SCHEDULE` controls how often (for example `0 */3 * * *`). The in-app daily call counters reset when the server restarts.

## Notes and limits
- **Auto-submitting applications is intentionally not included.** Most job sites forbid it and it needs per-site logins. The app prepares everything; you click Apply.
- Adzuna returns a **preview** of each description, not the full text. Scoring and tailoring work from that preview.
- The cron runs inside the Express process, so the backend must stay running (a VPS, Railway, Render, Fly.io). Serverless hosts will not fire it; use their scheduler to call a route instead.
- Production: host frontend and backend on the same parent domain if you can. If they are on different sites, the auth cookie uses `SameSite=None; Secure` (already handled when `NODE_ENV=production`, HTTPS required). Set `FRONTEND_URL` on the backend and `NEXT_PUBLIC_API_URL` on the frontend.
- Not included yet: dark mode, voice interviews.
