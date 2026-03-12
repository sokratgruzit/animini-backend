import { PrismaClient } from '@prisma/client';
import {
  VIDEO_ECONOMY,
  REPUTATION_ECONOMY,
  BADGE_ECONOMY,
} from '../src/constants';

const prisma = new PrismaClient();

async function main() {
  console.log('--- Start seeding System Config ---');

  await prisma.systemConfig.upsert({
    where: { id: 'GLOBAL_PROTOCOL' },
    update: {
      videoEconomy: VIDEO_ECONOMY,
      reputationEconomy: REPUTATION_ECONOMY,
      badgeEconomy: BADGE_ECONOMY,
      maxSeries: 2,
      maxEpisodes: 2,
      maxVideoSize: 10,
    },
    create: {
      id: 'GLOBAL_PROTOCOL',
      videoEconomy: VIDEO_ECONOMY,
      reputationEconomy: REPUTATION_ECONOMY,
      badgeEconomy: BADGE_ECONOMY,
      maxSeries: 2,
      maxEpisodes: 2,
      maxVideoSize: 10,
    },
  });

  console.log('--- System Config synced successfully ---');
}

main()
  .catch((e) => {
    console.error('Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
