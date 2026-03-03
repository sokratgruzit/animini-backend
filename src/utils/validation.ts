import { z } from 'zod';
import { ReviewType, Genre } from '@prisma/client';

import { PASSWORD_VALIDATION_REGEX } from '../constants';

export const registerSchema = z.object({
  email: z.email('Invalid email format'),
  name: z.string().min(1, 'Name is required'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters long')
    .regex(
      PASSWORD_VALIDATION_REGEX,
      'Password must contain at least one uppercase letter, one lowercase letter, one digit, and one special character'
    ),
});

export const loginSchema = z.object({
  email: z.email('Invalid email format'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters long')
    .regex(
      PASSWORD_VALIDATION_REGEX,
      'Password must contain at least one uppercase letter, one lowercase letter, one digit, and one special character'
    ),
});

export const depositSchema = z.object({
  amount: z.number().int().positive('Amount must be a positive integer'),
});

const GENRE_VALUES = Object.values(Genre) as [string, ...string[]];

export const createSeriesSchema = z.object({
  title: z.string().min(3, 'Title must be at least 3 characters').max(100),
  description: z.string().max(1000).optional(),
  coverUrl: z.preprocess(
    (val) => (val === '' ? undefined : val),
    z.url('Invalid cover image URL').optional()
  ),
  expectedEpisodes: z.number().int().min(1, 'At least 1 episode is required'),
  genre: z.enum(GENRE_VALUES).superRefine((val, ctx) => {
    if (!GENRE_VALUES.includes(val)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Please select a valid genre from the protocol',
      });
    }
  }),
});

export const createVideoSchema = z.object({
  title: z.string().min(3, 'Title must be at least 3 characters').max(100),
  description: z.string().max(500).optional(),
  url: z.url(),
  tierIndex: z
    .number()
    .int()
    .min(0, 'Tier index must be min 0')
    .max(2, 'Tier index must be max 2'),
  episodeNumber: z.number().int().min(1, 'Episode number must be at least 1'),
  seriesId: z.uuid('Series selection is required'),
});

export const voteVideoSchema = z.object({
  videoId: z.uuid(),
  amount: z.number().int().min(1).default(1),
});

export const createReviewSchema = z.object({
  videoId: z.uuid(),
  content: z.string().min(10).max(2000),
  type: z.enum(ReviewType),
});

export const voteReviewSchema = z.object({
  reviewId: z.uuid(),
  isCancel: z.boolean().optional().default(false),
});

export const uploadRequestSchema = z.object({
  fileName: z.string().min(1),
  fileType: z.string(),
  seriesId: z.uuid('Invalid series ID reference'),
});

export const avatarRequestSchema = z.object({
  fileName: z.string().min(1),
  fileType: z.string(),
});

export const publicFeedSchema = z.object({
  cursor: z.string().optional(),
  limit: z.preprocess(
    (val) => Number(val),
    z.number().int().positive().default(10)
  ),
  genre: z.enum(GENRE_VALUES).optional(),
  type: z.enum(['hot', 'new', 'completed', 'most_funded']).default('new'),
});

export const adminActionSchema = z.object({
  reason: z.string().min(5),
});

export const chatRequestSchema = z.object({
  prompt: z
    .string()
    .trim()
    .min(1, 'Message cannot be empty')
    .max(2000, 'Message is too long'),
  videoId: z.uuid('Invalid video context'),
});

export const protocolLimitsSchema = z.object({
  maxSeries: z.number().int().min(0).default(0),
  maxEpisodes: z.number().int().min(0).default(0),
  maxVideoSize: z.number().int().min(0).default(0),
});

export type ProtocolLimitsInput = z.infer<typeof protocolLimitsSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type DepositInput = z.infer<typeof depositSchema>;
export type CreateSeriesInput = z.infer<typeof createSeriesSchema>;
export type CreateVideoInput = z.infer<typeof createVideoSchema>;
export type VoteVideoInput = z.infer<typeof voteVideoSchema>;
export type CreateReviewInput = z.infer<typeof createReviewSchema>;
export type VoteReviewInput = z.infer<typeof voteReviewSchema>;
export type UploadRequestInput = z.infer<typeof uploadRequestSchema>;
export type AvatarRequestInput = z.infer<typeof avatarRequestSchema>;
export type PublicFeed = z.infer<typeof publicFeedSchema>;
export type AdminAction = z.infer<typeof adminActionSchema>;
export type ChatRequestInput = z.infer<typeof chatRequestSchema>;
