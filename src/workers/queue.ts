import { Queue } from 'bullmq';
import Redis from 'ioredis';

const REDIS_URL = process.env.REDIS_URL || 'redis://redis:6379';
const connection = new Redis(REDIS_URL, { maxRetriesPerRequest: null });

export const moderationQueue = new Queue('video-moderation', {
  connection: connection as any,
  defaultJobOptions: {
    attempts: 2,
    backoff: {
      type: 'exponential',
      delay: 30000,
    },
    removeOnComplete: true,
    removeOnFail: {
      age: 24 * 3600, // Keep failed jobs for 24h for debugging
    },
  },
});
