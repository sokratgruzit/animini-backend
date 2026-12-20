import { Job } from 'bullmq';
import { smmService } from '../services/smm-service';
import { SmmPlatform } from '@prisma/client';

export const smmProcessor = async (job: Job) => {
  if (job.name === 'generate-daily-post') {
    const { platform } = job.data;
    const post = await smmService.generateDailyPost(platform as SmmPlatform);
    await smmService.publishToTelegram(post.text, post.imageBuffer);
    return { success: true, platform };
  }
};
