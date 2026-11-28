import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomUUID } from 'node:crypto';
import { QueryFailedError, Repository } from 'typeorm';
import { CacheService } from '../cache/cache.service';
import { UserMapping } from './user-mapping.entity';

@Injectable()
export class UsersService {
  private readonly cacheTtlSeconds = 3600;

  constructor(
    @InjectRepository(UserMapping)
    private readonly mappings: Repository<UserMapping>,
    private readonly cache: CacheService,
  ) {}

  async resolve(id1: string, id2: string): Promise<string> {
    const key = this.buildCacheKey(id1, id2);
    const cached = await this.cache.get(key);

    if (cached !== null) {
      return cached;
    }

    const userId = await this.resolveFromDatabase(id1, id2);

    await this.cache.set(key, userId, this.cacheTtlSeconds);

    return userId;
  }

  private buildCacheKey(id1: string, id2: string): string {
    const hash = createHash('sha256')
      .update(JSON.stringify([id1, id2]))
      .digest('hex');

    return `users:resolve:v1:${hash}`;
  }

  private async resolveFromDatabase(
    id1: string,
    id2: string,
  ): Promise<string> {
    const existing = await this.mappings.findOneBy({ id1, id2 });

    if (existing) {
      return existing.userId;
    }

    const userId = randomUUID();

    try {
      await this.mappings.insert({ userId, id1, id2 });
      return userId;
    } catch (error: unknown) {
      if (!this.isDuplicateEntry(error)) {
        throw error;
      }

      const winner = await this.mappings.findOneBy({ id1, id2 });

      if (winner) {
        return winner.userId;
      }

      throw error;
    }
  }

  private isDuplicateEntry(error: unknown): boolean {
    if (!(error instanceof QueryFailedError)) {
      return false;
    }

    const driverError: unknown = error.driverError;

    return (
      typeof driverError === 'object' &&
      driverError !== null &&
      'code' in driverError &&
      driverError.code === 'ER_DUP_ENTRY'
    );
  }
}