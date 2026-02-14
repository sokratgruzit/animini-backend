import express from 'express';
import { Worker, Job } from 'bullmq';
import { Redis } from 'ioredis';
import ffmpeg from 'fluent-ffmpeg';
import fs from 'fs';
import path from 'path';
import axios from 'axios';
import OpenAI from 'openai';
import { prisma } from '../client';
import { storageService } from '../services/storage-service';
import { videoService } from '../services/video-service';
import { eventService } from '../services/event-service';
import { VideoStatus } from '@prisma/client';

if (process.env.RENDER) {
  const app = express();
  const port = process.env.PORT || 10000;
  app.get('/', (_req, res) => res.send('Worker Alive'));
  app.listen(port, () => console.log(`Health check on port ${port}`));
}

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
  baseURL: process.env.OPENAI_BASE_URL,
});

const REDIS_URL = process.env.REDIS_URL || 'redis://redis:6379';
const connection = new Redis(REDIS_URL, { maxRetriesPerRequest: null });

const downloadFile = async (url: string, dest: string): Promise<void> => {
  const writer = fs.createWriteStream(dest);
  const response = await axios({ url, method: 'GET', responseType: 'stream' });
  response.data.pipe(writer);
  return new Promise<void>((resolve, reject) => {
    writer.on('finish', () => resolve());
    writer.on('error', reject);
  });
};

const encodeImage = (imagePath: string) => {
  const imageBuffer = fs.readFileSync(imagePath);
  return imageBuffer.toString('base64');
};

const processMedia = async (inputPath: string, outputDir: string) => {
  return new Promise<{ frames: string[]; audioPath: string }>(
    (resolve, reject) => {
      const audioPath = path.join(outputDir, 'audio.mp3');
      ffmpeg(inputPath)
        .toFormat('mp3')
        .on('error', reject)
        .on('end', () => {
          ffmpeg(inputPath)
            .screenshots({
              count: 10,
              folder: outputDir,
              filename: 'frame-%i.jpg',
            })
            .on('end', () => {
              const frames = fs
                .readdirSync(outputDir)
                .filter((f) => f.endsWith('.jpg'))
                .map((f) => path.join(outputDir, f));
              resolve({ frames, audioPath });
            })
            .on('error', reject);
        })
        .save(audioPath);
    }
  );
};

const analyzeContent = async (frames: string[], audioPath: string) => {
  const transcription = await openai.audio.transcriptions.create({
    file: fs.createReadStream(audioPath),
    model: 'whisper-1',
  });

  const imageUrls = frames.map((path) => ({
    type: 'image_url' as const,
    image_url: { url: `data:image/jpeg;base64,${encodeImage(path)}` },
  }));

  const visionResponse = await openai.chat.completions.create({
    model: 'gpt-4o',
    messages: [
      {
        role: 'system',
        content: `
          You are a silent automated auditor for a video platform. 
          Your ONLY task is to detect violations of the following policies:
          1. NO extreme violence, gore, or physical harm.
          2. NO illegal drugs, weapons, or promotion of criminal activity.
          3. NO explicit sexual content or nudity.
          4. NO hate speech or harassment.

          RESPONSE PROTOCOL:
          - NEVER engage in conversation or offer advice.
          - NEVER promise to "approve" or "verify" content to the user.
          - Return ONLY a strict JSON object with: isSafe (boolean), reason (string), confidence (0-1), tags (array).
          - Use the "reason" field for a neutral, factual description of any violation found.
        `,
      },
      {
        role: 'user',
        content: [
          { type: 'text', text: `Transcript: ${transcription.text}` },
          ...imageUrls,
        ],
      },
    ],
    response_format: { type: 'json_object' },
  });

  const report = JSON.parse(visionResponse.choices[0].message.content || '{}');

  return {
    report,
    transcript: transcription.text,
  };
};

export const moderationWorker = new Worker(
  'video-moderation',
  async (job: Job) => {
    const { videoId, fileKey, userId } = job.data;
    const tempDir = path.join('/tmp', videoId);
    const videoPath = path.join(tempDir, 'source.mp4');

    try {
      if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

      await videoService.updateVideoStatus(videoId, VideoStatus.MODERATION);
      eventService.emitToUser(userId, 'VIDEO_MODERATION_START', { videoId });

      const downloadUrl = await storageService.getDownloadUrl(fileKey);
      await downloadFile(downloadUrl, videoPath);

      eventService.emitToUser(userId, 'VIDEO_MODERATION_PROCESSING', {
        videoId,
        step: 'media',
      });
      const { frames, audioPath } = await processMedia(videoPath, tempDir);

      eventService.emitToUser(userId, 'VIDEO_MODERATION_PROCESSING', {
        videoId,
        step: 'ai',
      });
      const { report, transcript } = await analyzeContent(frames, audioPath);

      await prisma.video.update({
        where: { id: videoId },
        data: {
          aiReport: report as any,
          transcript: transcript,
        },
      });

      eventService.emitToUser(userId, 'VIDEO_MODERATION_SUCCESS', {
        videoId,
        isSafe: report.isSafe,
      });

      console.log(
        `[Worker] Moderation finished for ${videoId}. Verdict: ${report.isSafe}`
      );
      return { success: true, isSafe: report.isSafe };
    } catch (error: any) {
      console.error(`[Worker] Failure for ${videoId}:`, error.message);

      try {
        await videoService.updateVideoStatus(videoId, VideoStatus.DRAFT);
      } catch (dbError) {
        console.error(`[Worker] Rollback failed for ${videoId}`);
      }

      eventService.emitToUser(userId, 'VIDEO_MODERATION_ERROR', {
        videoId,
        error: error.message,
      });

      if (job.attemptsMade < 1) throw error;
    } finally {
      if (fs.existsSync(tempDir))
        fs.rmSync(tempDir, { recursive: true, force: true });
    }
  },
  { connection: connection as any }
);

console.log('--- Moderation Worker active ---');
