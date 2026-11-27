import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { QueryFailedError, Repository } from 'typeorm';
import { UserMapping } from './user-mapping.entity';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(UserMapping)
    private readonly mappings: Repository<UserMapping>,
  ) {}

  async resolve(id1: string, id2: string): Promise<string> {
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