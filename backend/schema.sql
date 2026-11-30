CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  password_hash TEXT,
  google_id TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS password_otps (
  email TEXT PRIMARY KEY,
  otp_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  attempts INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS profiles (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  resume_text TEXT,
  resume_filename TEXT,
  resume_updated_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS criteria (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  titles TEXT[] NOT NULL DEFAULT '{}',
  locations TEXT[] NOT NULL DEFAULT '{}',
  work_mode TEXT NOT NULL DEFAULT 'any',
  job_type TEXT NOT NULL DEFAULT 'any',
  experience_level TEXT NOT NULL DEFAULT 'any',
  salary_min INT,
  include_keywords TEXT[] NOT NULL DEFAULT '{}',
  exclude_keywords TEXT[] NOT NULL DEFAULT '{}',
  search_enabled BOOLEAN NOT NULL DEFAULT true,
  min_match_score INT NOT NULL DEFAULT 70,
  last_search_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source TEXT NOT NULL DEFAULT 'adzuna',
  external_id TEXT NOT NULL,
  title TEXT NOT NULL,
  company TEXT,
  location TEXT,
  description TEXT,
  url TEXT,
  salary_min NUMERIC,
  salary_max NUMERIC,
  contract_time TEXT,
  category TEXT,
  posted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (source, external_id)
);

CREATE TABLE IF NOT EXISTS user_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  job_id UUID NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  origin TEXT NOT NULL DEFAULT 'auto' CHECK (origin IN ('auto','manual')),
  match_score INT,
  match_reason TEXT,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','ready','applied','dismissed')),
  tailored_resume TEXT,
  tailored_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, job_id)
);
CREATE INDEX IF NOT EXISTS idx_user_jobs_user ON user_jobs(user_id, match_score DESC);

CREATE TABLE IF NOT EXISTS search_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ran_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  fetched INT NOT NULL DEFAULT 0,
  new_jobs INT NOT NULL DEFAULT 0,
  matched INT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS activity (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_activity_user ON activity(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS interview_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_job_id UUID REFERENCES user_jobs(id) ON DELETE SET NULL,
  role_title TEXT NOT NULL,
  messages JSONB NOT NULL DEFAULT '[]',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Search methods (safe to re-run)
ALTER TABLE criteria ADD COLUMN IF NOT EXISTS use_feeds BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE criteria ADD COLUMN IF NOT EXISTS use_ai_search BOOLEAN NOT NULL DEFAULT false;
