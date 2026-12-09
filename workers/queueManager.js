import { Queue } from 'bullmq';
import { createRedisConnection, isRedisReady } from '../config/redis.js';
import logger from '../logger/winston.js';
import {
  runSearchProfilePipeline,
  generateTailoredResumeAsset,
} from './pipelineService.js';

export const QUEUE_NAMES = {
  SCRAPE: 'job-scrape-queue',
  RESUME: 'resume-tailor-queue',
};

let scrapeQueue = null;
let resumeQueue = null;

function ensureQueues() {
  if (!isRedisReady()) return false;
  if (!scrapeQueue) {
    const connection = createRedisConnection();
    scrapeQueue = new Queue(QUEUE_NAMES.SCRAPE, { connection });
    resumeQueue = new Queue(QUEUE_NAMES.RESUME, { connection });
  }
  return true;
}

export async function enqueueSearchProfileRun(profileId) {
  if (ensureQueues()) {
    const job = await scrapeQueue.add(
      'run-profile',
      { profileId: String(profileId) },
      { attempts: 2, backoff: { type: 'exponential', delay: 3000 }, removeOnComplete: 50 }
    );
    return { queued: true, mode: 'bullmq', jobId: job.id };
  }

  setImmediate(() => {
    runSearchProfilePipeline(profileId).catch((err) =>
      logger.error('In-process fallback scrape failed', { message: err.message })
    );
  });
  return { queued: true, mode: 'in-process-fallback', jobId: `local-${Date.now()}` };
}

export async function enqueueResumeTailor({ user, job, masterResume, templateId }) {
  if (ensureQueues()) {
    const bullJob = await resumeQueue.add(
      'tailor-resume',
      {
        userId: String(user._id),
        jobId: String(job._id),
        masterResumeId: String(masterResume._id),
        templateId,
      },
      { attempts: 2, removeOnComplete: 50 }
    );
    return { queued: true, mode: 'bullmq', jobId: bullJob.id };
  }

  const doc = await generateTailoredResumeAsset({ user, job, masterResume, templateId });
  return { queued: false, mode: 'sync-fallback', tailoredResume: doc };
}

export async function getQueueStats() {
  if (!ensureQueues()) {
    return {
      mode: 'fallback',
      redisConnected: false,
      queues: {
        scrape: { waiting: 0, active: 0, completed: 0, failed: 0 },
        resume: { waiting: 0, active: 0, completed: 0, failed: 0 },
      },
    };
  }

  const [scrapeCounts, resumeCounts] = await Promise.all([
    scrapeQueue.getJobCounts('waiting', 'active', 'completed', 'failed'),
    resumeQueue.getJobCounts('waiting', 'active', 'completed', 'failed'),
  ]);

  return {
    mode: 'bullmq',
    redisConnected: true,
    queues: {
      scrape: scrapeCounts,
      resume: resumeCounts,
    },
  };
}

export async function retryFailedQueueJobs(queueKey) {
  if (!ensureQueues()) return { retried: 0, mode: 'fallback' };
  const target = queueKey === 'resume' ? resumeQueue : scrapeQueue;
  const failed = await target.getFailed(0, 50);
  let retried = 0;
  for (const job of failed) {
    await job.retry();
    retried += 1;
  }
  return { retried, mode: 'bullmq' };
}
