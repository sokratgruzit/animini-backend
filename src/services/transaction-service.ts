import { prisma } from '../client';
import { TransactionType, TransactionStatus, Prisma } from '@prisma/client';
import { loggerService } from './logger-service';

// Queue to ensure sequential execution per user
const userQueue = new Map<number, Promise<any>>();

export class TransactionService {
  /**
   * Universal atomic executor for any balance-related operations.
   * Ensures no race conditions via per-user promise chaining and Serializable isolation.
   */
  public async execute(
    userId: number,
    amount: number, // Positive for credit, Negative for debit
    type: TransactionType,
    context: {
      videoId?: string;
      reviewId?: string;
      externalId?: string;
    } = {},
    tx?: Prisma.TransactionClient // Added optional transaction client
  ): Promise<void> {
    // 1. If an external transaction is provided, bypass the queue and run within it
    if (tx) {
      await this.runAtomic(userId, amount, type, context, tx);
      return;
    }

    // 2. Get the current head of the user's promise chain
    const currentQueue = userQueue.get(userId) || Promise.resolve();

    // 3. Chain the new transaction request
    const operation = currentQueue
      .then(async () => {
        return await this.runAtomic(userId, amount, type, context);
      })
      .catch((error) => {
        loggerService.error(
          { userId, amount, type, error: error.message },
          'Transaction atomicity failure'
        );
        throw error;
      });

    // 4. Update the queue with the new promise
    userQueue.set(userId, operation);

    try {
      await operation;
    } finally {
      // 5. Cleanup the queue if this was the last operation for the user
      if (userQueue.get(userId) === operation) {
        userQueue.delete(userId);
      }
    }
  }

  /**
   * Internal method wrapped in a strict SQL transaction
   */
  private async runAtomic(
    userId: number,
    amount: number,
    type: TransactionType,
    ctx: any,
    txClient?: Prisma.TransactionClient // Support for external client
  ) {
    const atomicWork = async (currentTx: Prisma.TransactionClient) => {
      // Validation: Ensure sufficient funds for deductions
      if (amount < 0) {
        const user = await currentTx.user.findUnique({
          where: { id: userId },
          select: { balance: true },
        });

        if (!user || user.balance < Math.abs(amount)) {
          throw new Error('Insufficient funds');
        }
      }

      // Mutation A: Update User Balance
      await currentTx.user.update({
        where: { id: userId },
        data: {
          balance: { increment: amount },
        },
      });

      // Mutation B: Create Audit Record
      return await currentTx.transaction.create({
        data: {
          userId,
          amount: Math.abs(amount),
          type,
          status: TransactionStatus.COMPLETED,
          videoId: ctx.videoId,
          reviewId: ctx.reviewId,
          externalId: ctx.externalId,
        },
      });
    };

    // If txClient is provided, use it directly. Otherwise, open a new transaction.
    if (txClient) {
      return await atomicWork(txClient);
    }

    return await prisma.$transaction(atomicWork, {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    });
  }
}

export const transactionService = new TransactionService();
