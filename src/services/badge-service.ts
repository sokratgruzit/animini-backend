import { prisma } from '../client';
import { BadgeKey, Prisma } from '@prisma/client';
import { BADGE_ECONOMY } from '../constants';
import { eventService } from './event-service';

export class BadgeService {
  public async checkAndAssign(
    userId: number,
    txClient?: Prisma.TransactionClient
  ) {
    const tx = txClient || prisma;

    const user = await tx.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        votesRequired: true,
        currentVotes: true,
        cancelVotes: true,
        completedEpisodes: true,
        totalFunding: true,
        defendedReviews: true,
        confirmedCensorships: true,
        successfulPatronages: true,
        duelVictories: true,
        badges: {
          include: {
            badge: { select: { key: true } },
          },
        },
      },
    });

    if (!user) return;

    const currentBadgeKeys = new Set(
      user.badges.map((ub: any) => ub.badge.key)
    );
    const newBadges: BadgeKey[] = [];

    this.checkTier(
      user.votesRequired,
      BadgeKey.PRODUCER_BRONZE,
      BadgeKey.PRODUCER_SILVER,
      BadgeKey.PRODUCER_GOLD,
      BADGE_ECONOMY.PRODUCER,
      currentBadgeKeys,
      newBadges
    );

    this.checkTier(
      user.cancelVotes,
      BadgeKey.INQUISITOR_BRONZE,
      BadgeKey.INQUISITOR_SILVER,
      BadgeKey.INQUISITOR_GOLD,
      BADGE_ECONOMY.INQUISITOR,
      currentBadgeKeys,
      newBadges
    );

    this.checkTier(
      user.currentVotes,
      BadgeKey.ADVOCATE_BRONZE,
      BadgeKey.ADVOCATE_SILVER,
      BadgeKey.ADVOCATE_GOLD,
      BADGE_ECONOMY.ADVOCATE,
      currentBadgeKeys,
      newBadges
    );

    this.checkTier(
      user.completedEpisodes,
      BadgeKey.SHOWRUNNER_BRONZE,
      BadgeKey.SHOWRUNNER_SILVER,
      BadgeKey.SHOWRUNNER_GOLD,
      BADGE_ECONOMY.SHOWRUNNER,
      currentBadgeKeys,
      newBadges
    );

    this.checkTier(
      user.totalFunding,
      BadgeKey.HITMAKER_BRONZE,
      BadgeKey.HITMAKER_SILVER,
      BadgeKey.HITMAKER_GOLD,
      BADGE_ECONOMY.HITMAKER,
      currentBadgeKeys,
      newBadges
    );

    this.checkTier(
      user.defendedReviews,
      BadgeKey.LEGEND_BRONZE,
      BadgeKey.LEGEND_SILVER,
      BadgeKey.LEGEND_GOLD,
      BADGE_ECONOMY.LEGEND,
      currentBadgeKeys,
      newBadges
    );

    this.checkTier(
      user.confirmedCensorships,
      BadgeKey.CENSOR_BRONZE,
      BadgeKey.CENSOR_SILVER,
      BadgeKey.CENSOR_GOLD,
      BADGE_ECONOMY.CENSOR,
      currentBadgeKeys,
      newBadges
    );

    this.checkTier(
      user.successfulPatronages,
      BadgeKey.PATRON_BRONZE,
      BadgeKey.PATRON_SILVER,
      BadgeKey.PATRON_GOLD,
      BADGE_ECONOMY.PATRON,
      currentBadgeKeys,
      newBadges
    );

    this.checkTier(
      user.duelVictories,
      BadgeKey.REAPER_BRONZE,
      BadgeKey.REAPER_SILVER,
      BadgeKey.REAPER_GOLD,
      BADGE_ECONOMY.REAPER,
      currentBadgeKeys,
      newBadges
    );

    if (newBadges.length > 0) {
      const badges = await tx.badge.findMany({
        where: { key: { in: newBadges } },
      });

      for (const badge of badges) {
        await tx.userBadge.upsert({
          where: { userId_badgeId: { userId, badgeId: badge.id } },
          create: { userId, badgeId: badge.id },
          update: {},
        });

        eventService.emitToUser(userId, 'BADGE_EARNED', {
          key: badge.key,
          name: badge.name,
        });
      }
    }
  }

  public async assignGenesisBadge(
    userId: number,
    badgeKey: BadgeKey,
    txClient?: Prisma.TransactionClient
  ) {
    const tx = txClient || prisma;

    const badge = await tx.badge.findUnique({
      where: { key: badgeKey },
    });

    if (!badge) return;

    await tx.userBadge.upsert({
      where: { userId_badgeId: { userId, badgeId: badge.id } },
      create: { userId, badgeId: badge.id },
      update: {},
    });

    eventService.emitToUser(userId, 'BADGE_EARNED', {
      key: badge.key,
      name: badge.name,
    });
  }

  private checkTier(
    currentValue: number,
    bronzeKey: BadgeKey,
    silverKey: BadgeKey,
    goldKey: BadgeKey,
    economyTier: any,
    existing: Set<BadgeKey>,
    toAdd: BadgeKey[]
  ) {
    if (currentValue >= economyTier.GOLD.threshold && !existing.has(goldKey))
      toAdd.push(goldKey);
    if (
      currentValue >= economyTier.SILVER.threshold &&
      !existing.has(silverKey)
    )
      toAdd.push(silverKey);
    if (
      currentValue >= economyTier.BRONZE.threshold &&
      !existing.has(bronzeKey)
    )
      toAdd.push(bronzeKey);
  }

  public async incrementStats(
    userId: number,
    data: {
      votesRequired?: number;
      currentVotes?: number;
      cancelVotes?: number;
      completedEpisodes?: number;
      totalFunding?: number;
      defendedReviews?: number;
      confirmedCensorships?: number;
      successfulPatronages?: number;
      duelVictories?: number;
    },
    tx: Prisma.TransactionClient
  ) {
    await tx.user.update({
      where: { id: userId },
      data: {
        votesRequired: data.votesRequired
          ? { increment: data.votesRequired }
          : undefined,
        currentVotes: data.currentVotes
          ? { increment: data.currentVotes }
          : undefined,
        cancelVotes: data.cancelVotes
          ? { increment: data.cancelVotes }
          : undefined,
        completedEpisodes: data.completedEpisodes
          ? { increment: data.completedEpisodes }
          : undefined,
        totalFunding: data.totalFunding
          ? { increment: data.totalFunding }
          : undefined,
        defendedReviews: data.defendedReviews
          ? { increment: data.defendedReviews }
          : undefined,
        confirmedCensorships: data.confirmedCensorships
          ? { increment: data.confirmedCensorships }
          : undefined,
        successfulPatronages: data.successfulPatronages
          ? { increment: data.successfulPatronages }
          : undefined,
        duelVictories: data.duelVictories
          ? { increment: data.duelVictories }
          : undefined,
      },
    });

    await this.checkAndAssign(userId, tx);
  }
}

export const badgeService = new BadgeService();
