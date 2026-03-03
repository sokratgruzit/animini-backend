import { Request } from 'express';
import { Role, BadgeKey } from '@prisma/client';

export interface BadgeType {
  id: string;
  key: BadgeKey;
  name: string;
  description?: string | null;
  type: Role;
  level: number;
}

export interface UserBadgeType {
  id: string;
  userId: number;
  badgeId: string;
  badge: BadgeType;
  createdAt: Date;
}

export interface UserType {
  id: number;
  email: string;
  name?: string | null;
  password?: string;
  refreshToken?: string | null;
  isAdmin: boolean;
  roles: Role[];
  emailVerified: boolean;
  avatarUrl?: string | null;
  bio?: string | null;
  settings: any;
  balance: number;
  reputation: number;
  votesRequired: number;
  currentVotes: number;
  cancelVotes: number;
  badges: UserBadgeType[];

  createdAt: Date;
  updatedAt: Date;
}

export interface AuthRequest extends Request {
  userId?: number;
  user?: UserType;
}

export interface AuthResult {
  user: Omit<UserType, 'password' | 'refreshToken'>;
  accessToken: string;
  refreshToken: string;
}
