import { Worker } from 'bullmq';
import cron from 'node-cron';
import env from '../config/env.js';
import { connectDB } from '../config/database.js';
import { connectRedis, createRedisConnection, isRedisReady } from '../config/redis.js';
import SearchProfile from '../models/SearchProfile.js';
import User from '../models/User.js';
import JobPosting from '../models/JobPosting.js';
import MasterResume from '../models/MasterResume.js';
import logger from '../logger/winston.js';
import { QUEUE_NAMES, enqueueSearchProfileRun } from './queueManager.js';
import {
  runSearchProfilePipeline,
  generateTailoredResumeAsset,
} from './pipelineService.js';

let startedWorkers = [];
let cronTask = null;

export function startBullWorkers() {
  if (!isRedisReady()) {
    logger.info('BullMQ workers skipped (Redis offline; using fallback mode)');
    return [];
  }
  if (startedWorkers.length) return startedWorkers;

  const workerOptions = {
    connection: createRedisConnection(),
    concurrency: 2,
    drainDelay: 30, // Reduce idle Redis polling on Upstash free tier
    stalledInterval: 120000,
    lockDuration: 60000,
  };

  const scrapeWorker = new Worker(
    QUEUE_NAMES.SCRAPE,
    async (job) => runSearchProfilePipeline(job.data.profileId),
    workerOptions
  );

  const resumeWorker = new Worker(
    QUEUE_NAMES.RESUME,
    async (job) => {
      const [user, posting, masterResume] = await Promise.all([
        User.findById(job.data.userId),
        JobPosting.findById(job.data.jobId),
        MasterResume.findById(job.data.masterResumeId),
      ]);
      if (!user || !posting || !masterResume) {
        throw new Error('Missing user, job, or masterResume for resume worker');
      }
      return generateTailoredResumeAsset({
        user,
        job: posting,
        masterResume,
        templateId: job.data.templateId || 'ats_classic',
      });
    },
    workerOptions
  );

  scrapeWorker.on('failed', (job, err) =>
    logger.error('Scrape worker failed', { jobId: job?.id, message: err.message })
  );
  resumeWorker.on('failed', (job, err) =>
    logger.error('Resume worker failed', { jobId: job?.id, message: err.message })
  );

  startedWorkers = [scrapeWorker, resumeWorker];
  logger.info('BullMQ workers started');
  return startedWorkers;
}

export function startCronScheduler() {
  if (!env.enableCronScheduler || cronTask) return null;

  // Runs every 6 hours to stay lightweight & Upstash-free-tier friendly
  cronTask = cron.schedule('0 */6 * * *', async () => {
    try {
      const activeProfiles = await SearchProfile.find({ isActive: true }).select('_id');
      for (const p of activeProfiles) {
        await enqueueSearchProfileRun(p._id);
      }
      logger.info('Scheduled search profiles enqueued', { count: activeProfiles.length });
    } catch (err) {
      logger.error('Cron scheduler tick failed', { message: err.message });
    }
  });

  logger.info('Cron scheduler initialized (every 6 hours)');
  return cronTask;
}

// Standalone worker entrypoint (`npm run worker`)
const isDirectRun =
  process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('/workers/index.js');

if (isDirectRun) {
  await Promise.all([connectDB(), connectRedis()]);
  startBullWorkers();
  startCronScheduler();
}
