import 'dotenv/config';

const required = (key: string): string => {
  const v = process.env[key];
  if (!v) throw new Error(`Missing required env var: ${key}`);
  return v;
};

export const config = {
  port: Number(process.env.PORT || 4000),
  isProd: process.env.NODE_ENV === 'production',
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:3000',
  databaseUrl: required('DATABASE_URL'),
  jwtSecret: required('JWT_SECRET'),
  geminiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-3.8-flash',
  geminiSearchModel: process.env.GEMINI_SEARCH_MODEL || 'gemini-3.8-flash', // model used for Google Search grounding
  groqKey: process.env.GROQ_API_KEY || '',
  groqModel: process.env.GROQ_MODEL || 'openai/gpt-oss-20b',
  aiSearchMaxPerDay: Number(process.env.AI_SEARCH_MAX_PER_DAY || 10),
  mistralKey: process.env.MISTRAL_API_KEY || '',
  mistralModel: process.env.MISTRAL_MODEL || 'mistral-small-latest',
  aiMinIntervalMs: Number(process.env.AI_MIN_INTERVAL_MS || 2000), // spacing between AI calls (free tiers are rate-limited)
  adzunaId: process.env.ADZUNA_APP_ID || '',
  adzunaKey: process.env.ADZUNA_APP_KEY || '',
  adzunaCountry: process.env.ADZUNA_COUNTRY || 'in',
  googleClientId: process.env.GOOGLE_CLIENT_ID || '',
  smtpHost: process.env.SMTP_HOST || '',
  smtpPort: Number(process.env.SMTP_PORT || 587),
  smtpUser: process.env.SMTP_USER || '',
  smtpPass: process.env.SMTP_PASS || '',
  smtpFrom: process.env.SMTP_FROM || process.env.SMTP_USER || 'Resumatch <noreply@localhost>',
  joobleKey: process.env.JOOBLE_API_KEY || '',
  joobleHost: process.env.JOOBLE_HOST || 'in.jooble.org', // use the Jooble site you requested the key from
  joobleMaxPerDay: Number(process.env.JOOBLE_MAX_CALLS_PER_DAY || 10),
  adzunaMaxPerDay: Number(process.env.ADZUNA_MAX_CALLS_PER_DAY || 100),
  searchesPerRun: Number(process.env.SEARCHES_PER_RUN || 2),
  cronSchedule: process.env.CRON_SCHEDULE || '0 * * * *',
  cronEnabled: process.env.ENABLE_CRON !== 'false',
  maxScorePerRun: Number(process.env.MAX_SCORE_PER_RUN || 5),
  maxTailorPerRun: Number(process.env.MAX_TAILOR_PER_RUN || 2),
};
