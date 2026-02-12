import cron from 'node-cron';
import { prisma } from '../client';
import { loggerService } from '../services/logger-service';
import { eventService } from '../services/event-service';
import { REPUTATION_ECONOMY } from '../constants';

/**
 * Reputation Worker
 * Refactored to include Audit Logs for AI2UI visibility.
 */
export const initReputationWorker = () => {
  // Scheduled for 03:00 AM every day
  cron.schedule('0 3 * * *', async () => {
    loggerService.info('Reputation Decay: Starting daily process...');

    try {
      const { INTERVAL_DAYS, PERCENT } = REPUTATION_ECONOMY.DECAY;

      const thresholdDate = new Date();
      thresholdDate.setDate(thresholdDate.getDate() - INTERVAL_DAYS);

      const inactiveUsers = await prisma.user.findMany({
        where: {
          reputation: { gt: 0 },
          lastActivityAt: { lt: thresholdDate },
        },
        select: { id: true, reputation: true },
      });

      if (inactiveUsers.length === 0) {
        loggerService.info('Reputation Decay: No inactive users found.');
        return;
      }

      /**
       * CRITICAL FIX:
       * Using flatMap to create both User update and Audit Log entries.
       * This ensures the History Page can actually display the decay events.
       */
      await prisma.$transaction(
        inactiveUsers.flatMap((user) => {
          const decayAmount = user.reputation * PERCENT;
          const newReputation = Math.max(0, user.reputation - decayAmount);

          eventService.emitToUser(user.id, 'REPUTATION_DECAY', {
            message: `Reputation lost.`,
          });

          return [
            // 1. Update user balance
            prisma.user.update({
              where: { id: user.id },
              data: { reputation: newReputation },
            }),
            // 2. Generate log for the UI (Reason must match REPUTATION_REASON_CONFIG)
            prisma.reputationLog.create({
              data: {
                userId: user.id,
                amount: -decayAmount,
                reason: 'DECAY',
              },
            }),
          ];
        })
      );

      loggerService.info(
        { count: inactiveUsers.length },
        'Reputation Decay: Successfully processed and logged inactivity'
      );
    } catch (error: any) {
      loggerService.error(
        { error: error.message },
        'Reputation Decay: Critical failure during execution'
      );
    }
  });
};
