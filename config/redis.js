import Redis from 'ioredis';
import env from './env.js';
import logger from '../logger/winston.js';

let sharedClient = null;
let redisAvailable = false;

function buildOptions() {
  const isTls = env.redisUrl.startsWith('rediss://') || env.redisUrl.includes('.upstash.io');
  return {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
    lazyConnect: true,
    retryStrategy(times) {
      if (times > 5) return null;
      return Math.min(times * 500, 3000);
    },
    ...(isTls ? { tls: { rejectUnauthorized: false } } : {}),
  };
}

export function createRedisConnection() {
  const client = new Redis(env.redisUrl, buildOptions());
  client.on('error', (err) => {
    logger.warn('Redis connection error', { message: err.message });
  });
  return client;
}

export async function connectRedis() {
  if (sharedClient) return sharedClient;
  sharedClient = createRedisConnection();
  try {
    await sharedClient.connect();
    await sharedClient.ping();
    redisAvailable = true;
    logger.info('Redis connected');
  } catch (err) {
    redisAvailable = false;
    sharedClient.disconnect(false);
    logger.warn('Redis unavailable — running in graceful fallback mode without BullMQ', {
      message: err.message,
    });
  }
  return sharedClient;
}

export function getRedisClient() {
  return sharedClient;
}

export function isRedisReady() {
  return redisAvailable && sharedClient?.status === 'ready';
}
