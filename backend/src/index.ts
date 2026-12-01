import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import cron from 'node-cron';
import { config } from './config';
import { errorHandler } from './middleware/errors';
import { csrfProtection, csrfToken } from './middleware/csrf';
import { authRouter } from './routes/auth';
import { profileRouter } from './routes/profile';
import { jobsRouter } from './routes/jobs';
import { interviewRouter } from './routes/interview';
import { dashboardRouter } from './routes/dashboard';
import { syncAllUsers } from './services/sync';

const app = express();
app.set('trust proxy', 1);
app.use(helmet({
  crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
}));
app.use(cors({ origin: config.frontendUrl, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

app.get('/api/health', (_req, res) => res.json({ ok: true }));
app.get('/api/auth/csrf', csrfToken);
app.use(csrfProtection);
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 60 }), authRouter);
app.use('/api/profile', profileRouter);
app.use('/api/jobs', jobsRouter);
app.use('/api/interview', interviewRouter);
app.use('/api/dashboard', dashboardRouter);
app.use(errorHandler);

app.listen(config.port, () => {
  console.log(`🚀 Resumatch API on http://localhost:${config.port}`);
  if (config.cronEnabled) {
    // Top of every hour
    cron.schedule(config.cronSchedule, () => { syncAllUsers().catch((e) => console.error('[cron]', e.message)); });
    console.log(`⏰ Job search scheduled (${config.cronSchedule})`);
  }
});
