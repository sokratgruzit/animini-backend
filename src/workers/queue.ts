import { Queue } from 'bullmq';
import Redis from 'ioredis';
import { SmmPlatform } from '@prisma/client';

const REDIS_URL = process.env.REDIS_URL || 'redis://redis:6379';
const connection = new Redis(REDIS_URL, { maxRetriesPerRequest: null });

export const moderationQueue = new Queue('video-moderation', {
  connection: connection as any,
  defaultJobOptions: {
    attempts: 2,
    backoff: { type: 'exponential', delay: 30000 },
    removeOnComplete: true,
    removeOnFail: { age: 24 * 3600 },
  },
});

export const smmQueue = new Queue('smm-queue', {
  connection: connection as any,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 10000 },
    removeOnComplete: true,
    removeOnFail: { age: 24 * 3600 },
  },
});

export const setupSmmSchedule = async () => {
  const repeatableJobs = await smmQueue.getRepeatableJobs();
  for (const job of repeatableJobs) {
    await smmQueue.removeRepeatableByKey(job.key);
  }

  await smmQueue.add(
    'generate-daily-post',
    { platform: SmmPlatform.TELEGRAM },
    { repeat: { pattern: '0 10 * * *' } }
  );
};
