import { Response } from 'express';
import { AuthRequest } from '../types/auth';
import { chatService } from '../services/chat-service';
import { chatRequestSchema } from '../utils/validation';

export const streamChatMessage = async (req: AuthRequest, res: Response) => {
  try {
    // 1. Validation
    const { prompt, videoId } = chatRequestSchema.parse(req.body);

    // 2. Set headers for streaming
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    // 3. Get stream from service
    const stream = await chatService.getChatStream(prompt, videoId);

    // 4. Iterate over stream chunks
    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content || '';
      if (content) {
        res.write(`data: ${JSON.stringify({ content })}\n\n`);
      }
    }

    // 5. Signal end of stream
    res.write('data: [DONE]\n\n');
    res.end();
  } catch (e: any) {
    console.error('[ChatController] Stream error:', e.message);

    // If headers already sent, we can't send JSON error
    if (!res.headersSent) {
      return res.status(500).json({ success: false, message: e.message });
    }

    res.write(`data: ${JSON.stringify({ error: e.message })}\n\n`);
    res.end();
  }
};
