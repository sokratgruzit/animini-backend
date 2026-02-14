import { Router } from 'express';
import { streamChatMessage } from '../controllers/chat-controller';
import { authMiddleware } from '../middleware/auth-middleware';
import { verifiedMiddleware } from '../middleware/verified-middleware';
import { roleMiddleware } from '../middleware/role-middleware';

const router = Router();

/**
 * AI Assistant: Streaming chat for video editing & context
 */
router.post(
  '/stream',
  authMiddleware,
  verifiedMiddleware,
  roleMiddleware(['AUTHOR']),
  streamChatMessage
);

export default router;
