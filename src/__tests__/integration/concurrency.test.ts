import { videoService } from '../../services/video-service';
import { walletService } from '../../services/wallet-service';
import { prisma } from '../../client';
import { VideoStatus } from '@prisma/client';

describe('High-Load Concurrency Stress Test', () => {
  const authorId = 1;
  let seriesId: string;

  beforeAll(async () => {
    // Setup real data in test DB
    const series = await prisma.series.create({
      data: { title: 'Stress Test Series', authorId },
    });
    seriesId = series.id;

    await prisma.user.update({
      where: { id: authorId },
      data: { balance: 5000 }, // Enough for several attempts
    });
  });

  afterAll(async () => {
    await prisma.video.deleteMany({ where: { seriesId } });
    await prisma.series.delete({ where: { id: seriesId } });
  });

  it('should prevent creating multiple active videos in one series (Race Condition Check)', async () => {
    const videoData = {
      title: 'Episode 1',
      description: 'Test',
      url: 'http://test.com',
      seriesId,
    };

    // Simulate 10 simultaneous requests to create a video
    const results = await Promise.allSettled([
      videoService.createVideo(authorId, videoData),
      videoService.createVideo(authorId, videoData),
      videoService.createVideo(authorId, videoData),
      videoService.createVideo(authorId, videoData),
      videoService.createVideo(authorId, videoData),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');

    // ASSERTION: Only ONE request should succeed
    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(4);

    const videosInDb = await prisma.video.count({ where: { seriesId } });
    expect(videosInDb).toBe(1);
  });

  it('should handle rapid voting without losing money or progress (Atomic Check)', async () => {
    const video = await prisma.video.create({
      data: {
        title: 'Funding Video',
        url: 'url',
        seriesId,
        authorId,
        status: VideoStatus.PUBLISHED,
        votesRequired: 1000,
        collectedFunds: 0,
      },
    });

    const voterId = 2; // Assume user 2 exists with balance
    await prisma.user.update({
      where: { id: voterId },
      data: { balance: 1000 },
    });

    // 10 simultaneous votes of 10 coins each
    await Promise.all([
      walletService.processVideoVote(voterId, video.id, 10),
      walletService.processVideoVote(voterId, video.id, 10),
      walletService.processVideoVote(voterId, video.id, 10),
      walletService.processVideoVote(voterId, video.id, 10),
      walletService.processVideoVote(voterId, video.id, 10),
    ]);

    const updatedVideo = await prisma.video.findUnique({
      where: { id: video.id },
    });
    const updatedVoter = await prisma.user.findUnique({
      where: { id: voterId },
    });

    // ASSERTION: Progress must be exactly 50, and balance must be 950
    expect(updatedVideo?.collectedFunds).toBe(50);
    expect(updatedVoter?.balance).toBe(950);
  });
});
