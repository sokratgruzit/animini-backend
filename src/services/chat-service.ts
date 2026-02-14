import fs from 'fs';
import path from 'path';
import OpenAI from 'openai';
import { prisma } from '../client';

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
  baseURL: process.env.OPENAI_BASE_URL,
});

const templatePath = path.join(__dirname, '..', 'prompts', 'video-editor.txt');
const template = fs.readFileSync(templatePath, 'utf-8');

export const chatService = {
  async getChatStream(prompt: string, videoId: string) {
    const video = await prisma.video.findUnique({
      where: { id: videoId },
      select: { transcript: true },
    });

    if (!video || !video.transcript) {
      throw new Error('Video context (transcript) not found');
    }

    const instructions = template.replace(
      '{{videoTranscript}}',
      video.transcript
    );

    return await openai.chat.completions.create({
      model: 'gpt-4o',
      messages: [
        { role: 'system', content: instructions },
        { role: 'user', content: prompt },
      ],
      stream: true,
      temperature: 0.7,
    });
  },
};
