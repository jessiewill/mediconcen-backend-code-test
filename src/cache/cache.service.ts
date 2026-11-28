import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient } from 'redis';

@Injectable()
export class CacheService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CacheService.name);
  private readonly client: ReturnType<typeof createClient>;

  constructor(config: ConfigService) {
    const port = Number(config.getOrThrow<string>('REDIS_PORT'));

    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error('REDIS_PORT must be a valid port number');
    }

    this.client = createClient({
      socket: {
        host: config.getOrThrow<string>('REDIS_HOST'),
        port,
        connectTimeout: 1000,
        reconnectStrategy: false,
      },
      disableOfflineQueue: true,
      commandOptions: {
        timeout: 1000,
      },
    });

    this.client.on('error', (error: Error) => {
      this.logger.warn(`Redis error: ${error.message}`);
    });
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.client.connect();
    } catch {
      this.logger.warn('Redis connection failed; cache disabled');
    }
  }

  async get(key: string): Promise<string | null> {
    if (!this.client.isReady) {
      return null;
    }

    try {
      return await this.client.get(key);
    } catch {
      this.logger.warn('Cache read failed; using MySQL fallback');
      return null;
    }
  }

  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    if (!this.client.isReady) {
      return;
    }

    try {
      await this.client.set(key, value, { EX: ttlSeconds });
    } catch {
      this.logger.warn('Cache write failed');
    }
  }

  onModuleDestroy(): void {
    if (this.client.isOpen) {
      this.client.destroy();
    }
  }
}
