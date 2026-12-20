import { Server } from 'socket.io';
import Redis from 'ioredis';
import { Server as HttpServer } from 'http';

const REDIS_URL = process.env.REDIS_URL || 'redis://redis:6379';
const WS_CHANNEL = 'ws_events';

export class EventService {
  private io: Server | null = null;
  private publisher: Redis;
  private subscriber: Redis;

  constructor() {
    const redisOptions = {
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
      reconnectOnError: () => true,
    };

    this.publisher = new Redis(REDIS_URL, redisOptions);
    this.subscriber = new Redis(REDIS_URL, redisOptions);

    this.initRedisSub();
  }

  public init(httpServer: HttpServer) {
    this.io = new Server(httpServer, {
      cors: {
        origin: [
          'http://localhost:5173',
          'https://animini-frontend.vercel.app',
          'https://animini.space',
          'https://www.animini.space',
        ],
        credentials: true,
      },
    });

    this.io.on('connection', (socket) => {
      const userId = socket.handshake.query.userId;

      if (userId && userId !== 'undefined') {
        socket.join(`user:${userId}`);
      }
    });
  }

  private initRedisSub() {
    this.subscriber.subscribe(WS_CHANNEL);
    this.subscriber.on('message', (channel, message) => {
      if (channel === WS_CHANNEL) {
        try {
          const { userId, type, data, isBroadcast } = JSON.parse(message);

          if (!this.io) return;

          if (isBroadcast) {
            this.io.emit(type, data);
          } else if (userId) {
            this.io.to(`user:${userId}`).emit(type, data);
          }
        } catch (err) {
          console.error('[EventService] Error:', err);
        }
      }
    });
  }

  public emitToUser(userId: number, type: string, data: any) {
    const payload = JSON.stringify({ userId, type, data, isBroadcast: false });
    this.publisher
      .publish(WS_CHANNEL, payload)
      .catch((err) =>
        console.error('[EventService] Publish failed:', err.message)
      );
  }

  public broadcast(type: string, data: any) {
    const payload = JSON.stringify({ type, data, isBroadcast: true });
    this.publisher
      .publish(WS_CHANNEL, payload)
      .catch((err) =>
        console.error('[EventService] Broadcast failed:', err.message)
      );
  }
}

export const eventService = new EventService();
