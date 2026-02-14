import { Response } from 'express';
import Redis from 'ioredis';

interface EventConnection {
  userId: number;
  res: Response;
}

const REDIS_URL = process.env.REDIS_URL || 'redis://redis:6379';
const INTERNAL_CHANNEL = 'internal_events';

export class EventService {
  private connections: EventConnection[] = [];
  private subscriber: Redis;
  private publisher: Redis;

  constructor() {
    const redisOptions = {
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
      reconnectOnError: () => true,
    };

    this.subscriber = new Redis(REDIS_URL, redisOptions);
    this.publisher = new Redis(REDIS_URL, redisOptions);

    // CRITICAL: Prevent process crash on connection issues
    this.subscriber.on('error', (err) =>
      console.error('[EventService] Subscriber Error:', err.message)
    );
    this.publisher.on('error', (err) =>
      console.error('[EventService] Publisher Error:', err.message)
    );

    this.subscriber.subscribe(INTERNAL_CHANNEL);
    this.subscriber.on('message', (channel, message) => {
      if (channel === INTERNAL_CHANNEL) {
        try {
          const { userId, type, data } = JSON.parse(message);
          this.localEmit(userId, type, data);
        } catch (err) {
          console.error('[EventService] Pub/Sub parse error:', err);
        }
      }
    });
  }

  public addConnection(userId: number, res: Response) {
    const connection = { userId, res };
    this.connections.push(connection);

    res.on('close', () => {
      this.connections = this.connections.filter((c) => c !== connection);
    });
  }

  private sendEvent(res: Response, type: string, data: any) {
    res.write(`data: ${JSON.stringify({ type, data })}\n\n`);

    if ((res as any).flush) {
      (res as any).flush();
    }
  }

  private localEmit(userId: number, type: string, data: any) {
    const targets = this.connections.filter((c) => c.userId === userId);
    targets.forEach((conn) => this.sendEvent(conn.res, type, data));
  }

  public emitToUser(userId: number, type: string, data: any) {
    this.publisher
      .publish(INTERNAL_CHANNEL, JSON.stringify({ userId, type, data }))
      .catch((err) =>
        console.error('[EventService] Publish failed:', err.message)
      );
  }

  public broadcast(type: string, data: any) {
    this.connections.forEach((conn) => this.sendEvent(conn.res, type, data));
  }
}

export const eventService = new EventService();
