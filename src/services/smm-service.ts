import { OpenAI } from 'openai';
import { Telegraf } from 'telegraf';
import { prisma } from '../client';
import { SmmPlatform, SmmActivityType } from '@prisma/client';
import { SMM_CONFIG } from '../utils';
import fs from 'fs';
import path from 'path';

const manifesto = fs.readFileSync(
  path.join(__dirname, '..', 'prompts', 'smm-manifesto.txt'),
  'utf-8'
);

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
  baseURL: process.env.OPENAI_BASE_URL,
});

export class SmmService {
  private bot: Telegraf;

  constructor() {
    this.bot = new Telegraf(process.env.TG_BOT_TOKEN || '');
  }

  public async generateDailyPost(platform: SmmPlatform) {
    const topic =
      SMM_CONFIG.FALLBACK_TOPICS[
        Math.floor(Math.random() * SMM_CONFIG.FALLBACK_TOPICS.length)
      ];

    const response = await openai.chat.completions.create({
      model: SMM_CONFIG.MODELS.CONTENT_GEN,
      messages: [
        { role: 'system', content: manifesto },
        {
          role: 'user',
          content: `Generate a post in JSON format for ${platform} about: ${topic}. 
          Also include "imagePrompt" field - make it a safe, aesthetic cyberpunk anime style description without any violent or forbidden words.`,
        },
      ],
      response_format: { type: 'json_object' },
    });

    const rawContent = JSON.parse(response.choices[0].message.content || '{}');

    const imageResponse = await openai.images.generate({
      model: SMM_CONFIG.MODELS.IMAGE_GEN,
      prompt: `Aesthetic cyberpunk anime style, high quality, vibrant colors, ${rawContent.imagePrompt}`,
      n: 1,
      size: '1024x1024',
      response_format: 'b64_json',
    });

    const b64Data = imageResponse.data?.[0]?.b64_json;
    if (!b64Data) throw new Error('Image generation failed');

    return {
      text: rawContent.postText,
      imageBuffer: Buffer.from(b64Data, 'base64'),
    };
  }

  public async isAlreadyProcessed(externalId: string): Promise<boolean> {
    const log = await prisma.smmBotLog.findUnique({ where: { externalId } });
    return !!log;
  }

  public async logActivity(data: {
    platform: SmmPlatform;
    type: SmmActivityType;
    externalId: string;
    content?: string;
    imageUrl?: string;
    authorHandle?: string;
  }) {
    return await prisma.smmBotLog.create({
      data: {
        platform: data.platform,
        type: data.type,
        externalId: data.externalId,
        content: data.content,
        imageUrl: data.imageUrl,
        authorHandle: data.authorHandle,
      },
    });
  }

  public async generateReply(commentText: string, authorHandle: string) {
    const response = await openai.chat.completions.create({
      model: SMM_CONFIG.MODELS.REPLY_GEN,
      messages: [
        { role: 'system', content: manifesto },
        {
          role: 'user',
          content: `Reply to ${authorHandle} comment: "${commentText}". Respond with plain text only, no JSON. Be short, witty and stay in character.`,
        },
      ],
    });

    return response.choices[0].message.content;
  }

  public async publishToTelegram(text: string, imageBuffer: Buffer) {
    const chatId = process.env.TG_CHAT_ID;
    if (!chatId) throw new Error('TG_CHAT_ID missing');

    const message = await this.bot.telegram.sendPhoto(
      chatId,
      { source: imageBuffer },
      {
        caption: text,
        parse_mode: 'Markdown',
      }
    );

    await this.logActivity({
      platform: SmmPlatform.TELEGRAM,
      type: SmmActivityType.POST,
      externalId: message.message_id.toString(),
      content: text,
    });

    return message;
  }

  public initTelegramBot() {
    this.bot.use(async (ctx) => {
      const update = ctx.update as any;
      const message =
        update.message || update.channel_post || update.edited_message;

      if (!message || !message.text) return;

      const externalId = message.message_id.toString();
      if (await this.isAlreadyProcessed(externalId)) return;

      const authorHandle =
        message.from?.username || message.from?.first_name || 'User';

      const replyText = await this.generateReply(message.text, authorHandle);

      if (replyText) {
        await ctx.reply(replyText, {
          reply_parameters: { message_id: message.message_id },
        });

        await this.logActivity({
          platform: SmmPlatform.TELEGRAM,
          type: SmmActivityType.REPLY,
          externalId,
          content: replyText,
          authorHandle,
        });
      }
    });

    this.bot
      .launch({
        allowedUpdates: [
          'message',
          'channel_post',
          'callback_query',
          'chat_member',
          'edited_message',
        ],
      })
      .catch((err) => console.error('TG Launch Error:', err));
  }
}

export const smmService = new SmmService();
