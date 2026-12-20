import { Worker } from 'bullmq';
import { Redis } from 'ioredis';
import { moderationWorker } from './moderation';
import { smmProcessor } from './smm-worker';
import { setupSmmSchedule } from './queue';
import { smmService } from '../services/smm-service';

const REDIS_URL = process.env.REDIS_URL || 'redis://redis:6379';
const connection = new Redis(REDIS_URL, { maxRetriesPerRequest: null });

smmService.initTelegramBot();

const smmWorker = new Worker('smm-queue', smmProcessor, {
  connection: connection as any,
});

setupSmmSchedule().catch((err) => console.error('SMM Schedule Error:', err));

console.log('--- All Workers (Moderation & SMM) active ---');

process.on('SIGTERM', async () => {
  await smmWorker.close();
  await moderationWorker.close();
});
