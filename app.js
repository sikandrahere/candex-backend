import path from 'path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import env from './config/env.js';
import { apiLimiter } from './middlewares/rateLimiter.js';
import globalErrorHandler from './middlewares/errorHandler.js';
import authRoutes from './routes/v1/authRoutes.js';
import platformRoutes from './routes/v1/platformRoutes.js';
import profileRoutes from './routes/v1/profileRoutes.js';
import jobRoutes from './routes/v1/jobRoutes.js';
import resumeRoutes from './routes/v1/resumeRoutes.js';
import trackerRoutes from './routes/v1/trackerRoutes.js';
import telegramRoutes from './routes/v1/telegramRoutes.js';
import analyticsRoutes from './routes/v1/analyticsRoutes.js';
import adminRoutes from './routes/v1/adminRoutes.js';

const app = express();

const allowedOrigins = env.clientUrl
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

app.set('trust proxy', 1);
app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(
  cors({
    origin: (origin, callback) => {
      if (
        !origin ||
        allowedOrigins.includes(origin) ||
        origin.startsWith('chrome-extension://')
      ) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

app.use('/uploads', express.static(path.resolve(process.cwd(), env.localUploadDir)));

app.get('/health', (_req, res) => {
  res.json({ ok: true, service: env.appName, env: env.nodeEnv });
});

app.use('/api/v1', apiLimiter);
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/platforms', platformRoutes);
app.use('/api/v1/profiles', profileRoutes);
app.use('/api/v1/jobs', jobRoutes);
app.use('/api/v1/resumes', resumeRoutes);
app.use('/api/v1/tracker', trackerRoutes);
app.use('/api/v1/telegram', telegramRoutes);
app.use('/api/v1/analytics', analyticsRoutes);
app.use('/api/v1/admin', adminRoutes);

app.use(globalErrorHandler);

export default app;
