import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import { UserMapping } from './user-mapping.entity';
import { UsersService } from './users.service';
import { CacheService } from '../cache/cache.service';

describe('UsersService', () => {
  let service: UsersService;

  let mappings: jest.Mocked<
    Pick<Repository<UserMapping>, 'findOneBy' | 'insert'>
  >;

  let cache: jest.Mocked<Pick<CacheService, 'get' | 'set'>>;

  const existing: UserMapping = {
    userId: '550e8400-e29b-41d4-a716-446655440000',
    id1: 'ABC123',
    id2: 'XYZ456',
    createdAt: new Date('2026-11-27T00:00:00Z'),
  };

  function duplicateError() {
    const driverError = Object.assign(
      new Error('Duplicate entry'),
      { code: 'ER_DUP_ENTRY' },
    );

    return new QueryFailedError('INSERT', [], driverError);
  }

  beforeEach(async () => {
    mappings = {
      findOneBy: jest.fn(),
      insert: jest.fn(),
    };

    cache = {
      get: jest.fn().mockResolvedValue(null),
      set: jest.fn().mockResolvedValue(undefined),
    };

    const module = await Test.createTestingModule({
      providers: [
        UsersService,
        {
          provide: getRepositoryToken(UserMapping),
          useValue: mappings,
        },
        {
          provide: CacheService,
          useValue: cache,
        },
      ],
    }).compile();

    service = module.get(UsersService);
  });

  it('returns the existing ID without inserting', async () => {
    mappings.findOneBy.mockResolvedValueOnce(existing);

    await expect(
      service.resolve('ABC123', 'XYZ456'),
    ).resolves.toBe(existing.userId);

    expect(mappings.findOneBy).toHaveBeenCalledWith({
      id1: 'ABC123',
      id2: 'XYZ456',
    });
    expect(mappings.insert).not.toHaveBeenCalled();
    expect(cache.set).toHaveBeenCalledWith(
      expect.stringMatching(/^users:resolve:v1:[0-9a-f]{64}$/),
      existing.userId,
      3600,
    );
  });

  it('creates and returns a UUID v4 for a new pair', async () => {
    mappings.findOneBy.mockResolvedValueOnce(null);
    mappings.insert.mockResolvedValueOnce({
      identifiers: [],
      generatedMaps: [],
      raw: [],
    });

    const userId = await service.resolve('ABC123', 'XYZ456');

    expect(userId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    expect(mappings.insert).toHaveBeenCalledTimes(1);
    expect(mappings.insert).toHaveBeenCalledWith({
      userId,
      id1: 'ABC123',
      id2: 'XYZ456',
    });
  });

  it('returns the stored ID after a duplicate-key conflict', async () => {
    mappings.findOneBy
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(existing);
    mappings.insert.mockRejectedValueOnce(duplicateError());

    await expect(
      service.resolve('ABC123', 'XYZ456'),
    ).resolves.toBe(existing.userId);

    expect(mappings.findOneBy).toHaveBeenCalledTimes(2);
  });

  it('propagates a lookup failure without inserting', async () => {
    const error = new Error('Database unavailable');
    mappings.findOneBy.mockRejectedValueOnce(error);

    await expect(
      service.resolve('ABC123', 'XYZ456'),
    ).rejects.toBe(error);

    expect(mappings.insert).not.toHaveBeenCalled();
  });

  it('does not treat other database errors as duplicates', async () => {
    const driverError = Object.assign(
      new Error('Connection lost'),
      { code: 'PROTOCOL_CONNECTION_LOST' },
    );
    const error = new QueryFailedError('INSERT', [], driverError);

    mappings.findOneBy.mockResolvedValueOnce(null);
    mappings.insert.mockRejectedValueOnce(error);

    await expect(
      service.resolve('ABC123', 'XYZ456'),
    ).rejects.toBe(error);

    expect(mappings.findOneBy).toHaveBeenCalledTimes(1);
  });

  it('fails if a duplicate conflict has no matching stored pair', async () => {
    const error = duplicateError();

    mappings.findOneBy
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);
    mappings.insert.mockRejectedValueOnce(error);

    await expect(
      service.resolve('ABC123', 'XYZ456'),
    ).rejects.toBe(error);
  });

  it('returns the cached ID without querying MySQL', async () => {
    cache.get.mockResolvedValueOnce(existing.userId);
    await expect(
      service.resolve('ABC123', 'XYZ456'),
    ).resolves.toBe(existing.userId);

    expect(mappings.findOneBy).not.toHaveBeenCalled();
    expect(mappings.insert).not.toHaveBeenCalled();
    expect(cache.set).not.toHaveBeenCalled();
  });
});