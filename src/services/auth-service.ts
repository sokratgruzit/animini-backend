import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { prisma } from '../client';
import { Role } from '@prisma/client';
import { emailService } from './email-service';
import { eventService } from './event-service';
import { storageService } from './storage-service';
import {
  generateAccessToken,
  generateRefreshToken,
  hashPassword,
  comparePassword,
} from '../utils/auth';
import { RegisterInput, LoginInput } from '../utils';
import { AuthResult, UserType } from '../types/auth';

const REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'secret_refresh';

export class AuthService {
  public async validateUserSession(
    userId: number
  ): Promise<Omit<UserType, 'password' | 'refreshToken'> | null> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        badges: {
          include: {
            badge: true,
          },
        },
      },
    });

    if (!user) return null;

    const protocol = await prisma.systemConfig.findUnique({
      where: { id: 'GLOBAL_PROTOCOL' },
    });

    const SIX_HOURS = 6 * 60 * 60 * 1000;
    const now = new Date().getTime();
    const lastActivity = user.lastActivityAt
      ? new Date(user.lastActivityAt).getTime()
      : 0;

    if (now - lastActivity > SIX_HOURS) {
      prisma.user
        .update({
          where: { id: userId },
          data: { lastActivityAt: new Date() },
        })
        .catch((err) =>
          console.error('Failed to update lastActivityAt:', err.message)
        );
    }

    return this.mapToSafeUser(user, protocol);
  }

  public async getPublicProfile(userId: number) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        avatarUrl: true,
        bio: true,
        reputation: true,
        roles: true,
        createdAt: true,
        badges: {
          include: {
            badge: true,
          },
        },
        _count: {
          select: {
            videos: true,
            reviews: true,
          },
        },
      },
    });

    if (!user) throw new Error('User not found');
    return user;
  }

  public async register(data: RegisterInput): Promise<AuthResult> {
    const existingUser = await prisma.user.findUnique({
      where: { email: data.email },
    });
    if (existingUser) throw new Error('User already exists!');

    const hashed = await hashPassword(data.password);
    const user = await prisma.user.create({
      data: {
        email: data.email,
        password: hashed,
        name: data.name,
        isAdmin: false,
        avatarUrl: null,
        bio: null,
        settings: {},
        balance: 0,
        reputation: 0,
      },
      include: {
        badges: {
          include: {
            badge: true,
          },
        },
      },
    });

    const protocol = await prisma.systemConfig.findUnique({
      where: { id: 'GLOBAL_PROTOCOL' },
    });

    const token = crypto.randomBytes(32).toString('hex');
    const expires = new Date(Date.now() + 1000 * 60 * 60);
    await prisma.emailVerification.create({
      data: { token, userId: user.id, expiresAt: expires },
    });

    const baseUrl = process.env.BASE_URL || 'http://localhost:5173';
    const verifyUrl = `${baseUrl}/activate/${token}`;
    await emailService.sendVerificationEmail(user.email, verifyUrl);

    const accessToken = generateAccessToken({ userId: user.id });
    const refreshToken = generateRefreshToken({ userId: user.id });

    await prisma.user.update({
      where: { id: user.id },
      data: { refreshToken },
    });

    return {
      user: this.mapToSafeUser(user, protocol),
      accessToken,
      refreshToken,
    };
  }

  public async login(data: LoginInput): Promise<AuthResult> {
    const user = await prisma.user.findUnique({
      where: { email: data.email },
      include: {
        badges: {
          include: {
            badge: true,
          },
        },
      },
    });

    const protocol = await prisma.systemConfig.findUnique({
      where: { id: 'GLOBAL_PROTOCOL' },
    });

    if (!user || !(await comparePassword(data.password, user.password))) {
      throw new Error('Invalid email or password!');
    }

    const accessToken = generateAccessToken({ userId: user.id });
    const refreshToken = generateRefreshToken({ userId: user.id });

    await prisma.user.update({
      where: { id: user.id },
      data: { refreshToken },
    });
    eventService.emitToUser(user.id, 'USER_LOGIN', { userId: user.id });

    return {
      user: this.mapToSafeUser(user, protocol),
      accessToken,
      refreshToken,
    };
  }

  public async refresh(currentRefreshToken: string): Promise<AuthResult> {
    const payload = jwt.verify(currentRefreshToken, REFRESH_SECRET) as {
      userId: number;
    };
    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      include: {
        badges: {
          include: {
            badge: true,
          },
        },
      },
    });
    const protocol = await prisma.systemConfig.findUnique({
      where: { id: 'GLOBAL_PROTOCOL' },
    });

    if (!user || user.refreshToken !== currentRefreshToken) {
      throw new Error('Invalid refresh token');
    }

    const newAccessToken = generateAccessToken({ userId: user.id });
    const newRefreshToken = generateRefreshToken({ userId: user.id });

    await prisma.user.update({
      where: { id: user.id },
      data: { refreshToken: newRefreshToken },
    });

    return {
      user: this.mapToSafeUser(user, protocol),
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
    };
  }

  public async verifyEmail(token: string): Promise<void> {
    const record = await prisma.emailVerification.findUnique({
      where: { token },
    });
    if (!record || record.expiresAt < new Date())
      throw new Error('Expired or invalid token');

    const updatedUser = await prisma.user.update({
      where: { id: record.userId },
      data: { emailVerified: true },
    });

    await prisma.emailVerification.deleteMany({ where: { token } });
    eventService.emitToUser(updatedUser.id, 'USER_UPDATED', {
      emailVerified: true,
    });
  }

  public async updateProfile(
    userId: number,
    updateData: Record<string, any>
  ): Promise<any> {
    const allowedFields = ['name', 'avatarUrl', 'bio', 'settings'];

    const safeData = Object.keys(updateData)
      .filter((key) => allowedFields.includes(key))
      .reduce(
        (obj, key) => {
          obj[key] = updateData[key];
          return obj;
        },
        {} as Record<string, any>
      );

    if (Object.keys(safeData).length === 0)
      throw new Error('No valid fields provided');

    if (safeData.avatarUrl) {
      try {
        const currentUser = await prisma.user.findUnique({
          where: { id: userId },
          select: { avatarUrl: true },
        });

        if (
          currentUser?.avatarUrl &&
          currentUser.avatarUrl !== safeData.avatarUrl
        ) {
          await storageService.deleteFile(currentUser.avatarUrl);
        }
      } catch (err) {
        console.error('[AuthService] Avatar rotation failed:', err);
      }
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        ...safeData,
        lastActivityAt: new Date(),
      },
    });

    eventService.emitToUser(userId, 'USER_UPDATED', safeData);

    return updated;
  }

  public async changePassword(
    userId: number,
    oldPass: string,
    newPass: string
  ): Promise<void> {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user || !(await comparePassword(oldPass, user.password)))
      throw new Error('Invalid current password');

    const hashed = await hashPassword(newPass);
    await prisma.user.update({
      where: { id: userId },
      data: { password: hashed, refreshToken: null },
    });

    eventService.emitToUser(userId, 'USER_LOGOUT', {
      reason: 'Password updated',
    });
  }

  public async logout(userId: number): Promise<void> {
    await prisma.user.update({
      where: { id: userId },
      data: { refreshToken: null },
    });
    eventService.emitToUser(userId, 'USER_LOGOUT', { message: 'Logged out' });
  }

  public async resendVerificationEmail(userId: number) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new Error('User not found');

    const token = crypto.randomBytes(32).toString('hex');
    const expires = new Date(Date.now() + 1000 * 60 * 60);
    await prisma.emailVerification.create({
      data: { token, userId: user.id, expiresAt: expires },
    });

    const baseUrl = process.env.BASE_URL || 'http://localhost:5173';
    const verifyUrl = `${baseUrl}/activate/${token}`;
    await emailService.sendVerificationEmail(user.email, verifyUrl);
  }

  public async addRole(userId: number, targetRole: Role) {
    return await prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: userId },
        include: {
          badges: {
            include: {
              badge: true,
            },
          },
        },
      });

      if (!user) throw new Error('User not found');
      if (user.roles.includes(targetRole))
        throw new Error('Role already assigned');

      if (user.reputation < 0) {
        throw new Error(
          `Access denied: Your reputation (${user.reputation}) is too low to acquire new roles.`
        );
      }

      const updatedUser = await tx.user.update({
        where: { id: userId },
        data: {
          roles: { push: targetRole },
          lastActivityAt: new Date(),
        },
      });

      eventService.emitToUser(userId, 'USER_UPDATED', {
        roles: updatedUser.roles,
      });

      return updatedUser;
    });
  }

  private mapToSafeUser(user: any, protocol: any = null) {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      isAdmin: user.isAdmin,
      roles: user.roles,
      emailVerified: user.emailVerified,
      avatarUrl: user.avatarUrl,
      bio: user.bio,
      completedEpisodes: user.completedEpisodes ?? 0,
      totalFunding: user.totalFunding ?? 0,
      defendedReviews: user.defendedReviews ?? 0,
      confirmedCensorships: user.confirmedCensorships ?? 0,
      successfulPatronages: user.successfulPatronages ?? 0,
      duelVictories: user.duelVictories ?? 0,
      settings: {
        ...((user.settings as Record<string, any>) || {}),
        protocol: {
          maxSeries: protocol?.maxSeries ?? 0,
          maxEpisodes: protocol?.maxEpisodes ?? 0,
          maxVideoSize: protocol?.maxVideoSize ?? 0,
        },
      },
      balance: user.balance,
      reputation: user.reputation,
      votesRequired: user.votesRequired ?? 0,
      currentVotes: user.currentVotes ?? 0,
      cancelVotes: user.cancelVotes ?? 0,
      badges: user.badges || [],
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }
}

export const authService = new AuthService();
